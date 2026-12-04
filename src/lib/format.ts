const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

/** "2025-01-19" from an ISO string, always UTC; "—" for null or unparsable input. */
export function formatDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toISOString().slice(0, 10);
}

/** "January 2025" from "2025-01". */
export function formatMonth(yyyyMm: string): string {
  const [y, m] = yyyyMm.split("-");
  const name = MONTHS[Number(m) - 1];
  return name ? `${name} ${y}` : yyyyMm;
}

/** "merged-pr-without-jira-key" -> "Merged PR without Jira key". */
export function gapTypeLabel(type: string): string {
  const labels: Record<string, string> = {
    "merged-pr-without-jira-key": "Merged PR without Jira key",
    "done-story-without-code": "Done story without code",
    "merged-pr-not-in-release": "Merged PR not in any release",
    "done-epic-without-code": "Done epic without code",
  };
  return labels[type] ?? type;
}
