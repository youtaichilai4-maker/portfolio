"use client";

import { motion } from "framer-motion";
import { ChevronDown } from "lucide-react";
import { useId, useState } from "react";
import { EXPERIENCES, Experience } from "../data";
import { MdBlock, parseDoc, renderInline } from "../lib/markdown";
import { AuthVisual, PinealVisual } from "./ExperienceVisuals";
import SourceView from "./SourceView";
import { EquationBackdrop } from "./EquationBackdrop";
import { Chip, Container, EASE, Reveal, SectionHeader } from "./ui";

// Case studies. Each one reads in a fixed order — what it is, the claim, the
// evidence (visual + outcomes), then the long story for whoever wants it.
// On wide screens the identity column stays pinned while the evidence scrolls.

function Visual({ exp }: { exp: Experience }) {
    const img = exp.images?.[0];
    const svg = exp.visual === "auth" ? <AuthVisual /> : exp.visual === "pineal" ? <PinealVisual /> : null;
    if (!img && !svg) return null;
    return (
        <figure className="overflow-hidden rounded-2xl border border-slate-line bg-[#0D1014]">
            <div className="relative flex items-center justify-center bg-[radial-gradient(circle_at_1px_1px,rgba(127,227,255,0.09)_1px,transparent_0)] [background-size:18px_18px] p-5 md:p-8">
                {img ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={img.src} alt={img.alt} className="max-h-[360px] w-auto rounded-md object-contain" />
                ) : (
                    <div className="w-full max-w-md">{svg}</div>
                )}
            </div>
            <figcaption className="border-t border-slate-line px-5 py-3 font-mono text-[11px] text-zinc-500">
                fig. — {img ? img.alt : exp.signature}
            </figcaption>
        </figure>
    );
}

function Prose({ blocks }: { blocks: MdBlock[] }) {
    return (
        <div className="space-y-4">
            {blocks.map((b) => {
                if (b.kind === "h3")
                    return (
                        <h4 key={b.line} className="pt-4 first:pt-0 font-display text-lg text-thz-cyan">
                            {b.text}
                        </h4>
                    );
                if (b.kind === "p")
                    return (
                        <p key={b.line} className="text-[15px] leading-[1.95] text-zinc-300 [word-break:auto-phrase]">
                            {renderInline(b.text)}
                        </p>
                    );
                if (b.kind === "ul")
                    return (
                        <ul key={b.line} className="space-y-2">
                            {b.items.map((it) => (
                                <li key={it} className="flex gap-3 text-[15px] leading-[1.85] text-zinc-300">
                                    <span className="mt-[0.75em] h-1 w-1 shrink-0 rounded-full bg-thz-amber" />
                                    <span>{renderInline(it)}</span>
                                </li>
                            ))}
                        </ul>
                    );
                return null;
            })}
        </div>
    );
}

// The long story stays in the DOM while collapsed, so it is still indexable.
function Story({ exp }: { exp: Experience }) {
    const [open, setOpen] = useState(false);
    const id = useId();
    const blocks = parseDoc(exp.details).blocks;
    return (
        <div className="rounded-2xl border border-slate-line bg-white/[0.015]">
            <button
                type="button"
                aria-expanded={open}
                aria-controls={id}
                onClick={() => setOpen((v) => !v)}
                className="group flex w-full items-center justify-between gap-4 px-6 py-5 text-left"
            >
                <span className="min-w-0">
                    <span className="block text-[15px] font-semibold text-zinc-100 transition-colors group-hover:text-thz-cyan">
                        {open ? "閉じる" : "全文を読む"}
                        <span className="ml-2 font-mono text-[11px] font-normal text-zinc-500">
                            {blocks.filter((b) => b.kind === "h3").length} sections
                        </span>
                    </span>
                    <span className="mt-1 block truncate font-mono text-[11px] text-zinc-500">
                        {blocks
                            .filter((b) => b.kind === "h3")
                            .map((b) => (b.kind === "h3" ? b.text : ""))
                            .join(" · ")}
                    </span>
                </span>
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full border border-slate-line transition-colors group-hover:border-thz-cyan/60">
                    <ChevronDown className={`h-4 w-4 text-zinc-400 transition-transform duration-500 ${open ? "rotate-180" : ""}`} />
                </span>
            </button>
            <motion.div
                id={id}
                initial={false}
                animate={{ height: open ? "auto" : 0, opacity: open ? 1 : 0 }}
                transition={{ duration: 0.6, ease: EASE }}
                className="overflow-hidden"
            >
                <div className="border-t border-slate-line px-6 py-6">
                    <Prose blocks={blocks} />
                </div>
            </motion.div>
        </div>
    );
}

function sourceOf(exp: Experience) {
    return [
        "---",
        `type: "${exp.type}"`,
        `title: "${exp.title}"`,
        "---",
        "",
        exp.desc,
        "",
        "## Stack",
        ...exp.tech.map((t) => `- ${t}`),
        "",
        "## Outcomes",
        ...exp.achievements.map((a) => `- ${a}`),
        "",
        exp.details,
    ].join("\n");
}

function CaseStudy({ exp, i }: { exp: Experience; i: number }) {
    const [headline, ...rest] = exp.title.split(" — ");
    const sub = rest.join(" — ");
    return (
        <article id={`work-${i + 1}`} className="scroll-mt-20 border-t border-slate-line/60 py-16 md:py-24">
            <div className="grid grid-cols-1 gap-12 lg:grid-cols-12 lg:gap-16">
                {/* identity — pinned on wide screens */}
                <div className="min-w-0 lg:col-span-5">
                    <div className="lg:sticky lg:top-28">
                        <Reveal className="flex items-center gap-3">
                            <span className="font-display text-6xl md:text-7xl leading-none text-transparent [-webkit-text-stroke:1px_rgba(245,165,36,0.7)]">
                                0{i + 1}
                            </span>
                            <span className="flex flex-col gap-1.5">
                                <Chip tone={i % 2 ? "amber" : "cyan"}>{exp.type}</Chip>
                                <span className="font-mono text-[10px] text-zinc-600">{exp.slug}</span>
                            </span>
                        </Reveal>
                        <Reveal delay={0.06} as="h3" className="mt-7 font-display text-[clamp(2rem,4vw,3.25rem)] leading-[1.1] tracking-[-0.02em] text-zinc-50 [word-break:auto-phrase]">
                            {headline}
                        </Reveal>
                        {sub && (
                            <Reveal delay={0.1} as="p" className="mt-3 text-lg md:text-xl font-semibold leading-relaxed text-zinc-300 [word-break:auto-phrase]">
                                {sub}
                            </Reveal>
                        )}
                        <Reveal delay={0.14} className="mt-6 inline-block max-w-full break-words rounded-lg border border-thz-cyan/20 bg-thz-cyan/[0.04] px-4 py-2.5 font-mono text-[13px] text-thz-cyan">
                            <span className="text-zinc-500">$ </span>
                            {exp.signature}
                        </Reveal>
                        <Reveal delay={0.18} as="p" className="mt-6 text-[15px] md:text-base leading-[1.95] text-zinc-300 [word-break:auto-phrase]">
                            {exp.desc}
                        </Reveal>
                        <Reveal delay={0.22} className="mt-6 flex flex-wrap gap-2">
                            {exp.tech.map((t) => (
                                <Chip key={t}>{t}</Chip>
                            ))}
                        </Reveal>
                        <nav aria-label="プロジェクト" className="mt-10 hidden lg:flex gap-2">
                            {EXPERIENCES.map((e, k) => (
                                <a
                                    key={e.slug}
                                    href={`#work-${k + 1}`}
                                    aria-current={k === i ? "true" : undefined}
                                    className="group flex-1"
                                >
                                    <span className={`block h-0.5 rounded-full transition-colors ${k === i ? "bg-thz-amber" : k < i ? "bg-thz-cyan/50" : "bg-slate-line group-hover:bg-zinc-600"}`} />
                                    <span className={`mt-2 block truncate font-mono text-[10px] ${k === i ? "text-thz-amber" : "text-zinc-600 group-hover:text-zinc-400"}`}>
                                        0{k + 1} {e.short}
                                    </span>
                                </a>
                            ))}
                        </nav>
                    </div>
                </div>

                {/* evidence */}
                <div className="min-w-0 lg:col-span-7 flex flex-col gap-8">
                    <Reveal>
                        <Visual exp={exp} />
                    </Reveal>
                    <div>
                        <Reveal className="mb-4 font-mono text-[11px] tracking-[0.2em] uppercase text-zinc-500">outcomes</Reveal>
                        {/* The first outcome is the headline; the rest support it. */}
                        <Reveal className="relative overflow-hidden rounded-2xl border border-thz-amber/25 bg-gradient-to-br from-thz-amber/[0.07] to-transparent p-6 md:p-7">
                            <span className="font-mono text-xs text-thz-amber">01</span>
                            <p className="mt-2 text-lg md:text-xl font-semibold leading-[1.7] text-zinc-50 [word-break:auto-phrase]">
                                {exp.achievements[0]}
                            </p>
                        </Reveal>
                        <ol className="mt-2 divide-y divide-slate-line/70">
                            {exp.achievements.slice(1).map((a, k) => (
                                <Reveal as="li" key={a} delay={k * 0.07} className="flex gap-4 px-1 py-4">
                                    <span className="pt-0.5 font-mono text-xs text-zinc-500">{String(k + 2).padStart(2, "0")}</span>
                                    <p className="text-[15px] leading-[1.8] text-zinc-200 [word-break:auto-phrase]">{a}</p>
                                </Reveal>
                            ))}
                        </ol>
                    </div>
                    <Reveal>
                        <Story exp={exp} />
                    </Reveal>
                    <SourceView filename={exp.slug} source={sourceOf(exp)} />
                </div>
            </div>
        </article>
    );
}

export default function Work() {
    return (
        <section id="work" className="relative overflow-x-clip scroll-mt-16 border-t border-slate-line/60 pt-24 md:pt-32">
            <EquationBackdrop palette="experiences" />
            <Container className="relative">
                <SectionHeader
                    index="03"
                    file="experiences/"
                    title={
                        <>
                            課題を見つけ、
                            <br />
                            <span className="text-thz-amber">技術で解き切る</span>。
                        </>
                    }
                    lead="業務委託・研究・インターンで取り組んできた 4 つのプロジェクト。それぞれ、何が課題で、何を作り、何を得たか。"
                />
                <Reveal as="div" className="mb-4 hidden md:flex flex-wrap gap-2">
                    {EXPERIENCES.map((e, i) => (
                        <a
                            key={e.slug}
                            href={`#work-${i + 1}`}
                            className="group inline-flex items-center gap-2 rounded-full border border-slate-line px-4 py-2 font-mono text-xs text-zinc-400 transition-colors hover:border-thz-cyan/50 hover:text-thz-cyan"
                        >
                            <span className="text-thz-amber">0{i + 1}</span>
                            {e.short}
                        </a>
                    ))}
                </Reveal>
                {EXPERIENCES.map((exp, i) => (
                    <CaseStudy key={exp.slug} exp={exp} i={i} />
                ))}
            </Container>
        </section>
    );
}

