"use client";

import { motion, useScroll, useSpring } from "framer-motion";
import { useRef } from "react";
import { INTRO } from "../data";
import { useReducedMotion } from "../hooks/useReducedMotion";
import { EquationBackdrop } from "./EquationBackdrop";
import { Container, Reveal, SectionHeader } from "./ui";

// The self-introduction read as a short story in three acts. A line draws down
// the timeline as you scroll; the turning point ("魔法は作れる。") is set large
// because it is the sentence the whole page hangs on.
const ACTS: { tag: string; title: string; items: number[] }[] = [
    { tag: "act 1", title: "学部", items: [0, 1, 2] },
    { tag: "act 2", title: "転機", items: [3, 4, 5] },
    { tag: "act 3", title: "いま", items: [6] },
];
const TURN = INTRO.bullets[5];
const TURN_HEAD = TURN.slice(0, TURN.indexOf("。") + 1); // 魔法は作れる。
const TURN_REST = TURN.slice(TURN_HEAD.length);

export default function Story() {
    const ref = useRef<HTMLOListElement>(null);
    const reduced = useReducedMotion();
    const { scrollYProgress } = useScroll({ target: ref, offset: ["start 75%", "end 60%"] });
    const line = useSpring(scrollYProgress, { stiffness: 120, damping: 30 });

    return (
        <section id="intro" className="relative overflow-hidden py-24 md:py-32 scroll-mt-16">
            <EquationBackdrop palette="about" />
            <Container className="relative">
                <SectionHeader
                    index="01"
                    file="intro.md"
                    title={
                        <>
                            はじめまして、
                            <br />
                            <span className="text-thz-amber">赤瀬 優太</span>です。
                        </>
                    }
                    lead="奈良県出身。「エンジニアにだけはならない」と決めていた電気電子工学の学生が、ソフトウェアを作る側に回るまで。"
                />

                <ol ref={ref} className="relative ml-1 md:ml-0 md:grid md:grid-cols-[180px_1fr] md:gap-x-12">
                    {/* timeline spine */}
                    <span aria-hidden className="absolute left-0 md:left-[180px] md:ml-12 top-2 bottom-2 w-px bg-slate-line" />
                    <motion.span
                        aria-hidden
                        style={{ scaleY: reduced ? 1 : line }}
                        className="absolute left-0 md:left-[180px] md:ml-12 top-2 bottom-2 w-px origin-top bg-gradient-to-b from-thz-cyan via-thz-amber to-thz-amber"
                    />

                    {ACTS.map((act, ai) => (
                        <li key={act.tag} className="contents">
                            <Reveal className="hidden md:block pt-1 text-right">
                                <span className="block font-mono text-[11px] tracking-[0.25em] uppercase text-zinc-500">{act.tag}</span>
                                <span className="mt-1 block font-display text-3xl text-zinc-200">{act.title}</span>
                            </Reveal>
                            <div className={`relative pl-8 md:pl-12 ${ai < ACTS.length - 1 ? "pb-16 md:pb-20" : ""}`}>
                                <Reveal className="md:hidden mb-4 flex items-baseline gap-3">
                                    <span className="font-mono text-[10px] tracking-[0.25em] uppercase text-zinc-500">{act.tag}</span>
                                    <span className="font-display text-2xl text-zinc-200">{act.title}</span>
                                </Reveal>
                                <ul className="space-y-6">
                                    {act.items.map((n, k) => {
                                        const text = INTRO.bullets[n];
                                        const turn = text === TURN;
                                        return (
                                            <Reveal as="li" key={n} delay={k * 0.08} className="relative">
                                                <span
                                                    aria-hidden
                                                    className={`absolute -left-8 md:-left-12 top-[0.7em] -translate-x-1/2 rounded-full ${
                                                        turn
                                                            ? "h-3 w-3 bg-thz-amber shadow-[0_0_0_6px_rgba(245,165,36,0.15),0_0_24px_rgba(245,165,36,0.6)]"
                                                            : "h-2 w-2 bg-slate-ink border border-thz-cyan/70"
                                                    }`}
                                                />
                                                {turn ? (
                                                    <p className="py-2">
                                                        <span className="block font-display text-[clamp(2.25rem,5vw,3.75rem)] leading-tight tracking-[-0.02em] text-thz-amber">
                                                            {TURN_HEAD}
                                                        </span>
                                                        <span className="mt-3 block text-base md:text-lg leading-[1.9] text-zinc-200">
                                                            {TURN_REST}
                                                        </span>
                                                    </p>
                                                ) : (
                                                    <p className="max-w-2xl text-base md:text-lg leading-[1.95] text-zinc-300 [word-break:auto-phrase]">
                                                        {text}
                                                    </p>
                                                )}
                                            </Reveal>
                                        );
                                    })}
                                </ul>
                            </div>
                        </li>
                    ))}
                </ol>

                <Reveal className="mt-20 md:mt-28 md:ml-[228px]">
                    <p className="text-[clamp(1.25rem,2.4vw,1.75rem)] font-semibold leading-[1.7] text-zinc-50 [word-break:auto-phrase]">
                        {INTRO.closing.split("。")[0]}。
                        <span className="inline-block text-thz-cyan">{INTRO.closing.split("。")[1]}。</span>
                    </p>
                </Reveal>
            </Container>
        </section>
    );
}
