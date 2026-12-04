import { featureByKey, personName } from "../data";
import { formatDate } from "../lib/format";
import { href } from "../router";
import { StatusBadge } from "../components";

const TOP_CONTRIBUTORS = 5;

export default function FeaturePage({ featureKey }: { featureKey: string }) {
  const f = featureByKey(featureKey);
  if (!f) {
    return (
      <>
        <h1>Feature not found</h1>
        <p>
          There is no feature with the key <code>{featureKey}</code> in this release tracker.
        </p>
        <p>
          <a href={href.search()}>Back to search</a>
        </p>
      </>
    );
  }

  const hasCode = f.pullRequests.length > 0 || f.commitCount > 0;
  const contributors = f.contributors.slice(0, TOP_CONTRIBUTORS);

  return (
    <article className="feature">
      <p className="breadcrumb">
        <a href={href.search()}>Search</a> <span aria-hidden="true">/</span> {f.key}
      </p>
      <h1>{f.title}</h1>

      <dl className="facts">
        <div>
          <dt>Jira card</dt>
          <dd>
            {/* Fake link: Jira is not connected in this PoC, so it neither navigates nor takes focus. */}
            <span className="fake-link" aria-describedby="jira-note">
              {f.key}
            </span>{" "}
            <span id="jira-note" className="note">
              (Jira not connected in this proof of concept)
            </span>
          </dd>
        </div>
        <div>
          <dt>Status</dt>
          <dd>
            <StatusBadge status={f.status} />
          </dd>
        </div>
        <div>
          <dt>Epic</dt>
          <dd>
            {f.epic.key}: {f.epic.title}
          </dd>
        </div>
        <div>
          <dt>Owner</dt>
          <dd>{f.owner ? `${personName(f.owner) ?? f.owner} (${f.owner})` : "Unassigned"}</dd>
        </div>
        <div>
          <dt>Shipped in</dt>
          <dd>
            {f.shippedIn
              ? `${f.shippedIn.repo} ${f.shippedIn.version} on ${formatDate(f.shippedIn.date)}`
              : "Not shipped in any release"}
          </dd>
        </div>
        <div>
          <dt>First activity</dt>
          <dd>{f.firstActivity ? formatDate(f.firstActivity) : "None"}</dd>
        </div>
        <div>
          <dt>Last activity</dt>
          <dd>{f.lastActivity ? formatDate(f.lastActivity) : "None"}</dd>
        </div>
      </dl>

      <section aria-labelledby="overview-h">
        <h2 id="overview-h">Overview</h2>
        <p className="overview">{f.overview}</p>
        <p className="note">AI-written summary from the Jira card, PR titles and release notes.</p>
      </section>

      {!hasCode ? (
        <section aria-labelledby="code-h">
          <h2 id="code-h">Code</h2>
          <p className="callout">
            <strong>No linked code.</strong> No pull request or commit references {f.key}, so there are no repos, PRs,
            releases or activity dates to show.
          </p>
        </section>
      ) : (
        <>
          <section aria-labelledby="people-h">
            <h2 id="people-h">Top contributors</h2>
            <ol className="contributors">
              {contributors.map((c) => (
                <li key={c.handle}>
                  {c.name} <span className="muted">({c.handle})</span>: {plural(c.commits, "commit")},{" "}
                  {plural(c.reviews, "review")}
                </li>
              ))}
            </ol>
            {f.contributors.length > contributors.length && (
              <p className="note">
                Showing the top {contributors.length} of {f.contributors.length} contributors.
              </p>
            )}
          </section>

          <section aria-labelledby="repos-h">
            <h2 id="repos-h">Repos</h2>
            <ul className="inline-list">
              {f.repos.map((r) => (
                <li key={r}>
                  <code>{r}</code>
                </li>
              ))}
            </ul>
          </section>

          <section aria-labelledby="prs-h">
            <h2 id="prs-h">Pull requests</h2>
            {f.pullRequests.length === 0 ? (
              <p>No pull requests; only {plural(f.commitCount, "commit")} reference this card.</p>
            ) : (
              <div className="table-wrap">
                <table>
                  <caption>
                    {plural(f.pullRequests.length, "pull request")} linked to {f.key}
                  </caption>
                  <thead>
                    <tr>
                      <th scope="col">Repo</th>
                      <th scope="col">PR</th>
                      <th scope="col">Title</th>
                      <th scope="col">State</th>
                      <th scope="col">Merged</th>
                      <th scope="col">Linked by</th>
                    </tr>
                  </thead>
                  <tbody>
                    {f.pullRequests.map((pr) => (
                      <tr key={`${pr.repo}#${pr.number}`}>
                        <td>
                          <code>{pr.repo}</code>
                        </td>
                        <td>#{pr.number}</td>
                        <td>{pr.title}</td>
                        <td>
                          <span className={`badge badge-pr-${pr.state}`}>{pr.state}</span>
                        </td>
                        <td className="nowrap">{pr.mergedAt ? formatDate(pr.mergedAt) : <span className="muted">Not merged</span>}</td>
                        <td>
                          <LinkedBy rules={pr.linkedBy} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <p className="note">{plural(f.commitCount, "commit")} linked in total.</p>
          </section>

          <section aria-labelledby="releases-h">
            <h2 id="releases-h">Releases</h2>
            {f.releases.length === 0 ? (
              <p>Not shipped in any release yet.</p>
            ) : (
              <ul className="release-list">
                {f.releases.map((r) => (
                  <li key={`${r.repo}@${r.version}`}>
                    <strong>
                      {r.repo} {r.version}
                    </strong>{" "}
                    on {formatDate(r.date)}, shipping {r.pullRequests.map((n) => `#${n}`).join(", ")}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}
    </article>
  );
}

function LinkedBy({ rules }: { rules: string[] }) {
  return (
    <ul className="tags">
      {rules.map((r) => (
        <li key={r}>
          <code>{r}</code>
        </li>
      ))}
    </ul>
  );
}

function plural(n: number, word: string): string {
  return `${n} ${word}${n === 1 ? "" : "s"}`;
}
