# config

Setup and configuration — env vars, flags, how to run the project.

## npm scripts
- **What:** `dev` (Vite), `build` (`tsc -b && vite build`; type-checks `src/`, `scripts/` and `vite.config.ts`), `generate:data` (tsx generator), `check:data` (validates counts, cross-references, dates, gaps and README gap lists; exit 1 on any violation).
- **Why:** static site, no backend; data in `data/*.json` imported directly by the React app.
- **Where:** `package.json`, `tsconfig.app.json` (src), `tsconfig.node.json` (scripts + vite config).
- **Learned:** `index.html` carries `<link rel="icon" href="data:,">` so the dev page loads with zero console errors (no favicon 404).
