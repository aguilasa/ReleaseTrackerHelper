# architecture

How the system is put together — layers, boundaries, and how data flows.

## Feature index pipeline
- **What:** `scripts/lib/linking.ts` holds pure functions (key extraction, PR/commit/release linking, gap detection, overview validation); `scripts/build-index.ts` only does I/O and writes `data/features.json` (stories grouped under epics) and `data/gaps.json`, merging hand-written `data/overviews.json`.
- **Why:** the pure module is unit-tested with small fixtures in `scripts/lib/linking.test.ts` and reused by later UI work; the build stays deterministic (no clock/env/network).
- **Where:** `scripts/lib/linking.ts`, `scripts/build-index.ts`, `npm run build:index`, `npm test`.
- **Learned:** every link carries `linkedBy` rules (`pr-title`, `pr-branch`, `commit-message`, `via-pull-request`, `release-pr-list`). Epic keys and unknown keys never link. Done epics without code are `info`, not gaps, because code only references stories.

## Web UI: hash routes, build-time data, pure search
- **What:** `src/` is a static React app. `src/data.ts` imports `data/features.json`, `gaps.json`, `releases.json` and `people.json` at build time; `src/router.ts` is a hand-written hash router (`#/`, `#/?q=`, `#/feature/:key`, `#/releases`, `#/gaps`, else not-found); `src/lib/search.ts` and `src/lib/releases.ts` are pure and unit-tested in `src/lib/*.test.ts`. `vite.config.ts` sets `base: "./"`.
- **Why:** must work on any static host from any subpath with no rewrites and no backend; keeping logic pure lets vitest cover search rules without a DOM.
- **Where:** `src/data.ts`, `src/router.ts`, `src/lib/`, `src/pages/`, `src/styles.css`.
- **Learned:** search query is written with `history.replaceState` (no history entry per keystroke, no `hashchange`), and `SearchPage` resyncs from the route object on every `hashchange` so Back restores results. The skip link's `href="#main"` would be parsed as a route, so its click handler prevents default and focuses `<main>`. Dates go through `formatDate` (UTC `toISOString`, null-safe).
