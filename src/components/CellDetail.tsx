import type { Doc } from "../../convex/_generated/dataModel";
import { VERDICT_LABEL } from "../lib/copy";
import { seconds } from "../lib/format";
import { verdictKey } from "./Matrix";

export function CellDetail({ job }: { job: Doc<"jobs"> | undefined }) {
  if (!job) return <aside className="detail detail-empty">Pick a package to see what happened in its sandbox.</aside>;
  const k = verdictKey(job);
  return (
    <aside className="detail">
      <div className="detail-head">
        <h3>{job.pkg}</h3>
        <span className={`pill v-${k}`}><i className="dot" /> {VERDICT_LABEL[k]}</span>
      </div>
      <p className="muted mono">
        {job.current} to {job.targetVersion ?? job.latest}
        {job.major ? " · major" : ""}
      </p>
      {job.stages.length > 0 && (
        <ol className="stages">
          {job.stages.map((s) => (
            <li key={s.stage} className={`stage s-${s.status}`}>
              <span className="stage-name">{s.stage}</span>
              <span className="stage-status">{s.status}</span>
              <span className="stage-ms">{s.status === "skip" ? "no script" : seconds(s.ms)}</span>
            </li>
          ))}
        </ol>
      )}
      {k === "grey" && (
        <p className="note">
          Infrastructure error{job.sentryEventId ? <> · Sentry event <code>{job.sentryEventId}</code></> : null}
        </p>
      )}
      {job.failing.length > 0 && (
        <section>
          <h4>Failing tests</h4>
          <ul className="failing">{job.failing.map((f) => <li key={f}>{f}</li>)}</ul>
        </section>
      )}
      {job.excerpt && (
        <section>
          <h4>Error excerpt</h4>
          <pre className="excerpt">{job.excerpt}</pre>
        </section>
      )}
      {job.changelog && job.changelog.length > 0 && (
        <section>
          <h4>Breaking changes in the release notes</h4>
          <ul className="changelog">{job.changelog.map((c, i) => <li key={i}>{c}</li>)}</ul>
        </section>
      )}
    </aside>
  );
}
