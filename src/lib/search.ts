import type { Feature } from "./types";

/**
 * Client-side feature search. Pure: no data imports, so it is tested with fixtures.
 *
 * The query is split into words; every word must appear (case-insensitive substring)
 * in at least one searchable field: title, Jira key, owner or contributor name or
 * handle, repo, or the version of any release the feature shipped in (not only
 * shippedIn). An exact Jira key match sorts first; otherwise the input order is kept.
 * An empty or blank query returns every feature.
 */
export function searchFeatures(
  features: readonly Feature[],
  personName: (handle: string) => string | undefined,
  query: string,
): Feature[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [...features];

  const exactKey = query.trim().toUpperCase();
  const matches = features.filter((f) => {
    const haystack = searchableText(f, personName);
    return words.every((w) => haystack.some((field) => field.includes(w)));
  });

  const exact = matches.filter((f) => f.key === exactKey);
  const rest = matches.filter((f) => f.key !== exactKey);
  return [...exact, ...rest];
}

function searchableText(f: Feature, personName: (handle: string) => string | undefined): string[] {
  const fields = [f.title, f.key];
  if (f.owner) fields.push(f.owner, personName(f.owner) ?? "");
  for (const c of f.contributors) fields.push(c.handle, c.name);
  fields.push(...f.repos);
  for (const r of f.releases) fields.push(r.version);
  return fields.map((s) => s.toLowerCase());
}
