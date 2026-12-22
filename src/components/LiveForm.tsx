import { useMutation, useQuery } from "convex/react";
import { useState } from "react";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { CTA } from "../lib/copy";
import { utcDay } from "../lib/format";

export function LiveForm({ onStarted }: { onStarted: (id: Id<"runs">) => void }) {
  const quota = useQuery(api.runs.quotaToday, { day: utcDay() });
  const start = useMutation(api.runs.start);
  const [url, setUrl] = useState("");
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const left = quota ? Math.max(0, quota.cap - quota.used) : undefined;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(undefined);
    try {
      const r = await start({ url });
      if (r.runId) {
        onStarted(r.runId);
        document.getElementById("demo")?.scrollIntoView({ behavior: "smooth" });
      } else setError(r.error);
    } catch {
      setError("Something went wrong. Try again in a minute.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="section" id="live">
      <div className="section-head">
        <p className="eyebrow">Live run</p>
        <h2>Rehearse your own repo</h2>
        <p className="muted">
          Any public GitHub repository with npm, pnpm or yarn and a <code>test</code> script. Monorepos are not supported yet.
        </p>
      </div>
      {quota?.disabled ? (
        <div className="panel">Live runs are paused. Showing recorded runs.</div>
      ) : (
        <form className="live-form" onSubmit={submit}>
          <input
            type="url"
            required
            placeholder="https://github.com/owner/repo"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            aria-label="GitHub repository URL"
          />
          <button type="button" className="btn btn-primary" disabled={busy || left === 0}>{busy ? "Starting…" : CTA}</button>
        </form>
      )}
      {error && <p className="form-error" role="alert">{error}</p>}
      {quota && !quota.disabled && (
        <p className="muted small">{left} of {quota.cap} live runs left today (resets 00:00 UTC).</p>
      )}
    </section>
  );
}
