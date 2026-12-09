"use client";

import { motion } from "framer-motion";
import { ArrowDown, ArrowUpRight } from "lucide-react";
import { EXPERIENCES, HERO } from "../data";
import { useReducedMotion } from "../hooks/useReducedMotion";
import CoverHero from "./CoverHero";
import { EASE } from "./ui";

// First screen: the particle title is the hook, then — in reading order —
// who this is, the one-sentence claim, where to go next, and four proof points.
export default function Hero() {
    const reduced = useReducedMotion();
    const step = (i: number) =>
        reduced
            ? {}
            : {
                  initial: { opacity: 0, y: 16 },
                  animate: { opacity: 1, y: 0 },
                  transition: { duration: 0.9, delay: 0.9 + i * 0.15, ease: EASE },
              };

    return (
        <section id="cover" aria-label="Yuta Akase">
            <CoverHero titleY={0.27}>
                <div className="absolute inset-x-0 bottom-0 top-[46%] flex flex-col">
                    <div className="mx-auto w-full max-w-6xl px-6 sm:px-10 flex-1 flex flex-col items-center text-center">
                        <motion.p {...step(0)} className="flex flex-wrap items-baseline justify-center gap-x-3 gap-y-1">
                            <span className="font-display italic text-xl md:text-2xl text-thz-amber">Yuta Akase</span>
                            <span className="font-mono text-[10px] md:text-[11px] tracking-[0.22em] uppercase text-zinc-500">
                                Kyoto Univ. · M1 · Kawayama Lab
                            </span>
                        </motion.p>

                        <motion.p
                            {...step(1)}
                            className="mt-5 max-w-3xl text-[clamp(1.35rem,2.9vw,2.25rem)] font-semibold leading-[1.5] tracking-[-0.01em] text-zinc-50 [word-break:auto-phrase] [text-wrap:balance]"
                        >
                            物理と機械学習で<span className="text-thz-cyan">逆問題</span>を解き、
                            <br className="hidden sm:block" />
                            <span className="text-thz-amber">プロダクト</span>として社会に届ける。
                        </motion.p>

                        <motion.div {...step(2)} className="mt-8 flex flex-wrap justify-center gap-3">
                            <a
                                href="#work"
                                className="group inline-flex items-center gap-2 rounded-full bg-thz-cyan px-5 py-2.5 text-sm font-semibold text-slate-ink transition-[transform,box-shadow] hover:-translate-y-0.5 hover:shadow-[0_8px_30px_rgba(127,227,255,0.35)]"
                            >
                                取り組んできたこと
                                <ArrowDown className="h-4 w-4 transition-transform group-hover:translate-y-0.5" />
                            </a>
                            <a
                                href="/notes"
                                className="group inline-flex items-center gap-2 rounded-full border border-slate-line bg-white/[0.03] px-5 py-2.5 font-mono text-sm text-zinc-200 transition-colors hover:border-thz-amber/60 hover:text-thz-amber"
                            >
                                notes/
                                <ArrowUpRight className="h-4 w-4 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
                            </a>
                        </motion.div>
                    </div>

                    {/* Proof strip: each card jumps to its case study. */}
                    <motion.nav
                        aria-label="Highlights"
                        {...step(3)}
                        className="border-t border-slate-line/70 bg-slate-ink/60 backdrop-blur-sm"
                    >
                        <ol className="mx-auto grid max-w-6xl grid-cols-2 md:grid-cols-4">
                            {HERO.cards.map((c, i) => (
                                <li key={c.title} className={`${i % 2 ? "border-l" : ""} ${i >= 2 ? "border-t md:border-t-0" : ""} md:border-l first:md:border-l-0 border-slate-line/70`}>
                                    <a
                                        href={`#work-${i + 1}`}
                                        className="group relative block h-full px-5 py-4 md:px-6 md:py-6 transition-colors hover:bg-white/[0.03] before:absolute before:inset-x-0 before:top-0 before:h-px before:origin-left before:scale-x-0 before:bg-thz-cyan before:transition-transform before:duration-500 hover:before:scale-x-100"
                                    >
                                        <span className="flex items-center justify-between font-mono text-[10px] tracking-[0.2em] uppercase text-zinc-500">
                                            <span>
                                                <span className="text-thz-amber">0{i + 1}</span> · {c.label}
                                            </span>
                                            <ArrowDown className="h-3 w-3 opacity-0 -translate-y-1 transition-all group-hover:opacity-100 group-hover:translate-y-0 text-thz-cyan" />
                                        </span>
                                        <span className="mt-1.5 block text-[15px] md:text-base font-semibold text-zinc-100 transition-colors group-hover:text-thz-cyan">
                                            {EXPERIENCES[i]?.short ?? c.title}
                                        </span>
                                        <span className="mt-1 hidden sm:block text-[13px] leading-relaxed text-zinc-400">{c.note}</span>
                                    </a>
                                </li>
                            ))}
                        </ol>
                    </motion.nav>
                </div>
            </CoverHero>
        </section>
    );
}
