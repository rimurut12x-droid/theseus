// Label closed Dependabot PRs from their facts and score Theseus verdicts against the labels.
import type { Verdict } from "./verdict";

export type PrFacts = {
  number: number;
  url: string;
  merged: boolean;
  filesChanged: string[];
  ciBuildOrTestFailed: boolean;
  ciOnlyLintFailed: boolean;
  maintainerSourceCommit: boolean;
  superseded: boolean;
  baseSha: string;
  pkg: string;
  from: string;
  to: string;
};

export type Label = "safe" | "breaking" | "ambiguous";

const MANIFESTS = /(^|\/)(package\.json|package-lock\.json|npm-shrinkwrap\.json|yarn\.lock|pnpm-lock\.yaml)$/;

export function labelPr(f: PrFacts): Label {
  if (f.superseded || f.ciOnlyLintFailed) return "ambiguous";
  if (f.ciBuildOrTestFailed) return "breaking";
  if (f.merged && f.maintainerSourceCommit) return "breaking";
  if (f.merged && f.filesChanged.length > 0 && f.filesChanged.every((p) => MANIFESTS.test(p))) return "safe";
  return "ambiguous";
}

export type ScoreRow = { label: "safe" | "breaking"; verdict: Verdict | "not_scored" };

export function score(rows: ScoreRow[]): { matched: number; scored: number; misses: number } {
  let matched = 0;
  let scored = 0;
  for (const r of rows) {
    if (r.verdict === "not_scored") continue;
    scored++;
    if ((r.label === "safe" && r.verdict === "green") || (r.label === "breaking" && r.verdict === "red")) matched++;
  }
  return { matched, scored, misses: scored - matched };
}

const TITLE_RE = /^(?:[\w-]+(?:\([\w-]+\))?:\s*)?bump (\S+) from (\d[\w.+-]*) to (\d[\w.+-]*)\s*$/i;

/** Parse a single-package Dependabot title for the repository root. Grouped and subdirectory bumps return null. */
export function parseBumpTitle(title: string): { pkg: string; from: string; to: string } | null {
  const m = TITLE_RE.exec(title.trim());
  return m ? { pkg: m[1], from: m[2], to: m[3] } : null;
}

const LINT = /lint|format|prettier|eslint|style|commitlint|spell|markdown/i;
const META = /dependabot|automerge|auto-merge|label|codecov|coverage|stale|welcome|cla\b|semantic|title|conventional/i;

export function classifyChecks(checks: { name: string; failed: boolean }[]): { ciBuildOrTestFailed: boolean; ciOnlyLintFailed: boolean } {
  const failed = checks.filter((c) => c.failed && !META.test(c.name));
  const buildOrTest = failed.some((c) => !LINT.test(c.name));
  return { ciBuildOrTestFailed: buildOrTest, ciOnlyLintFailed: failed.length > 0 && !buildOrTest };
}
