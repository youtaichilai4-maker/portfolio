"use client";

import { motion, useScroll, useSpring } from "framer-motion";
import { useEffect, useState } from "react";
import { PROFILE } from "../data";

// File-tree navigation. The current section is underlined as you scroll, and a
// hairline under the bar shows how far down the page you are.
// `notes/` is a directory, not a section: it leaves the page for /notes
// (rendered by the Cloudflare Worker from D1), so it is a plain link.
const navItems = [
    { id: "intro", label: "intro.md", href: "#intro", hideOnPhone: true },
    { id: "about", label: "about.md", href: "#about", hideOnPhone: false },
    { id: "work", label: "experiences/", href: "#work", hideOnPhone: false },
    { id: "skills", label: "skills.md", href: "#skills", hideOnPhone: false },
    { id: "notes", label: "notes/", href: "/notes", hideOnPhone: false },
] as const;

export default function Navigation() {
    const [scrolled, setScrolled] = useState(false);
    const [active, setActive] = useState<string>("");
    const { scrollYProgress } = useScroll();
    const progress = useSpring(scrollYProgress, { stiffness: 140, damping: 30, restDelta: 0.001 });

    useEffect(() => {
        const onScroll = () => setScrolled(window.scrollY > 40);
        onScroll();
        window.addEventListener("scroll", onScroll, { passive: true });
        const io = new IntersectionObserver(
            (es) => es.forEach((e) => e.isIntersecting && setActive(e.target.id)),
            { rootMargin: "-45% 0px -50% 0px" },
        );
        ["cover", "intro", "about", "work", "skills"].forEach((id) => {
            const el = document.getElementById(id);
            if (el) io.observe(el);
        });
        return () => {
            window.removeEventListener("scroll", onScroll);
            io.disconnect();
        };
    }, []);

    return (
        <nav
            aria-label="サイト"
            className={`fixed inset-x-0 top-0 z-50 transition-[background-color,border-color,padding] duration-500 ${
                scrolled ? "border-b border-slate-line/80 bg-slate-ink/75 py-3 backdrop-blur-md" : "border-b border-transparent py-5"
            }`}
        >
            <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-6 sm:px-10">
                <a href="#cover" className="whitespace-nowrap font-mono text-xs sm:text-sm text-thz-amber transition-colors hover:text-thz-cyan">
                    {PROFILE.name.toLowerCase().replace(" ", "_")}
                </a>
                <div className="flex gap-3 sm:gap-7">
                    {navItems.map((item) => {
                        const on = active === item.id;
                        return (
                            <a
                                key={item.id}
                                href={item.href}
                                aria-current={on ? "true" : undefined}
                                className={`relative whitespace-nowrap py-1 font-mono text-[11px] sm:text-xs md:text-[13px] transition-colors ${
                                    item.hideOnPhone ? "hidden sm:inline-block" : "inline-block"
                                } ${on ? "text-zinc-50" : "text-zinc-400 hover:text-thz-cyan"}`}
                            >
                                {item.label}
                                <span
                                    className={`absolute inset-x-0 -bottom-0.5 h-px origin-left bg-thz-cyan transition-transform duration-500 ${
                                        on ? "scale-x-100" : "scale-x-0"
                                    }`}
                                />
                            </a>
                        );
                    })}
                </div>
            </div>
            <motion.span
                aria-hidden
                style={{ scaleX: progress }}
                className="absolute inset-x-0 bottom-0 h-px origin-left bg-gradient-to-r from-thz-cyan via-thz-amber to-thz-cyan"
            />
        </nav>
    );
}
