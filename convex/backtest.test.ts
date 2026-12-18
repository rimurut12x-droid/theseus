import { convexTest } from "convex-test";
import { describe, expect, it } from "vitest";
import { api } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import schema from "./schema";

const modules = import.meta.glob("./**/*.ts");
const LOCK = "2026-12-18T06:00:00Z";

async function seed(t: ReturnType<typeof convexTest>) {
  return t.run(async (ctx) => {
    const row = (n: number, label: "safe" | "breaking", runId?: Id<"runs">) =>
      ctx.db.insert("backtest", {
        owner: "o", repo: "r", number: n, url: `https://github.com/o/r/pull/${n}`, pkg: "p", from: "1.0.0", to: "2.0.0",
        baseSha: "abc", label, lockedAt: LOCK, runId,
      });
    const run = (status: "done" | "baseline_red") =>
      ctx.db.insert("runs", { owner: "o", repo: "r", kind: "backtest", status, createdAt: 1 });
    const job = (runId: Id<"runs">, verdict: "green" | "red" | "yellow" | "grey") =>
      ctx.db.insert("jobs", { runId, pkg: "p", current: "1.0.0", latest: "2.0.0", major: true, targetVersion: "2.0.0",
        state: "done", attempts: 0, verdict, stages: [], failing: [] });
    const r1 = await run("done"); await job(r1, "green"); await row(1, "safe", r1);
    const r2 = await run("done"); await job(r2, "green"); await row(2, "breaking", r2);
    const r3 = await run("done"); await job(r3, "yellow"); await row(3, "safe", r3);
    const r4 = await run("done"); await job(r4, "grey"); await row(4, "safe", r4);
    const r5 = await run("baseline_red"); await row(5, "breaking", r5);
    await row(6, "safe");
  });
}

describe("backtest", () => {
  it("summary scores only finished rows; final grey and broken baselines are not scored", async () => {
    const t = convexTest(schema, modules);
    await seed(t);
    expect(await t.query(api.backtest.summary, {})).toEqual({
      matched: 1, scored: 3, misses: 2, notScored: 2, pending: 1, total: 6, lockedAt: LOCK,
    });
  });

  it("rows list every locked PR with its verdict", async () => {
    const t = convexTest(schema, modules);
    await seed(t);
    const rows = await t.query(api.backtest.rows, {});
    expect(rows.map((r) => [r.url.split("/").pop(), r.label, r.verdict])).toEqual([
      ["1", "safe", "green"],
      ["2", "breaking", "green"],
      ["3", "safe", "yellow"],
      ["4", "safe", "not_scored"],
      ["5", "breaking", "not_scored"],
      ["6", "safe", "pending"],
    ]);
  });

  it("summary is empty before the lock exists", async () => {
    const t = convexTest(schema, modules);
    expect(await t.query(api.backtest.summary, {})).toEqual({
      matched: 0, scored: 0, misses: 0, notScored: 0, pending: 0, total: 0, lockedAt: null,
    });
  });
});
