"use client";

import { motion, type HTMLMotionProps } from "framer-motion";
import { ReactNode } from "react";
import { useReducedMotion } from "../hooks/useReducedMotion";

export const EASE = [0.22, 1, 0.36, 1] as const;

/** Fade-and-rise once, when the element first enters the viewport. */
export function Reveal({
    delay = 0,
    y = 18,
    children,
    className,
    as = "div",
    ...rest
}: {
    delay?: number;
    y?: number;
    children: ReactNode;
    className?: string;
    as?: "div" | "li" | "p" | "h2" | "h3" | "span";
} & Omit<HTMLMotionProps<"div">, "children">) {
    const reduced = useReducedMotion();
    const M = motion[as] as typeof motion.div;
    if (reduced) return <M className={className}>{children}</M>;
    return (
        <M
            initial={{ opacity: 0, y }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: "0px 0px -12% 0px" }}
            transition={{ duration: 0.8, delay, ease: EASE }}
            className={className}
            {...rest}
        >
            {children}
        </M>
    );
}

/**
 * One heading system for every section: a numbered file label, a large display
 * title and a single line saying what the section proves.
 */
export function SectionHeader({
    index,
    file,
    title,
    lead,
    align = "left",
}: {
    index: string;
    file: string;
    title: ReactNode;
    lead?: ReactNode;
    align?: "left" | "center";
}) {
    const center = align === "center";
    return (
        <header className={`mb-14 md:mb-20 ${center ? "text-center" : ""}`}>
            <Reveal className={`flex items-center gap-3 mb-5 ${center ? "justify-center" : ""}`}>
                <span className="font-mono text-[11px] tracking-[0.25em] text-thz-amber">§ {index}</span>
                <span className="h-px w-10 bg-thz-amber/50" />
                <span className="font-mono text-[11px] tracking-[0.2em] text-zinc-500">{file}</span>
            </Reveal>
            <Reveal delay={0.08} as="h2" className="font-display text-[clamp(2.1rem,6vw,4.75rem)] leading-[1.08] tracking-[-0.03em] text-zinc-50 [word-break:auto-phrase]">
                {title}
            </Reveal>
            {lead && (
                <Reveal
                    delay={0.16}
                    as="p"
                    className={`mt-6 max-w-2xl text-base md:text-lg leading-[1.9] text-zinc-400 [word-break:auto-phrase] ${center ? "mx-auto" : ""}`}
                >
                    {lead}
                </Reveal>
            )}
        </header>
    );
}

export function Container({ children, className = "" }: { children: ReactNode; className?: string }) {
    return <div className={`mx-auto w-full max-w-6xl px-6 sm:px-10 ${className}`}>{children}</div>;
}

export function Chip({ children, tone = "zinc" }: { children: ReactNode; tone?: "zinc" | "cyan" | "amber" }) {
    const c =
        tone === "cyan"
            ? "border-thz-cyan/30 text-thz-cyan bg-thz-cyan/[0.06]"
            : tone === "amber"
              ? "border-thz-amber/35 text-thz-amber bg-thz-amber/[0.07]"
              : "border-slate-line text-zinc-300 bg-white/[0.02]";
    return (
        <span className={`inline-flex items-center rounded-full border px-3 py-1 font-mono text-[11px] tracking-wide ${c}`}>
            {children}
        </span>
    );
}
