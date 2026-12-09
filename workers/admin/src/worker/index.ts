import { Hono } from "hono";
import { authorize, type AuthEnv } from "./auth";

type Env = AuthEnv & {
    DB: D1Database;
    IMAGES: R2Bucket;
    ASSETS: Fetcher;
    PUBLIC_ORIGIN: string;
};

const app = new Hono<{ Bindings: Env; Variables: { email: string } }>();

const notFound = () =>
    new Response("Not Found", { status: 404, headers: { "content-type": "text/plain; charset=utf-8" } });
const now = () => new Date().toISOString();
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

// ── every request (API and static editor files alike) passes this gate ──
app.use("*", async (c, next) => {
    const email = await authorize(c.req.raw, c.env);
    if (!email) return notFound();
    c.set("email", email);

    // Writes must come from this origin's own editor (Access cookies are ambient).
    if (c.req.method !== "GET" && c.req.method !== "HEAD") {
        const origin = c.req.header("origin");
        if (origin && origin !== new URL(c.req.url).origin) return notFound();
    }
    await next();
    // Asset responses carry immutable headers; copy before tagging.
    c.res = new Response(c.res.body, c.res);
    c.res.headers.set("x-robots-tag", "noindex, nofollow");
    c.res.headers.set("cache-control", "no-store");
});

// ── posts ──
type PostListRow = {
    id: number;
    slug: string;
    status: "draft" | "published";
    title: string;
    draft_updated_at: string;
    published_at: string | null;
    dirty: number;
};

// The signed-in address is never sent to the page, so it cannot end up in a screenshot.
app.get("/api/config", (c) => c.json({ publicOrigin: c.env.PUBLIC_ORIGIN }));

app.get("/api/posts", async (c) => {
    const { results } = await c.env.DB.prepare(
        `SELECT id, slug, status,
                CASE WHEN draft_title <> '' THEN draft_title ELSE title END AS title,
                draft_updated_at, published_at,
                (status = 'published' AND draft_md <> body_md) AS dirty
           FROM posts ORDER BY draft_updated_at DESC`,
    ).all<PostListRow>();
    return c.json(results.map((r) => ({ ...r, dirty: !!r.dirty })));
});

app.post("/api/posts", async (c) => {
    const taken = await c.env.DB.prepare(`SELECT slug FROM posts WHERE slug LIKE 'untitled-%'`).all<{ slug: string }>();
    const used = new Set(taken.results.map((r) => r.slug));
    let n = 1;
    while (used.has(`untitled-${n}`)) n++;
    const slug = `untitled-${n}`;
    const md = `---\ntitle: \nslug: ${slug}\ntags: []\nsummary: \n---\n\n## \n\n`;
    const row = await c.env.DB.prepare(
        `INSERT INTO posts (slug, draft_md) VALUES (?, ?) RETURNING id, slug, status, draft_md, body_md, published_at`,
    )
        .bind(slug, md)
        .first();
    return c.json(row, 201);
});

app.get("/api/posts/:id{[0-9]+}", async (c) => {
    const row = await c.env.DB.prepare(
        `SELECT id, slug, status, draft_md, body_md, published_at, updated_at, draft_updated_at FROM posts WHERE id = ?`,
    )
        .bind(Number(c.req.param("id")))
        .first();
    return row ? c.json(row) : notFound();
});

app.put("/api/posts/:id{[0-9]+}/draft", async (c) => {
    const body = await c.req.json<{ md?: unknown; title?: unknown }>().catch(() => null);
    if (!body || typeof body.md !== "string" || body.md.length > 1_000_000) return c.json({ error: "invalid" }, 400);
    const title = typeof body.title === "string" ? body.title.slice(0, 300) : "";
    const ts = now();
    const res = await c.env.DB.prepare(
        `UPDATE posts SET draft_md = ?, draft_title = ?, draft_updated_at = ? WHERE id = ?`,
    )
        .bind(body.md, title, ts, Number(c.req.param("id")))
        .run();
    return res.meta.changes ? c.json({ draft_updated_at: ts }) : notFound();
});

type PublishBody = {
    md: string;
    html: string;
    toc: { id: string; text: string }[];
    title: string;
    slug: string;
    summary: string;
    tags: string[];
    reading_min: number;
};
const isPublishBody = (b: any): b is PublishBody =>
    b &&
    typeof b.md === "string" &&
    typeof b.html === "string" &&
    Array.isArray(b.toc) &&
    typeof b.title === "string" &&
    typeof b.slug === "string" &&
    typeof b.summary === "string" &&
    Array.isArray(b.tags) &&
    b.tags.every((t: unknown) => typeof t === "string") &&
    Number.isFinite(b.reading_min);

app.post("/api/posts/:id{[0-9]+}/publish", async (c) => {
    const b = await c.req.json().catch(() => null);
    if (!isPublishBody(b)) return c.json({ error: "invalid" }, 400);
    if (!b.title.trim()) return c.json({ error: "title が空です" }, 400);
    if (!SLUG.test(b.slug) || b.slug.length > 80) return c.json({ error: "slug は英小文字・数字・ハイフンのみ" }, 400);
    const id = Number(c.req.param("id"));
    const ts = now();
    const prev = await c.env.DB.prepare(`SELECT slug FROM posts WHERE id = ?`).bind(id).first<{ slug: string }>();
    try {
        const [upd] = await c.env.DB.batch([
            c.env.DB.prepare(
                `UPDATE posts SET
                    slug = ?, status = 'published',
                    title = ?, summary = ?, tags = ?, body_md = ?, body_html = ?, toc = ?, reading_min = ?,
                    draft_md = ?, draft_title = ?, draft_updated_at = ?,
                    published_at = COALESCE(published_at, ?), updated_at = ?
                  WHERE id = ?`,
            ).bind(
                b.slug, b.title.trim(), b.summary.trim(), JSON.stringify(b.tags), b.md, b.html, JSON.stringify(b.toc),
                Math.max(1, Math.round(b.reading_min)), b.md, b.title.trim(), ts, ts, ts, id,
            ),
            c.env.DB.prepare(`INSERT INTO revisions (post_id, body_md) SELECT id, body_md FROM posts WHERE id = ?`).bind(id),
        ]);
        if (!upd.meta.changes) return notFound();
    } catch (e) {
        if (String(e).includes("UNIQUE")) return c.json({ error: `slug "${b.slug}" は既に使われています` }, 409);
        throw e;
    }
    // The editor uploads a new card next; drop the one left under an old slug.
    if (prev && prev.slug !== b.slug) await c.env.IMAGES.delete(`og/${prev.slug}.png`);
    return c.json({ ok: true, slug: b.slug, url: `${c.env.PUBLIC_ORIGIN}/notes/${b.slug}` });
});

// Re-render a published post with the current pipeline (no content change).
app.post("/api/posts/:id{[0-9]+}/rerender", async (c) => {
    const b = await c.req.json<{ html?: unknown; toc?: unknown }>().catch(() => null);
    if (!b || typeof b.html !== "string" || !Array.isArray(b.toc)) return c.json({ error: "invalid" }, 400);
    const res = await c.env.DB.prepare(`UPDATE posts SET body_html = ?, toc = ? WHERE id = ? AND status = 'published'`)
        .bind(b.html, JSON.stringify(b.toc), Number(c.req.param("id")))
        .run();
    return c.json({ ok: !!res.meta.changes });
});

app.post("/api/posts/:id{[0-9]+}/unpublish", async (c) => {
    const res = await c.env.DB.prepare(`UPDATE posts SET status = 'draft' WHERE id = ?`)
        .bind(Number(c.req.param("id")))
        .run();
    return res.meta.changes ? c.json({ ok: true }) : notFound();
});

// Share card for a published post: PNG drawn by the editor, stored under the post's current slug.
const MAX_OG = 2 * 1024 * 1024;
const PNG_MAGIC = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
app.put("/api/posts/:id{[0-9]+}/og", async (c) => {
    if ((c.req.header("content-type") ?? "").split(";")[0].trim() !== "image/png") return c.json({ error: "png のみ" }, 415);
    const buf = await c.req.arrayBuffer();
    if (buf.byteLength > MAX_OG) return c.json({ error: "2MB まで" }, 413);
    const head = new Uint8Array(buf, 0, Math.min(8, buf.byteLength));
    if (!PNG_MAGIC.every((b, i) => head[i] === b)) return c.json({ error: "invalid png" }, 400);
    const row = await c.env.DB.prepare(`SELECT slug FROM posts WHERE id = ? AND status = 'published'`)
        .bind(Number(c.req.param("id")))
        .first<{ slug: string }>();
    if (!row) return notFound();
    await c.env.IMAGES.put(`og/${row.slug}.png`, buf, { httpMetadata: { contentType: "image/png" } });
    return c.json({ ok: true });
});

app.delete("/api/posts/:id{[0-9]+}", async (c) => {
    const id = Number(c.req.param("id"));
    const row = await c.env.DB.prepare(`SELECT slug FROM posts WHERE id = ?`).bind(id).first<{ slug: string }>();
    if (row) await c.env.IMAGES.delete(`og/${row.slug}.png`);
    await c.env.DB.batch([
        c.env.DB.prepare(`DELETE FROM revisions WHERE post_id = ?`).bind(id),
        c.env.DB.prepare(`DELETE FROM posts WHERE id = ?`).bind(id),
    ]);
    return c.json({ ok: true });
});

// ── images → R2 ──
const IMAGE_TYPES: Record<string, string> = {
    "image/png": "png",
    "image/jpeg": "jpg",
    "image/webp": "webp",
    "image/gif": "gif",
    "image/avif": "avif",
    // SVG is refused on purpose: served from the site's origin it could run script.
};
const MAX_IMAGE = 10 * 1024 * 1024;

app.post("/api/images", async (c) => {
    const type = (c.req.header("content-type") ?? "").split(";")[0].trim().toLowerCase();
    const ext = IMAGE_TYPES[type];
    if (!ext) return c.json({ error: "png / jpeg / webp / gif / avif のみ" }, 415);
    const len = Number(c.req.header("content-length") ?? 0);
    if (len > MAX_IMAGE) return c.json({ error: "10MB まで" }, 413);
    const buf = await c.req.arrayBuffer();
    if (buf.byteLength > MAX_IMAGE) return c.json({ error: "10MB まで" }, 413);
    const d = new Date();
    const key = `img/${d.getUTCFullYear()}/${String(d.getUTCMonth() + 1).padStart(2, "0")}/${crypto.randomUUID().slice(0, 12)}.${ext}`;
    await c.env.IMAGES.put(key, buf, { httpMetadata: { contentType: type } });
    return c.json({ url: `/${key}` }, 201);
});

// The editor previews images from the same bucket.
app.get("/img/*", async (c) => {
    const key = c.req.path.slice(1);
    if (!/^img\/[\w\-/.]+$/.test(key) || key.includes("..")) return notFound();
    const obj = await c.env.IMAGES.get(key);
    if (!obj) return notFound();
    const headers = new Headers();
    obj.writeHttpMetadata(headers);
    headers.set("x-content-type-options", "nosniff");
    return new Response(obj.body, { headers });
});

app.all("/api/*", () => notFound());

// Everything else: the editor SPA (only reachable after the gate above).
app.all("*", (c) => c.env.ASSETS.fetch(c.req.raw));

export default app;
