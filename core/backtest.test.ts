import { describe, expect, it } from "vitest";
import { labelPr, score, type PrFacts } from "./backtest";

const base: PrFacts = {
  number: 1, url: "https://github.com/o/r/pull/1", merged: true, filesChanged: ["package.json", "package-lock.json"],
  ciBuildOrTestFailed: false, ciOnlyLintFailed: false, maintainerSourceCommit: false, superseded: false,
  baseSha: "abc", pkg: "chalk", from: "4.1.2", to: "5.0.0",
};

describe("labelPr", () => {
  it("merged with only manifest and lockfile changes is safe", () => {
    expect(labelPr(base)).toBe("safe");
    expect(labelPr({ ...base, filesChanged: ["package.json", "yarn.lock", "pnpm-lock.yaml"] })).toBe("safe");
  });
  it("CI build or test failure is breaking", () => {
    expect(labelPr({ ...base, merged: false, ciBuildOrTestFailed: true })).toBe("breaking");
  });
  it("merged with a maintainer source commit is breaking", () => {
    expect(labelPr({ ...base, maintainerSourceCommit: true, filesChanged: ["package.json", "src/a.ts"] })).toBe("breaking");
  });
  it("superseded is ambiguous", () => {
    expect(labelPr({ ...base, merged: false, superseded: true })).toBe("ambiguous");
  });
  it("lint-only CI failure is ambiguous", () => {
    expect(labelPr({ ...base, merged: false, ciOnlyLintFailed: true })).toBe("ambiguous");
  });
  it("closed without merge and no CI failure is ambiguous", () => {
    expect(labelPr({ ...base, merged: false })).toBe("ambiguous");
  });
  it("merged with other files but no maintainer commit is ambiguous", () => {
    expect(labelPr({ ...base, filesChanged: ["package.json", ".github/workflows/ci.yml"] })).toBe("ambiguous");
  });
});

describe("score", () => {
  it("green matches safe, red matches breaking", () => {
    expect(score([{ label: "safe", verdict: "green" }, { label: "breaking", verdict: "red" }])).toEqual({ matched: 2, scored: 2, misses: 0 });
  });
  it("yellow and grey are misses, not_scored is excluded", () => {
    expect(score([
      { label: "safe", verdict: "yellow" },
      { label: "breaking", verdict: "grey" },
      { label: "safe", verdict: "red" },
      { label: "safe", verdict: "not_scored" },
    ])).toEqual({ matched: 0, scored: 3, misses: 3 });
  });
});

import { classifyChecks, parseBumpTitle } from "./backtest";

describe("parseBumpTitle", () => {
  it("reads plain and conventional Dependabot titles", () => {
    expect(parseBumpTitle("Bump chalk from 4.1.2 to 5.0.0")).toEqual({ pkg: "chalk", from: "4.1.2", to: "5.0.0" });
    expect(parseBumpTitle("chore(deps-dev): bump @types/node from 20.1.0 to 22.0.0")).toEqual({ pkg: "@types/node", from: "20.1.0", to: "22.0.0" });
    expect(parseBumpTitle("build(deps): Bump tsd from 0.31.2 to 0.32.0 in /types")).toBeNull();
  });
  it("rejects grouped updates", () => {
    expect(parseBumpTitle("Bump the npm_and_yarn group with 3 updates")).toBeNull();
  });
});

describe("classifyChecks", () => {
  it("splits failures into build/test and lint-only", () => {
    expect(classifyChecks([{ name: "test (20)", failed: true }, { name: "lint", failed: false }])).toEqual({ ciBuildOrTestFailed: true, ciOnlyLintFailed: false });
    expect(classifyChecks([{ name: "lint", failed: true }, { name: "test", failed: false }])).toEqual({ ciBuildOrTestFailed: false, ciOnlyLintFailed: true });
    expect(classifyChecks([{ name: "test", failed: false }])).toEqual({ ciBuildOrTestFailed: false, ciOnlyLintFailed: false });
  });
  it("ignores bot and meta checks", () => {
    expect(classifyChecks([{ name: "Dependabot", failed: true }, { name: "automerge", failed: true }])).toEqual({ ciBuildOrTestFailed: false, ciOnlyLintFailed: false });
  });
});
