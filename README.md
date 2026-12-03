# Portfolio Website

A high-performance, visually stunning single-page portfolio website built with Next.js 14+ (App Router), TypeScript, Tailwind CSS, Framer Motion, and React Three Fiber.

## Tech Stack

- **Framework:** Next.js 14+ (App Router)
- **Language:** TypeScript
- **Styling:** Tailwind CSS
- **Animation:** Framer Motion
- **3D / particles:** @react-three/fiber + three (GPU drift field), plus hand-rolled 2D canvas particle physics for the hero/section titles
- **Smooth scroll:** lenis
- **Icons:** lucide-react

## Design Concept

- **Theme:** "Markdown source → rendered output" — the whole site reads as a split-pane editor, dark mode only
- **Colors:** Slate-ink background (#0B0D10), Cyan (#7FE3FF), Amber (#F5A524)
- **Typography:** Fraunces (display serif), Inter Tight (body/UI), JetBrains Mono (code, labels, timestamps)
- **Visual Effects:** Drift-diffusion particle physics — the hero title assembles from a 2D canvas particle simulation with pointer-reactive spring physics, while an ambient R3F/GPU particle field (`DriftField`) drifts in the background, mounted only when its section is in view

## Getting Started

First, install the dependencies:

```bash
npm install
```

Then, run the development server:

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

## Build for Production

```bash
npm run build
npm start
```

## Project Structure

```
portfolio/
├── app/
│   ├── components/      # React components
│   ├── data.ts         # Content data
│   ├── globals.css     # Global styles
│   ├── layout.tsx      # Root layout
│   └── page.tsx        # Main page
├── public/             # Static assets
└── package.json        # Dependencies
```






## notes/ (articles)

Articles live in **Cloudflare D1** (text) and **R2** (images) — never in this repository.

```
workers/site    public Worker: serves the static export (out/) + /notes from D1, read-only
workers/admin   admin Worker: Markdown editor + write API, on its own hostname behind Cloudflare Access
migrations/     D1 schema (shared by both Workers)
public/notes-assets/  reader CSS/JS (shipped with the static export)
```

- Markdown is rendered **in the editor** (marked + KaTeX + Shiki) and stored as HTML, so the public Worker only reads a row and fills a template.
- Supported in posts: GFM, `$…$` / `$$…$$`, fenced code, `^[sidenote]`, `:::note … :::`, images (paste / drop → R2), and
  ` ```html-figure caption="…" ` blocks, which run in a sandboxed iframe (`allow-scripts`, no same-origin).
- Public pages are edge-cached with stale-while-revalidate (fresh for 5 min). The Cache API only works on a custom domain; on `*.workers.dev` every request reads D1 (well within the free tier).
- Autosave writes only `draft_md`; the public page changes only on **publish**.

### Local development

```bash
cp workers/admin/.dev.vars.example workers/admin/.dev.vars   # localhost-only auth bypass
npm run db:migrate:local
npm run notes:site     # http://localhost:8787  (portfolio + /notes)
npm run notes:admin    # http://localhost:8788  (editor)   — or `npm run notes:editor` for Vite HMR on :5173
```

### First deploy

```bash
npx wrangler login
npx wrangler d1 create portfolio-notes            # paste database_id into BOTH workers/*/wrangler.jsonc
npx wrangler r2 bucket create portfolio-notes-images
npm run db:migrate
npm run deploy:site                               # → https://portfolio.<account>.workers.dev
npm run deploy:admin                              # → https://portfolio-admin.<account>.workers.dev
```

Then lock the admin hostname to a single Google account:

1. Zero Trust dashboard (free plan) → pick a team name → *Settings › Authentication*: add **Google** as a login method (One-time PIN to the same address also works).
2. *Workers & Pages › portfolio-admin › Settings › Domains & Routes*: enable **Cloudflare Access** on the `workers.dev` route (or, with a custom domain, create a *Self-hosted* Access application for `admin.<domain>`). Disable *Preview URLs* for this Worker.
3. Edit the Access application's policy: **Allow → Include → Emails → your address**.
4. Put the application's *AUD tag* in `ACCESS_AUD`, `<team>.cloudflareaccess.com` in `ACCESS_TEAM_DOMAIN`, and the public site's URL in `PUBLIC_ORIGIN` (`workers/admin/wrangler.jsonc`), then:

```bash
npx wrangler secret put ADMIN_EMAIL -c workers/admin/wrangler.jsonc   # your address; kept out of git
npm run deploy:admin
```

The admin Worker verifies the Access JWT (issuer, audience, email) on every request, static files included, and answers **404** otherwise — if Access is ever misconfigured it fails closed.
