import { convexTest } from "convex-test";
import { describe, expect, it } from "vitest";
import { api } from "./_generated/api";
import { PRESETS } from "./presets";
import schema from "./schema";

const modules = import.meta.glob("./**/*.ts");
const P0 = PRESETS[0].split("/");
const P1 = PRESETS[1].split("/");

describe("runs.replays", () => {
  it("only lists preset repos", async () => {
    const t = convexTest(schema, modules);
    const [owner, repo] = PRESETS[0].split("/");
    await t.run(async (ctx) => {
      await ctx.db.insert("runs", { owner, repo, kind: "replay", status: "done", createdAt: 1 });
      await ctx.db.insert("runs", { owner: "not", repo: "preset", kind: "replay", status: "done", createdAt: 2 });
    });
    expect((await t.query(api.runs.replays, {})).map((r) => `${r.owner}/${r.repo}`)).toEqual([PRESETS[0]]);
  });

  it("returns the latest finished replay or cron run per repo, never live runs", async () => {
    const t = convexTest(schema, modules);
    await t.run(async (ctx) => {
      const base = { status: "done" as const, finishedAt: 1 };
      await ctx.db.insert("runs", { owner: P0[0], repo: P0[1], kind: "replay", createdAt: 1, ...base });
      await ctx.db.insert("runs", { owner: P0[0], repo: P0[1], kind: "cron", createdAt: 5, ...base });
      await ctx.db.insert("runs", { owner: P1[0], repo: P1[1], kind: "replay", createdAt: 3, ...base });
      await ctx.db.insert("runs", { owner: "c", repo: "z", kind: "live", createdAt: 9, ...base });
      await ctx.db.insert("runs", { owner: P1[0], repo: P1[1], kind: "cron", createdAt: 7, status: "rehearsing" });
    });
    const rows = await t.query(api.runs.replays, {});
    expect(rows.map((r) => [r.owner, r.repo, r.createdAt])).toEqual([
      [...P0, 5],
      [...P1, 3],
    ]);
  });
});
