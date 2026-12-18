import { useQuery } from "convex/react";
import { useEffect, useState } from "react";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { RunView } from "./RunView";

export function Demo({ liveRunId }: { liveRunId?: Id<"runs"> }) {
  const replays = useQuery(api.runs.replays, {});
  const [tab, setTab] = useState<Id<"runs"> | "live">();
  useEffect(() => {
    if (liveRunId) setTab("live");
  }, [liveRunId]);
  const shown = tab === "live" ? liveRunId : (tab ?? replays?.[0]?._id);
  return (
    <section className="section" id="demo">
      <div className="section-head">
        <p className="eyebrow">Recorded runs</p>
        <h2>Real repos, real sandboxes</h2>
        <p className="muted">
          Each tab is a full rehearsal recorded on a public repository: one clean sandbox for the baseline, then one per
          outdated package, upgraded alone.
        </p>
      </div>
      <div className="tabs" role="tablist">
        {liveRunId && (
          <button role="tab" aria-selected={shown === liveRunId} className="tab" onClick={() => setTab("live")}>
            Your run
          </button>
        )}
        {replays?.map((r) => (
          <button key={r._id} role="tab" aria-selected={shown === r._id} className="tab" onClick={() => setTab(r._id)}>
            {r.owner}/{r.repo}
          </button>
        ))}
      </div>
      {replays === undefined && <div className="panel muted">Loading recorded runs…</div>}
      {replays?.length === 0 && !liveRunId && (
        <div className="panel muted">No recorded runs yet. Start one below.</div>
      )}
      {shown && <RunView key={shown} runId={shown} />}
    </section>
  );
}
