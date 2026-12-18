// Collect closed Dependabot PRs, label them from what actually happened, and write the locked list.
// Usage: npx tsx --env-file=.env.local scripts/backtest/collect.ts
// Needs GITHUB_TOKEN (fine-grained, public repositories, read-only).
import { readFileSync, writeFileSync } from "node:fs";
import { classifyChecks, labelPr, parseBumpTitle, type PrFacts } from "../../core/backtest";

const TOKEN = process.env.GITHUB_TOKEN;
if (!TOKEN) throw new Error("GITHUB_TOKEN is not set");
const PER_REPO = 6;
const MANIFEST = /(^|\/)(package\.json|package-lock\.json|npm-shrinkwrap\.json|yarn\.lock|pnpm-lock\.yaml)$/;

async function gh<T>(path: string): Promise<T> {
  const res = await fetch(`https://api.github.com${path}`, {
    headers: { Authorization: `Bearer ${TOKEN}`, Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28" },
  });
  if (!res.ok) throw new Error(`GitHub ${res.status} for ${path}`);
  return (await res.json()) as T;
}

type Pull = {
  number: number; html_url: string; title: string; merged_at: string | null; user: { login: string };
  head: { ref: string; sha: string }; base: { sha: string };
};
type Commit = { author: { login: string } | null; commit: { author: { name: string } } };
type CheckRuns = { check_runs: { name: string; conclusion: string | null }[] };
type Status = { statuses: { context: string; state: string }[] };
type Comment = { user: { login: string }; body: string };

async function isMonorepo(repo: string): Promise<boolean> {
  try {
    const pkg = await gh<{ content: string }>(`/repos/${repo}/contents/package.json`);
    const json = JSON.parse(Buffer.from(pkg.content, "base64").toString("utf8"));
    if (json.workspaces) return true;
  } catch {
    return true;
  }
  for (const f of ["pnpm-workspace.yaml", "lerna.json"]) {
    try {
      await gh(`/repos/${repo}/contents/${f}`);
      return true;
    } catch {
      /* not present */
    }
  }
  return false;
}

async function facts(repo: string, pr: Pull): Promise<PrFacts | null> {
  const bump = parseBumpTitle(pr.title);
  if (!bump) return null;
  const files = (await gh<{ filename: string }[]>(`/repos/${repo}/pulls/${pr.number}/files?per_page=100`)).map((f) => f.filename);
  if (!files.includes("package.json")) return null; // transitive (lockfile-only) bump
  const commits = await gh<Commit[]>(`/repos/${repo}/pulls/${pr.number}/commits?per_page=100`);
  const humanCommit = commits.some((c) => c.author?.login !== "dependabot[bot]" && c.commit.author.name !== "dependabot[bot]");
  const checks = await gh<CheckRuns>(`/repos/${repo}/commits/${pr.head.sha}/check-runs?per_page=100`);
  const status = await gh<Status>(`/repos/${repo}/commits/${pr.head.sha}/status`);
  const ci = classifyChecks([
    ...checks.check_runs.map((c) => ({ name: c.name, failed: c.conclusion === "failure" || c.conclusion === "timed_out" })),
    ...status.statuses.map((s) => ({ name: s.context, failed: s.state === "failure" || s.state === "error" })),
  ]);
  const comments = await gh<Comment[]>(`/repos/${repo}/issues/${pr.number}/comments?per_page=100`);
  const superseded = comments.some(
    (c) => c.user.login === "dependabot[bot]" && /superseded by|up-to-date now|no longer (needed|updatable)/i.test(c.body),
  );
  return {
    number: pr.number,
    url: pr.html_url,
    merged: pr.merged_at !== null,
    filesChanged: files,
    ...ci,
    maintainerSourceCommit: humanCommit && files.some((f) => !MANIFEST.test(f)),
    superseded,
    baseSha: pr.base.sha,
    ...bump,
  };
}

async function main() {
  const repos = JSON.parse(readFileSync("backtest/repos.json", "utf8")) as string[];
  const out: (PrFacts & { owner: string; repo: string; label: "safe" | "breaking" })[] = [];
  const report: string[] = [];
  for (const repo of repos) {
    if (await isMonorepo(repo)) {
      report.push(`${repo}: skipped (monorepo or no package.json)`);
      continue;
    }
    const pulls: Pull[] = [];
    for (let page = 1; page <= 3; page++) {
      const batch = await gh<Pull[]>(`/repos/${repo}/pulls?state=closed&per_page=100&page=${page}`);
      pulls.push(...batch.filter((p) => p.user.login === "dependabot[bot]" && p.head.ref.startsWith("dependabot/npm_and_yarn/")));
      if (batch.length < 100) break;
    }
    const breaking: typeof out = [];
    const safe: typeof out = [];
    let ambiguous = 0;
    for (const pr of pulls) {
      if (breaking.length >= PER_REPO && safe.length >= PER_REPO) break;
      const f = await facts(repo, pr);
      if (!f) continue;
      const label = labelPr(f);
      if (label === "ambiguous") {
        ambiguous++;
        continue;
      }
      const [owner, name] = repo.split("/");
      (label === "breaking" ? breaking : safe).push({ ...f, owner, repo: name, label });
    }
    // Keep up to half breaking, fill the rest with safe, newest first.
    const keepBreaking = breaking.slice(0, Math.max(PER_REPO / 2, PER_REPO - safe.length));
    const picked = [...keepBreaking, ...safe.slice(0, PER_REPO - keepBreaking.length)];
    out.push(...picked);
    report.push(`${repo}: ${pulls.length} dependabot PRs, ${breaking.length} breaking, ${safe.length} safe, ${ambiguous} ambiguous, kept ${picked.length}`);
  }
  const lockedAt = new Date().toISOString().replace(/\.\d+Z$/, "Z");
  writeFileSync("backtest/prs.lock.json", JSON.stringify({ lockedAt, prs: out }, null, 2) + "\n");
  console.log(report.join("\n"));
  console.log(`locked ${out.length} PRs at ${lockedAt}`);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
