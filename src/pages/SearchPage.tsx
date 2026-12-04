import { useEffect, useMemo, useState } from "react";
import { features, personName } from "../data";
import { searchFeatures } from "../lib/search";
import { formatDate } from "../lib/format";
import { href, replaceSearchQuery } from "../router";
import { StatusBadge } from "../components";

export default function SearchPage({ route }: { route: { query: string } }) {
  const [query, setQuery] = useState(route.query);

  // A new route object arrives on every hashchange (Back, nav link): take its query.
  useEffect(() => setQuery(route.query), [route]);

  const results = useMemo(() => searchFeatures(features, personName, query), [query]);

  function onChange(value: string) {
    setQuery(value);
    replaceSearchQuery(value);
  }

  return (
    <>
      <h1>Find a feature</h1>
      <p className="lead">
        Who built it, when it shipped, which Jira card and PRs. Search by title, Jira key, person (name or handle),
        repo or release version.
      </p>
      <form role="search" className="search-form" onSubmit={(e) => e.preventDefault()}>
        <label htmlFor="feature-search">Search features</label>
        <input
          id="feature-search"
          type="search"
          value={query}
          onChange={(e) => onChange(e.target.value)}
          placeholder="e.g. PP-107, Kesia Moonfield, portal-api, v1.3.0"
          autoComplete="off"
          spellCheck={false}
          aria-describedby="search-status"
        />
      </form>
      <p id="search-status" className="result-count" role="status">
        {results.length === 0
          ? `No results for "${query.trim()}".`
          : query.trim()
            ? `${results.length} of ${features.length} features match.`
            : `All ${features.length} features.`}
      </p>
      {results.length === 0 ? (
        <div className="empty-state">
          <p>No feature matches every word of your search. Try fewer words, a Jira key such as PP-107, or a handle.</p>
          <button type="button" className="button" onClick={() => onChange("")}>
            Clear search
          </button>
        </div>
      ) : (
        <ul className="results">
          {results.map((f) => (
            <li key={f.key} className="result">
              <a className="result-link" href={href.feature(f.key)}>
                <span className="result-key">{f.key}</span> <span className="result-title">{f.title}</span>
              </a>
              <dl className="result-meta">
                <div>
                  <dt>Owner</dt>
                  <dd>{f.owner ? (personName(f.owner) ?? f.owner) : "Unassigned"}</dd>
                </div>
                <div>
                  <dt>Shipped in</dt>
                  <dd>
                    {f.shippedIn
                      ? `${f.shippedIn.repo} ${f.shippedIn.version} (${formatDate(f.shippedIn.date)})`
                      : "Not shipped"}
                  </dd>
                </div>
                <div>
                  <dt>Status</dt>
                  <dd>
                    <StatusBadge status={f.status} />
                  </dd>
                </div>
              </dl>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
