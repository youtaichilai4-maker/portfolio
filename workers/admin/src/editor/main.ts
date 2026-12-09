import "../../../../public/notes-assets/notes.css";
import "katex/dist/katex.min.css";
import "./style.css";
import { render, esc, loadHighlighter, type Rendered, type Meta } from "./render";
import { drawOg } from "./og";

/* ───────── tiny DOM helpers ───────── */
const $ = <T extends Element = HTMLElement>(s: string) => document.querySelector(s) as T;
const $$ = <T extends Element = HTMLElement>(s: string) => [...document.querySelectorAll(s)] as T[];
const ta = $<HTMLTextAreaElement>("#ta");
const hl = $("#hl");
const out = $("#out");
const srcScroll = $("#srcScroll");
const outScroll = $("#outScroll");
const hash = (s: string) => {
    let h = 5381;
    for (let i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0;
    return h.toString(36);
};
const jstDate = (iso: string) => new Date(new Date(iso).getTime() + 9 * 3600e3).toISOString().slice(0, 10);
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/* ───────── API ───────── */
type ListItem = {
    id: number;
    slug: string;
    status: "draft" | "published";
    title: string;
    draft_updated_at: string;
    published_at: string | null;
    dirty: boolean;
};
type Post = {
    id: number;
    slug: string;
    status: "draft" | "published";
    draft_md: string;
    body_md: string;
    published_at: string | null;
};
async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
    const res = await fetch(path, {
        ...init,
        headers: { "content-type": "application/json", ...(init.headers ?? {}) },
    });
    if (!res.ok) {
        let msg = `HTTP ${res.status}`;
        try {
            msg = ((await res.json()) as { error?: string }).error ?? msg;
        } catch {}
        throw new Error(msg);
    }
    return res.json() as Promise<T>;
}

/* ───────── state ───────── */
let posts: ListItem[] = [];
let cur: Post | null = null;
let R: Rendered | null = null;
let BL: { start: number; end: number; html: string; h: string }[] = [];
let publicOrigin = "";
let localDirty = false;

/* ───────── sidebar ───────── */
function renderFiles() {
    const q = $<HTMLInputElement>("#grep").value.trim().toLowerCase();
    const list = posts.filter((p) => !q || p.title.toLowerCase().includes(q) || p.slug.includes(q));
    $("#files").innerHTML = list.length
        ? list
              .map((p) => {
                  const cls = p.status === "draft" ? "draft" : p.dirty ? "dirty" : "";
                  const label = p.status === "draft" ? "draft" : p.dirty ? "published · 未公開の変更" : "published";
                  return `<li><button type="button" data-id="${p.id}" aria-current="${p.id === cur?.id}"><i class="${cls}" aria-label="${label}"></i><span class="t">${esc(p.title || "無題")}</span><span class="s">${esc(p.slug)}.md · ${label}</span></button></li>`;
              })
              .join("")
        : `<li class="empty">${posts.length ? "該当なし" : "まだ何もありません"}</li>`;
    const drafts = posts.filter((p) => p.status === "draft").length;
    $("#cnt").textContent = `D1 · ${posts.length} notes (${drafts} draft)`;
}
$("#files").addEventListener("click", (e) => {
    const b = (e.target as Element).closest<HTMLElement>("button[data-id]");
    if (b) openPost(Number(b.dataset.id));
});
$("#grep").addEventListener("input", renderFiles);

async function openPost(id: number) {
    await save();
    try {
        cur = await api<Post>(`/api/posts/${id}`);
    } catch (e) {
        toast(`読み込みに失敗: ${(e as Error).message}`, true);
        return;
    }
    ta.disabled = false;
    ta.value = cur.draft_md;
    ta.setSelectionRange(0, 0);
    curLine = -1;
    out.innerHTML = "";
    srcScroll.scrollTop = 0;
    outScroll.scrollTop = 0;
    localDirty = false;
    history.replaceState(null, "", `#${id}`);
    renderFiles();
    update(true);
    refreshStatus();
}

function showEmpty() {
    cur = null;
    ta.value = "";
    ta.disabled = true;
    hl.innerHTML = "";
    out.innerHTML = `<p class="placeholder">$ ls notes/ — まだ何もありません<br><br>「+ new」で書き始める</p>`;
    $("#fname").textContent = "—";
    setStatus("idle", "—");
}

$("#new").addEventListener("click", async () => {
    await save();
    try {
        const p = await api<Post>("/api/posts", { method: "POST", body: "{}" });
        posts.unshift({ id: p.id, slug: p.slug, status: "draft", title: "", draft_updated_at: new Date().toISOString(), published_at: null, dirty: false });
        await openPost(p.id);
        ta.focus();
        const i = ta.value.indexOf("title: ") + 7;
        ta.setSelectionRange(i, i);
        caret();
    } catch (e) {
        toast(`作成に失敗: ${(e as Error).message}`, true);
    }
});

/* ───────── syntax-highlight layer: the same text, coloured, under a transparent textarea ───────── */
function inline(l: string) {
    return esc(l)
        .replace(/`([^`]+)`/g, '<span class="h-ic">`$1`</span>')
        .replace(/\^\[([^\]]*)\]/g, '<span class="h-sn">^[$1]</span>')
        .replace(/\$([^$\n]+)\$/g, '<span class="h-math">$$$1$$</span>')
        .replace(/\*\*([^*]+)\*\*/g, '<span class="h-dim">**</span><span class="h-b">$1</span><span class="h-dim">**</span>')
        .replace(/(!?\[[^\]]*\])\(([^)]*)\)/g, '<span class="h-link">$1</span><span class="h-dim">($2)</span>')
        .replace(/^(\s*)([-*]|\d+\.)(\s)/, '$1<span class="h-key">$2</span>$3');
}
function highlight(src: string) {
    const L = src.split("\n");
    const fm = L[0]?.trim() === "---";
    const fmEnd = fm ? L.findIndex((l, i) => i > 0 && l.trim() === "---") : -1;
    let fence: string | null = null;
    let math = false;
    const html: string[] = [];
    L.forEach((l, i) => {
        let c: string;
        let cls = "";
        if (fm && fmEnd > 0 && (i === 0 || i === fmEnd)) c = `<span class="h-dim">${esc(l)}</span>`;
        else if (fm && i < fmEnd) c = esc(l).replace(/^([\w-]+):/, '<span class="h-key">$1</span>:');
        else if (fence !== null) {
            cls = "fence";
            if (/^```\s*$/.test(l)) {
                fence = null;
                c = `<span class="h-dim">${esc(l)}</span>`;
            } else if (fence.startsWith("html-figure"))
                c = esc(l).replace(/(&lt;\/?)([a-zA-Z][\w-]*)/g, '$1<span class="h-tag">$2</span>');
            else c = `<span class="h-code">${esc(l)}</span>`;
        } else if (/^```/.test(l)) {
            fence = l.slice(3).trim();
            cls = "fence";
            c = `<span class="h-dim">\`\`\`</span><span class="h-lang">${esc(fence)}</span>`;
        } else if (math) {
            if (/^\s*\$\$\s*$/.test(l)) {
                math = false;
                c = '<span class="h-mathd">$$</span>';
            } else c = `<span class="h-math">${esc(l)}</span>`;
        } else if (/^\s*\$\$\s*$/.test(l)) {
            math = true;
            c = '<span class="h-mathd">$$</span>';
        } else if (/^#{1,6}\s/.test(l)) {
            const m = l.match(/^(#{1,6}\s)(.*)$/)!;
            c = `<span class="h-dim">${m[1]}</span><span class="h-head">${inline(m[2])}</span>`;
        } else if (/^:::/.test(l)) c = `<span class="h-dir">${esc(l)}</span>`;
        else c = inline(l);
        html.push(`<div class="ln ${cls}" data-n="${i + 1}">${c || "​"}</div>`);
    });
    hl.innerHTML = html.join("");
    ta.style.height = hl.offsetHeight + "px";
}

/* ───────── preview: keyed patch so untouched blocks (and running figures) survive ───────── */
function headerHTML(m: Meta) {
    const date = cur?.published_at ? jstDate(cur.published_at) : "draft";
    return (
        `<p class="crumb mono">~/notes / ${esc(m.slug || cur?.slug || "")}.md</p>` +
        `<pre class="fm"><span class="d">---</span>\n<span class="k">date</span>: ${date}\n<span class="k">tags</span>: [${esc(m.tags.join(", "))}]\n<span class="k">read</span>: ${R?.readingMin ?? 1} min\n<span class="d">---</span></pre>` +
        `<h1 class="post-title${m.title ? "" : " empty"}">${esc(m.title || "タイトル未設定")}</h1>` +
        (m.summary ? `<p class="lead">${esc(m.summary)}</p>` : "")
    );
}
function patch(blocks: typeof BL) {
    const old = [...out.children] as HTMLElement[];
    if (old.length && !old[0].classList.contains("blk")) {
        out.innerHTML = "";
        old.length = 0;
    }
    const oh = old.map((e) => e.dataset.h);
    const nh = blocks.map((b) => b.h);
    let p = 0;
    while (p < old.length && p < nh.length && oh[p] === nh[p]) p++;
    let s = 0;
    while (s < old.length - p && s < nh.length - p && oh[old.length - 1 - s] === nh[nh.length - 1 - s]) s++;
    const ref = s > 0 ? old[old.length - s] : null;
    for (let i = p; i < old.length - s; i++) old[i].remove();
    for (let i = p; i < nh.length - s; i++) {
        const el = document.createElement("div");
        el.className = "blk";
        el.dataset.h = blocks[i].h;
        el.innerHTML = blocks[i].html;
        if (old.length) el.classList.add("fresh");
        out.insertBefore(el, ref);
    }
    [...out.children].forEach((el, i) => ((el as HTMLElement).dataset.i = String(i)));
}
function doRender() {
    if (!cur) return;
    const t0 = performance.now();
    R = render(ta.value);
    const blocks = [{ start: 0, end: Math.max(R.bodyLine - 1, 0), html: headerHTML(R.meta) }, ...R.blocks];
    BL = blocks.map((b) => ({ ...b, h: hash(b.html) }));
    patch(BL);
    $("#rt").textContent = `render ${(performance.now() - t0).toFixed(1)}ms`;
    const slug = R.meta.slug || cur.slug;
    $("#url").textContent = `/notes/${slug}`;
    $("#fname").textContent = `${slug}.md`;
    $("#chars").textContent = ta.value.split("\n").slice(R.bodyLine).join("").replace(/\s/g, "").length.toLocaleString();
    $("#mins").textContent = String(R.readingMin);
    $("#figs").textContent = String(R.figures);
    $("#eqs").textContent = String(R.equations);
    const item = posts.find((p) => p.id === cur!.id);
    if (item && R.meta.title !== item.title) {
        item.title = R.meta.title;
        renderFiles();
    }
}
let renderTimer = 0;
function update(now = false) {
    highlight(ta.value);
    clearTimeout(renderTimer);
    const run = () => {
        doRender();
        curLine = -1;
        caret();
    };
    if (now) run();
    else renderTimer = window.setTimeout(run, 60);
}

// Figures in the preview report their height the same way they do on the public page.
addEventListener("message", (e) => {
    const d = e.data;
    if (!d || typeof d.__fig !== "string") return;
    const f = ($$("iframe[data-fig]") as HTMLIFrameElement[]).find((x) => x.contentWindow === e.source);
    if (f) f.style.height = Math.min(Math.max(Number(d.h) || 0, 60), 1600) + "px";
});
out.addEventListener("click", (e) => {
    const t = (e.target as Element).closest("button");
    if (!t) return;
    if (t.matches("[data-fig-src]")) {
        const fig = t.closest(".hfig")!;
        t.setAttribute("aria-expanded", String(fig.classList.toggle("show-src")));
    } else if (t.matches("[data-fig-reload]")) {
        const f = t.closest(".hfig")!.querySelector("iframe")!;
        f.srcdoc = f.srcdoc;
    }
});

/* ───────── source ↔ preview link ───────── */
const lineOfIndex = (i: number) => ta.value.slice(0, i).split("\n").length - 1;
const blockOfLine = (l: number) => {
    let b = 0;
    for (let i = 0; i < BL.length; i++) {
        if (BL[i].start <= l) b = i;
        else break;
    }
    return b;
};
let curLine = -1;
let syncLock = 0;
function caret() {
    const i = ta.selectionStart;
    const l = lineOfIndex(i);
    $("#ln").textContent = String(l + 1);
    $("#col").textContent = String(i - ta.value.lastIndexOf("\n", i - 1));
    if (l === curLine) return;
    curLine = l;
    hl.querySelector(".ln.cur")?.classList.remove("cur");
    hl.children[l]?.classList.add("cur");
    out.querySelector(".blk.cur")?.classList.remove("cur");
    const el = out.children[blockOfLine(l)] as HTMLElement | undefined;
    if (!el) return;
    el.classList.add("cur");
    const r = el.getBoundingClientRect();
    const o = outScroll.getBoundingClientRect();
    if (r.bottom < o.top + 40 || r.top > o.bottom - 40) {
        syncLock = Date.now();
        outScroll.scrollTo({ top: outScroll.scrollTop + r.top - o.top - o.height / 3, behavior: "smooth" });
    }
}
const markLines = (a: number, b: number, on: boolean) => {
    for (let i = a; i <= b; i++) hl.children[i]?.classList.toggle("lk", on);
};
let hoverEl: HTMLElement | null = null;
const unhover = () => {
    if (!hoverEl) return;
    hoverEl.classList.remove("lk");
    const b = BL[Number(hoverEl.dataset.i)];
    if (b) markLines(b.start, b.end, false);
    hoverEl = null;
};
out.addEventListener("mouseover", (e) => {
    const el = (e.target as Element).closest<HTMLElement>(".blk");
    if (el === hoverEl) return;
    unhover();
    if (!el) return;
    hoverEl = el;
    el.classList.add("lk");
    const b = BL[Number(el.dataset.i)];
    if (b) markLines(b.start, b.end, true);
});
out.addEventListener("mouseleave", unhover);
out.addEventListener("click", (e) => {
    if ((e.target as Element).closest("button,a,iframe,input,summary")) return;
    const el = (e.target as Element).closest<HTMLElement>(".blk");
    const b = el && BL[Number(el.dataset.i)];
    if (!b) return;
    const idx = ta.value.split("\n").slice(0, b.start).reduce((n, l) => n + l.length + 1, 0);
    if ($("#shell").dataset.mode === "preview") setMode("split");
    ta.focus({ preventScroll: true });
    ta.setSelectionRange(idx, idx);
    caret();
    const ln = hl.children[b.start] as HTMLElement | undefined;
    if (ln) srcScroll.scrollTo({ top: ln.offsetTop - 80, behavior: "smooth" });
});
// Source scroll drives the preview, interpolated within each block.
srcScroll.addEventListener(
    "scroll",
    () => {
        if (Date.now() - syncLock < 600 || !BL.length) return;
        const top = srcScroll.scrollTop + 24;
        const kids = hl.children as HTMLCollectionOf<HTMLElement>;
        if (!kids.length) return;
        let lo = 0;
        let hi = kids.length - 1;
        while (lo < hi) {
            const m = (lo + hi) >> 1;
            if (kids[m].offsetTop + kids[m].offsetHeight < top) lo = m + 1;
            else hi = m;
        }
        const bi = blockOfLine(lo);
        const b = BL[bi];
        const el = out.children[bi] as HTMLElement | undefined;
        if (!el) return;
        const a = kids[b.start];
        const z = kids[Math.min(b.end, kids.length - 1)];
        if (!a || !z) return;
        const span = Math.max(1, z.offsetTop + z.offsetHeight - a.offsetTop);
        const f = Math.min(1, Math.max(0, (top - a.offsetTop) / span));
        const o = outScroll.getBoundingClientRect();
        const r = el.getBoundingClientRect();
        outScroll.scrollTop = outScroll.scrollTop + (r.top - o.top) + f * r.height - 24;
    },
    { passive: true },
);

/* ───────── editing ───────── */
ta.addEventListener("input", () => {
    update();
    markDirty();
});
for (const ev of ["keyup", "click", "select", "focus"]) ta.addEventListener(ev, caret);
ta.addEventListener("keydown", (e) => {
    const mod = e.metaKey || e.ctrlKey;
    if (mod && e.key === "s") {
        e.preventDefault();
        save(true);
    } else if (mod && e.key === "Enter") {
        e.preventDefault();
        openPublish();
    } else if (e.key === "Tab" && !e.shiftKey) {
        e.preventDefault();
        ta.setRangeText("  ", ta.selectionStart, ta.selectionEnd, "end");
        update();
        markDirty();
    }
});
function insert(text: string, opt: { wrap?: [string, string, string]; sel?: [number, number] } = {}) {
    if (!cur) return;
    ta.focus();
    const a = ta.selectionStart;
    const b = ta.selectionEnd;
    const picked = ta.value.slice(a, b);
    if (opt.wrap) {
        const [l, r, ph] = opt.wrap;
        ta.setRangeText(l + (picked || ph) + r, a, b, "end");
        if (!picked) ta.setSelectionRange(a + l.length, a + l.length + ph.length);
    } else {
        const pre = a > 0 && ta.value[a - 1] !== "\n" ? "\n\n" : "";
        ta.setRangeText(pre + text, a, b, "end");
        if (opt.sel) {
            const st = a + pre.length + opt.sel[0];
            ta.setSelectionRange(st, st + opt.sel[1]);
        }
    }
    update();
    markDirty();
    caret();
}
const SNIP: Record<string, () => void> = {
    h2: () => {
        if (!cur) return;
        const a = ta.selectionStart;
        const ls = ta.value.lastIndexOf("\n", a - 1) + 1;
        ta.focus();
        ta.setRangeText("## ", ls, ls, "end");
        update();
        markDirty();
    },
    b: () => insert("", { wrap: ["**", "**", "強調"] }),
    link: () => insert("", { wrap: ["[", "](https://)", "リンク"] }),
    sn: () => insert("", { wrap: ["^[", "]", "傍注"] }),
    im: () => insert("", { wrap: ["$", "$", "x^2"] }),
    bm: () => insert("$$\nE = mc^2\n$$\n", { sel: [3, 8] }),
    code: () => insert("```ts\n\n```\n", { sel: [6, 0] }),
    fig: () =>
        insert(
            '```html-figure caption="キャプション"\n<div style="padding:24px;text-align:center;font:14px var(--mono);color:var(--cyan)">\n  hello, figure\n</div>\n```\n',
            { sel: [29, 6] },
        ),
    note: () => insert(":::note\nここにメモ\n:::\n", { sel: [8, 5] }),
    img: () => $<HTMLInputElement>("#file").click(),
};
$$("[data-ins]").forEach((b) => b.addEventListener("click", () => SNIP[b.dataset.ins!]()));

/* ───────── images → R2 ───────── */
async function upload(file: Blob, alt: string) {
    if (!cur) return;
    const ph = `![${alt}](uploading)`;
    insert(ph + "\n");
    try {
        const res = await fetch("/api/images", { method: "POST", body: file, headers: { "content-type": file.type } });
        const j = (await res.json()) as { url?: string; error?: string };
        if (!res.ok || !j.url) throw new Error(j.error ?? `HTTP ${res.status}`);
        ta.value = ta.value.replace(ph, `![${alt}](${j.url})`);
        toast(`uploaded → <b>R2</b> ${esc(j.url)}`);
    } catch (e) {
        ta.value = ta.value.replace(ph + "\n", "");
        toast(`アップロード失敗: ${esc((e as Error).message)}`, true);
    }
    update();
    markDirty();
}
const altOf = (f: File) => f.name.replace(/\.\w+$/, "") || "image";
$<HTMLInputElement>("#file").addEventListener("change", (e) => {
    const f = (e.target as HTMLInputElement).files?.[0];
    if (f) upload(f, altOf(f));
    (e.target as HTMLInputElement).value = "";
});
ta.addEventListener("paste", (e) => {
    const f = [...(e.clipboardData?.files ?? [])].find((x) => x.type.startsWith("image/"));
    if (f) {
        e.preventDefault();
        upload(f, altOf(f));
    }
});
ta.addEventListener("dragover", (e) => e.preventDefault());
ta.addEventListener("drop", (e) => {
    const f = [...(e.dataTransfer?.files ?? [])].find((x) => x.type.startsWith("image/"));
    if (f) {
        e.preventDefault();
        upload(f, altOf(f));
    }
});

/* ───────── autosave (draft_md only; the public page changes only on publish) ───────── */
type St = "idle" | "unsaved" | "saving" | "saved" | "published" | "error";
function setStatus(s: St, label?: string) {
    const el = $("#status");
    el.dataset.s = s;
    el.querySelector("span")!.textContent = label ?? s;
}
function refreshStatus() {
    if (!cur) return;
    if (cur.status === "published") {
        const changed = ta.value !== cur.body_md;
        setStatus(changed ? "saved" : "published", changed ? "published · 未公開の変更あり" : "published");
    } else setStatus("saved", "saved · draft");
    $("#where").textContent = `D1 · ${cur.status}`;
    const open = $<HTMLAnchorElement>("#m-open");
    open.href = cur.status === "published" ? `${publicOrigin}/notes/${cur.slug}` : "#";
    open.setAttribute("aria-disabled", String(cur.status !== "published"));
    $("#m-unpublish").setAttribute("aria-disabled", String(cur.status !== "published"));
}
let saveTimer = 0;
let inflight: Promise<void> = Promise.resolve();
function markDirty() {
    localDirty = true;
    setStatus("unsaved", "unsaved");
    clearTimeout(saveTimer);
    saveTimer = window.setTimeout(() => save(), 1200);
}
function save(manual = false): Promise<void> {
    clearTimeout(saveTimer);
    if (!cur || !localDirty) {
        if (manual) toast("保存済みです");
        return inflight;
    }
    localDirty = false;
    setStatus("saving", "saving…");
    const id = cur.id;
    const md = ta.value;
    const title = R?.meta.title ?? "";
    inflight = inflight
        .then(() => api<{ draft_updated_at: string }>(`/api/posts/${id}/draft`, { method: "PUT", body: JSON.stringify({ md, title }) }))
        .then((r) => {
            const item = posts.find((p) => p.id === id);
            if (item) {
                item.draft_updated_at = r.draft_updated_at;
                item.dirty = item.status === "published" && cur?.id === id && md !== cur.body_md;
            }
            if (cur?.id === id) cur.draft_md = md;
            if (!localDirty) refreshStatus();
            renderFiles();
            if (manual) toast("saved → <b>D1</b> (draft)");
        })
        .catch((e: Error) => {
            localDirty = true;
            setStatus("error", "保存エラー");
            toast(`保存に失敗: ${esc(e.message)}`, true);
        });
    return inflight;
}
addEventListener("beforeunload", (e) => {
    if (localDirty || $("#status").dataset.s === "saving") e.preventDefault();
});

/* ───────── share card (og:image) ───────── */
const ogInput = (meta: Meta, slug: string, publishedAt: string | null, readingMin: number) => ({
    title: meta.title, slug, tags: meta.tags, readingMin,
    date: (publishedAt ? jstDate(publishedAt) : jstDate(new Date().toISOString())).replaceAll("-", "."),
});
async function uploadOg(id: number, png: Blob) {
    const res = await fetch(`/api/posts/${id}/og`, { method: "PUT", body: png, headers: { "content-type": "image/png" } });
    if (!res.ok) throw new Error(`og: HTTP ${res.status}`);
}

/* ───────── publish / unpublish / delete ───────── */
const dlg = $<HTMLDialogElement>("#dlg");
function openPublish() {
    if (!cur || !R) return;
    const m = R.meta;
    const slug = m.slug || cur.slug;
    const slugOk = SLUG.test(slug) && slug.length <= 80;
    const uploading = ta.value.includes("](uploading)");
    const imgs = (ta.value.match(/!\[[^\]]*\]\(\/img\//g) ?? []).length;
    const chk = (ok: boolean, t: string) => `<span class="${ok ? "ok" : "ng"}">${ok ? "✓" : "!"} ${t}</span>`;
    const blocking = !m.title || !slugOk || uploading;
    dlg.innerHTML = `<div class="dlg-h">publish <b>notes/${esc(slug)}.md</b></div>
      <h2 class="dlg-t" id="dlg-t">${esc(m.title || "タイトル未設定")}</h2>
      <dl class="dlg-grid">
        <dt>url</dt><dd>${esc(publicOrigin)}/notes/${esc(slug)}</dd>
        <dt>status</dt><dd>${cur.status} → <span class="ok">published</span>${cur.status === "published" ? "（更新）" : ""}</dd>
        <dt>cache</dt><dd>公開ページのキャッシュは数分以内に入れ替わる</dd>
        <dt>checks</dt><dd>${chk(!!m.title, "title")}　${chk(slugOk, "slug")}　${chk(!!m.summary, "summary")}<br>${chk(true, `figures sandboxed (${R.figures})`)}　${chk(!uploading, `images on R2 (${imgs})`)}</dd>
      </dl>
      <figure class="dlg-og"><img id="dlg-og" alt="共有カードのプレビュー" width="1200" height="630"><figcaption>share card · X / Slack などで表示される画像</figcaption></figure>
      <p class="dlg-err" id="dlg-err"></p>
      <div class="dlg-f"><button type="button" class="ghost" id="dlg-x">cancel</button><button type="button" class="pub" id="dlg-ok" ${blocking ? "disabled" : ""}>publish <kbd>⌘↵</kbd></button></div>`;
    if (blocking) $("#dlg-err").textContent = !m.title ? "title を入れてください" : !slugOk ? "slug は英小文字・数字・ハイフンのみ" : "画像のアップロード中です";
    dlg.showModal();
    const ogImg = $<HTMLImageElement>("#dlg-og");
    drawOg(ogInput(m, slug, cur.published_at, R.readingMin))
        .then((b) => {
            ogImg.src = URL.createObjectURL(b);
            ogImg.onload = () => URL.revokeObjectURL(ogImg.src);
        })
        .catch(() => {});
    ($("#dlg-ok") as HTMLButtonElement).disabled ? $("#dlg-x").focus() : $("#dlg-ok").focus();
    $("#dlg-x").onclick = () => dlg.close();
    $("#dlg-ok").onclick = doPublish;
    dlg.onkeydown = (e) => {
        if ((e.metaKey || e.ctrlKey) && e.key === "Enter" && !blocking) {
            e.preventDefault();
            doPublish();
        }
    };
}
$("#publish").addEventListener("click", openPublish);
async function doPublish() {
    if (!cur) return;
    const btn = $<HTMLButtonElement>("#dlg-ok");
    btn.disabled = true;
    await save();
    const md = ta.value;
    const r = render(md);
    const slug = r.meta.slug || cur.slug;
    try {
        const res = await api<{ url: string }>(`/api/posts/${cur.id}/publish`, {
            method: "POST",
            body: JSON.stringify({
                md, html: r.html, toc: r.toc, title: r.meta.title, slug, summary: r.meta.summary, tags: r.meta.tags, reading_min: r.readingMin,
            }),
        });
        cur = await api<Post>(`/api/posts/${cur.id}`);
        // A missing card only downgrades the share preview; the post itself is already live.
        const ogFail = await drawOg(ogInput(r.meta, slug, cur.published_at, r.readingMin))
            .then((b) => uploadOg(cur!.id, b))
            .then(() => false, () => true);
        dlg.close();
        emit();
        const item = posts.find((p) => p.id === cur!.id);
        if (item) Object.assign(item, { status: "published", slug: cur.slug, title: r.meta.title, published_at: cur.published_at, dirty: false });
        setTimeout(() => {
            refreshStatus();
            renderFiles();
            doRender();
            $("#outPane").classList.add("flash");
            setTimeout(() => $("#outPane").classList.remove("flash"), 1300);
            toast(`published → <a href="${esc(res.url)}" target="_blank" rel="noopener">${esc(res.url)}</a>${ogFail ? "（共有カードの保存に失敗。再変換で作り直せます）" : ""}`, ogFail);
        }, 900);
    } catch (e) {
        $("#dlg-err").textContent = (e as Error).message;
        btn.disabled = false;
    }
}
$("#m-unpublish").addEventListener("click", async () => {
    closeMenu();
    if (!cur || cur.status !== "published" || !confirm("公開を取り下げて下書きに戻しますか？")) return;
    try {
        await api(`/api/posts/${cur.id}/unpublish`, { method: "POST", body: "{}" });
        cur.status = "draft";
        const item = posts.find((p) => p.id === cur!.id);
        if (item) Object.assign(item, { status: "draft", dirty: false });
        refreshStatus();
        renderFiles();
        toast("下書きに戻しました（公開ページは数分以内に消えます）");
    } catch (e) {
        toast(`失敗: ${esc((e as Error).message)}`, true);
    }
});
$("#m-delete").addEventListener("click", async () => {
    closeMenu();
    if (!cur) return;
    const title = R?.meta.title || cur.slug;
    if (!confirm(`「${title}」を削除しますか？\n下書き・公開版・履歴がすべて消えます。`)) return;
    try {
        clearTimeout(saveTimer);
        localDirty = false;
        await api(`/api/posts/${cur.id}`, { method: "DELETE" });
        posts = posts.filter((p) => p.id !== cur!.id);
        toast("削除しました");
        if (posts.length) await openPost(posts[0].id);
        else {
            showEmpty();
            renderFiles();
        }
    } catch (e) {
        toast(`削除に失敗: ${esc((e as Error).message)}`, true);
    }
});
const closeMenu = () => $<HTMLDetailsElement>("#more").removeAttribute("open");
document.addEventListener("click", (e) => {
    if (!(e.target as Element).closest("#more")) closeMenu();
});

// Re-render every published post with the current pipeline (e.g. after a theme change).
$("#rerender").addEventListener("click", async () => {
    const pub = posts.filter((p) => p.status === "published");
    if (!pub.length || !confirm(`公開中の ${pub.length} 件を現在の変換処理で作り直しますか？（本文は変わりません。共有カードも作り直します）`)) return;
    let n = 0;
    for (const p of pub) {
        try {
            const full = await api<Post>(`/api/posts/${p.id}`);
            const r = render(full.body_md);
            await api(`/api/posts/${p.id}/rerender`, { method: "POST", body: JSON.stringify({ html: r.html, toc: r.toc }) });
            await uploadOg(p.id, await drawOg(ogInput(r.meta, full.slug, full.published_at, r.readingMin)));
            n++;
        } catch (e) {
            toast(`${esc(p.slug)}: ${esc((e as Error).message)}`, true);
        }
    }
    toast(`再変換しました（${n}/${pub.length}）`);
});

/* ───────── publish flourish: particles flow from source into the rendered pane ───────── */
function emit() {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const cv = $<HTMLCanvasElement>("#emit");
    const g = cv.getContext("2d")!;
    const r = devicePixelRatio || 1;
    cv.width = innerWidth * r;
    cv.height = innerHeight * r;
    g.setTransform(r, 0, 0, r, 0, 0);
    const S = $(".src").getBoundingClientRect();
    const O = $("#outPane").getBoundingClientRect();
    const a = S.width ? S : new DOMRect(O.left, O.top, O.width * 0.3, O.height);
    const b = O.width ? O : S;
    const P = Array.from({ length: 420 }, () => ({
        x: a.left + Math.random() * a.width,
        y: a.top + Math.random() * a.height,
        tx: b.left + Math.random() * b.width,
        ty: b.top + Math.random() * b.height,
        d: Math.random() * 0.35,
        c: Math.random() < 0.75 ? "#7FE3FF" : "#F5A524",
    }));
    const t0 = performance.now();
    const f = (now: number) => {
        const t = (now - t0) / 1300;
        g.clearRect(0, 0, innerWidth, innerHeight);
        for (const p of P) {
            const k = Math.min(1, Math.max(0, (t - p.d) / 0.65));
            const e = k < 0.5 ? 4 * k ** 3 : 1 - (-2 * k + 2) ** 3 / 2;
            g.globalAlpha = (1 - k) * 0.9 + 0.05;
            g.fillStyle = p.c;
            g.fillRect(p.x + (p.tx - p.x) * e, p.y + (p.ty - p.y) * e - Math.sin(e * Math.PI) * 60, 2, 2);
        }
        if (t < 1.4) requestAnimationFrame(f);
        else g.clearRect(0, 0, innerWidth, innerHeight);
    };
    requestAnimationFrame(f);
}
function toast(html: string, err = false) {
    const el = document.createElement("div");
    el.className = "toast" + (err ? " err" : "");
    el.innerHTML = html;
    $("#toast").append(el);
    setTimeout(() => el.remove(), err ? 6000 : 3600);
}

/* ───────── layout: modes + draggable divider ───────── */
function setMode(m: string) {
    $("#shell").dataset.mode = m;
    $$("[data-mode]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.mode === m)));
    if (m !== "preview") requestAnimationFrame(() => highlight(ta.value));
}
$$(".seg button").forEach((b) => b.addEventListener("click", () => setMode(b.dataset.mode!)));
if (innerWidth < 760) setMode("write");
const dv = $("#divider");
dv.addEventListener("pointerdown", (e) => {
    dv.setPointerCapture(e.pointerId);
    dv.classList.add("drag");
    const side = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--side")) || 0;
    const move = (ev: PointerEvent) => {
        const w = innerWidth - side - 6;
        const f = Math.min(0.75, Math.max(0.25, (ev.clientX - side) / w));
        const sh = $("#shell").style;
        sh.setProperty("--l", f + "fr");
        sh.setProperty("--r", 1 - f + "fr");
        highlight(ta.value);
    };
    const up = () => {
        dv.classList.remove("drag");
        dv.removeEventListener("pointermove", move);
        dv.removeEventListener("pointerup", up);
    };
    dv.addEventListener("pointermove", move);
    dv.addEventListener("pointerup", up);
});
addEventListener("resize", () => highlight(ta.value));

/* ───────── boot ───────── */
(async () => {
    try {
        const cfg = await api<{ publicOrigin: string }>("/api/config");
        publicOrigin = cfg.publicOrigin.replace(/\/$/, "");
        $<HTMLAnchorElement>("#brand").href = publicOrigin + "/";
        posts = await api<ListItem[]>("/api/posts");
    } catch (e) {
        toast(`読み込みに失敗: ${esc((e as Error).message)}`, true);
    }
    renderFiles();
    const want = Number(location.hash.slice(1));
    const first = posts.find((p) => p.id === want) ?? posts[0];
    if (first) await openPost(first.id);
    else showEmpty();
    document.fonts?.ready.then(() => highlight(ta.value));
    loadHighlighter()
        .then(() => cur && doRender())
        .catch(() => toast("コードハイライトの読み込みに失敗（プレーン表示で続行）", true));
})();
