import { convexTest } from "convex-test";
import { describe, expect, it } from "vitest";
import { internal } from "./_generated/api";
import { PRESETS } from "./presets";
import schema from "./schema";

const modules = import.meta.glob("./**/*.ts");

describe("presets", () => {
  it("has at most 3 preset repos", () => {
    expect(PRESETS.length).toBeGreaterThan(0);
    expect(PRESETS.length).toBeLessThanOrEqual(3);
  });

  it("rehearseAll queues one cron run per preset and schedules its baseline", async () => {
    const t = convexTest(schema, modules);
    await t.mutation(internal.presets.rehearseAll, {});
    const runs = await t.run((ctx) => ctx.db.query("runs").collect());
    expect(runs.map((r) => `${r.owner}/${r.repo}:${r.kind}:${r.status}`).sort()).toEqual(
      PRESETS.map((p) => `${p}:cron:queued`).sort(),
    );
    const scheduled = await t.run((ctx) => ctx.db.system.query("_scheduled_functions").collect());
    expect(scheduled.filter((s) => s.name === "rehearse:validateAndBaseline")).toHaveLength(PRESETS.length);
  });

  it("startPreset records a replay run without touching the live quota", async () => {
    const t = convexTest(schema, modules);
    await t.mutation(internal.presets.startPreset, { repo: PRESETS[0], kind: "replay" });
    const run = await t.run((ctx) => ctx.db.query("runs").first());
    expect(run?.kind).toBe("replay");
    expect(await t.run((ctx) => ctx.db.query("quota").collect())).toEqual([]);
  });
});
