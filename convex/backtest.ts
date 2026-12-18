import { score } from "../core/backtest";
import type { Doc } from "./_generated/dataModel";
import { query, type QueryCtx } from "./_generated/server";

type RowVerdict = Doc<"jobs">["verdict"] | "not_scored" | "pending";

async function verdictOf(ctx: QueryCtx, row: Doc<"backtest">): Promise<RowVerdict> {
  if (!row.runId) return "pending";
  const run = await ctx.db.get("runs", row.runId);
  if (!run) return "pending";
  if (run.status === "baseline_red" || run.status === "failed" || run.status === "rejected") return "not_scored";
  const job = await ctx.db.query("jobs").withIndex("by_run", (q) => q.eq("runId", row.runId!)).first();
  if (!job || job.state !== "done" || !job.verdict) return run.status === "done" ? "not_scored" : "pending";
  // Grey is retried once by the rehearsal; a grey that survives the retry is an infra failure, not a miss.
  return job.verdict === "grey" ? "not_scored" : job.verdict;
}

async function load(ctx: QueryCtx) {
  const rows = await ctx.db.query("backtest").take(200);
  rows.sort((a, b) => a.url.localeCompare(b.url, "en", { numeric: true }));
  return Promise.all(rows.map(async (r) => ({ ...r, verdict: await verdictOf(ctx, r) })));
}

export const rows = query({
  args: {},
  handler: async (ctx) =>
    (await load(ctx)).map((r) => ({
      url: r.url, owner: r.owner, repo: r.repo, pkg: r.pkg, from: r.from, to: r.to, label: r.label, verdict: r.verdict, runId: r.runId,
    })),
});

export const summary = query({
  args: {},
  handler: async (ctx) => {
    const all = await load(ctx);
    const finished = all.filter((r) => r.verdict !== "pending" && r.verdict !== "not_scored");
    const s = score(finished.map((r) => ({ label: r.label, verdict: r.verdict as NonNullable<Doc<"jobs">["verdict"]> })));
    return {
      ...s,
      notScored: all.filter((r) => r.verdict === "not_scored").length,
      pending: all.filter((r) => r.verdict === "pending").length,
      total: all.length,
      lockedAt: all[0]?.lockedAt ?? null,
    };
  },
});
