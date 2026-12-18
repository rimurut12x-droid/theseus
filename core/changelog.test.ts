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
    expect(breakingLines("## 1.1.0\n\n- Fix bug\n", "1.0.0", "1.1.0")).toEqual([]);
  });

  it("caps at 12 lines", () => {
    const many = "## 2.0.0\n### Breaking\n" + Array.from({ length: 20 }, (_, i) => `- item ${i}`).join("\n");
    expect(breakingLines(many, "1.0.0", "2.0.0")).toHaveLength(12);
  });

  it("reads x.y headings and keeps every note of a new major without a breaking heading", () => {
    const md = "# 6.1\n\n- Use fs/promises\n\n# 6.0\n\n- Drop support for nodes before v20\n- Add `--version`\n\n# 5.0\n\n- No default export\n\n# 2.6\n\n- Old\n";
    expect(breakingLines(md, "2.7.1", "6.1.5")).toEqual([
      "Drop support for nodes before v20",
      "Add `--version`",
      "No default export",
    ]);
  });

  it("survives GitHub releases page headings between a version and its notes", () => {
    const md = "# Releases\n## v3.0.0\n# Choose a tag to compare\n## Sorry, something went wrong.\n**Changed:**\n- Publish as ESM\n- Returns undefined instead of false\n## v2.0.0\n- Drop node < 18\n## v1.6.18\n- Old\n";
    expect(breakingLines(md, "1.6.18", "3.0.0")).toEqual(["Publish as ESM", "Returns undefined instead of false", "Drop node < 18"]);
  });

  it("strips markdown links from notes", () => {
    expect(breakingLines("## v2.0.0\n- Publish as ESM ( [#106](https://github.com/o/r/pull/106))\n", "1.0.0", "2.0.0")).toEqual(["Publish as ESM (#106)"]);
  });
});
