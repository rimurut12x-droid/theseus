// Preset public repos shown as recorded replays and re-rehearsed daily by the cron.
import { v } from "convex/values";
import { internal } from "./_generated/api";
import { internalMutation, type MutationCtx } from "./_generated/server";

export const PRESETS: readonly string[] = ["sindresorhus/slugify", "chalk/chalk", "jonschlinkert/remarkable"];

async function queue(ctx: MutationCtx, fullName: string, kind: "replay" | "cron") {
  const [owner, repo] = fullName.split("/");
  const runId = await ctx.db.insert("runs", { owner, repo, kind, status: "queued", createdAt: Date.now() });
  await ctx.scheduler.runAfter(0, internal.rehearse.validateAndBaseline, { runId });
  return runId;
}

export const startPreset = internalMutation({
  args: { repo: v.string(), kind: v.union(v.literal("replay"), v.literal("cron")) },
  handler: (ctx, { repo, kind }) => queue(ctx, repo, kind),
});

export const rehearseAll = internalMutation({
  args: {},
  handler: async (ctx) => {
    for (const p of PRESETS) await queue(ctx, p, "cron");
  },
});
