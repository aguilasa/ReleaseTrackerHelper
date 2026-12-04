# gotcha

A non-obvious pitfall or trap, learned the hard way.

## README text is parsed by check-data.ts
- **What:** `scripts/check-data.ts` finds the gap lists by searching for the phrases "PRs with no Jira key", "Done issues with no code" and "Merged PRs missing from every release" after `## Mock data`, and reads the backticked items in the paragraph after each.
- **Why:** keeps README and data in sync, but any new README text that repeats one of those phrases before the real list breaks `check:data`.
- **Where:** README.md, `scripts/check-data.ts` (`readmeList`).
- **Learned:** later README sections (e.g. "Feature index") must use different wording for the gap types, such as the `gaps.json` type names.

## Unassigned stories have `owner: null` in features.json
- **What:** To Do stories PP-114, PP-126 and PP-130 have no Jira assignee, so `owner` is `null`, not a handle.
- **Why:** calling string methods on it crashes search and pages.
- **Where:** `src/lib/types.ts` (`owner: string | null`), `src/lib/search.ts`, `SearchPage`/`FeaturePage` ("Unassigned").
- **Learned:** the build-index docs say `owner` is the Jira assignee; check nullable fields against the real data, not the README table.
