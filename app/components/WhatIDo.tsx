"use client";

import { ABOUT_MD } from "../data";
import { parseDoc, renderInline } from "../lib/markdown";
import SourceView from "./SourceView";
import { Container, Reveal, SectionHeader } from "./ui";

// about.md, read as one claim plus three pillars. The markdown stays the single
// source: the pillars are its "###" groups, and the raw file is one click away.
const doc = parseDoc(ABOUT_MD);
const lead = doc.blocks.find((b) => b.kind === "p");
const pillars = doc.blocks.flatMap((b, i) => {
    const next = doc.blocks[i + 1];
    return b.kind === "h3" && next?.kind === "p" ? [{ head: b.text, body: next.text }] : [];
});
const GLYPH: Record<string, string> = { Research: "∂", Engineering: "λ", Approach: "∮" };
// Where each pillar is proven on this page.
const PROOF: Record<string, { href: string; label: string }> = {
    Research: { href: "#work-2", label: "02 THz-LTEM" },
    Engineering: { href: "#work-1", label: "01 KK-Generation" },
};

export default function WhatIDo() {
    return (
        <section id="about" className="relative py-24 md:py-32 scroll-mt-16 border-t border-slate-line/60">
            <Container>
                <SectionHeader
                    index="02"
                    file="about.md"
                    title={
                        <>
                            原理から実装まで、
                            <br />
                            <span className="text-thz-cyan">一気通貫</span>で。
                        </>
                    }
                    lead={lead?.kind === "p" ? renderInline(lead.text) : null}
                />

                <div className="grid gap-px overflow-hidden rounded-2xl border border-slate-line/80 bg-slate-line/80 md:grid-cols-3">
                    {pillars.map((p, i) => (
                        <Reveal
                            key={p.head}
                            delay={i * 0.1}
                            className="group relative bg-slate-ink p-7 md:p-9 transition-colors duration-500 hover:bg-[#0E1217]"
                        >
                            <span
                                aria-hidden
                                className="pointer-events-none absolute right-6 top-4 font-display text-7xl text-white/[0.07] transition-colors duration-500 group-hover:text-thz-cyan/20"
                            >
                                {GLYPH[p.head] ?? "·"}
                            </span>
                            <span className="font-mono text-[11px] tracking-[0.2em] text-thz-amber">0{i + 1}</span>
                            <h3 className="mt-3 font-display text-2xl md:text-[1.75rem] text-zinc-50">{p.head}</h3>
                            <p className="mt-4 text-[15px] leading-[1.95] text-zinc-300 [word-break:auto-phrase]">
                                {renderInline(p.body)}
                            </p>
                            {PROOF[p.head] && (
                                <a
                                    href={PROOF[p.head].href}
                                    className="mt-5 inline-flex items-center gap-1.5 font-mono text-xs text-zinc-500 transition-colors hover:text-thz-cyan"
                                >
                                    → {PROOF[p.head].label}
                                </a>
                            )}
                            <span
                                aria-hidden
                                className="absolute inset-x-0 bottom-0 h-px origin-left scale-x-0 bg-gradient-to-r from-thz-cyan to-thz-amber transition-transform duration-700 group-hover:scale-x-100"
                            />
                        </Reveal>
                    ))}
                </div>

                <Reveal className="mt-6">
                    <SourceView filename="about.md" source={ABOUT_MD} />
                </Reveal>
            </Container>
        </section>
    );
}
