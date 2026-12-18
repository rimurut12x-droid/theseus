// Write docs/BACKTEST.md from the live Convex data. Every number comes from api.backtest.summary / rows.
// Usage: npx tsx scripts/backtest/report.ts [--prod]
import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";

const prod = process.argv.includes("--prod") ? ["--prod"] : [];
const run = <T>(fn: string, args: object = {}): T =>
  JSON.parse(execFileSync("npx", ["convex", "run", ...prod, fn, JSON.stringify(args)], { encoding: "utf8" })) as T;

type Summary = { matched: number; scored: number; misses: number; notScored: number; pending: number; total: number; lockedAt: string | null; decisive: number; decisiveMatched: number };
type Row = { url: string; owner: string; repo: string; pkg: string; from: string; to: string; label: string; verdict: string; runId?: string };

const s = run<Summary>("backtest:summary");
const rows = run<Row[]>("backtest:rows");
const name = (r: Row) => `[${r.owner}/${r.repo}#${r.url.split("/").pop()}](${r.url})`;
const bump = (r: Row) => `\`${r.pkg}\` ${r.from} to ${r.to}`;
const isMatch = (r: Row) => (r.label === "safe" && r.verdict === "green") || (r.label === "breaking" && r.verdict === "red");
const pct = s.scored ? Math.round((s.matched / s.scored) * 100) : 0;

const reason = (r: Row) => {
  if (!r.runId) return "not run";
  const got = run<{ status: string; message?: string } | null>("runs:get", { runId: r.runId });
  return got?.status === "baseline_red" ? "tests already red before the upgrade" : (got?.message ?? got?.status ?? "unknown");
};

const misses = rows.filter((r) => r.verdict !== "not_scored" && r.verdict !== "pending" && !isMatch(r));
const notScored = rows.filter((r) => r.verdict === "not_scored");

const md = `# Backtest

Theseus was checked against what actually happened to real Dependabot pull requests.

## Method

1. \`scripts/backtest/collect.ts\` listed closed Dependabot PRs (npm, single package, repository root, direct dependency) in the repositories in \`backtest/repos.json\`, using the GitHub API read-only.
2. Each PR was labelled from history alone, by \`labelPr\` in \`core/backtest.ts\`:
   - **safe**: merged, and the PR changed only \`package.json\` and lockfiles.
   - **breaking**: CI failed on a build or test job, or it was merged only after a maintainer pushed a source change.
   - **ambiguous** (dropped): superseded, lint-only CI failure, closed without a clear reason, anything else.
3. The list was written to \`backtest/prs.lock.json\` and committed **before any scoring** (locked ${s.lockedAt}).
4. Theseus checked out each PR's base commit in a fresh Daytona sandbox, ran the baseline, then upgraded only that package to the PR's version and ran install, build, typecheck and tests.
5. Scoring: green matches safe, red matches breaking. **Yellow counts as a miss.** Grey is retried once; a grey that survives the retry, or a PR whose tests are already red before the upgrade, is not scored.

## Result

| | |
|---|---|
| PRs locked | ${s.total} |
| Scored | ${s.scored} |
| Matched history (yellow counted as a miss) | **${s.matched} of ${s.scored} (${pct}%)** |
| Green or red calls that matched history | **${s.decisiveMatched} of ${s.decisive}** |
| Misses | ${s.misses} |
| Not scored | ${s.notScored} |
${s.pending ? `| Still running | ${s.pending} |\n` : ""}
Read this as two facts. When Theseus commits to green or red, it agreed with history ${s.decisiveMatched} of ${s.decisive} times. It also abstains a lot: most misses are yellow, mainly dev tools (\`c8\`, \`@types/node\`, \`typescript\`, \`tsd\`) that are run from the command line or config, not imported by source code, so Theseus will not call them proven safe. We did not change the rule after seeing these results.

## Every miss

| PR | Upgrade | History | Theseus |
|---|---|---|---|
${misses.map((r) => `| ${name(r)} | ${bump(r)} | ${r.label} | ${r.verdict} |`).join("\n")}

## Not scored

| PR | Upgrade | History | Why |
|---|---|---|---|
${notScored.map((r) => `| ${name(r)} | ${bump(r)} | ${r.label} | ${reason(r)} |`).join("\n")}

## Matches

| PR | Upgrade | History | Theseus |
|---|---|---|---|
${rows.filter(isMatch).map((r) => `| ${name(r)} | ${bump(r)} | ${r.label} | ${r.verdict} |`).join("\n")}

Generated ${new Date().toISOString().replace(/\.\d+Z$/, "Z")} by \`scripts/backtest/report.ts\` from the live Convex data.
`;
writeFileSync("docs/BACKTEST.md", md);
console.log(`docs/BACKTEST.md: ${s.matched}/${s.scored} matched, ${s.decisiveMatched}/${s.decisive} decisive, ${misses.length} misses, ${notScored.length} not scored`);
