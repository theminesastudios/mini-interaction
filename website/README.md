# mini-interactions website

Documentation and visual builder for [`mini-interactions`](https://github.com/theminesastudios/mini-interactions), with the production [`mini-app`](https://github.com/theminesastudios/mini-app) template as the reference implementation.

## Stack

- React + TypeScript + Vite
- shadcn/ui components and Tailwind CSS
- React Flow for the interaction builder
- Lucide icons

## Run locally

```bash
npm install
npm run dev
```

Open `http://localhost:4173/`. The visual builder is available at `http://localhost:4173/#/builder`.

## Validate

```bash
npm run build
```

## Contents

- `src/pages/DocsPage.tsx` — dark, app-style documentation shell with search, grouped navigation, mobile drawer, and scrollspy.
- `src/pages/BuilderPage.tsx` — functional visual interaction builder with draggable nodes, connections, inspector editing, local persistence, JSON export, and generated TypeScript preview.
- `src/data/docsSections.ts` — structured documentation content covering the current mini-interactions runtime, platform modules, setup path, and API reference.
- `src/components/ui/` — shadcn/ui component source.
- `public/assets/` — icons and static assets.

## Deployment

Cloudflare Workers deployment is configured in `wrangler.jsonc`. Production deploys use the `production` environment and the `mini-interactions.theminesa.studio` custom domain; `wrangler.redirect.jsonc` keeps the legacy singular hostname as a redirect to the plural domain. GitHub Actions creates Workers Previews for same-repository pull requests that touch `website/`.

```bash
npm run deploy
npm run deploy:preview
```
