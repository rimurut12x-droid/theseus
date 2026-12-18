import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parseOutdated, selectTargets, type Outdated } from "./outdated";

const fx = (f: string) => readFileSync(new URL(`./fixtures/${f}`, import.meta.url), "utf8");
const names = (l: Outdated[]) => l.map((o) => o.name).sort();

describe("parseOutdated", () => {
  it("parses npm JSON including dev dependencies", () => {
    const l = parseOutdated("npm", fx("outdated-npm.json"))!;
    expect(names(l)).toEqual(["chalk", "semver", "typescript"]);
    expect(l.find((o) => o.name === "chalk")).toEqual({ name: "chalk", current: "4.1.2", latest: "6.0.1", major: true });
    expect(l.find((o) => o.name === "semver")?.major).toBe(false);
  });
  it("parses pnpm JSON", () => {
    expect(names(parseOutdated("pnpm", fx("outdated-pnpm.json"))!)).toEqual(["chalk", "semver", "typescript"]);
  });
  it("parses yarn NDJSON and skips warnings", () => {
    expect(names(parseOutdated("yarn", fx("outdated-yarn.ndjson"))!)).toEqual(["chalk", "semver", "typescript"]);
  });
  it("returns [] when npm or pnpm report nothing outdated", () => {
    expect(parseOutdated("npm", "{}")).toEqual([]);
    expect(parseOutdated("pnpm", "{}\n")).toEqual([]);
    expect(parseOutdated("yarn", "")).toEqual([]);
  });
  it("returns null when npm or pnpm output is empty or unreadable", () => {
    expect(parseOutdated("npm", "")).toBeNull();
    expect(parseOutdated("npm", "npm error code ETIMEDOUT")).toBeNull();
    expect(parseOutdated("pnpm", "{ truncated")).toBeNull();
  });
  it("reads npm JSON that follows warning lines", () => {
    const s = `npm warn config production Use \`--omit=dev\` instead.\n${fx("outdated-npm.json")}`;
    expect(names(parseOutdated("npm", s)!)).toEqual(["chalk", "semver", "typescript"]);
  });
  it("returns null for yarn output that has no JSON at all", () => {
    expect(parseOutdated("yarn", "Usage Error: Couldn't find a script named \"outdated\".")).toBeNull();
  });
  it("skips entries without latest or already current", () => {
    const s = JSON.stringify({ a: { current: "1.0.0", latest: "1.0.0" }, b: { current: "1.0.0" }, c: { current: "1.0.0", latest: "1.1.0" } });
    expect(names(parseOutdated("npm", s)!)).toEqual(["c"]);
  });
});

describe("selectTargets", () => {
  it("keeps 15 of 20, majors first then alphabetical", () => {
    const list: Outdated[] = Array.from({ length: 20 }, (_, i) => ({
      name: `p${String(i).padStart(2, "0")}`,
      current: "1.0.0",
      latest: i % 4 === 0 ? "2.0.0" : "1.1.0",
      major: i % 4 === 0,
    }));
    const t = selectTargets(list);
    expect(t).toHaveLength(15);
    expect(t.slice(0, 5).every((o) => o.major)).toBe(true);
    expect(t.slice(5).every((o) => !o.major)).toBe(true);
    expect(t[0].name).toBe("p00");
  });
});
