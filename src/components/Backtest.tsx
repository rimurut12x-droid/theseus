import { useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";

const VERDICT_TEXT: Record<string, string> = {
  green: "green",
  red: "red",
  yellow: "yellow (miss)",
  grey: "grey (miss)",
  not_scored: "not scored",
  pending: "pending",
};

function isMatch(label: string, verdict: string) {
  return (label === "safe" && verdict === "green") || (label === "breaking" && verdict === "red");
}

export function Backtest() {
  const summary = useQuery(api.backtest.summary, {});
  const rows = useQuery(api.backtest.rows, {});
  const pct = summary && summary.scored ? Math.round((summary.matched / summary.scored) * 100) : null;
  return (
    <section className="section" id="backtest">
      <div className="section-head">
        <p className="eyebrow">Backtest</p>
        <h2>Checked against history</h2>
        <p className="muted">
          We took closed Dependabot PRs from public repos, labelled each one from what actually happened (merged untouched,
          CI failed, or a maintainer had to fix code), locked the list, and only then ran Theseus at each PR's base commit.
          Yellow counts as a miss. Grey is retried once, then marked not scored. PRs whose tests are already red before the upgrade are not scored. Every miss is listed.
        </p>
      </div>
      {summary && summary.total === 0 ? (
        <div className="panel muted">The PR list is being locked. Results appear here once the backtest has run.</div>
      ) : (
        summary && (
          <div className="stats">
            <div className="stat">
              <span className="stat-num">{pct === null ? "–" : `${pct}%`}</span>
              <span className="stat-label">{summary.matched} of {summary.scored} PRs matched history, yellow counted as a miss</span>
            </div>
            <div className="stat">
              <span className="stat-num">{summary.decisiveMatched}/{summary.decisive}</span>
              <span className="stat-label">green or red calls that matched history</span>
            </div>
            <div className="stat">
              <span className="stat-num">{summary.misses}</span>
              <span className="stat-label">misses, all shown below</span>
            </div>
            <div className="stat">
              <span className="stat-num">{summary.notScored + summary.pending}</span>
              <span className="stat-label">{summary.pending ? "not scored or still running" : "not scored: tests already red in the sandbox, or infra"}</span>
            </div>
          </div>
        )
      )}
      {summary?.lockedAt && <p className="muted small">PR list locked {summary.lockedAt.replace("T", " ").replace("Z", " UTC")}, before any scoring.</p>}
      {rows && rows.length > 0 && (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr><th>PR</th><th>Package</th><th>History said</th><th>Theseus said</th><th /></tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const scored = r.verdict !== "pending" && r.verdict !== "not_scored";
                const hit = scored && isMatch(r.label, r.verdict ?? "");
                return (
                  <tr key={r.url} className={scored && !hit ? "is-miss" : ""}>
                    <td><a href={r.url}>{r.owner}/{r.repo}#{r.url.split("/").pop()}</a></td>
                    <td className="mono">{r.pkg} {r.from} to {r.to}</td>
                    <td>{r.label}</td>
                    <td className={`v-${r.verdict}`}><i className="dot" /> {VERDICT_TEXT[r.verdict ?? "pending"]}</td>
                    <td>{scored ? (hit ? "match" : "miss") : ""}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
