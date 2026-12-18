import { describe, expect, it } from "vitest";
import { parseRepoUrl } from "./repoUrl";

describe("parseRepoUrl", () => {
  it("parses a plain github URL", () => {
    expect(parseRepoUrl("https://github.com/vitejs/vite")).toEqual({ owner: "vitejs", repo: "vite" });
  });
  it("accepts no scheme, .git suffix and trailing slash", () => {
    expect(parseRepoUrl("github.com/vitejs/vite.git/")).toEqual({ owner: "vitejs", repo: "vite" });
  });
  it("rejects other hosts", () => {
    expect(parseRepoUrl("https://gitlab.com/a/b")).toEqual({ error: "Only github.com repositories are supported." });
  });
  it("rejects a URL without a repo", () => {
    expect(parseRepoUrl("https://github.com/a")).toHaveProperty("error");
  });
  it("ignores extra path segments like /tree/main", () => {
    expect(parseRepoUrl("https://github.com/a/b/tree/main")).toEqual({ owner: "a", repo: "b" });
  });
});
