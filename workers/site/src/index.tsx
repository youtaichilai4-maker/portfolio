import { Hono, type Context } from "hono";
import { IndexPage, PostPage, type PostRow, type ListRow, type Neighbor } from "./views";

type Env = {
    DB: D1Database;
    IMAGES: R2Bucket;
    ASSETS: Fetcher;
};
type C = Context<{ Bindings: Env }>;

const app = new Hono<{ Bindings: Env }>();

// ── edge cache with stale-while-revalidate ───────────────────────────────
// Pages are kept for a day, but anything older than FRESH_SECONDS is served
// once more while a fresh copy is rebuilt in the background — so an edit
// shows up within a few minutes and no reader ever waits on D1.
// The cache is per data center, so a publish can take up to FRESH_SECONDS to show everywhere.
const FRESH_SECONDS = 300;

async function cached(c: C, build: () => Promise<Response>): Promise<Response> {
    const url = new URL(c.req.url);
    const key = new Request(url.origin + url.pathname, { method: "GET" });
    const cache = caches.default;

    const store = async (res: Response) => {
        if (res.status !== 200) return;
        const headers = new Headers(res.headers);
        headers.set("cache-control", "public, max-age=86400");
        headers.set("x-built-at", String(Date.now()));
        await cache.put(key, new Response(res.body, { status: 200, headers }));
    };
    const toClient = (res: Response, state: string) => {
        const headers = new Headers(res.headers);
        headers.set("cache-control", "public, max-age=0, must-revalidate");
        headers.set("x-notes-cache", state);
        headers.delete("x-built-at");
        return new Response(res.body, { status: res.status, headers });
    };

    const hit = await cache.match(key);
    if (hit) {
        const age = (Date.now() - Number(hit.headers.get("x-built-at") ?? 0)) / 1000;
        if (age > FRESH_SECONDS) {
            c.executionCtx.waitUntil(build().then(store).catch(() => {}));
            return toClient(hit, "stale");
        }
        return toClient(hit, "hit");
    }
    const res = await build();
    c.executionCtx.waitUntil(store(res.clone()).catch(() => {}));
    return toClient(res, "miss");
}

// ── routes ───────────────────────────────────────────────────────────────
app.get("/notes/", (c) => c.redirect("/notes", 301));

app.get("/notes", (c) =>
    cached(c, async () => {
        const { results } = await c.env.DB.prepare(
            `SELECT slug, title, summary, tags, reading_min, published_at
               FROM posts WHERE status = 'published'
              ORDER BY published_at DESC`,
        ).all<ListRow>();
        return c.html(<IndexPage posts={results} origin={new URL(c.req.url).origin} />);
    }),
);

app.get("/notes/:slug", async (c) => {
    const slug = c.req.param("slug");
    if (!/^[a-z0-9-]{1,80}$/.test(slug)) return notFound(c);
    return cached(c, async () => {
        const post = await c.env.DB.prepare(
            `SELECT slug, title, summary, tags, body_html, toc, reading_min, published_at, updated_at
               FROM posts WHERE slug = ? AND status = 'published'`,
        )
            .bind(slug)
            .first<PostRow>();
        if (!post) return notFound(c);
        const origin = new URL(c.req.url).origin;
        // The editor stores the share card on publish; ?v= changes with each upload so X/Slack refetch it.
        const og = await c.env.IMAGES.head(`og/${post.slug}.png`);
        const image = og ? `${origin}/og/${post.slug}.png?v=${og.uploaded.getTime().toString(36)}` : null;
        const [older, newer] = await c.env.DB.batch<Neighbor>([
            c.env.DB.prepare(
                `SELECT slug, title FROM posts WHERE status = 'published' AND published_at < ?
                  ORDER BY published_at DESC LIMIT 1`,
            ).bind(post.published_at),
            c.env.DB.prepare(
                `SELECT slug, title FROM posts WHERE status = 'published' AND published_at > ?
                  ORDER BY published_at ASC LIMIT 1`,
            ).bind(post.published_at),
        ]);
        return c.html(
            <PostPage
                post={post}
                older={older.results[0] ?? null}
                newer={newer.results[0] ?? null}
                origin={origin}
                image={image}
            />,
        );
    });
});

// Uploaded images (written by the admin Worker into the same bucket).
app.get("/img/*", async (c) => {
    const key = c.req.path.slice(1);
    if (!/^img\/[\w\-/.]+$/.test(key) || key.includes("..")) return notFound(c);
    const obj = await c.env.IMAGES.get(key);
    if (!obj) return notFound(c);
    const headers = new Headers();
    obj.writeHttpMetadata(headers);
    headers.set("etag", obj.httpEtag);
    headers.set("cache-control", "public, max-age=31536000, immutable");
    headers.set("x-content-type-options", "nosniff");
    return new Response(obj.body, { headers });
});

// Share cards (og:image), one per published post.
app.get("/og/:file{[a-z0-9-]{1,80}\\.png}", async (c) => {
    const obj = await c.env.IMAGES.get(`og/${c.req.param("file")}`);
    if (!obj) return notFound(c);
    const headers = new Headers();
    obj.writeHttpMetadata(headers);
    headers.set("etag", obj.httpEtag);
    // Overwritten in place on republish; the page links it with ?v=, so a day is safe.
    headers.set("cache-control", "public, max-age=86400");
    headers.set("x-content-type-options", "nosniff");
    return new Response(obj.body, { headers });
});

app.notFound((c) => notFound(c));

async function notFound(c: C): Promise<Response> {
    const page = await c.env.ASSETS.fetch(new URL("/404.html", c.req.url));
    return new Response(page.ok ? page.body : "Not Found", {
        status: 404,
        headers: { "content-type": "text/html; charset=utf-8" },
    });
}

export default app;
