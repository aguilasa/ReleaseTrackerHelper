import { featureByKey, gaps } from "../data";
import { formatDate, gapTypeLabel } from "../lib/format";
import { href } from "../router";

const GAP_TYPES = ["merged-pr-without-jira-key", "done-story-without-code", "merged-pr-not-in-release"];

export default function GapsPage() {
  const { counts } = gaps;
  return (
    <>
      <h1>Traceability gaps</h1>
      <p className="lead">Places where the link between Jira, code and releases breaks.</p>

      <section aria-labelledby="counts-h">
        <h2 id="counts-h">Counts</h2>
        <ul className="counts">
          {GAP_TYPES.map((t) => (
            <li key={t}>
              <span className="count-number">{counts[t] ?? 0}</span>
              <span className="count-label">{gapTypeLabel(t)}</span>
            </li>
          ))}
          <li className="count-total">
            <span className="count-number">{counts.total ?? gaps.gaps.length}</span>
            <span className="count-label">Gaps in total</span>
          </li>
        </ul>
      </section>

      <section aria-labelledby="list-h">
        <h2 id="list-h">All gaps</h2>
        <div className="table-wrap">
          <table>
            <caption>{gaps.gaps.length} traceability gaps</caption>
            <thead>
              <tr>
                <th scope="col">Type</th>
                <th scope="col">Repo</th>
                <th scope="col">PR or issue</th>
                <th scope="col">Title</th>
                <th scope="col">Date</th>
              </tr>
            </thead>
            <tbody>
              {gaps.gaps.map((g) => (
                <tr key={`${g.type}:${g.repo ?? ""}:${g.pullRequest ?? g.issue}`}>
                  <td>{gapTypeLabel(g.type)}</td>
                  <td>{g.repo ? <code>{g.repo}</code> : <span className="muted">—</span>}</td>
                  <td>{g.pullRequest !== undefined ? `PR #${g.pullRequest}` : <IssueLink issue={g.issue} />}</td>
                  <td>{g.title}</td>
                  <td className="nowrap">
                    {formatDate(g.mergedAt ?? g.resolved)}
                    <span className="muted"> {g.mergedAt ? "merged" : g.resolved ? "resolved" : ""}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section aria-labelledby="info-h">
        <h2 id="info-h">Info</h2>
        <p>
          {counts.info ?? gaps.info.length} entries that look like gaps but are not: code references stories, never
          epics.
        </p>
        <ul className="info-list">
          {gaps.info.map((i) => (
            <li key={`${i.type}:${i.issue}`}>
              <strong>
                {i.issue}: {i.title}
              </strong>{" "}
              <span className="muted">({gapTypeLabel(i.type)})</span>
              <br />
              {i.note}
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}

function IssueLink({ issue }: { issue?: string }) {
  if (!issue) return <span className="muted">—</span>;
  return featureByKey(issue) ? <a href={href.feature(issue)}>{issue}</a> : <>{issue}</>;
}
