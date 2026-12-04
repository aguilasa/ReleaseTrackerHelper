export function StatusBadge({ status }: { status: string }) {
  const tone = status.toLowerCase().replace(/\s+/g, "-");
  return <span className={`badge badge-${tone}`}>{status}</span>;
}
