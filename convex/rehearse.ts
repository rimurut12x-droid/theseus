"use node";
import { v } from "convex/values";
import { ACTION_BUDGET_MS, stageBudget } from "../core/budget";
import { errorExcerpt, failingTests } from "../core/failures";
import { isImported } from "../core/imports";
import { pickNode } from "../core/node";
import { parseOutdated, selectTargets } from "../core/outdated";
import { detectPM, pmCommands, type PM } from "../core/pm";
import { verdictFor, type Stage, type StageResult } from "../core/verdict";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { internalAction, type ActionCtx } from "./_generated/server";
import { closeBox, exec, openBox, type Box } from "./sandbox";
import { captureError, flush, withSpan } from "./telemetry";
import { validateRepoFiles } from "./validate";

export const MSG_BASELINE_RED = "Your tests are already red before any upgrade.";
export const MSG_NO_BUILD = "The project does not install or build on a clean machine, so upgrades cannot be judged.";
export const MSG_BASELINE_TIMEOUT = "The baseline ran out of time, so upgrades cannot be judged.";
export const MSG_UP_TO_DATE = "Every direct dependency is already on its latest version.";
export const MSG_OUTDATED_UNREADABLE = "Could not read the list of outdated packages, so nothing was rehearsed.";

const DIR = "/home/daytona/repo";
const TIMEOUT: Record<Stage, number> = { install: 300, build: 300, typecheck: 300, test: 600 };
const MAX_LINES = 400;

type Pkg = { scripts?: Record<string, string> };
type Ctx = { runId: Id<"runs">; jobId?: Id<"jobs">; box: Box; node: string; deadline: number };

function nodePrefix(node: string): string {
  return `export N_PREFIX=$HOME/.n PATH=$HOME/.n/bin:$PATH CI=1 FORCE_COLOR=0; (node -v | grep -q "^v${node}\\.") || npx -y n ${node} >/dev/null 2>&1;`;
}

async function log(ctx: ActionCtx, c: Ctx, text: string) {
  const lines = text.split("\n").filter((l) => l.length > 0);
  const kept = lines.length > MAX_LINES ? [...lines.slice(0, 50), `… ${lines.length - MAX_LINES} lines omitted …`, ...lines.slice(-(MAX_LINES - 51))] : lines;
  const t = Date.now();
  for (let i = 0; i < kept.length; i += 200) {
    await ctx.runMutation(internal.events.append, {
      runId: c.runId,
      jobId: c.jobId,
      lines: kept.slice(i, i + 200).map((line, k) => ({ t: t + i + k, line: line.slice(0, 500) })),
    });
  }
}

async function sh(ctx: ActionCtx, c: Ctx, cmd: string, wantSec: number, cwd = DIR) {
  await log(ctx, c, `$ ${cmd}`);
  const timeoutSec = stageBudget(wantSec, c.deadline, Date.now());
  if (timeoutSec === 0) {
    await log(ctx, c, "[not started: the time limit for this rehearsal was used up]");
    return { exitCode: null, output: "", timedOut: true };
  }
  const r = await exec(c.box, `${nodePrefix(c.node)} ${cmd}`, { cwd, timeoutSec });
  await log(ctx, c, r.timedOut ? `${r.output}\n[timed out after ${timeoutSec}s]` : r.output);
  return r;
}

async function stage(ctx: ActionCtx, c: Ctx, name: Stage, cmd: string): Promise<{ result: StageResult; output: string }> {
  const t0 = Date.now();
  const r = await withSpan(`stage.${name}`, { stage: name }, () => sh(ctx, c, cmd, TIMEOUT[name]));
  const status: StageResult["status"] = r.timedOut ? "timeout" : r.exitCode === 0 ? "pass" : "fail";
  return { result: { stage: name, status, exitCode: r.exitCode, ms: Date.now() - t0 }, output: r.output };
}

async function checkout(ctx: ActionCtx, c: Ctx, owner: string, repo: string, sha?: string) {
  const ref = sha ?? "HEAD";
  // Fresh sandboxes sometimes fail DNS for a few seconds; try the clone three times before calling it infra.
  for (let attempt = 1; attempt <= 3; attempt++) {
    const r = await sh(
      ctx,
      c,
      `rm -rf ${DIR} && git init -q ${DIR} && cd ${DIR} && git remote add origin https://github.com/${owner}/${repo}.git && git fetch -q --depth 1 origin ${ref} && git checkout -q FETCH_HEAD`,
      180,
      "/home/daytona",
    );
    if (r.exitCode === 0) return;
    if (attempt < 3) await exec(c.box, `sleep ${attempt * 5}`, { cwd: "/home/daytona", timeoutSec: 30 });
  }
  throw new Error(`Could not fetch ${owner}/${repo}${sha ? `@${sha}` : ""}`);
}

async function readRepo(ctx: ActionCtx, c: Ctx) {
  const ls = await exec(c.box, "ls -a", { cwd: DIR, timeoutSec: 30 });
  const files = ls.output.split(/\s+/).filter(Boolean);
  const pj = await exec(c.box, "cat package.json", { cwd: DIR, timeoutSec: 30 });
  let pkg: (Pkg & { engines?: { node?: string } }) | null = null;
  try { pkg = JSON.parse(pj.output); } catch { pkg = null; }
  const nv = await exec(c.box, "cat .nvmrc 2>/dev/null || cat .node-version 2>/dev/null || true", { cwd: DIR, timeoutSec: 30 });
  return { files, pkg, nvmrc: nv.output.trim() || null };
}

async function buildStages(ctx: ActionCtx, c: Ctx, pm: PM, pkg: Pkg, installCmd: string) {
  const cmds = pmCommands(pm);
  const out: { result: StageResult; output: string }[] = [];
  const steps: [Stage, string | null][] = [
    ["install", installCmd],
    ["build", pkg.scripts?.build ? cmds.run("build") : null],
    ["typecheck", pkg.scripts?.typecheck ? cmds.run("typecheck") : null],
    ["test", cmds.run("test")],
  ];
  for (const [name, cmd] of steps) {
    if (!cmd) {
      out.push({ result: { stage: name, status: "skip", exitCode: null, ms: 0 }, output: "" });
      continue;
    }
    const s = await stage(ctx, c, name, cmd);
    out.push(s);
    if (s.result.status !== "pass") break;
  }
  return out;
}

export const validateAndBaseline = internalAction({
  args: { runId: v.id("runs") },
  handler: async (ctx, { runId }) => {
    const run = await ctx.runQuery(internal.events.getRun, { runId });
    if (!run) return;
    await ctx.runMutation(internal.events.setRun, { runId, status: "baseline" });
    const t0 = Date.now();
    const box = await openBox();
    const c: Ctx = { runId, box, node: "22", deadline: t0 + ACTION_BUDGET_MS };
    try {
      await withSpan("baseline", { repo: `${run.owner}/${run.repo}` }, async () => {
        await checkout(ctx, c, run.owner, run.repo, run.sha);
        const { files, pkg, nvmrc } = await readRepo(ctx, c);
        const valid = validateRepoFiles(pkg, files);
        if ("error" in valid) {
          await ctx.runMutation(internal.events.setRun, { runId, status: "rejected", message: valid.error, finished: true });
          return;
        }
        const pm = detectPM(files);
        c.node = pickNode(nvmrc, pkg?.engines?.node ?? null);
        await ctx.runMutation(internal.events.setRun, { runId, pm, node: c.node });
        const stages = await buildStages(ctx, c, pm, pkg!, pmCommands(pm).install);
        const bad = stages.find((s) => s.result.status !== "pass" && s.result.status !== "skip");
        if (bad) {
          const message =
            bad.result.status === "timeout" ? MSG_BASELINE_TIMEOUT
            : bad.result.stage === "test" ? MSG_BASELINE_RED
            : MSG_NO_BUILD;
          await ctx.runMutation(internal.events.setRun, { runId, status: bad.result.stage === "test" && bad.result.status === "fail" ? "baseline_red" : "failed", message, finished: true });
          return;
        }
        if (run.target) {
          const { pkg: name, from, to } = run.target;
          await ctx.runMutation(internal.events.setRun, { runId, status: "rehearsing" });
          await ctx.runMutation(internal.events.addJobs, {
            runId,
            targets: [{ pkg: name, current: from, latest: to, targetVersion: to, major: from.split(".")[0] !== to.split(".")[0] }],
          });
          return;
        }
        const od = await sh(ctx, c, pmCommands(pm).outdated, 120);
        const list = od.timedOut ? null : parseOutdated(pm, od.output);
        if (!list) {
          await ctx.runMutation(internal.events.setRun, { runId, status: "failed", message: MSG_OUTDATED_UNREADABLE, finished: true });
          return;
        }
        const targets = selectTargets(list);
        if (!targets.length) {
          await ctx.runMutation(internal.events.setRun, { runId, status: "done", message: MSG_UP_TO_DATE, finished: true });
          return;
        }
        await ctx.runMutation(internal.events.setRun, { runId, status: "rehearsing" });
        await ctx.runMutation(internal.events.addJobs, {
          runId,
          targets: targets.map((t) => ({ pkg: t.name, current: t.current, latest: t.latest, major: t.major })),
        });
      });
    } catch (e) {
      const id = await captureError(e);
      await log(ctx, c, `Infrastructure error: ${e instanceof Error ? e.message : String(e)}${id ? ` (Sentry ${id})` : ""}`);
      await ctx.runMutation(internal.events.setRun, { runId, status: "failed", message: "Infrastructure error. The run was stopped.", finished: true });
    } finally {
      await closeBox(box);
      await flush();
    }
  },
});

async function importedBy(c: Ctx, pkg: string): Promise<boolean> {
  const esc = pkg.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  // Out of time: report "not proven" (yellow) rather than guess that the package is used.
  const budget = stageBudget(60, c.deadline, Date.now());
  if (budget === 0) return false;
  const found = await exec(
    c.box,
    `grep -rlE "['\\"\\\`]${esc}(/|['\\"\\\`])" --include='*.js' --include='*.mjs' --include='*.cjs' --include='*.ts' --include='*.mts' --include='*.cts' --include='*.jsx' --include='*.tsx' --exclude-dir=node_modules --exclude-dir=dist --exclude-dir=.git . | head -50`,
    { cwd: DIR, timeoutSec: Math.min(budget, 30) },
  );
  const paths = found.output.split("\n").map((p) => p.trim()).filter(Boolean);
  if (!paths.length) return false;
  const src = await exec(c.box, `cat -- ${paths.map((p) => `'${p.replace(/'/g, "")}'`).join(" ")}`, { cwd: DIR, timeoutSec: Math.min(budget, 30) });
  return isImported(pkg, [{ path: "matched", text: src.output }]);
}

export const rehearsePackage = internalAction({
  args: { runId: v.id("runs"), jobId: v.id("jobs") },
  handler: async (ctx, { runId, jobId }) => {
    const run = await ctx.runQuery(internal.events.getRun, { runId });
    const job = await ctx.runQuery(internal.events.getJob, { jobId });
    if (!run || !job) return;
    const t0 = Date.now();
    const box = await openBox();
    const c: Ctx = { runId, jobId, box, node: run.node ?? "22", deadline: t0 + ACTION_BUDGET_MS };
    const pm: PM = run.pm ?? "npm";
    const version = job.targetVersion ?? job.latest;
    let stages: StageResult[] = [];
    try {
      await withSpan("rehearse.package", { pkg: job.pkg, version }, async () => {
        await checkout(ctx, c, run.owner, run.repo, run.sha);
        const { pkg } = await readRepo(ctx, c);
        const bump = pmCommands(pm).bump(job.pkg).replace(/@latest$/, `@${version}`);
        const results = await buildStages(ctx, c, pm, pkg ?? {}, `${pmCommands(pm).install} && ${bump}`);
        stages = results.map((s) => s.result);
        const failed = results.find((s) => s.result.status === "fail" || s.result.status === "timeout");
        const imported = failed ? true : await importedBy(c, job.pkg);
        const verdict = verdictFor(stages, imported);
        const retry = verdict === "grey" && run.kind === "backtest" && job.attempts < 1;
        await ctx.runMutation(internal.events.finishJob, {
          jobId,
          verdict: retry ? undefined : verdict,
          stages,
          failing: failed?.result.stage === "test" ? failingTests(failed.output) : [],
          excerpt: failed ? errorExcerpt(failed.output) : undefined,
          retry,
        });
      });
    } catch (e) {
      const sentryEventId = await captureError(e);
      await log(ctx, c, `Infrastructure error: ${e instanceof Error ? e.message : String(e)}`);
      const retry = run.kind === "backtest" && job.attempts < 1;
      await ctx.runMutation(internal.events.finishJob, {
        jobId, verdict: retry ? undefined : "grey", stages, failing: [], sentryEventId, retry,
      });
    } finally {
      await closeBox(box);
      await flush();
    }
  },
});
