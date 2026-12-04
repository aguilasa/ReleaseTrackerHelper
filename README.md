# ReleaseTrackerHelper
AI-powered release tracker: owner, Jira card, repo/PRs, release and overview for every feature. Taller CVS Hackathon 2026 PoC (mock data).

## What it is

A static web app that answers "who built feature X, when did it ship, which Jira card and PRs?" in seconds instead of searching Jira, Git and chats. It reads the feature index (`data/features.json`), the traceability report (`data/gaps.json`) and the mock releases at build time; there is no backend, no runtime fetch and no authentication. This is a proof of concept on fictional data: the Jira key is shown as a link but Jira is not connected.

Pages (hash routes, so they work on any static host, from any subpath, with no server rewrites):

- `#/` **Search**: one box that filters features as you type by title, Jira key, person (owner or contributor, name or handle), repo or release version. Every word must match; an exact Jira key is listed first. The query is kept in the URL (`#/?q=…`), so Back from a feature restores the results.
- `#/feature/PP-107` **Feature page**: owner and top contributors, Jira key, status, epic, AI overview, repos, PRs (state, merge date, `linkedBy` rules), releases and first and last activity. A story with no code says so explicitly; an unknown key shows a "feature not found" page.
- `#/releases` **Releases**: every release grouped by month, newest first, with the features it shipped and a count of PRs not linked to any feature.
- `#/gaps` **Gaps**: counts per gap type from `gaps.json`, a table of every gap and a separate info section.

All dates are shown in UTC. The search (`src/lib/search.ts`) and timeline grouping (`src/lib/releases.ts`) are pure functions covered by `npm test`.

## Run the app

```bash
npm install
npm run dev            # Vite dev server at http://localhost:5173
npm run build          # type-check and build the static site to dist/
npm run preview        # serve dist/ locally
npm test               # vitest: linking logic, search and releases timeline
```

`dist/` uses relative asset paths, so it can be copied to any folder of any static file server (for example `https://example.org/tools/tracker/`) and every route opens directly or on reload.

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

## Feature index

`npm run build:index` runs `scripts/build-index.ts`, which reads the six mock data files plus `data/overviews.json` and writes two files. The linking logic lives in `scripts/lib/linking.ts` and is covered by `npm test` (vitest). The build makes no network or LLM calls, reads no clock, locale or time zone, and keeps dates exactly as the UTC ISO strings in the data, so running it twice gives byte-identical files.

| File | Contents |
| --- | --- |
| `data/features.json` | `{ "epics": [...] }`: every epic with its stories as feature records (epics themselves are not features). Each feature has `key`, `title`, `epic` {key, title}, `status`, `owner` (Jira assignee), `contributors`, `repos`, `pullRequests`, `commitCount`, `commits`, `firstActivity`, `lastActivity`, `releases`, `shippedIn` and `overview`. |
| `data/gaps.json` | `counts`, `gaps` (each with a `type` and references to the PR or issue affected) and `info` entries. |
| `data/overviews.json` | A 2-3 sentence plain-English overview per feature, keyed by Jira key. Written by hand (by the agent that built the index) from the Jira description, the PR titles and the release notes, and committed as data. |

### Linking rules

Every link in `features.json` carries a `linkedBy` list naming the rule(s) that produced it:

- **Key extraction:** a Jira key is any match of `[A-Z]+-\d+`. Keys that are not in `jira.json` are ignored, and keys of epics never link to anything, so neither creates a feature.
- `pr-title`, `pr-branch`, `commit-message` (on a PR): the story key appears in the PR title, in its branch name, or in the message of one of the PR's own commits. A PR links to every story key found in any of these.
- `commit-message` (on a commit): the story key appears in the commit's own message, whether or not the commit belongs to a PR.
- `via-pull-request` (on a commit): the commit belongs to a PR linked to the story. A commit that matches both ways is listed and counted once, with both rules.
- `release-pr-list` (on a release): the release's `pullRequests` list contains one of the feature's PRs, matched by repo and PR number. Each release entry lists which of the feature's PRs it shipped.

Derived fields:

- `contributors`: commit authors (one per linked commit) and PR reviewers (one per linked PR they reviewed), ranked by `total`, ties broken by handle.
- `firstActivity` / `lastActivity`: earliest and latest of the linked commit dates and the PRs' `createdAt` / `mergedAt`; `null` when the story has no code.
- `shippedIn`: the earliest release by date (ties by repo) that lists any of the feature's PRs; `null` when none is released.
- A story with no PR or commit still gets a record with empty lists, `commitCount` 0 and no activity dates.
- Order is stable: epics and features by key number, PRs by repo (as in `repos.json`) then number, commits by date then sha, releases by date then repo.

### Gap types

- `merged-pr-without-jira-key`: a merged PR with no existing Jira key in its title, branch or any of its commits.
- `done-story-without-code`: a Done story that no PR (title or branch) or commit mentions.
- `merged-pr-not-in-release`: a merged PR that no release lists.

Open PRs are never gaps. Done epics that no code mentions go to `info` as `done-epic-without-code`, because code references stories, not epics. With the committed mock data the report holds exactly the 11 gaps listed under "Intentional traceability gaps" and 2 info entries (`PP-101`, `PP-103`).

### Adding or updating an overview

1. Edit `data/overviews.json`: one entry per Jira story key, 2-3 sentences, each ending in `.`, `!` or `?`. Avoid abbreviations with a full stop followed by a space (they count as a sentence end), and use only the fictional names from `data/people.json`.
2. Run `npm run build:index`. It stops with a message naming the key if a story has no overview, if an overview has fewer than 2 or more than 3 sentences, or if a key is not a story.
3. Commit `data/overviews.json` together with the regenerated `data/features.json`.

When the mock data is regenerated with new or renamed stories, add or remove the matching overviews the same way.
