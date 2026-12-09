"use client";

import { Cpu, Database, Layers, LucideIcon } from "lucide-react";
import { SKILLS } from "../data";
import { Container, Reveal, SectionHeader } from "./ui";

// Skills as an index, not a tag cloud: every tool says where it was used, in
// plain text, so it works on touch screens and reads as evidence.
const ICON: Record<string, LucideIcon> = { Cpu, Database, Layers };

export default function Toolbox() {
    return (
        <section id="skills" className="relative py-24 md:py-32 scroll-mt-16 border-t border-slate-line/60">
            <Container>
                <SectionHeader
                    index="04"
                    file="skills.md"
                    title={
                        <>
                            物理から、<span className="text-thz-cyan">クラウド</span>まで。
                        </>
                    }
                    lead="道具と、それを実際に使った場所。"
                />
                <div className="grid gap-12 md:gap-10 lg:grid-cols-3">
                    {SKILLS.map((s, i) => {
                        const Icon = ICON[s.icon];
                        return (
                            <Reveal key={s.category} delay={i * 0.1}>
                                <div className="flex items-center gap-3 border-b border-slate-line pb-4">
                                    {Icon && <Icon className="h-5 w-5 text-thz-cyan" />}
                                    <h3 className="font-display text-2xl text-zinc-50">{s.category}</h3>
                                    <span className="ml-auto font-mono text-[11px] text-zinc-600">
                                        {String(s.items.length).padStart(2, "0")}
                                    </span>
                                </div>
                                <ul>
                                    {s.items.map((it) => (
                                        <li
                                            key={it.name}
                                            className="group flex flex-col gap-0.5 border-b border-slate-line/50 py-3.5 transition-colors hover:border-thz-cyan/30"
                                        >
                                            <span className="font-mono text-[14px] text-zinc-100 transition-colors group-hover:text-thz-cyan">
                                                {it.name}
                                            </span>
                                            <span className="text-[13px] leading-relaxed text-zinc-400">{it.usedIn}</span>
                                        </li>
                                    ))}
                                </ul>
                            </Reveal>
                        );
                    })}
                </div>
            </Container>
        </section>
    );
}
