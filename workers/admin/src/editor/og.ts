// Share card (og:image) drawn in the browser at publish time and stored on R2.
// The browser already has the Japanese webfonts, so the Worker needs no font or wasm renderer.
export const OG_W = 1200;
export const OG_H = 630;

const C = {
    ink: "#0b0d10", line: "#1e242c", fg: "#e7eaee", fg2: "#a9b1bb", fg3: "#7e8792",
    cyan: "#7fe3ff", amber: "#f5a524",
};
const SANS = '"Inter Tight", "Noto Sans JP", system-ui, sans-serif';
const MONO = '"JetBrains Mono", ui-monospace, monospace';

export type OgInput = { title: string; slug: string; tags: string[]; date: string; readingMin: number };

// Small deterministic PRNG so a post's card looks the same on every re-render.
function rng(seed: string) {
    let h = 2166136261;
    for (const ch of seed) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
    return () => ((h = Math.imul(h ^ (h >>> 15), 2246822507) ^ Math.imul(h ^ (h >>> 13), 3266489909)) >>> 0) / 2 ** 32;
}

// Line breaking: latin words stay whole, CJK breaks per character, closing punctuation never starts a line.
const NO_START = /^[、。，．・：；？！ー）」』】〕》〉…‥ぁぃぅぇぉっゃゅょゎァィゥェォッャュョヮヵヶ!?,.:;)\]}%]/;
function units(s: string): string[] {
    const out: string[] = [];
    for (const m of s.matchAll(/[A-Za-z0-9_@#$%&+\-.'/]+\s*|\s+|./gsu)) {
        const u = m[0];
        if (out.length && NO_START.test(u)) out[out.length - 1] += u;
        else out.push(u);
    }
    return out;
}
function wrap(g: CanvasRenderingContext2D, text: string, width: number, maxLines: number): string[] {
    const lines: string[] = [];
    let line = "";
    for (const u of units(text)) {
        if (g.measureText(line + u).width <= width || !line) line += u;
        else {
            lines.push(line.trimEnd());
            line = u.trimStart();
        }
    }
    if (line) lines.push(line.trimEnd());
    if (lines.length <= maxLines) return lines;
    const kept = lines.slice(0, maxLines);
    let last = kept[maxLines - 1];
    while (last && g.measureText(last + "…").width > width) last = [...last].slice(0, -1).join("");
    kept[maxLines - 1] = last + "…";
    return kept;
}

export async function drawOg(o: OgInput): Promise<Blob> {
    const title = o.title || "untitled";
    await Promise.all([
        document.fonts.load(`700 64px ${SANS}`, title),
        document.fonts.load(`400 24px ${MONO}`, "abc"),
        document.fonts.load(`500 24px ${MONO}`, "abc"),
    ]).catch(() => {});

    const cv = document.createElement("canvas");
    cv.width = OG_W;
    cv.height = OG_H;
    const g = cv.getContext("2d")!;
    const rand = rng(o.slug);

    // ground: ink with a faint cyan bloom behind the title
    g.fillStyle = C.ink;
    g.fillRect(0, 0, OG_W, OG_H);
    const bloom = g.createRadialGradient(OG_W * 0.78, OG_H * 0.2, 0, OG_W * 0.78, OG_H * 0.2, 700);
    bloom.addColorStop(0, "rgba(127,227,255,0.10)");
    bloom.addColorStop(1, "rgba(127,227,255,0)");
    g.fillStyle = bloom;
    g.fillRect(0, 0, OG_W, OG_H);

    // the drift field from the reader, frozen
    for (let i = 0; i < 140; i++) {
        const s = 0.2 + rand() * 0.8;
        const amber = rand() < 0.25;
        g.fillStyle = amber ? `rgba(245,165,36,${0.25 + s * 0.4})` : `rgba(127,227,255,${0.18 + s * 0.4})`;
        const sz = 2.2 * s + 0.8;
        g.fillRect(rand() * OG_W, rand() * OG_H, sz, sz);
    }

    // frame
    g.strokeStyle = C.line;
    g.lineWidth = 2;
    g.strokeRect(40, 40, OG_W - 80, OG_H - 80);

    const X = 88;
    g.textBaseline = "alphabetic";

    // header: path
    g.font = `500 26px ${MONO}`;
    g.fillStyle = C.amber;
    g.fillText("yuta_akase", X, 118);
    let x = X + g.measureText("yuta_akase").width;
    g.fillStyle = C.fg3;
    g.fillText(" / notes /", x, 118);
    g.font = `400 24px ${MONO}`;
    g.textAlign = "right";
    g.fillText(o.date, OG_W - X, 118);
    g.textAlign = "left";

    // title
    const W = OG_W - X * 2;
    let size = 66;
    let lines: string[] = [];
    for (; size >= 48; size -= 6) {
        g.font = `700 ${size}px ${SANS}`;
        lines = wrap(g, title, W, 3);
        if (lines.length <= 2 || size === 48) break;
    }
    const lh = Math.round(size * 1.34);
    const block = lh * lines.length;
    let y = 150 + (300 - block) / 2 + size;
    g.fillStyle = C.fg;
    for (const l of lines) {
        g.fillText(l, X, y);
        y += lh;
    }

    // tags
    if (o.tags.length) {
        g.font = `400 24px ${MONO}`;
        g.fillStyle = C.cyan;
        x = X;
        for (const t of o.tags.slice(0, 5)) {
            const s = `#${t}`;
            const w = g.measureText(s).width;
            if (x + w > OG_W - X) break;
            g.fillText(s, x, 492);
            x += w + 22;
        }
    }

    // footer: file name and reading time (X/Slack print the domain under the card themselves)
    g.font = `400 22px ${MONO}`;
    g.fillStyle = C.fg3;
    const read = `${o.readingMin} min read`;
    g.textAlign = "right";
    g.fillText(read, OG_W - X, 552);
    g.textAlign = "left";
    let file = `${o.slug}.md`;
    const room = W - g.measureText(read).width - 40;
    while (g.measureText(file).width > room) file = file.slice(0, -4) + "…";
    g.fillText(file, X, 552);

    // reading-progress bar, finished
    const bar = g.createLinearGradient(40, 0, OG_W - 40, 0);
    bar.addColorStop(0, C.cyan);
    bar.addColorStop(1, C.amber);
    g.fillStyle = bar;
    g.fillRect(40, OG_H - 46, OG_W - 80, 6);

    return new Promise((res, rej) => cv.toBlob((b) => (b ? res(b) : rej(new Error("canvas"))), "image/png"));
}
