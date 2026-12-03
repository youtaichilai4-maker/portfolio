// notes/ — reader behaviour. Plain script, no build step; served from the static export.
(() => {
    const $ = (s, r = document) => r.querySelector(s);
    const $$ = (s, r = document) => [...r.querySelectorAll(s)];
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const route = document.body.dataset.route;

    /* ── drift field (positions survive navigation via sessionStorage) ── */
    const cv = $("#field");
    if (cv) {
        const g = cv.getContext("2d");
        const KEY = "notes:field";
        let W = 0, H = 0, P = [];
        const fit = () => {
            const r = devicePixelRatio || 1;
            W = innerWidth; H = innerHeight;
            cv.width = W * r; cv.height = H * r;
            g.setTransform(r, 0, 0, r, 0, 0);
        };
        fit();
        try {
            const saved = JSON.parse(sessionStorage.getItem(KEY) || "null");
            if (Array.isArray(saved) && saved.length) P = saved.map((p) => ({ ...p, x: p.x * W, y: p.y * H }));
        } catch {}
        if (!P.length) P = Array.from({ length: 110 }, () => ({ x: Math.random() * W, y: Math.random() * H, s: 0.2 + Math.random() * 0.8, a: Math.random() }));
        addEventListener("resize", fit);
        addEventListener("pagehide", () => {
            sessionStorage.setItem(KEY, JSON.stringify(P.map((p) => ({ ...p, x: p.x / W, y: p.y / H }))));
        });
        const speed = route === "note" ? 0.25 : 0.35;
        const frame = () => {
            g.clearRect(0, 0, W, H);
            for (const p of P) {
                if (!reduce) {
                    p.x += speed * p.s + (Math.random() - 0.5) * 0.3;
                    p.y += (Math.random() - 0.5) * 0.3;
                    if (p.x > W + 4) p.x = -4;
                    if (p.y < 0) p.y = H;
                    if (p.y > H) p.y = 0;
                }
                g.fillStyle = p.a < 0.25 ? `rgba(245,165,36,${0.25 + p.s * 0.35})` : `rgba(127,227,255,${0.2 + p.s * 0.35})`;
                const sz = 1.4 * p.s + 0.4;
                g.fillRect(p.x, p.y, sz, sz);
            }
            if (!reduce && !document.hidden) requestAnimationFrame(frame);
        };
        document.addEventListener("visibilitychange", () => { if (!document.hidden && !reduce) requestAnimationFrame(frame); });
        frame();
    }

    /* ── title morph across documents ── */
    const LAST = "notes:last";
    const clearNames = () => $$(".r-title").forEach((t) => (t.style.viewTransitionName = ""));
    $$(".row").forEach((a) =>
        a.addEventListener("click", () => {
            clearNames();
            a.querySelector(".r-title").style.viewTransitionName = "post-title";
            sessionStorage.setItem(LAST, a.dataset.slug);
        }),
    );
    const title = $(".post-title");
    if (title) sessionStorage.setItem(LAST, title.dataset.slug);
    addEventListener("pagereveal", (e) => {
        if (route !== "index" || !e.viewTransition) return;
        const row = $(`.row[data-slug="${CSS.escape(sessionStorage.getItem(LAST) || "")}"]`);
        if (row) {
            row.querySelector(".r-title").style.viewTransitionName = "post-title";
            e.viewTransition.finished.finally(clearNames);
        }
    });
    addEventListener("pageshow", (e) => { if (e.persisted) clearNames(); });

    /* ── index: preview pane ── */
    const peekBody = $("#peek-body");
    if (peekBody) {
        let cur = null;
        const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
        const show = (a) => {
            if (!a || a === cur) return;
            cur = a;
            peekBody.classList.add("swap");
            setTimeout(() => {
                const d = a.dataset;
                $("#peek-file").textContent = `preview — notes/${d.slug}.md`;
                peekBody.innerHTML = `<div class="peek-meta"><b>note</b> · ${esc(d.date)} · ${esc(d.min)} min</div><h3>${esc(d.title)}</h3><p>${esc(d.summary)}</p><div class="peek-foot">${esc(d.tags)}　↵ open</div>`;
                peekBody.classList.remove("swap");
            }, 160);
        };
        $$(".row").forEach((a) => {
            a.addEventListener("mouseenter", () => show(a));
            a.addEventListener("focus", () => show(a));
        });
        const last = $(`.row[data-slug="${CSS.escape(sessionStorage.getItem(LAST) || "")}"]`);
        show(last || $(".row"));
    }

    /* ── note: reading progress ── */
    const bar = $("#progress"), cmp = $("#compile b");
    if (route === "note" && bar) {
        const onScroll = () => {
            const max = document.documentElement.scrollHeight - innerHeight;
            const r = max > 0 ? Math.min(scrollY / max, 1) : 0;
            bar.style.transform = `scaleX(${r})`;
            cmp.textContent = r >= 0.995 ? "done ✓" : Math.round(r * 100) + "%";
        };
        addEventListener("scroll", onScroll, { passive: true });
        onScroll();
    }

    /* ── note: table of contents ── */
    const tocLinks = $$(".toc a[data-id]");
    if (tocLinks.length) {
        const io = new IntersectionObserver(
            (es) => es.forEach((e) => {
                if (e.isIntersecting) tocLinks.forEach((a) => a.classList.toggle("on", a.dataset.id === e.target.id));
            }),
            { rootMargin: "-20% 0px -70% 0px" },
        );
        tocLinks.forEach((a) => {
            const h = document.getElementById(a.dataset.id);
            if (h) io.observe(h);
            a.addEventListener("click", (e) => {
                e.preventDefault();
                h?.scrollIntoView({ behavior: reduce ? "auto" : "smooth" });
                history.replaceState(null, "", "#" + a.dataset.id);
            });
        });
    }

    /* ── figures: source toggle, reload, auto height; code copy ── */
    document.addEventListener("click", (e) => {
        const t = e.target.closest("button");
        if (!t) return;
        if (t.matches("[data-fig-src]")) {
            const fig = t.closest(".hfig");
            t.setAttribute("aria-expanded", String(fig.classList.toggle("show-src")));
        } else if (t.matches("[data-fig-reload]")) {
            const f = t.closest(".hfig").querySelector("iframe");
            f.srcdoc = f.srcdoc;
        } else if (t.matches("[data-copy]")) {
            const code = t.closest(".code").querySelector("pre").innerText;
            navigator.clipboard?.writeText(code).then(() => {
                t.textContent = "copied";
                setTimeout(() => (t.textContent = "copy"), 1200);
            });
        }
    });
    /* ── images: tap to open at full resolution (phones can't read a shrunk screenshot) ── */
    const imgs = $$(".imgf img");
    if (imgs.length) {
        imgs.forEach((img) => {
            const cap = img.parentElement.querySelector(".cap");
            if (cap) cap.insertAdjacentHTML("beforeend", '<span class="zoom-hint">⤢ タップで拡大</span>');
        });
        const z = document.createElement("div");
        z.className = "zoom";
        z.setAttribute("role", "dialog");
        z.setAttribute("aria-modal", "true");
        z.setAttribute("aria-label", "画像を拡大表示");
        z.innerHTML = '<div class="zoom-bar"><span>タップで等倍 / 全体を切り替え</span><button type="button">閉じる ✕</button></div><img alt="">';
        document.body.append(z);
        const zi = z.querySelector("img");
        const close = () => {
            z.classList.remove("open", "actual");
            document.documentElement.style.overflow = "";
        };
        z.querySelector("button").addEventListener("click", close);
        addEventListener("keydown", (e) => { if (e.key === "Escape" && z.classList.contains("open")) close(); });
        zi.addEventListener("click", () => {
            // natural size in CSS px (screenshots are usually taken at 2x)
            zi.style.width = z.classList.toggle("actual") ? Math.round(zi.naturalWidth / Math.min(devicePixelRatio || 1, 2)) + "px" : "";
        });
        imgs.forEach((img) =>
            img.addEventListener("click", () => {
                zi.src = img.currentSrc || img.src;
                zi.alt = img.alt;
                zi.style.width = "";
                z.classList.add("open");
                z.scrollTo(0, 0);
                document.documentElement.style.overflow = "hidden";
                z.querySelector("button").focus();
            }),
        );
    }

    // Figures run in opaque-origin iframes; they may only report their height.
    addEventListener("message", (e) => {
        const d = e.data;
        if (!d || typeof d.__fig !== "string") return;
        const f = $$("iframe[data-fig]").find((x) => x.contentWindow === e.source);
        if (f) f.style.height = Math.min(Math.max(Number(d.h) || 0, 60), 1600) + "px";
    });
})();
