# convention

A rule the codebase follows — naming, patterns, and where things live.

## Mock data generator must stay byte-deterministic
- **What:** `scripts/generate-data.ts` uses only a seeded PRNG (mulberry32, `SEED`) and offsets from a fixed `START_MS` (2025-01-06 UTC), formats dates with `toISOString()`, sorts with explicit `<`/`>` comparators and writes `JSON.stringify(v, null, 2) + "\n"`. No `Date.now()`, argument-less `new Date()`, `toLocale*`, `Intl`, `localeCompare` or env vars.
- **Why:** the committed `data/*.json` must equal a fresh `npm run generate:data` on any machine, day or `TZ`; `localeCompare` and local-time formatting differ by locale/zone.
- **Where:** `scripts/generate-data.ts`, output in `data/`.
- **Learned:** verified by sha256 across `TZ=Pacific/Auckland`, `TZ=America/Los_Angeles` and a `--require` preload that shifts `Date` to 2031. Every extra `rand()` call shifts all later values, so after any generator edit regenerate, re-run `npm run check:data` and commit the JSON.

## Overviews are data, validated by sentence count
- **What:** `data/overviews.json` maps every Jira story key to a 2-3 sentence overview; `validateOverviews` splits sentences on `.`/`!`/`?` followed by whitespace and `build:index` fails naming the key when one is missing, out of range, or for a non-story key.
- **Why:** no LLM/API calls at build time; overviews are written once and committed.
- **Where:** `data/overviews.json`, `scripts/lib/linking.ts` (`countSentences`, `validateOverviews`).
- **Learned:** avoid "e.g. " style abbreviations in overviews (miscounted as a sentence end); version tags like `v1.3.0` are fine because their dots are not followed by a space. Use no person names beyond `data/people.json`.
