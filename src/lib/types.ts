/** Shapes of data/features.json, data/gaps.json and the mock data files the UI reads. */

export interface Contributor {
  handle: string;
  name: string;
  commits: number;
  reviews: number;
  total: number;
}

export interface FeaturePullRequest {
  repo: string;
  number: number;
  title: string;
  state: string;
  mergedAt: string | null;
  linkedBy: string[];
}

export interface FeatureRelease {
  repo: string;
  version: string;
  date: string;
  pullRequests: number[];
  linkedBy: string[];
}

export interface ShippedIn {
  repo: string;
  version: string;
  date: string;
}

export interface Feature {
  key: string;
  title: string;
  epic: { key: string; title: string };
  status: string;
  /** Jira assignee handle; null for unassigned stories. */
  owner: string | null;
  contributors: Contributor[];
  repos: string[];
  pullRequests: FeaturePullRequest[];
  commitCount: number;
  firstActivity: string | null;
  lastActivity: string | null;
  releases: FeatureRelease[];
  shippedIn: ShippedIn | null;
  overview: string;
}

export interface Person {
  handle: string;
  name: string;
}

export interface Release {
  repo: string;
  tag: string;
  date: string;
  pullRequests: number[];
  notes: string;
}

export interface Gap {
  type: string;
  repo?: string;
  pullRequest?: number;
  issue?: string;
  title: string;
  mergedAt?: string;
  resolved?: string;
}

export interface InfoEntry {
  type: string;
  issue: string;
  title: string;
  note: string;
}

export interface GapsReport {
  counts: Record<string, number>;
  gaps: Gap[];
  info: InfoEntry[];
}
