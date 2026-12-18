import { describe, expect, it } from "vitest";
import { verdictFor, type Stage, type StageResult } from "./verdict";

const r = (stage: Stage, status: StageResult["status"]): StageResult => ({ stage, status, exitCode: status === "pass" ? 0 : 1, ms: 10 });
const pass = (s: Stage) => r(s, "pass");

describe("verdictFor", () => {
  it("is green when every stage passes and the package is imported", () => {
    expect(verdictFor([pass("install"), pass("build"), pass("test")], true)).toBe("green");
  });
  it("is red when a test fails", () => {
    expect(verdictFor([pass("install"), r("test", "fail")], true)).toBe("red");
  });
  it("is red when install fails", () => {
    expect(verdictFor([r("install", "fail")], true)).toBe("red");
  });
  it("is yellow when all pass but nothing imports the package", () => {
    expect(verdictFor([pass("install"), pass("test")], false)).toBe("yellow");
  });
  it("is grey when install times out, never red", () => {
    expect(verdictFor([r("install", "timeout")], true)).toBe("grey");
  });
  it("is grey on an infrastructure error", () => {
    expect(verdictFor([r("install", "error")], true)).toBe("grey");
  });
  it("ignores skipped stages", () => {
    expect(verdictFor([pass("install"), r("build", "skip"), pass("test")], true)).toBe("green");
  });
});
