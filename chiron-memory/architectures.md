# architecture

How the system is put together — layers, boundaries, and how data flows.

## Feature index pipeline
- **What:** `scripts/lib/linking.ts` holds pure functions (key extraction, PR/commit/release linking, gap detection, overview validation); `scripts/build-index.ts` only does I/O and writes `data/features.json` (stories grouped under epics) and `data/gaps.json`, merging hand-written `data/overviews.json`.
- **Why:** the pure module is unit-tested with small fixtures in `scripts/lib/linking.test.ts` and reused by later UI work; the build stays deterministic (no clock/env/network).
- **Where:** `scripts/lib/linking.ts`, `scripts/build-index.ts`, `npm run build:index`, `npm test`.
- **Learned:** every link carries `linkedBy` rules (`pr-title`, `pr-branch`, `commit-message`, `via-pull-request`, `release-pr-list`). Epic keys and unknown keys never link. Done epics without code are `info`, not gaps, because code only references stories.
