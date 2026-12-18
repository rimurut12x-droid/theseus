import { v } from "convex/values";
import { parseRepoUrl } from "../core/repoUrl";
import { internal } from "./_generated/api";
import type { Doc } from "./_generated/dataModel";
import { PRESETS } from "./presets";
import { mutation, query } from "./_generated/server";

export const MSG_CAP = "Today's live runs are used up. Try again after 00:00 UTC.";
export const MSG_PAUSED = "Live runs are paused. Showing recorded runs.";

const cap = () => Number(process.env.THESEUS_DAILY_RUNS ?? "10") || 10;
const disabled = () => process.env.THESEUS_LIVE_DISABLED === "1";
const utcDay = (ms: number) => new Date(ms).toISOString().slice(0, 10);

export const start = mutation({
  args: { url: v.string() },
  handler: async (ctx, { url }) => {
    if (disabled()) return { error: MSG_PAUSED };
    const ref = parseRepoUrl(url);
    if ("error" in ref) return { error: ref.error };
    const now = Date.now();
    const day = utcDay(now);
    const row = await ctx.db.query("quota").withIndex("by_day", (q) => q.eq("day", day)).unique();
    const used = row?.used ?? 0;
    if (used >= cap()) return { error: MSG_CAP };
    if (row) await ctx.db.patch("quota", row._id, { used: used + 1 });
    else await ctx.db.insert("quota", { day, used: 1 });
    const runId = await ctx.db.insert("runs", { ...ref, kind: "live", status: "queued", createdAt: now });
    await ctx.scheduler.runAfter(0, internal.rehearse.validateAndBaseline, { runId });
    return { runId };
  },
});

export const get = query({
  args: { runId: v.id("runs") },
  handler: (ctx, { runId }) => ctx.db.get("runs", runId),
});

export const jobs = query({
  args: { runId: v.id("runs") },
  handler: (ctx, { runId }) => ctx.db.query("jobs").withIndex("by_run", (q) => q.eq("runId", runId)).take(50),
});

export const events = query({
  args: { runId: v.id("runs") },
  handler: (ctx, { runId }) =>
    ctx.db.query("events").withIndex("by_run_t", (q) => q.eq("runId", runId)).order("desc").take(400)
      .then((rows) => rows.reverse()),
});

export const recent = query({
  args: {},
  handler: (ctx) => ctx.db.query("runs").withIndex("by_createdAt").order("desc").take(20),
});

export const quotaToday = query({
  args: { day: v.string() },
  handler: async (ctx, { day }) => {
    const row = await ctx.db.query("quota").withIndex("by_day", (q) => q.eq("day", day)).unique();
    return { used: row?.used ?? 0, cap: cap(), disabled: disabled() };
  },
});

export const replays = query({
  args: {},
  handler: async (ctx) => {
    const latest = new Map<string, Doc<"runs">>();
    for (const kind of ["replay", "cron"] as const) {
      const rows = await ctx.db.query("runs").withIndex("by_kind", (q) => q.eq("kind", kind)).order("desc").take(100);
      for (const r of rows) {
        if (r.status !== "done") continue;
        const key = `${r.owner}/${r.repo}`;
        if (!PRESETS.includes(key)) continue;
        const seen = latest.get(key);
        if (!seen || seen.createdAt < r.createdAt) latest.set(key, r);
      }
    }
    return [...latest.values()].sort((a, b) => `${a.owner}/${a.repo}`.localeCompare(`${b.owner}/${b.repo}`));
  },
});
