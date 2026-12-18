import { describe, expect, it } from "vitest";
import { breakingLines } from "./changelog";

const MD = `# Changelog

## 3.0.0 (2024-05-01)

### Breaking Changes

- Drop Node 16 support
- \`parse()\` now returns a Promise

### Features

- Add \`stringify()\`

## v2.1.0

- BREAKING: rename \`opts.x\` to \`opts.y\`
- Fix typo

## [2.0.0] - 2023-01-01

- ⚠ ESM only

## 1.1.0

### Breaking

- Old note that must be dropped

## 1.2.0

- Initial
`;

describe("breakingLines", () => {
  it("keeps breaking notes for versions above from and up to to", () => {
    expect(breakingLines(MD, "1.2.0", "3.0.0")).toEqual([
      "Drop Node 16 support",
      "`parse()` now returns a Promise",
      "BREAKING: rename `opts.x` to `opts.y`",
      "⚠ ESM only",
    ]);
  });

  it("drops versions above to", () => {
    expect(breakingLines(MD, "1.2.0", "2.1.0")).toEqual(["BREAKING: rename `opts.x` to `opts.y`", "⚠ ESM only"]);
  });

  it("includes 1.1.0 when from is lower", () => {
    expect(breakingLines(MD, "1.0.0", "1.1.0")).toEqual(["Old note that must be dropped"]);
  });

  it("returns [] when nothing is breaking", () => {
    expect(breakingLines("## 2.0.0\n\n- Fix bug\n", "1.0.0", "2.0.0")).toEqual([]);
  });

  it("caps at 12 lines", () => {
    const many = "## 2.0.0\n### Breaking\n" + Array.from({ length: 20 }, (_, i) => `- item ${i}`).join("\n");
    expect(breakingLines(many, "1.0.0", "2.0.0")).toHaveLength(12);
  });
});
