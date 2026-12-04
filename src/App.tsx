import people from "../data/people.json";
import repos from "../data/repos.json";
import jira from "../data/jira.json";
import commits from "../data/commits.json";
import pullRequests from "../data/pull_requests.json";
import releases from "../data/releases.json";

const datasets = [
  { file: "people.json", count: people.length },
  { file: "repos.json", count: repos.length },
  { file: "jira.json", count: jira.length },
  { file: "commits.json", count: commits.length },
  { file: "pull_requests.json", count: pullRequests.length },
  { file: "releases.json", count: releases.length },
];

export default function App() {
  return (
    <main style={{ fontFamily: "system-ui, sans-serif", maxWidth: 640, margin: "3rem auto", padding: "0 1rem" }}>
      <h1>Release Tracker Helper</h1>
      <p>
        Placeholder page. Mock data for the fictional <strong>Pharmacy Portal</strong> product is loaded; linking,
        UI and AI summaries come in later work orders.
      </p>
      <table>
        <thead>
          <tr>
            <th style={{ textAlign: "left" }}>File</th>
            <th style={{ textAlign: "right" }}>Records</th>
          </tr>
        </thead>
        <tbody>
          {datasets.map((d) => (
            <tr key={d.file}>
              <td>
                <code>data/{d.file}</code>
              </td>
              <td style={{ textAlign: "right" }}>{d.count}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </main>
  );
}
