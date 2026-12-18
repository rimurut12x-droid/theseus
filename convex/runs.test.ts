import { convexTest } from "convex-test";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { api } from "./_generated/api";
import schema from "./schema";

const modules = import.meta.glob("./**/*.ts");
const URL = "https://github.com/sindresorhus/slugify";
const today = () => new Date().toISOString().slice(0, 10);

describe("runs.start", () => {
  beforeEach(() => {
    process.env.THESEUS_DAILY_RUNS = "2";
    delete process.env.THESEUS_LIVE_DISABLED;
  });
  afterEach(() => {
    delete process.env.THESEUS_DAILY_RUNS;
  });

  it("admits runs until the daily cap, then refuses", async () => {
    const t = convexTest(schema, modules);
    expect(await t.mutation(api.runs.start, { url: URL })).toHaveProperty("runId");
    expect(await t.mutation(api.runs.start, { url: URL })).toHaveProperty("runId");
    expect(await t.mutation(api.runs.start, { url: URL })).toEqual({
      error: "Today's live runs are used up. Try again after 00:00 UTC.",
    });
  });

  it("admits exactly one of two runs racing for the last slot", async () => {
    const t = convexTest(schema, modules);
    await t.run(async (ctx) => ctx.db.insert("quota", { day: today(), used: 1 }));
    const res = await Promise.all([t.mutation(api.runs.start, { url: URL }), t.mutation(api.runs.start, { url: URL })]);
    expect(res.filter((r) => "runId" in r)).toHaveLength(1);
  });

  it("refuses when the kill switch is on", async () => {
    process.env.THESEUS_LIVE_DISABLED = "1";
    const t = convexTest(schema, modules);
    expect(await t.mutation(api.runs.start, { url: URL })).toEqual({ error: "Live runs are paused. Showing recorded runs." });
  });

  it("rejects an invalid URL without spending quota", async () => {
    const t = convexTest(schema, modules);
    expect(await t.mutation(api.runs.start, { url: "https://gitlab.com/a/b" })).toHaveProperty("error");
    expect(await t.query(api.runs.quotaToday, { day: today() })).toEqual({ used: 0, cap: 2, disabled: false });
  });

  it("creates a queued live run", async () => {
    const t = convexTest(schema, modules);
    const r = await t.mutation(api.runs.start, { url: URL });
    if (!("runId" in r)) throw new Error("not admitted");
    const run = await t.query(api.runs.get, { runId: r.runId });
    expect(run).toMatchObject({ owner: "sindresorhus", repo: "slugify", kind: "live", status: "queued" });
  });
});
