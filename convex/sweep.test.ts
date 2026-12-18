import { convexTest } from "convex-test";
import { describe, expect, it } from "vitest";
import { internal } from "./_generated/api";
import schema from "./schema";

const modules = import.meta.glob("./**/*.ts");
const MIN = 60 * 1000;

async function runWithJob(t: ReturnType<typeof convexTest>, startedAt: number, kind: "live" | "backtest" = "live") {
  const runId = await t.run((ctx) =>
    ctx.db.insert("runs", { owner: "o", repo: "r", kind, status: "rehearsing", pm: "npm", node: "22", createdAt: Date.now() - 20 * MIN }),
  );
  const jobId = await t.run((ctx) =>
    ctx.db.insert("jobs", {
      runId, pkg: "chalk", current: "4.1.2", latest: "5.3.0", major: true, state: "running", attempts: 0, stages: [], failing: [], startedAt,
    }),
  );
  return { runId, jobId };
}

describe("sweep", () => {
  it("marks a package grey when its action died past the time limit, and finishes the run", async () => {
    const t = convexTest(schema, modules);
    const { runId, jobId } = await runWithJob(t, Date.now() - 13 * MIN);
    await t.mutation(internal.events.sweep, {});
    expect(await t.run((ctx) => ctx.db.get("jobs", jobId))).toMatchObject({ state: "done", verdict: "grey" });
    expect((await t.run((ctx) => ctx.db.get("runs", runId)))?.status).toBe("done");
  });

  it("leaves a package that is still inside its time limit alone", async () => {
    const t = convexTest(schema, modules);
    const { jobId } = await runWithJob(t, Date.now() - 2 * MIN);
    await t.mutation(internal.events.sweep, {});
    expect((await t.run((ctx) => ctx.db.get("jobs", jobId)))?.state).toBe("running");
  });

  it("stops a run stuck in the baseline and lets the backtest pull the next PR", async () => {
    const t = convexTest(schema, modules);
    const runId = await t.run((ctx) =>
      ctx.db.insert("runs", { owner: "o", repo: "r", kind: "backtest", status: "baseline", createdAt: Date.now() - 16 * MIN }),
    );
    await t.mutation(internal.events.sweep, {});
    expect(await t.run((ctx) => ctx.db.get("runs", runId))).toMatchObject({
      status: "failed",
      message: "Infrastructure error. The run was stopped.",
    });
    const scheduled = await t.run((ctx) => ctx.db.system.query("_scheduled_functions").collect());
    expect(scheduled.map((s) => s.name)).toContain("backtest:pump");
  });

  it("leaves a fresh baseline alone", async () => {
    const t = convexTest(schema, modules);
    const runId = await t.run((ctx) =>
      ctx.db.insert("runs", { owner: "o", repo: "r", kind: "live", status: "baseline", createdAt: Date.now() - 3 * MIN }),
    );
    await t.mutation(internal.events.sweep, {});
    expect((await t.run((ctx) => ctx.db.get("runs", runId)))?.status).toBe("baseline");
  });
});
