// Markdown → HTML for notes. Runs in the author's browser: the live preview and the
// HTML stored in D1 come from this exact code, so the public page matches the preview.
import { Marked, type Token, type TokensList } from "marked";
import katex from "katex";
import { createHighlighterCore, type HighlighterCore } from "shiki/core";
import { createJavaScriptRegexEngine } from "shiki/engine/javascript";

export type Meta = { title: string; slug: string; summary: string; tags: string[] };
export type TocItem = { id: string; text: string };
export type Block = { start: number; end: number; html: string };
export type Rendered = {
    meta: Meta;
    /** 0-based line where the markdown body starts (after front matter). */
    bodyLine: number;
    blocks: Block[];
    html: string;
    toc: TocItem[];
    readingMin: number;
    figures: number;
    equations: number;
};

export const esc = (s: string) =>
    s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

// ── front matter (a tiny "key: value" subset of YAML) ──
export function parseFrontMatter(md: string): { meta: Meta; bodyLine: number } {
    const lines = md.split("\n");
    const raw: Record<string, string> = {};
    let bodyLine = 0;
    if (lines[0]?.trim() === "---") {
        const end = lines.findIndex((l, i) => i > 0 && l.trim() === "---");
        if (end > 0) {
            for (const l of lines.slice(1, end)) {
                const m = l.match(/^([\w-]+):\s*(.*)$/);
                if (m) raw[m[1]] = m[2].trim();
            }
            bodyLine = end + 1;
        }
    }
    const unquote = (s = "") => s.replace(/^["'](.*)["']$/, "$1");
    const tags = (raw.tags ?? "")
        .replace(/^\[|\]$/g, "")
        .split(",")
        .map((t) => unquote(t.trim()))
        .filter(Boolean);
    return {
        meta: { title: unquote(raw.title), slug: unquote(raw.slug), summary: unquote(raw.summary), tags },
        bodyLine,
    };
}

// ── code highlighting (Shiki, JS regex engine — no WASM) ──
const THEME = {
    name: "notes",
    type: "dark" as const,
    colors: { "editor.background": "#00000000", "editor.foreground": "#E7EAEE" },
    tokenColors: [
        { scope: ["comment", "punctuation.definition.comment"], settings: { foreground: "#7E8792", fontStyle: "italic" } },
        { scope: ["keyword", "storage", "storage.type", "keyword.operator.new", "keyword.control"], settings: { foreground: "#C792EA" } },
        { scope: ["entity.name.function", "support.function", "meta.function-call"], settings: { foreground: "#7FE3FF" } },
        { scope: ["string", "string.quoted"], settings: { foreground: "#C3E88D" } },
        { scope: ["constant.numeric", "constant.language", "constant.character"], settings: { foreground: "#F5A524" } },
        { scope: ["entity.name.type", "support.type", "entity.name.class", "support.class"], settings: { foreground: "#FFCB6B" } },
        { scope: ["variable.parameter"], settings: { foreground: "#F0C0A0" } },
        { scope: ["entity.name.tag"], settings: { foreground: "#C792EA" } },
        { scope: ["entity.other.attribute-name"], settings: { foreground: "#7FE3FF" } },
        { scope: ["keyword.operator", "punctuation"], settings: { foreground: "#A9B1BB" } },
    ],
};
const LANG_ALIAS: Record<string, string> = {
    py: "python", ts: "typescript", js: "javascript", sh: "shellscript", bash: "shellscript", shell: "shellscript",
    zsh: "shellscript", yml: "yaml", "c++": "cpp", rs: "rust", golang: "go",
};
let highlighter: HighlighterCore | null = null;
export async function loadHighlighter(): Promise<void> {
    highlighter = await createHighlighterCore({
        themes: [THEME],
        langs: [
            import("@shikijs/langs/python"), import("@shikijs/langs/typescript"), import("@shikijs/langs/javascript"),
            import("@shikijs/langs/tsx"), import("@shikijs/langs/go"), import("@shikijs/langs/rust"),
            import("@shikijs/langs/shellscript"), import("@shikijs/langs/json"), import("@shikijs/langs/html"),
            import("@shikijs/langs/css"), import("@shikijs/langs/sql"), import("@shikijs/langs/yaml"),
            import("@shikijs/langs/cpp"),
        ],
        engine: createJavaScriptRegexEngine(),
    });
}
function highlight(code: string, lang: string): string {
    const l = LANG_ALIAS[lang] ?? lang;
    if (highlighter && highlighter.getLoadedLanguages().includes(l)) {
        return highlighter.codeToHtml(code, { lang: l, theme: "notes" });
    }
    const lines = code.split("\n").map((x) => `<span class="line">${esc(x)}</span>`).join("\n");
    return `<pre class="shiki"><code>${lines}</code></pre>`;
}

// ── sandboxed HTML figures ──
// Theme tokens are injected so figures can use var(--cyan) etc. The figure only
// reports its height to the parent; sandbox="allow-scripts" without
// allow-same-origin gives it an opaque origin (no cookies, storage or DOM access).
const FIG_HEAD =
    '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
    '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=JetBrains+Mono&display=swap">' +
    "<style>:root{--ink:#0B0D10;--panel:#12161B;--line:#1E242C;--line-2:#2A313B;--fg:#E7EAEE;--fg-2:#A9B1BB;--fg-3:#7E8792;" +
    '--cyan:#7FE3FF;--amber:#F5A524;--mono:"JetBrains Mono",ui-monospace,monospace;--sans:"Inter Tight","Hiragino Sans",system-ui,sans-serif;color-scheme:dark}' +
    "html,body{margin:0;background:transparent;color:var(--fg);font-family:var(--sans)}body{display:flow-root}</style></head><body>";
const FIG_TAIL = (n: number) =>
    `<script>(()=>{const s=()=>parent.postMessage({__fig:"${n}",h:Math.ceil(document.body.getBoundingClientRect().height)},"*");` +
    `new ResizeObserver(s).observe(document.body);addEventListener("load",s);s()})()</scr` + `ipt></body></html>`;

// ── marked with notes extensions ──
let st = { eq: 0, fig: 0, sn: 0, h2: 0, toc: [] as TocItem[] };

const marked = new Marked({
    gfm: true,
    extensions: [
        {
            name: "blockMath",
            level: "block",
            start: (s: string) => (s.match(/^\$\$/m)?.index),
            tokenizer(s: string) {
                const m = /^\$\$[ \t]*\n?([\s\S]+?)\n?[ \t]*\$\$[ \t]*(?:\n|$)/.exec(s);
                if (m) return { type: "blockMath", raw: m[0], text: m[1].trim() };
            },
            renderer(t: any) {
                st.eq++;
                const html = katex.renderToString(t.text, { displayMode: true, throwOnError: false, output: "html" });
                return `<div class="eq">${html}<span class="eq-no">(${st.eq})</span></div>`;
            },
        },
        {
            name: "inlineMath",
            level: "inline",
            start: (s: string) => {
                const i = s.indexOf("$");
                return i < 0 ? undefined : i;
            },
            tokenizer(s: string) {
                const m = /^\$(?!\s)([^$\n]+?)(?<!\s)\$/.exec(s);
                if (m) return { type: "inlineMath", raw: m[0], text: m[1] };
            },
            renderer: (t: any) => katex.renderToString(t.text, { throwOnError: false, output: "html" }),
        },
        {
            // ^[inline footnote] → sidenote in the margin
            name: "sidenote",
            level: "inline",
            start: (s: string) => {
                const i = s.indexOf("^[");
                return i < 0 ? undefined : i;
            },
            tokenizer(this: any, s: string) {
                const m = /^\^\[((?:[^\[\]]|\[[^\]]*\])+)\]/.exec(s);
                if (m) return { type: "sidenote", raw: m[0], tokens: this.lexer.inlineTokens(m[1]) };
            },
            renderer(this: any, t: any) {
                const n = ++st.sn;
                return `<sup class="sn-ref">${n}</sup><span class="sn"><b>${n}</b>${this.parser.parseInline(t.tokens)}</span>`;
            },
        },
        {
            // :::note … :::
            name: "directive",
            level: "block",
            start: (s: string) => s.match(/^:::/m)?.index,
            tokenizer(this: any, s: string) {
                const m = /^:::(\w+)[ \t]*\n([\s\S]*?)\n:::[ \t]*(?:\n|$)/.exec(s);
                if (m) return { type: "directive", raw: m[0], kind: m[1], tokens: this.lexer.blockTokens(m[2], []) };
            },
            renderer(this: any, t: any) {
                return `<div class="callout"><span class="mono">&gt; ${esc(t.kind)}</span>${this.parser.parse(t.tokens)}</div>`;
            },
        },
    ],
    renderer: {
        heading({ tokens, depth, text }) {
            const inner = this.parser.parseInline(tokens);
            if (depth === 2) {
                const id = `s${++st.h2}`;
                st.toc.push({ id, text: text.replace(/[*_`$]/g, "") });
                return `<h2 id="${id}"><span class="hm" aria-hidden="true">##</span>${inner}</h2>\n`;
            }
            return `<h${depth}>${inner}</h${depth}>\n`;
        },
        code({ text, lang }) {
            const info = (lang ?? "").trim();
            if (info.startsWith("html-figure")) {
                const n = ++st.fig;
                const cap = info.match(/caption="([^"]*)"/)?.[1] ?? "";
                const doc = FIG_HEAD + text + FIG_TAIL(n);
                return (
                    `<figure class="hfig"><div class="fig-bar"><span class="fig-no">fig.${n}</span><span class="pill">html</span><span class="sp"></span>` +
                    `<button type="button" data-fig-src aria-expanded="false">&lt;/&gt; source</button>` +
                    `<button type="button" data-fig-reload aria-label="図を再読み込み">↻</button></div>` +
                    `<iframe data-fig="${n}" title="${esc(cap || `fig.${n}`)}" sandbox="allow-scripts" referrerpolicy="no-referrer" loading="lazy" srcdoc="${esc(doc)}"></iframe>` +
                    `<pre class="fig-src">${esc(text)}</pre>${cap ? `<figcaption>${esc(cap)}</figcaption>` : ""}</figure>\n`
                );
            }
            const name = info.split(/\s/)[0] || "text";
            return `<div class="code"><div class="code-h"><span>${esc(name)}</span><button type="button" data-copy>copy</button></div>${highlight(text, name)}</div>\n`;
        },
        image({ href, text }) {
            if (href === "uploading") return `<span class="imgf uploading">uploading to R2…</span>`;
            return `<span class="imgf"><img src="${esc(href)}" alt="${esc(text)}" loading="lazy" decoding="async">${text ? `<span class="cap">${esc(text)}</span>` : ""}</span>`;
        },
    },
});

const countNewlines = (s: string) => (s.match(/\n/g) ?? []).length;

export function render(md: string): Rendered {
    const { meta, bodyLine } = parseFrontMatter(md);
    const body = md.split("\n").slice(bodyLine).join("\n");
    st = { eq: 0, fig: 0, sn: 0, h2: 0, toc: [] };

    const tokens = marked.lexer(body) as TokensList;
    const blocks: Block[] = [];
    let line = bodyLine;
    for (const tok of tokens as Token[]) {
        const n = countNewlines(tok.raw);
        const trail = tok.raw.match(/\n*$/)![0].length;
        const start = line;
        line += n;
        if (tok.type === "space") continue;
        const one = Object.assign([tok], { links: tokens.links }) as unknown as TokensList;
        blocks.push({ start, end: Math.max(start, start + n - trail), html: marked.parser(one) });
    }

    const plain = body
        .replace(/```[\s\S]*?```/g, "")
        .replace(/\$\$[\s\S]*?\$\$/g, "")
        .replace(/[#>*_`\-\[\]()!|]/g, "")
        .replace(/\s/g, "");
    return {
        meta,
        bodyLine,
        blocks,
        html: blocks.map((b) => b.html).join(""),
        toc: st.toc,
        readingMin: Math.max(1, Math.round(plain.length / 500)),
        figures: st.fig,
        equations: st.eq,
    };
}
