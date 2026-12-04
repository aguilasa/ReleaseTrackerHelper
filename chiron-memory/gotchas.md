# gotcha

A non-obvious pitfall or trap, learned the hard way.

## README text is parsed by check-data.ts
- **What:** `scripts/check-data.ts` finds the gap lists by searching for the phrases "PRs with no Jira key", "Done issues with no code" and "Merged PRs missing from every release" after `## Mock data`, and reads the backticked items in the paragraph after each.
- **Why:** keeps README and data in sync, but any new README text that repeats one of those phrases before the real list breaks `check:data`.
- **Where:** README.md, `scripts/check-data.ts` (`readmeList`).
- **Learned:** later README sections (e.g. "Feature index") must use different wording for the gap types, such as the `gaps.json` type names.
