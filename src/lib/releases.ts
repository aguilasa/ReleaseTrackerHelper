import type { Feature, Release } from "./types";

export interface TimelineEntry {
  release: Release;
  features: { key: string; title: string }[];
  unlinkedPullRequests: number;
}

export interface TimelineMonth {
  /** "YYYY-MM" in UTC. */
  month: string;
  entries: TimelineEntry[];
}

/**
 * Groups every release by UTC month, newest month first and newest release first
 * within a month (ties by repo). Each release lists the features whose PRs it ships
 * (matched by repo + PR number) and counts the PRs that belong to no feature.
 */
export function buildTimeline(releases: readonly Release[], features: readonly Feature[]): TimelineMonth[] {
  const prToFeatures = new Map<string, Feature[]>();
  for (const f of features) {
    for (const pr of f.pullRequests) {
      const id = `${pr.repo}#${pr.number}`;
      const list = prToFeatures.get(id) ?? [];
      if (!list.includes(f)) list.push(f);
      prToFeatures.set(id, list);
    }
  }

  const sorted = [...releases].sort((a, b) =>
    a.date !== b.date ? (a.date < b.date ? 1 : -1) : a.repo < b.repo ? -1 : a.repo > b.repo ? 1 : 0,
  );

  const months: TimelineMonth[] = [];
  for (const release of sorted) {
    const linked: Feature[] = [];
    let unlinked = 0;
    for (const n of release.pullRequests) {
      const owners = prToFeatures.get(`${release.repo}#${n}`);
      if (!owners) unlinked += 1;
      else for (const f of owners) if (!linked.includes(f)) linked.push(f);
    }
    linked.sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));

    const month = release.date.slice(0, 7);
    let bucket = months[months.length - 1];
    if (!bucket || bucket.month !== month) {
      bucket = { month, entries: [] };
      months.push(bucket);
    }
    bucket.entries.push({
      release,
      features: linked.map((f) => ({ key: f.key, title: f.title })),
      unlinkedPullRequests: unlinked,
    });
  }
  return months;
}
