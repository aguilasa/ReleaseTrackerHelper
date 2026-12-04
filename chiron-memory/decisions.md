# decision

A choice made and the reasoning behind it — the path taken over the alternatives.

## Traceability gaps are pinned by key/number, not chosen randomly
- **What:** the `GAPS` constant in `scripts/generate-data.ts` names the 6 keyless PRs, the 3 Done issues without code and the 2 merged-but-unreleased PRs; the generator turns those PR slots into keyless chores, never creates code for those issues and leaves those PRs out of release grouping. It fails loudly if a listed PR does not exist or has the wrong state.
- **Why:** demos and future linking logic need stable, documented gaps; README lists them and `npm run check:data` fails if README and data disagree.
- **Where:** `scripts/generate-data.ts` (`GAPS`), `scripts/check-data.ts`, README "Mock data".
- **Learned:** PR numbers come from sorting story slots by creation time, so changing story start days or PR counts renumbers PRs and can silently move a gap onto another story; keep a Done story with ≥1 keyed PR after conversion (the check script catches a 4th Done-without-code issue). Releases are built by splitting each repo's merged PRs into 10 contiguous groups (tag a few hours after the group's last merge, before the next), so no release is ever empty.
