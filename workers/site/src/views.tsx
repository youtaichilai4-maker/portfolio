import type { Child } from "hono/jsx";
import { raw } from "hono/html";

// Must match the katex version the admin editor renders with (workers/admin/package.json).
export const KATEX_VERSION = "0.16.22";

export type ListRow = {
    slug: string;
    title: string;
    summary: string;
    tags: string;
    reading_min: number;
    published_at: string;
};
export type PostRow = ListRow & { body_html: string; toc: string; updated_at: string | null };
export type Neighbor = { slug: string; title: string };
type TocItem = { id: string; text: string };

const parse = <T,>(s: string, fallback: T): T => {
    try {
        return JSON.parse(s) as T;
    } catch {
        return fallback;
    }
};
// Dates are stored in UTC; the author lives in JST.
const jst = (iso: string | null) => {
    if (!iso) return "";
    const d = new Date(new Date(iso).getTime() + 9 * 3600 * 1000);
    return d.toISOString().slice(0, 10);
};
const dotted = (iso: string | null) => jst(iso).replaceAll("-", ".");

const NAV = [
    { label: "intro.md", href: "/#intro", hideSm: true },
    { label: "about.md", href: "/#about", hideSm: false },
    { label: "skills.md", href: "/#skills", hideSm: false },
    { label: "experiences.md", href: "/#experiences", hideSm: false },
];

function Layout(props: {
    title: string;
    description: string;
    route: "index" | "note";
    url: string;
    ogTitle?: string;
    /** Absolute URL of the share card, when one exists. */
    image?: string | null;
    math?: boolean;
    children: Child;
}) {
    return (
        <>
        {raw("<!doctype html>")}
        <html lang="ja">
            <head>
                <meta charset="utf-8" />
                <meta name="viewport" content="width=device-width, initial-scale=1" />
                <title>{props.title}</title>
                <meta name="description" content={props.description} />
                <link rel="canonical" href={props.url} />
                <meta property="og:site_name" content="notes/ — Yuta Akase" />
                <meta property="og:locale" content="ja_JP" />
                <meta property="og:url" content={props.url} />
                <meta property="og:title" content={props.ogTitle ?? props.title} />
                <meta property="og:description" content={props.description} />
                <meta property="og:type" content={props.route === "note" ? "article" : "website"} />
                {props.image ? (
                    <>
                        <meta property="og:image" content={props.image} />
                        <meta property="og:image:type" content="image/png" />
                        <meta property="og:image:width" content="1200" />
                        <meta property="og:image:height" content="630" />
                        <meta property="og:image:alt" content={props.ogTitle ?? props.title} />
                        <meta name="twitter:card" content="summary_large_image" />
                    </>
                ) : (
                    <meta name="twitter:card" content="summary" />
                )}
                <meta name="theme-color" content="#0B0D10" />
                <link rel="preconnect" href="https://fonts.googleapis.com" />
                <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin="" />
                <link
                    rel="stylesheet"
                    href="https://fonts.googleapis.com/css2?family=Inter+Tight:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500&family=Noto+Sans+JP:wght@400;500;700&display=swap"
                />
                {props.math && (
                    <link
                        rel="stylesheet"
                        href={`https://cdn.jsdelivr.net/npm/katex@${KATEX_VERSION}/dist/katex.min.css`}
                        crossorigin="anonymous"
                    />
                )}
                <link rel="stylesheet" href="/notes-assets/notes.css" />
                <script src="/notes-assets/notes.js" defer></script>
            </head>
            <body data-route={props.route}>
                <canvas id="field" aria-hidden="true"></canvas>
                <div class="grain" aria-hidden="true"></div>
                <nav class="nav" aria-label="サイト">
                    <div class="nav-in">
                        <a class="nav-brand" href="/">
                            yuta_akase
                        </a>
                        <div class="nav-links">
                            {NAV.map((n) => (
                                <a class={n.hideSm ? "hide-sm" : ""} href={n.href}>
                                    {n.label}
                                </a>
                            ))}
                            <a href="/notes" aria-current="page">
                                notes/
                            </a>
                        </div>
                    </div>
                </nav>
                <div id="progress" aria-hidden="true"></div>
                <div id="compile" aria-hidden="true">
                    compiling <b>0%</b>
                </div>
                <main>{props.children}</main>
            </body>
        </html>
        </>
    );
}

export function IndexPage({ posts, origin }: { posts: ListRow[]; origin: string }) {
    return (
        <Layout
            title="notes/ — Yuta Akase"
            description="研究と実装のノート、ときどき日々の考えごと。"
            route="index"
            url={`${origin}/notes`}
        >
            <section class="idx">
                <p class="crumb mono">
                    <a href="/">~</a> / yuta_akase / notes
                </p>
                <h1 class="idx-title">
                    notes<span class="slash">/</span>
                    <span class="caret" aria-hidden="true"></span>
                </h1>
                <p class="idx-sub">
                    研究と実装のノート、ときどき日々の考えごと。
                    <br />
                    作ったものの裏側と、作っている人の頭の中。
                </p>
                {posts.length === 0 ? (
                    <p class="empty mono">$ ls notes/ — まだ何もありません</p>
                ) : (
                    <div class="idx-body">
                        <div>
                            <p class="year">{posts.length} files</p>
                            <ol class="rows">
                                {posts.map((p) => {
                                    const tags = parse<string[]>(p.tags, []);
                                    return (
                                        <li>
                                            <a
                                                class="row"
                                                href={`/notes/${p.slug}`}
                                                data-slug={p.slug}
                                                data-title={p.title}
                                                data-summary={p.summary}
                                                data-date={dotted(p.published_at)}
                                                data-min={String(p.reading_min)}
                                                data-tags={tags.map((t) => "#" + t).join("  ")}
                                            >
                                                <span class="r-date">{dotted(p.published_at)}</span>
                                                <span class="r-main">
                                                    <span class="r-title">{p.title}</span>
                                                    <span class="r-tags">
                                                        {tags.map((t) => "#" + t).join("  ")}
                                                    </span>
                                                </span>
                                                <span class="r-min">{p.reading_min} min</span>
                                            </a>
                                        </li>
                                    );
                                })}
                            </ol>
                        </div>
                        <aside class="peek" id="peek" aria-label="プレビュー">
                            <div class="peek-tab">
                                <i></i>
                                <span id="peek-file">preview</span>
                            </div>
                            <div class="peek-body" id="peek-body"></div>
                        </aside>
                    </div>
                )}
            </section>
        </Layout>
    );
}

export function PostPage({
    post, older, newer, origin, image,
}: {
    post: PostRow;
    older: Neighbor | null;
    newer: Neighbor | null;
    origin: string;
    image: string | null;
}) {
    const tags = parse<string[]>(post.tags, []);
    const toc = parse<TocItem[]>(post.toc, []);
    const date = jst(post.published_at);
    const updated = post.updated_at && jst(post.updated_at) !== date ? jst(post.updated_at) : null;
    return (
        <Layout
            title={`${post.title} — notes/`}
            ogTitle={post.title}
            description={post.summary}
            route="note"
            url={`${origin}/notes/${post.slug}`}
            image={image}
            math={post.body_html.includes('class="katex')}
        >
            <div class="note">
                <aside class="toc" aria-label="目次">
                    {toc.length > 0 && (
                        <>
                            <p>contents</p>
                            <ol>
                                {toc.map((t, i) => (
                                    <li>
                                        <a href={`#${t.id}`} data-id={t.id}>
                                            <span>{String(i + 1).padStart(2, "0")}</span>
                                            {t.text}
                                        </a>
                                    </li>
                                ))}
                            </ol>
                        </>
                    )}
                </aside>
                <article class="art">
                    <p class="crumb mono">
                        <a href="/notes">~/notes</a> / {post.slug}.md
                    </p>
                    <pre class="fm">
                        <span class="d">---</span>
                        {"\n"}
                        <span class="k">date</span>: {date}
                        {updated && (
                            <>
                                {"\n"}
                                <span class="k">updated</span>: {updated}
                            </>
                        )}
                        {"\n"}
                        <span class="k">tags</span>: [{tags.join(", ")}]{"\n"}
                        <span class="k">read</span>: {post.reading_min} min{"\n"}
                        <span class="d">---</span>
                    </pre>
                    <h1 class="post-title" data-slug={post.slug}>
                        {post.title}
                    </h1>
                    {post.summary && <p class="lead">{post.summary}</p>}
                    <div class="body">{raw(post.body_html)}</div>
                    <footer class="eof">
                        <p class="mono lbl">── EOF</p>
                        {tags.length > 0 && (
                            <div class="tags">
                                {tags.map((t) => (
                                    <span class="tag">#{t}</span>
                                ))}
                            </div>
                        )}
                        <nav class="pn" aria-label="前後の記事">
                            {older ? (
                                <a href={`/notes/${older.slug}`}>
                                    <span class="mono">← older</span>
                                    <strong>{older.title}</strong>
                                </a>
                            ) : (
                                <span></span>
                            )}
                            {newer && (
                                <a class="next" href={`/notes/${newer.slug}`}>
                                    <span class="mono">newer →</span>
                                    <strong>{newer.title}</strong>
                                </a>
                            )}
                        </nav>
                        <a class="cd" href="/notes">
                            $ cd ~/notes
                        </a>
                    </footer>
                </article>
            </div>
        </Layout>
    );
}
