/**
 * Pure linking logic: turns the mock data (Jira, commits, PRs, releases)
 * into one record per Jira story plus a traceability gaps report.
 *
 * No I/O, clock, locale or time zone: callers pass the parsed data in and
 * get plain objects back, sorted by stable keys so output is byte-identical.
 */

// ---------------------------------------------------------------------------
// Input shapes (as written by scripts/generate-data.ts)
// ---------------------------------------------------------------------------

export interface Person { handle: string; name: string; team: string; role: string }
export interface Repo { name: string }
export interface JiraIssue {
  key: string;
  type: "Epic" | "Story" | string;
  summary: string;
  description: string;
  status: string;
  assignee: string | null;
  reporter: string;
  epicKey: string | null;
  labels: string[];
  components: string[];
  created: string;
  resolved: string | null;
}
export interface Commit { sha: string; repo: string; author: string; date: string; message: string; branch: string }
export interface PullRequest {
  number: number;
  repo: string;
  title: string;
  author: string;
  reviewers: string[];
  state: "merged" | "open" | string;
  createdAt: string;
  mergedAt: string | null;
  branch: string;
  commits: string[];
}
export interface Release { repo: string; tag: string; date: string; pullRequests: number[]; notes: string }

export interface Dataset {
  people: Person[];
  repos: Repo[];
  jira: JiraIssue[];
  commits: Commit[];
  pullRequests: PullRequest[];
  releases: Release[];
}

// ---------------------------------------------------------------------------
// Link rules
// ---------------------------------------------------------------------------

/** Why something is attached to a feature. */
export type LinkRule =
  | "pr-title" // the story key appears in the PR title
  | "pr-branch" // the story key appears in the PR branch name
  | "commit-message" // the story key appears in a commit message
  | "via-pull-request" // the commit belongs to a PR linked to the story
  | "release-pr-list"; // the release lists a PR linked to the story

const RULE_ORDER: LinkRule[] = ["pr-title", "pr-branch", "commit-message", "via-pull-request", "release-pr-list"];
const sortRules = (rules: Iterable<LinkRule>): LinkRule[] =>
  [...new Set(rules)].sort((a, b) => RULE_ORDER.indexOf(a) - RULE_ORDER.indexOf(b));

// ---------------------------------------------------------------------------
// Ordering helpers (no localeCompare: it depends on the locale)
// ---------------------------------------------------------------------------

export const cmp = (a: string | number, b: string | number): number => (a < b ? -1 : a > b ? 1 : 0);

/** Orders Jira keys by project, then by number as a number (PP-99 before PP-101). */
export function compareKeys(a: string, b: string): number {
  const [pa, na] = splitKey(a);
  const [pb, nb] = splitKey(b);
  return cmp(pa, pb) || cmp(na, nb);
}
function splitKey(key: string): [string, number] {
  const dash = key.lastIndexOf("-");
  return [key.slice(0, dash), Number(key.slice(dash + 1))];
}

export const prRef = (repo: string, number: number) => `${repo}#${number}`;

// ---------------------------------------------------------------------------
// Key extraction
// ---------------------------------------------------------------------------

const KEY_PATTERN = /[A-Z]+-\d+/g;

/** Every distinct Jira-shaped key in `text`, in order of first appearance. */
export function extractKeys(text: string): string[] {
  return [...new Set(text.match(KEY_PATTERN) ?? [])];
}

/**
 * Story keys a PR is linked to, with the rules that found each key.
 * Keys not in jira.json, and keys of epics, are ignored.
 */
export function linkPullRequest(
  pr: PullRequest,
  commitBySha: Map<string, Commit>,
  storyKeys: Set<string>,
): Map<string, Set<LinkRule>> {
  const links = new Map<string, Set<LinkRule>>();
  const add = (text: string, rule: LinkRule) => {
    for (const key of extractKeys(text)) {
      if (!storyKeys.has(key)) continue;
      if (!links.has(key)) links.set(key, new Set());
      links.get(key)!.add(rule);
    }
  };
  add(pr.title, "pr-title");
  add(pr.branch, "pr-branch");
  for (const sha of pr.commits) {
    const commit = commitBySha.get(sha);
    if (commit) add(commit.message, "commit-message");
  }
  return links;
}

/** Whether the PR's title, branch or any of its commits mentions a key that exists in jira.json. */
export function hasValidKey(pr: PullRequest, commitBySha: Map<string, Commit>, issueKeys: Set<string>): boolean {
  const texts = [pr.title, pr.branch, ...pr.commits.map((s) => commitBySha.get(s)?.message ?? "")];
  return texts.some((t) => extractKeys(t).some((k) => issueKeys.has(k)));
}

// ---------------------------------------------------------------------------
// PR -> release mapping
// ---------------------------------------------------------------------------

/** Maps "repo#number" to every release whose PR list contains it, earliest first. */
export function mapPullRequestsToReleases(releases: Release[]): Map<string, Release[]> {
  const map = new Map<string, Release[]>();
  for (const release of releases) {
    for (const number of release.pullRequests) {
      const ref = prRef(release.repo, number);
      if (!map.has(ref)) map.set(ref, []);
      map.get(ref)!.push(release);
    }
  }
  for (const list of map.values()) list.sort(compareReleases);
  return map;
}

export const compareReleases = (a: Release, b: Release): number =>
  cmp(a.date, b.date) || cmp(a.repo, b.repo) || cmp(a.tag, b.tag);

// ---------------------------------------------------------------------------
// Feature records
// ---------------------------------------------------------------------------

export interface FeaturePullRequest {
  repo: string;
  number: number;
  title: string;
  state: string;
  mergedAt: string | null;
  linkedBy: LinkRule[];
}
export interface FeatureCommit { sha: string; repo: string; date: string; linkedBy: LinkRule[] }
export interface FeatureRelease {
  repo: string;
  version: string;
  date: string;
  pullRequests: number[];
  linkedBy: LinkRule[];
}
export interface Contributor {
  handle: string;
  name: string;
  commits: number;
  reviews: number;
  total: number;
}
export interface Feature {
  key: string;
  title: string;
  epic: { key: string; title: string } | null;
  status: string;
  owner: string | null;
  contributors: Contributor[];
  repos: string[];
  pullRequests: FeaturePullRequest[];
  commitCount: number;
  commits: FeatureCommit[];
  firstActivity: string | null;
  lastActivity: string | null;
  releases: FeatureRelease[];
  shippedIn: { repo: string; version: string; date: string } | null;
  overview: string;
}

export interface EpicGroup {
  key: string | null;
  title: string | null;
  status: string | null;
  features: Feature[];
}

export function buildFeatures(data: Dataset, overviews: Record<string, string> = {}): Feature[] {
  const stories = data.jira.filter((i) => i.type === "Story");
  const storyKeys = new Set(stories.map((s) => s.key));
  const issueByKey = new Map(data.jira.map((i) => [i.key, i]));
  const personByHandle = new Map(data.people.map((p) => [p.handle, p]));
  const commitBySha = new Map(data.commits.map((c) => [c.sha, c]));
  const releasesByPr = mapPullRequestsToReleases(data.releases);
  const repoOrder = data.repos.map((r) => r.name);
  const repoIndex = (name: string) => {
    const i = repoOrder.indexOf(name);
    return i < 0 ? repoOrder.length : i;
  };

  // story key -> PRs (with rules)
  const prsByStory = new Map<string, { pr: PullRequest; rules: Set<LinkRule> }[]>();
  for (const pr of data.pullRequests) {
    for (const [key, rules] of linkPullRequest(pr, commitBySha, storyKeys)) {
      if (!prsByStory.has(key)) prsByStory.set(key, []);
      prsByStory.get(key)!.push({ pr, rules });
    }
  }

  // story key -> commits (with rules); one entry per sha
  const commitsByStory = new Map<string, Map<string, Set<LinkRule>>>();
  const linkCommit = (key: string, sha: string, rule: LinkRule) => {
    if (!commitsByStory.has(key)) commitsByStory.set(key, new Map());
    const bySha = commitsByStory.get(key)!;
    if (!bySha.has(sha)) bySha.set(sha, new Set());
    bySha.get(sha)!.add(rule);
  };
  for (const commit of data.commits) {
    for (const key of extractKeys(commit.message)) if (storyKeys.has(key)) linkCommit(key, commit.sha, "commit-message");
  }
  for (const [key, list] of prsByStory) {
    for (const { pr } of list) for (const sha of pr.commits) if (commitBySha.has(sha)) linkCommit(key, sha, "via-pull-request");
  }

  const features = stories.map((story): Feature => {
    const prLinks = (prsByStory.get(story.key) ?? [])
      .slice()
      .sort((a, b) => cmp(repoIndex(a.pr.repo), repoIndex(b.pr.repo)) || cmp(a.pr.repo, b.pr.repo) || cmp(a.pr.number, b.pr.number));
    const pullRequests = prLinks.map(({ pr, rules }) => ({
      repo: pr.repo,
      number: pr.number,
      title: pr.title,
      state: pr.state,
      mergedAt: pr.mergedAt,
      linkedBy: sortRules(rules),
    }));

    const commits = [...(commitsByStory.get(story.key) ?? new Map<string, Set<LinkRule>>())]
      .map(([sha, rules]) => {
        const c = commitBySha.get(sha)!;
        return { sha, repo: c.repo, date: c.date, linkedBy: sortRules(rules) };
      })
      .sort((a, b) => cmp(a.date, b.date) || cmp(a.sha, b.sha));

    // Releases that list one of the feature's PRs.
    const releaseMap = new Map<string, { release: Release; prs: Set<number> }>();
    for (const { pr } of prLinks) {
      for (const release of releasesByPr.get(prRef(pr.repo, pr.number)) ?? []) {
        const id = `${release.repo}@${release.tag}`;
        if (!releaseMap.has(id)) releaseMap.set(id, { release, prs: new Set() });
        releaseMap.get(id)!.prs.add(pr.number);
      }
    }
    const releases = [...releaseMap.values()]
      .sort((a, b) => compareReleases(a.release, b.release))
      .map(({ release, prs }) => ({
        repo: release.repo,
        version: release.tag,
        date: release.date,
        pullRequests: [...prs].sort(cmp),
        linkedBy: ["release-pr-list"] as LinkRule[],
      }));
    const shippedIn = releases.length > 0 ? { repo: releases[0].repo, version: releases[0].version, date: releases[0].date } : null;

    // Contributors: commit authors (one per commit) and PR reviewers (one per review).
    const counts = new Map<string, { commits: number; reviews: number }>();
    const bump = (handle: string, field: "commits" | "reviews") => {
      if (!counts.has(handle)) counts.set(handle, { commits: 0, reviews: 0 });
      counts.get(handle)![field] += 1;
    };
    for (const c of commits) bump(commitBySha.get(c.sha)!.author, "commits");
    for (const { pr } of prLinks) for (const r of pr.reviewers) bump(r, "reviews");
    const contributors = [...counts]
      .map(([handle, n]) => ({
        handle,
        name: personByHandle.get(handle)?.name ?? handle,
        commits: n.commits,
        reviews: n.reviews,
        total: n.commits + n.reviews,
      }))
      .sort((a, b) => b.total - a.total || cmp(a.handle, b.handle));

    const repos = [...new Set([...pullRequests.map((p) => p.repo), ...commits.map((c) => c.repo)])].sort(
      (a, b) => cmp(repoIndex(a), repoIndex(b)) || cmp(a, b),
    );

    // Activity: linked commits plus PR opened/merged times.
    const activity = [
      ...commits.map((c) => c.date),
      ...prLinks.flatMap(({ pr }) => (pr.mergedAt ? [pr.createdAt, pr.mergedAt] : [pr.createdAt])),
    ].sort(cmp);

    const epic = story.epicKey ? issueByKey.get(story.epicKey) : undefined;
    return {
      key: story.key,
      title: story.summary,
      epic: epic ? { key: epic.key, title: epic.summary } : null,
      status: story.status,
      owner: story.assignee,
      contributors,
      repos,
      pullRequests,
      commitCount: commits.length,
      commits,
      firstActivity: activity[0] ?? null,
      lastActivity: activity[activity.length - 1] ?? null,
      releases,
      shippedIn,
      overview: overviews[story.key] ?? "",
    };
  });

  return features.sort((a, b) => compareKeys(a.key, b.key));
}

/** Features grouped under their epic; epics in key order, stories without an epic last. */
export function groupByEpic(features: Feature[], jira: JiraIssue[]): EpicGroup[] {
  const epics = jira.filter((i) => i.type === "Epic").sort((a, b) => compareKeys(a.key, b.key));
  const groups: EpicGroup[] = epics.map((e) => ({
    key: e.key,
    title: e.summary,
    status: e.status,
    features: features.filter((f) => f.epic?.key === e.key),
  }));
  const orphans = features.filter((f) => !f.epic || !epics.some((e) => e.key === f.epic!.key));
  if (orphans.length > 0) groups.push({ key: null, title: null, status: null, features: orphans });
  return groups;
}

// ---------------------------------------------------------------------------
// Gaps
// ---------------------------------------------------------------------------

export type GapType = "merged-pr-without-jira-key" | "done-story-without-code" | "merged-pr-not-in-release";

export type Gap =
  | { type: "merged-pr-without-jira-key"; repo: string; pullRequest: number; title: string; branch: string; mergedAt: string }
  | { type: "done-story-without-code"; issue: string; title: string; epic: string | null; resolved: string | null }
  | { type: "merged-pr-not-in-release"; repo: string; pullRequest: number; title: string; mergedAt: string; issues: string[] };

export interface InfoEntry { type: "done-epic-without-code"; issue: string; title: string; note: string }

export interface GapsReport {
  counts: Record<GapType, number> & { total: number; info: number };
  gaps: Gap[];
  info: InfoEntry[];
}

const GAP_ORDER: GapType[] = ["merged-pr-without-jira-key", "done-story-without-code", "merged-pr-not-in-release"];

export function detectGaps(data: Dataset): GapsReport {
  const issueKeys = new Set(data.jira.map((i) => i.key));
  const storyKeys = new Set(data.jira.filter((i) => i.type === "Story").map((i) => i.key));
  const commitBySha = new Map(data.commits.map((c) => [c.sha, c]));
  const releasesByPr = mapPullRequestsToReleases(data.releases);
  const repoOrder = data.repos.map((r) => r.name);
  const prOrder = (a: PullRequest, b: PullRequest) =>
    cmp(repoOrder.indexOf(a.repo), repoOrder.indexOf(b.repo)) || cmp(a.repo, b.repo) || cmp(a.number, b.number);

  // Only merged PRs can be gaps; open PRs are work in progress.
  const merged = data.pullRequests.filter((p) => p.state === "merged" && p.mergedAt !== null).sort(prOrder);
  const gaps: Gap[] = [];

  for (const pr of merged) {
    if (!hasValidKey(pr, commitBySha, issueKeys)) {
      gaps.push({ type: "merged-pr-without-jira-key", repo: pr.repo, pullRequest: pr.number, title: pr.title, branch: pr.branch, mergedAt: pr.mergedAt! });
    }
  }

  // Keys referenced by any commit or PR (title, branch).
  const referenced = new Set<string>();
  for (const c of data.commits) extractKeys(c.message).forEach((k) => referenced.add(k));
  for (const p of data.pullRequests) [...extractKeys(p.title), ...extractKeys(p.branch)].forEach((k) => referenced.add(k));

  const done = data.jira.filter((i) => i.status === "Done" && !referenced.has(i.key)).sort((a, b) => compareKeys(a.key, b.key));
  const info: InfoEntry[] = [];
  for (const issue of done) {
    if (issue.type === "Story") {
      gaps.push({ type: "done-story-without-code", issue: issue.key, title: issue.summary, epic: issue.epicKey, resolved: issue.resolved });
    } else {
      info.push({
        type: "done-epic-without-code",
        issue: issue.key,
        title: issue.summary,
        note: "Epics are tracked through their stories; code never references an epic key, so this is not a gap.",
      });
    }
  }

  for (const pr of merged) {
    if (!releasesByPr.has(prRef(pr.repo, pr.number))) {
      const issues = [...linkPullRequest(pr, commitBySha, storyKeys).keys()].sort(compareKeys);
      gaps.push({ type: "merged-pr-not-in-release", repo: pr.repo, pullRequest: pr.number, title: pr.title, mergedAt: pr.mergedAt!, issues });
    }
  }

  gaps.sort((a, b) => GAP_ORDER.indexOf(a.type) - GAP_ORDER.indexOf(b.type));
  const count = (t: GapType) => gaps.filter((g) => g.type === t).length;
  return {
    counts: {
      "merged-pr-without-jira-key": count("merged-pr-without-jira-key"),
      "done-story-without-code": count("done-story-without-code"),
      "merged-pr-not-in-release": count("merged-pr-not-in-release"),
      total: gaps.length,
      info: info.length,
    },
    gaps,
    info,
  };
}

// ---------------------------------------------------------------------------
// Overviews
// ---------------------------------------------------------------------------

/** Sentences end with . ! or ? followed by whitespace or the end of the text. */
export function countSentences(text: string): number {
  return text.trim().split(/(?<=[.!?])\s+/).filter((s) => s.length > 0).length;
}

/** Returns one message per problem; empty when every feature has a valid 2-3 sentence overview. */
export function validateOverviews(featureKeys: string[], overviews: Record<string, unknown>): string[] {
  const problems: string[] = [];
  const known = new Set(featureKeys);
  for (const key of featureKeys) {
    const text = overviews[key];
    if (typeof text !== "string" || text.trim() === "") {
      problems.push(`${key}: missing overview in data/overviews.json`);
      continue;
    }
    if (!/[.!?]$/.test(text.trim())) problems.push(`${key}: overview must end with a full stop, ! or ?`);
    const n = countSentences(text);
    if (n < 2 || n > 3) problems.push(`${key}: overview has ${n} sentence(s), expected 2-3`);
  }
  for (const key of Object.keys(overviews).sort(compareKeys)) {
    if (!known.has(key)) problems.push(`${key}: overview for a key that is not a feature (only Jira stories are features)`);
  }
  return problems;
}
