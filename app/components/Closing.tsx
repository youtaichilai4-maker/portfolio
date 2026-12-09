"use client";

import { ArrowUp, ArrowUpRight } from "lucide-react";
import { Container, Reveal } from "./ui";

// The page ends on the next thing to read, not on a footer.
export default function Closing() {
    return (
        <section className="relative overflow-hidden border-t border-slate-line/60 py-24 md:py-32">
            <div
                aria-hidden
                className="pointer-events-none absolute left-1/2 top-1/2 h-[520px] w-[900px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(closest-side,rgba(127,227,255,0.10),transparent)]"
            />
            <Container className="relative">
                <Reveal>
                    <a
                        href="/notes"
                        className="group block rounded-3xl border border-slate-line bg-[#0D1014]/80 p-8 md:p-14 transition-colors duration-500 hover:border-thz-cyan/40"
                    >
                        <span className="font-mono text-[11px] tracking-[0.25em] text-thz-amber">§ 05 · notes/</span>
                        <span className="mt-6 flex items-end justify-between gap-6">
                            <span className="font-display text-[clamp(2.5rem,7vw,5.5rem)] leading-none tracking-[-0.03em] text-zinc-50">
                                notes<span className="text-thz-cyan">/</span>
                            </span>
                            <span className="grid h-14 w-14 md:h-20 md:w-20 shrink-0 place-items-center rounded-full border border-slate-line transition-all duration-500 group-hover:border-thz-cyan group-hover:bg-thz-cyan">
                                <ArrowUpRight className="h-6 w-6 md:h-8 md:w-8 text-zinc-300 transition-all duration-500 group-hover:rotate-45 group-hover:text-slate-ink" />
                            </span>
                        </span>
                        <span className="mt-6 block max-w-xl text-base md:text-lg leading-[1.9] text-zinc-400">
                            研究と実装のノート、ときどき日々の考えごと。細かい実装の検討は、ここに書き残しています。
                        </span>
                    </a>
                </Reveal>

                <footer className="mt-20 flex flex-wrap items-center justify-between gap-4 font-mono text-xs text-zinc-600">
                    <span>© {new Date().getFullYear()} Yuta Akase</span>
                    <a href="#cover" className="inline-flex items-center gap-1.5 transition-colors hover:text-thz-cyan">
                        <ArrowUp className="h-3.5 w-3.5" /> back to top
                    </a>
                </footer>
            </Container>
        </section>
    );
}
