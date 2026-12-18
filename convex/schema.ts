import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export const pmV = v.union(v.literal("npm"), v.literal("pnpm"), v.literal("yarn"));
export const verdictV = v.union(v.literal("green"), v.literal("red"), v.literal("yellow"), v.literal("grey"));
export const stageResultV = v.object({
  stage: v.union(v.literal("install"), v.literal("build"), v.literal("typecheck"), v.literal("test")),
  status: v.union(v.literal("pass"), v.literal("fail"), v.literal("skip"), v.literal("timeout"), v.literal("error")),
  exitCode: v.union(v.number(), v.null()),
  ms: v.number(),
});
export const runKindV = v.union(v.literal("live"), v.literal("replay"), v.literal("backtest"), v.literal("cron"));
export const runStatusV = v.union(
  v.literal("queued"),
  v.literal("baseline"),
  v.literal("rehearsing"),
  v.literal("done"),
  v.literal("baseline_red"),
  v.literal("rejected"),
  v.literal("failed"),
);

export default defineSchema({
  runs: defineTable({
    owner: v.string(),
    repo: v.string(),
    sha: v.optional(v.string()),
    pm: v.optional(pmV),
    node: v.optional(v.string()),
    kind: runKindV,
    status: runStatusV,
    message: v.optional(v.string()),
    createdAt: v.number(),
    finishedAt: v.optional(v.number()),
    target: v.optional(v.object({ pkg: v.string(), from: v.string(), to: v.string() })),
  })
    .index("by_createdAt", ["createdAt"])
    .index("by_kind", ["kind"])
    .index("by_repo_kind", ["owner", "repo", "kind"]),
  jobs: defineTable({
    runId: v.id("runs"),
    pkg: v.string(),
    current: v.string(),
    latest: v.string(),
    major: v.boolean(),
    targetVersion: v.optional(v.string()),
    state: v.union(v.literal("queued"), v.literal("running"), v.literal("done")),
    attempts: v.number(),
    verdict: v.optional(verdictV),
    stages: v.array(stageResultV),
    failing: v.array(v.string()),
    excerpt: v.optional(v.string()),
    changelog: v.optional(v.array(v.string())),
    sentryEventId: v.optional(v.string()),
    startedAt: v.optional(v.number()),
  }).index("by_run", ["runId"]),
  events: defineTable({
    runId: v.id("runs"),
    jobId: v.optional(v.id("jobs")),
    t: v.number(),
    line: v.string(),
  }).index("by_run_t", ["runId", "t"]),
  quota: defineTable({ day: v.string(), used: v.number() }).index("by_day", ["day"]),
  backtest: defineTable({
    owner: v.string(),
    repo: v.string(),
    number: v.number(),
    url: v.string(),
    pkg: v.string(),
    from: v.string(),
    to: v.string(),
    baseSha: v.string(),
    label: v.union(v.literal("safe"), v.literal("breaking")),
    lockedAt: v.string(),
    runId: v.optional(v.id("runs")),
  }).index("by_url", ["url"]),
});
