import { defineConfig } from "vite";

// `npm run dev:editor` serves the editor with HMR and proxies the API to `wrangler dev` (port 8788).
export default defineConfig({
    build: { outDir: "dist", emptyOutDir: true },
    server: {
        port: 5173,
        fs: { allow: ["../.."] }, // the preview imports public/notes-assets/notes.css
        proxy: Object.fromEntries(
            ["/api", "/img"].map((p) => [
                p,
                {
                    target: "http://localhost:8788",
                    changeOrigin: true,
                    // The Worker rejects cross-origin writes; the proxy is same-origin by construction.
                    configure: (proxy: any) => proxy.on("proxyReq", (req: any) => req.removeHeader("origin")),
                },
            ]),
        ),
    },
});
