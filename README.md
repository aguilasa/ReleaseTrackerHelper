# ReleaseTrackerHelper
AI-powered release tracker: owner, Jira card, repo/PRs, release and overview for every feature. Taller CVS Hackathon 2026 PoC (mock data).

## Getting started

```bash
npm install
npm run dev            # Vite dev server with a placeholder page
npm run build          # type-check and build to dist/
```

## Mock data

Everything in `data/` is **fictional**: a made-up "Pharmacy Portal" product, made-up people and made-up repositories. No real company, person, e-mail address or secret appears anywhere. The files are committed, so the demo works without running anything.

| File | Contents |
| --- | --- |
| `data/people.json` | 10 people: `handle`, `name`, `team` (Product, Web, API, Notifications) and `role`. Every other file refers to people by `handle`. |
| `data/repos.json` | The 3 repositories: `portal-web`, `portal-api` and `notifications-service`, with the owning team. |
| `data/jira.json` | 30 issues `PP-101`…`PP-130` shaped like a Jira export: 6 epics (`PP-101`…`PP-106`) and 24 stories. Fields: `key`, `type`, `summary`, `description`, `status` (To Do, In Progress, In Review, Done), `assignee`, `reporter`, `epicKey`, `labels`, `components`, `created`, `resolved` (only for Done). |
| `data/commits.json` | ~200 commits over the 3 repos from January to December 2025: `sha`, `repo`, `author`, `date`, `message`, `branch`. Most messages start with a Jira key (`PP-123: add …`); review fix-ups, chores and `chore(release): vX.Y.Z` commits on `main` carry none. |
| `data/pull_requests.json` | 60 PRs: `number` (unique per repo), `repo`, `title`, `author`, `reviewers` (never the author), `state` (`merged` or `open`), `createdAt`, `mergedAt` (`null` while open), `branch` (`feature/PP-123-…`) and `commits` (shas from `commits.json`). |
| `data/releases.json` | 10 releases per repo: `repo`, `tag` (increasing semver), `date`, `pullRequests` (numbers of the merged PRs it ships) and short `notes`. |

All dates are UTC ISO-8601 strings. Every merged PR ships in exactly one release dated after its merge, apart from the gaps below. Three PRs are still open (`portal-web #157`, `portal-api #100`, `notifications-service #33`); they are work in progress, not gaps.

### Intentional traceability gaps

These are fixed by key and number in `GAPS` at the top of `scripts/generate-data.ts`, so they are the same on every run. Linking logic should detect them.

PRs with no Jira key (title, branch and all commits):

`portal-web #146`, `portal-web #149`, `portal-api #78`, `portal-api #91`, `notifications-service #20`, `notifications-service #26`

Done issues with no code (no PR or commit mentions the key):

`PP-110`, `PP-118`, `PP-129`

Merged PRs missing from every release:

`portal-web #153`, `portal-api #85`

### Regenerating and checking

```bash
npm run generate:data   # rewrites data/*.json
npm run check:data      # validates counts, references, dates and the gaps above
```

The generator is deterministic: a fixed seed and a fixed start date (2025-01-06 UTC), no system clock, locale or time zone. Running it on any machine, day or `TZ` gives byte-identical files, so `git diff` stays empty after regenerating. `check:data` also fails if the gap lists in this README no longer match the data.
