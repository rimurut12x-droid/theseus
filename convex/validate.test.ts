import { describe, expect, it } from "vitest";
import { validateRepoFiles } from "./validate";

describe("validateRepoFiles", () => {
  it("accepts a package with a test script", () => {
    expect(validateRepoFiles({ scripts: { test: "vitest run" } }, ["package.json"])).toEqual({ ok: true });
  });
  it("rejects workspaces", () => {
    expect(validateRepoFiles({ workspaces: ["a"], scripts: { test: "x" } }, [])).toEqual({ error: "Monorepos are not supported yet." });
  });
  it("rejects pnpm workspaces", () => {
    expect(validateRepoFiles({ scripts: { test: "x" } }, ["pnpm-workspace.yaml"])).toEqual({ error: "Monorepos are not supported yet." });
  });
  it("rejects a missing test script", () => {
    expect(validateRepoFiles({ scripts: {} }, [])).toEqual({ error: "No test script in package.json." });
  });
  it("rejects npm's placeholder test script", () => {
    expect(validateRepoFiles({ scripts: { test: 'echo "Error: no test specified" && exit 1' } }, [])).toEqual({ error: "No test script in package.json." });
  });
  it("rejects a missing package.json", () => {
    expect(validateRepoFiles(null, [])).toEqual({ error: "No package.json at the repository root." });
  });
});
