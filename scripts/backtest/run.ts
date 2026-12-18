// Load the locked PR list into Convex and start the backtest (5 runs in flight, each finished run pulls the next).
// Usage: npx tsx scripts/backtest/run.ts [--prod]
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

const lock = JSON.parse(readFileSync("backtest/prs.lock.json", "utf8")) as {
  lockedAt: string;
  prs: { owner: string; repo: string; number: number; url: string; pkg: string; from: string; to: string; baseSha: string; label: "safe" | "breaking" }[];
};
const prs = lock.prs.map(({ owner, repo, number, url, pkg, from, to, baseSha, label }) => ({ owner, repo, number, url, pkg, from, to, baseSha, label }));
const prod = process.argv.includes("--prod") ? ["--prod"] : [];
const run = (fn: string, args: object) =>
  execFileSync("npx", ["convex", "run", ...prod, fn, JSON.stringify(args)], { stdio: "inherit" });

run("backtest:importLock", { lockedAt: lock.lockedAt, prs });
run("backtest:pump", {});
console.log(`Imported ${prs.length} locked PRs (locked ${lock.lockedAt}) and started the backtest.`);
