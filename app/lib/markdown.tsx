"use client";

import { ReactNode } from "react";

// A tiny markdown subset for the page's own copy (data.ts): headings, paragraphs,
// lists, images and <details>, plus **bold** and `code` inline.

export type MdBlock =
    | { kind: "h1"; text: string; line: number; end: number }
    | { kind: "h2"; text: string; line: number; end: number }
    | { kind: "h3"; text: string; line: number; end: number }
    | { kind: "p"; text: string; line: number; end: number }
    | { kind: "ul"; items: string[]; line: number; end: number }
    | { kind: "img"; alt: string; src: string; line: number; end: number }
    | {
          kind: "details";
          summary: string;
          blocks: MdBlock[];
          line: number;
          end: number;
      };

export type MdDoc = { lines: string[]; bodyStart: number; blocks: MdBlock[] };

const IMG_RE = /^!\[([^\]]*)\]\(([^)]+)\)$/;
const SUMMARY_RE = /^<summary>(.*)<\/summary>$/;

function parseRange(lines: string[], from: number, to: number): MdBlock[] {
    const blocks: MdBlock[] = [];
    let i = from;
    while (i < to) {
        const ln = lines[i].trim();
        const line = i + 1;
        if (ln === "" || ln.startsWith("<!--")) {
            i++;
            continue;
        }
        const heading = ln.match(/^(#{1,3})\s+(.+)$/);
        if (heading) {
            const kind = (["h1", "h2", "h3"] as const)[heading[1].length - 1];
            blocks.push({ kind, text: heading[2], line, end: line });
            i++;
            continue;
        }
        const img = ln.match(IMG_RE);
        if (img) {
            blocks.push({ kind: "img", alt: img[1], src: img[2], line, end: line });
            i++;
            continue;
        }
        if (ln === "<details>") {
            let j = i + 1;
            let summary = "";
            while (j < to && lines[j].trim() !== "</details>") j++;
            let innerFrom = i + 1;
            const sm = lines[innerFrom]?.trim().match(SUMMARY_RE);
            if (sm) {
                summary = sm[1];
                innerFrom++;
            }
            blocks.push({
                kind: "details",
                summary,
                blocks: parseRange(lines, innerFrom, j),
                line,
                end: Math.min(j + 1, to),
            });
            i = j + 1;
            continue;
        }
        if (ln.startsWith("- ")) {
            const items: string[] = [];
            while (i < to && lines[i].trim().startsWith("- ")) {
                items.push(lines[i].trim().slice(2));
                i++;
            }
            blocks.push({ kind: "ul", items, line, end: i });
            continue;
        }
        // Paragraph: consecutive plain lines, joined with a line break.
        const buf: string[] = [];
        while (i < to) {
            const t = lines[i].trim();
            if (
                t === "" ||
                /^#{1,3}\s/.test(t) ||
                t.startsWith("- ") ||
                t.startsWith("<") ||
                IMG_RE.test(t)
            )
                break;
            buf.push(t);
            i++;
        }
        blocks.push({ kind: "p", text: buf.join("\n"), line, end: i });
    }
    return blocks;
}

export function parseDoc(source: string): MdDoc {
    const lines = source.split("\n");
    let bodyStart = 0;
    if (lines[0]?.trim() === "---") {
        const close = lines.findIndex((l, idx) => idx > 0 && l.trim() === "---");
        if (close > 0) bodyStart = close + 1;
    }
    return { lines, bodyStart, blocks: parseRange(lines, bodyStart, lines.length) };
}

// ---------------------------------------------------------------------------
// Inline: **bold** and `code`
// ---------------------------------------------------------------------------

const INLINE_RE = /(\*\*[^*]+\*\*|`[^`]+`)/g;

export function renderInline(text: string): ReactNode[] {
    return text
        .split(INLINE_RE)
        .filter((p) => p.length > 0)
        .map((p, i) => {
            if (p.startsWith("**") && p.endsWith("**")) {
                return (
                    <strong key={i} className="font-semibold text-thz-amber">
                        {p.slice(2, -2)}
                    </strong>
                );
            }
            if (p.startsWith("`") && p.endsWith("`")) {
                return (
                    <code
                        key={i}
                        className="px-1.5 py-0.5 rounded bg-[#14171C] border border-slate-line font-mono text-[0.85em] text-thz-cyan"
                    >
                        {p.slice(1, -1)}
                    </code>
                );
            }
            return <span key={i}>{p}</span>;
        });
}
