import { convexTest } from "convex-test";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { internal } from "./_generated/api";
import schema from "./schema";

type R = { exitCode: number | null; output: string; timedOut: boolean };
const ok = (output = ""): R => ({ exitCode: 0, output, timedOut: false });
const fail = (output = ""): R => ({ exitCode: 1, output, timedOut: false });

let script: [RegExp, R][] = [];
vi.mock("./sandbox", () => ({
  openBox: vi.fn(async () => ({ id: `box-${Math.random()}` })),
  closeBox: vi.fn(async () => undefined),
  exec: vi.fn(async (_box: unknown, cmd: string) => {
    for (const [re, r] of script) if (re.test(cmd)) return r;
    return ok();
  }),
}));

const modules = import.meta.glob("./**/*.ts");
const PKG = JSON.stringify({ name: "x", scripts: { test: "vitest run" } });
const outdated = (n: number) =>
  JSON.stringify(Object.fromEntries(Array.from({ length: n }, (_, i) => [`p${i}`, { current: "1.0.0", latest: "2.0.0" }])));

async function newRun(t: ReturnType<typeof convexTest>) {
  return t.run((ctx) =>
    ctx.db.insert("runs", { owner: "o", repo: "r", kind: "live", status: "queued", createdAt: Date.now() }),
  );
}

describe("validateAndBaseline", () => {
  beforeEach(() => {
    script = [[/cat package\.json/, ok(PKG)]];
  });
  afterEach(() => vi.clearAllMocks());

  it("stops with baseline_red when tests already fail", async () => {
    script.unshift([/run test/, fail(" FAIL  a.test.ts > adds")]);
    const t = convexTest(schema, modules);
    const runId = await newRun(t);
    await t.action(internal.rehearse.validateAndBaseline, { runId });
    const run = await t.run((ctx) => ctx.db.get("runs", runId));
    expect(run?.status).toBe("baseline_red");
    expect(run?.message).toBe("Your tests are already red before any upgrade.");
  });

  it("backtest runs rehearse only the PR's package at the PR's version, skipping outdated", async () => {
    script.unshift([/outdated/, fail(outdated(3))]);
    const t = convexTest(schema, modules);
    const runId = await t.run((ctx) =>
      ctx.db.insert("runs", {
        owner: "o", repo: "r", kind: "backtest", status: "queued", createdAt: 1, sha: "abc123",
        target: { pkg: "chalk", from: "4.1.2", to: "5.0.1" },
      }),
    );
    await t.action(internal.rehearse.validateAndBaseline, { runId });
    const jobs = await t.run((ctx) => ctx.db.query("jobs").collect());
    expect(jobs.map((j) => [j.pkg, j.current, j.targetVersion, j.major])).toEqual([["chalk", "4.1.2", "5.0.1", true]]);
  });

  it("parses outdated output even though the command exits 1", async () => {
    script.unshift([/outdated/, fail(outdated(2))]);
    const t = convexTest(schema, modules);
    const runId = await newRun(t);
    await t.action(internal.rehearse.validateAndBaseline, { runId });
    const jobs = await t.run((ctx) => ctx.db.query("jobs").collect());
    expect(jobs.map((j) => j.pkg).sort()).toEqual(["p0", "p1"]);
  });

  it("starts at most 5 package rehearsals at once", async () => {
    script.unshift([/outdated/, fail(outdated(7))]);
    const t = convexTest(schema, modules);
    const runId = await newRun(t);
    await t.action(internal.rehearse.validateAndBaseline, { runId });
    const jobs = await t.run((ctx) => ctx.db.query("jobs").collect());
    expect(jobs.filter((j) => j.state === "running")).toHaveLength(5);
    expect(jobs.filter((j) => j.state === "queued")).toHaveLength(2);
  });

  it("says the baseline timed out, not that the project does not build, when tests run too long", async () => {
    script.unshift([/run test/, { exitCode: null, output: "", timedOut: true }]);
    const t = convexTest(schema, modules);
    const runId = await newRun(t);
    await t.action(internal.rehearse.validateAndBaseline, { runId });
    expect(await t.run((ctx) => ctx.db.get("runs", runId))).toMatchObject({
      status: "failed",
      message: "The baseline ran out of time, so upgrades cannot be judged.",
    });
  });

  it("stops the run instead of claiming everything is up to date when outdated output is unreadable", async () => {
    script.unshift([/outdated/, fail("npm error code ETIMEDOUT")]);
    const t = convexTest(schema, modules);
    const runId = await newRun(t);
    await t.action(internal.rehearse.validateAndBaseline, { runId });
    const run = await t.run((ctx) => ctx.db.get("runs", runId));
    expect(run).toMatchObject({ status: "failed", message: "Could not read the list of outdated packages, so nothing was rehearsed." });
  });

  it("stops the run when the outdated check times out", async () => {
    script.unshift([/outdated/, { exitCode: null, output: "{}", timedOut: true }]);
    const t = convexTest(schema, modules);
    const runId = await newRun(t);
    await t.action(internal.rehearse.validateAndBaseline, { runId });
    expect((await t.run((ctx) => ctx.db.get("runs", runId)))?.status).toBe("failed");
  });

  it("rejects a monorepo before installing", async () => {
    script = [[/cat package\.json/, ok(JSON.stringify({ workspaces: ["a"], scripts: { test: "x" } }))]];
    const t = convexTest(schema, modules);
    const runId = await newRun(t);
    await t.action(internal.rehearse.validateAndBaseline, { runId });
    const run = await t.run((ctx) => ctx.db.get("runs", runId));
    expect(run).toMatchObject({ status: "rejected", message: "Monorepos are not supported yet." });
  });
});

describe("rehearsePackage", () => {
  beforeEach(() => {
    script = [[/cat package\.json/, ok(PKG)]];
  });

  async function setup(t: ReturnType<typeof convexTest>, kind: "live" | "backtest" = "live") {
    const runId = await t.run((ctx) =>
      ctx.db.insert("runs", { owner: "o", repo: "r", kind, status: "rehearsing", pm: "npm", node: "22", createdAt: Date.now() }),
    );
    const jobId = await t.run((ctx) =>
      ctx.db.insert("jobs", {
        runId, pkg: "chalk", current: "4.1.2", latest: "5.3.0", major: true, state: "running", attempts: 0, stages: [], failing: [],
      }),
    );
    return { runId, jobId };
  }

  it("marks the package grey when install times out", async () => {
    script.unshift([/install/, { exitCode: null, output: "", timedOut: true }]);
    const t = convexTest(schema, modules);
    const { runId, jobId } = await setup(t);
    await t.action(internal.rehearse.rehearsePackage, { runId, jobId });
    const job = await t.run((ctx) => ctx.db.get("jobs", jobId));
    expect(job?.verdict).toBe("grey");
  });

  it("retries a failed clone before calling it an infrastructure error", async () => {
    let fetches = 0;
    const flaky: R = { exitCode: 128, output: "fatal: Could not resolve host: github.com", timedOut: false };
    script.unshift([/git fetch/, flaky]);
    const sandbox = await import("./sandbox");
    const real = vi.mocked(sandbox.exec).getMockImplementation()!;
    vi.mocked(sandbox.exec).mockImplementation(async (box, cmd, opts) => {
      if (/git fetch/.test(cmd) && ++fetches >= 2) return ok();
      return real(box, cmd, opts);
    });
    script.unshift([/grep -rlE/, ok("src/a.ts\n")], [/cat -- /, ok("import chalk from 'chalk'")]);
    const t = convexTest(schema, modules);
    const { runId, jobId } = await setup(t);
    await t.action(internal.rehearse.rehearsePackage, { runId, jobId });
    vi.mocked(sandbox.exec).mockImplementation(real);
    const job = await t.run((ctx) => ctx.db.get("jobs", jobId));
    expect(fetches).toBe(2);
    expect(job?.verdict).toBe("green");
  });

  it("marks the package red with failing test names", async () => {
    script.unshift([/run test/, fail(" FAIL  src/a.test.ts > colours output\nError: boom")]);
    script.unshift([/grep -rlE/, ok("src/a.ts\n")], [/cat -- /, ok("import chalk from 'chalk'")]);
    const t = convexTest(schema, modules);
    const { runId, jobId } = await setup(t);
    await t.action(internal.rehearse.rehearsePackage, { runId, jobId });
    const job = await t.run((ctx) => ctx.db.get("jobs", jobId));
    expect(job).toMatchObject({ verdict: "red", failing: ["colours output"], state: "done" });
  });

  it("schedules changelog notes only for red packages", async () => {
    script.unshift([/run test/, fail(" FAIL  src/a.test.ts > colours output")]);
    const t = convexTest(schema, modules);
    const { runId, jobId } = await setup(t);
    await t.action(internal.rehearse.rehearsePackage, { runId, jobId });
    const scheduled = await t.run((ctx) => ctx.db.system.query("_scheduled_functions").collect());
    expect(scheduled.map((s) => s.name)).toContain("changelog:fetchNotes");
  });

  it("does not fetch changelog notes for green packages", async () => {
    script.unshift([/grep -rlE/, ok("src/a.ts\n")], [/cat -- /, ok("import chalk from 'chalk'")]);
    const t = convexTest(schema, modules);
    const { runId, jobId } = await setup(t);
    await t.action(internal.rehearse.rehearsePackage, { runId, jobId });
    const scheduled = await t.run((ctx) => ctx.db.system.query("_scheduled_functions").collect());
    expect(scheduled.map((s) => s.name)).not.toContain("changelog:fetchNotes");
  });

  it("marks the package yellow when nothing imports it", async () => {
    const t = convexTest(schema, modules);
    const { runId, jobId } = await setup(t);
    await t.action(internal.rehearse.rehearsePackage, { runId, jobId });
    expect((await t.run((ctx) => ctx.db.get("jobs", jobId)))?.verdict).toBe("yellow");
  });

  it("marks the package grey, without starting tests, when the action time budget is used up", async () => {
    let clock = Date.now();
    const now = vi.spyOn(Date, "now").mockImplementation(() => clock);
    const sandbox = await import("./sandbox");
    const real = vi.mocked(sandbox.exec).getMockImplementation()!;
    vi.mocked(sandbox.exec).mockImplementation(async (box, cmd, opts) => {
      if (/install/.test(cmd)) clock += 8.5 * 60 * 1000;
      return real(box, cmd, opts);
    });
    const t = convexTest(schema, modules);
    const { runId, jobId } = await setup(t);
    await t.action(internal.rehearse.rehearsePackage, { runId, jobId });
    const cmds = vi.mocked(sandbox.exec).mock.calls.map((c) => c[1]);
    vi.mocked(sandbox.exec).mockImplementation(real);
    now.mockRestore();
    expect(cmds.some((c) => /run test/.test(c))).toBe(false);
    expect((await t.run((ctx) => ctx.db.get("jobs", jobId)))?.verdict).toBe("grey");
  });

  it("never gives a stage more time than the action has left", async () => {
    const sandbox = await import("./sandbox");
    const t = convexTest(schema, modules);
    const { runId, jobId } = await setup(t);
    await t.action(internal.rehearse.rehearsePackage, { runId, jobId });
    const timeouts = vi.mocked(sandbox.exec).mock.calls.map((c) => c[2].timeoutSec);
    expect(Math.max(...timeouts)).toBeLessThanOrEqual(9 * 60 - 30);
  });

  it("requeues a grey backtest job once", async () => {
    script.unshift([/install/, { exitCode: null, output: "", timedOut: true }]);
    const t = convexTest(schema, modules);
    const { runId, jobId } = await setup(t, "backtest");
    await t.action(internal.rehearse.rehearsePackage, { runId, jobId });
    const job = await t.run((ctx) => ctx.db.get("jobs", jobId));
    expect(job).toMatchObject({ attempts: 1 });
    expect(job?.verdict).toBeUndefined();
  });

  it("bumps to targetVersion when set", async () => {
    const { exec } = await import("./sandbox");
    const t = convexTest(schema, modules);
    const { runId, jobId } = await setup(t);
    await t.run((ctx) => ctx.db.patch("jobs", jobId, { targetVersion: "5.0.1" }));
    await t.action(internal.rehearse.rehearsePackage, { runId, jobId });
    const cmds = (exec as unknown as { mock: { calls: [unknown, string][] } }).mock.calls.map((c) => c[1]);
    expect(cmds.some((c) => c.includes("npm install chalk@5.0.1"))).toBe(true);
  });
});
