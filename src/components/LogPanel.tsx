import { useQuery } from "convex/react";
import { useEffect, useRef } from "react";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { utcTime } from "../lib/format";

export function LogPanel({ runId }: { runId: Id<"runs"> }) {
  const events = useQuery(api.runs.events, { runId });
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (box.current) box.current.scrollTop = box.current.scrollHeight;
  }, [events?.length]);
  return (
    <div className="log">
      <div className="log-head">
        <span>Sandbox log</span>
        <span className="muted">UTC</span>
      </div>
      <div className="log-body" ref={box}>
        {events === undefined && <div className="muted">Loading…</div>}
        {events?.length === 0 && <div className="muted">No log lines yet.</div>}
        {events?.map((e) => (
          <div key={e._id} className={`log-line${e.line.startsWith("$ ") ? " is-cmd" : ""}`}>
            <time>{utcTime(e.t)}</time>
            <span>{e.line}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
