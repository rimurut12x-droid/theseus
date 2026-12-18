import { describe, expect, it } from "vitest";
import { pickNode } from "./node";

describe("pickNode", () => {
  it("reads .nvmrc", () => expect(pickNode("v18.17.0\n", null)).toBe("18"));
  it("reads engines lower bound", () => expect(pickNode(null, ">=20")).toBe("20"));
  it("defaults to 22", () => expect(pickNode(null, null)).toBe("22"));
  it("maps lts aliases to 22", () => expect(pickNode("lts/*", null)).toBe("22"));
  it("reads caret ranges", () => expect(pickNode(null, "^16.14.0 || >=18")).toBe("18"));
  it("never goes below 18", () => expect(pickNode(null, ">=10")).toBe("18"));
});
