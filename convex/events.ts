import { v } from "convex/values";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { internalMutation, internalQuery, type MutationCtx } from "./_generated/server";
import { pmV, runStatusV, stageResultV, verdictV } from "./schema";

export const PARALLEL = 5;

export const getRun = internalQuery({
  args: { runId: v.id("runs") },
  handler: (ctx, { runId }) => ctx.db.get("runs", runId),
});

export const getJob = internalQuery({
  args: { jobId: v.id("jobs") },
  handler: (ctx, { jobId }) => ctx.db.get("jobs", jobId),
});

export const append = internalMutation({
  args: { runId: v.id("runs"), jobId: v.optional(v.id("jobs")), lines: v.array(v.object({ t: v.number(), line: v.string() })) },
  handler: async (ctx, { runId, jobId, lines }) => {
    for (const l of lines) await ctx.db.insert("events", { runId, jobId, t: l.t, line: l.line });
  },
});

export const setRun = internalMutation({
  args: {
    runId: v.id("runs"),
    status: v.optional(runStatusV),
    message: v.optional(v.string()),
    pm: v.optional(pmV),
    node: v.optional(v.string()),
    finished: v.optional(v.boolean()),
  },
  handler: async (ctx, { runId, finished, ...patch }) => {
    const clean = Object.fromEntries(Object.entries(patch).filter(([, x]) => x !== undefined));
    await ctx.db.patch("runs", runId, { ...clean, ...(finished ? { finishedAt: Date.now() } : {}) });
    if (finished) await pumpIfBacktest(ctx, runId);
  },
});

export const addJobs = internalMutation({
  args: {
    runId: v.id("runs"),
    targets: v.array(v.object({ pkg: v.string(), current: v.string(), latest: v.string(), major: v.boolean(), targetVersion: v.optional(v.string()) })),
  },
  handler: async (ctx, { runId, targets }) => {
    for (const t of targets) {
      await ctx.db.insert("jobs", { runId, ...t, state: "queued", attempts: 0, stages: [], failing: [] });
    }
    await dispatchJobs(ctx, runId);
  },
});

export const finishJob = internalMutation({
  args: {
    jobId: v.id("jobs"),
    verdict: v.optional(verdictV),
    stages: v.array(stageResultV),
    failing: v.array(v.string()),
    excerpt: v.optional(v.string()),
    sentryEventId: v.optional(v.string()),
    retry: v.boolean(),
  },
  handler: async (ctx, { jobId, retry, ...result }) => {
    const job = await ctx.db.get("jobs", jobId);
    if (!job) return;
    if (retry) {
      await ctx.db.patch("jobs", jobId, { state: "queued", attempts: job.attempts + 1, stages: result.stages });
    } else {
      await ctx.db.patch("jobs", jobId, { ...result, state: "done" });
      if (result.verdict === "red") await ctx.scheduler.runAfter(0, internal.changelog.fetchNotes, { jobId });
    }
    await dispatchJobs(ctx, job.runId);
  },
});

export async function dispatchJobs(ctx: MutationCtx, runId: Id<"runs">) {
  const jobs = await ctx.db.query("jobs").withIndex("by_run", (q) => q.eq("runId", runId)).take(50);
  let running = jobs.filter((j) => j.state === "running").length;
  for (const j of jobs) {
    if (running >= PARALLEL) break;
    if (j.state !== "queued") continue;
    await ctx.db.patch("jobs", j._id, { state: "running", startedAt: Date.now() });
    await ctx.scheduler.runAfter(0, internal.rehearse.rehearsePackage, { runId, jobId: j._id });
    running++;
  }
  if (jobs.length && jobs.every((j) => j.state === "done")) {
    await ctx.db.patch("runs", runId, { status: "done", finishedAt: Date.now() });
    await pumpIfBacktest(ctx, runId);
  }
}

export const setChangelog = internalMutation({
  args: { jobId: v.id("jobs"), changelog: v.array(v.string()) },
  handler: async (ctx, { jobId, changelog }) => {
    await ctx.db.patch("jobs", jobId, { changelog });
  },
});

async function pumpIfBacktest(ctx: MutationCtx, runId: Id<"runs">) {
  const run = await ctx.db.get("runs", runId);
  if (run?.kind === "backtest") await ctx.scheduler.runAfter(0, internal.backtest.pump, {});
}

// Convex kills an action after 10 minutes without running its catch/finally. Actions keep
// to a 9 minute budget; this sweep is the backstop for any that still die mid-run.
const JOB_LIMIT_MS = 12 * 60 * 1000;
const BASELINE_LIMIT_MS = 15 * 60 * 1000;
export const MSG_STOPPED = "Infrastructure error. The run was stopped.";

export const sweep = internalMutation({
  args: {},
  handler: async (ctx) => {
    const now = Date.now();
    const recent = await ctx.db
      .query("runs")
      .withIndex("by_createdAt", (q) => q.gt("createdAt", now - 2 * 24 * 60 * 60 * 1000))
      .take(1000);
    for (const run of recent) {
      if ((run.status === "queued" || run.status === "baseline") && now - run.createdAt > BASELINE_LIMIT_MS) {
        await ctx.db.patch("runs", run._id, { status: "failed", message: MSG_STOPPED, finishedAt: now });
        await pumpIfBacktest(ctx, run._id);
        continue;
      }
      if (run.status !== "rehearsing") continue;
      const jobs = await ctx.db.query("jobs").withIndex("by_run", (q) => q.eq("runId", run._id)).take(50);
      let swept = false;
      for (const j of jobs) {
        if (j.state === "running" && now - (j.startedAt ?? run.createdAt) > JOB_LIMIT_MS) {
          await ctx.db.patch("jobs", j._id, { state: "done", verdict: "grey" });
          swept = true;
        }
      }
      if (swept) await dispatchJobs(ctx, run._id);
    }
  },
});
