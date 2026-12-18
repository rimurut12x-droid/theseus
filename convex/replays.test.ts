import { convexTest } from "convex-test";
import { describe, expect, it } from "vitest";
import { api } from "./_generated/api";
import schema from "./schema";

const modules = import.meta.glob("./**/*.ts");

describe("runs.replays", () => {
  it("returns the latest finished replay or cron run per repo, never live runs", async () => {
    const t = convexTest(schema, modules);
    await t.run(async (ctx) => {
      const base = { status: "done" as const, finishedAt: 1 };
      await ctx.db.insert("runs", { owner: "a", repo: "x", kind: "replay", createdAt: 1, ...base });
      await ctx.db.insert("runs", { owner: "a", repo: "x", kind: "cron", createdAt: 5, ...base });
      await ctx.db.insert("runs", { owner: "b", repo: "y", kind: "replay", createdAt: 3, ...base });
      await ctx.db.insert("runs", { owner: "c", repo: "z", kind: "live", createdAt: 9, ...base });
      await ctx.db.insert("runs", { owner: "b", repo: "y", kind: "cron", createdAt: 7, status: "rehearsing" });
    });
    const rows = await t.query(api.runs.replays, {});
    expect(rows.map((r) => [r.owner, r.repo, r.createdAt])).toEqual([
      ["a", "x", 5],
      ["b", "y", 3],
    ]);
  });
});
