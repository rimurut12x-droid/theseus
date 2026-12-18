import { score } from "../core/backtest";
import type { Doc } from "./_generated/dataModel";
import { v } from "convex/values";
import { internal } from "./_generated/api";
import { internalMutation, query, type QueryCtx } from "./_generated/server";

const IN_FLIGHT = 5;
const lockRowV = v.object({
  owner: v.string(), repo: v.string(), number: v.number(), url: v.string(), pkg: v.string(), from: v.string(), to: v.string(),
  baseSha: v.string(), label: v.union(v.literal("safe"), v.literal("breaking")),
});

export const importLock = internalMutation({
  args: { lockedAt: v.string(), prs: v.array(lockRowV) },
  handler: async (ctx, { lockedAt, prs }) => {
    for (const pr of prs) {
      const seen = await ctx.db.query("backtest").withIndex("by_url", (q) => q.eq("url", pr.url)).unique();
      if (!seen) await ctx.db.insert("backtest", { ...pr, lockedAt });
    }
  },
});

export const pump = internalMutation({
  args: {},
  handler: async (ctx) => {
    const runs = await ctx.db.query("runs").withIndex("by_kind", (q) => q.eq("kind", "backtest")).take(500);
    let active = runs.filter((r) => r.status === "queued" || r.status === "baseline" || r.status === "rehearsing").length;
    if (active >= IN_FLIGHT) return;
    const rows = (await ctx.db.query("backtest").take(500)).filter((r) => !r.runId);
    rows.sort((a, b) => a.url.localeCompare(b.url, "en", { numeric: true }));
    for (const row of rows) {
      if (active >= IN_FLIGHT) break;
      const runId = await ctx.db.insert("runs", {
        owner: row.owner, repo: row.repo, sha: row.baseSha, kind: "backtest", status: "queued", createdAt: Date.now(),
        target: { pkg: row.pkg, from: row.from, to: row.to },
      });
      await ctx.db.patch("backtest", row._id, { runId });
      await ctx.scheduler.runAfter(0, internal.rehearse.validateAndBaseline, { runId });
      active++;
    }
  },
});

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
      // Rows where Theseus committed to green or red (yellow abstains), and how many of those matched history.
      decisive: finished.filter((r) => r.verdict === "green" || r.verdict === "red").length,
      decisiveMatched: finished.filter(
        (r) => (r.label === "safe" && r.verdict === "green") || (r.label === "breaking" && r.verdict === "red"),
      ).length,
      lockedAt: all[0]?.lockedAt ?? null,
    };
  },
});
