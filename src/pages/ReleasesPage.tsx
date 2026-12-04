import { releases, timeline } from "../data";
import { formatDate, formatMonth } from "../lib/format";
import { href } from "../router";

export default function ReleasesPage() {
  return (
    <>
      <h1>Releases</h1>
      <p className="lead">
        All {releases.length} releases across the repos, grouped by month, newest first.
      </p>
      {timeline.map((month) => (
        <section key={month.month} aria-labelledby={`m-${month.month}`} className="month">
          <h2 id={`m-${month.month}`}>{formatMonth(month.month)}</h2>
          <ol className="timeline">
            {month.entries.map(({ release, features, unlinkedPullRequests }) => (
              <li key={`${release.repo}@${release.tag}`} className="release">
                <h3>
                  <code>{release.repo}</code> {release.tag}
                </h3>
                <p className="muted">
                  Released <time dateTime={release.date}>{formatDate(release.date)}</time> ·{" "}
                  {release.pullRequests.length} PR{release.pullRequests.length === 1 ? "" : "s"}
                </p>
                {features.length > 0 ? (
                  <ul className="release-features">
                    {features.map((f) => (
                      <li key={f.key}>
                        <a href={href.feature(f.key)}>
                          {f.key}: {f.title}
                        </a>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p>No feature shipped in this release.</p>
                )}
                {unlinkedPullRequests > 0 && (
                  <p className="unlinked">
                    {unlinkedPullRequests} PR{unlinkedPullRequests === 1 ? "" : "s"} not linked to a feature
                  </p>
                )}
              </li>
            ))}
          </ol>
        </section>
      ))}
    </>
  );
}
