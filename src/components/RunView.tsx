import { useQuery } from "convex/react";
import { useState } from "react";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { STATUS_LABEL } from "../lib/copy";
import { utcDateTime } from "../lib/format";
import { CellDetail } from "./CellDetail";
import { LogPanel } from "./LogPanel";
import { Matrix } from "./Matrix";

export function RunView({ runId }: { runId: Id<"runs"> }) {
  const run = useQuery(api.runs.get, { runId });
  const jobs = useQuery(api.runs.jobs, { runId });
  const [picked, setPicked] = useState<Id<"jobs">>();
  if (run === undefined || jobs === undefined) return <div className="panel muted">Loading run…</div>;
  if (run === null) return <div className="panel muted">This run no longer exists.</div>;
  const firstRed = jobs.find((j) => j.verdict === "red")?._id;
  const selected = jobs.find((j) => j._id === (picked ?? firstRed));
  const busy = run.status === "queued" || run.status === "baseline" || run.status === "rehearsing";
  return (
    <div className="run">
      <div className="run-head">
        <div>
          <a className="run-repo" href={`https://github.com/${run.owner}/${run.repo}`}>{run.owner}/{run.repo}</a>
          <div className="muted mono small">
            {[run.sha?.slice(0, 7), run.pm, run.node && `node ${run.node}`, utcDateTime(run.createdAt)].filter(Boolean).join(" · ")}
          </div>
        </div>
        <span className={`status${busy ? " is-busy" : ""} st-${run.status}`}>{STATUS_LABEL[run.status]}</span>
      </div>
      {run.message && <p className="run-message">{run.message}</p>}
      {jobs.length > 0 && (
        <div className="run-grid">
          <Matrix jobs={jobs} selected={selected?._id} onSelect={setPicked} />
          <CellDetail job={selected} />
        </div>
      )}
      <LogPanel runId={runId} />
    </div>
  );
}
