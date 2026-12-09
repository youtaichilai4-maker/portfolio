"use client";

import { AnimatePresence, motion } from "framer-motion";
import { Code2 } from "lucide-react";
import { useId, useState } from "react";
import { EASE } from "./ui";

// Every section is written as a markdown file; this opens the file it was
// rendered from. Collapsed by default so the content, not the source, leads.
function tint(line: string) {
    if (/^#{1,6}\s/.test(line)) return "text-thz-cyan";
    if (/^---$/.test(line)) return "text-zinc-600";
    if (/^- /.test(line)) return "text-zinc-300";
    if (/^\w+:/.test(line)) return "text-thz-amber/90";
    return "text-zinc-400";
}

export default function SourceView({ filename, source }: { filename: string; source: string }) {
    const [open, setOpen] = useState(false);
    const id = useId();
    const lines = source.split("\n");
    return (
        <div>
            <button
                type="button"
                aria-expanded={open}
                aria-controls={id}
                onClick={() => setOpen((v) => !v)}
                className="group inline-flex items-center gap-2 rounded-md px-2 py-1 -ml-2 font-mono text-xs text-zinc-500 transition-colors hover:text-thz-cyan"
            >
                <Code2 className="h-3.5 w-3.5" />
                {open ? "close" : "view source"} · <span className="text-zinc-400 group-hover:text-thz-cyan">{filename}</span>
            </button>
            <AnimatePresence initial={false}>
                {open && (
                    <motion.div
                        id={id}
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: "auto", opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{ duration: 0.5, ease: EASE }}
                        className="overflow-hidden"
                    >
                        <pre className="mt-3 max-h-[28rem] overflow-auto rounded-xl border border-slate-line bg-[#0D1014] py-4 font-mono text-[12.5px] leading-[1.8]">
                            {lines.map((l, i) => (
                                <div key={i} className="flex px-4 hover:bg-white/[0.02]">
                                    <span className="w-8 shrink-0 select-none pr-4 text-right text-zinc-600">{i + 1}</span>
                                    <code className={`whitespace-pre-wrap break-all ${tint(l)}`}>{l || " "}</code>
                                </div>
                            ))}
                        </pre>
                    </motion.div>
                )}
            </AnimatePresence>
        </div>
    );
}
