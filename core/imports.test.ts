import { describe, expect, it } from "vitest";
import { isImported } from "./imports";

const src = (text: string) => [{ path: "src/a.ts", text }];

describe("isImported", () => {
  it("matches a subpath import", () => expect(isImported("lodash", src("import x from 'lodash/fp'"))).toBe(true));
  it("ignores a commented require", () => expect(isImported("lodash", src("// require('lodash')"))).toBe(false));
  it("does not match a package with a longer name", () => expect(isImported("react", src("import 'react-dom'"))).toBe(false));
  it("matches require", () => expect(isImported("chalk", src('const c = require("chalk");'))).toBe(true));
  it("matches dynamic import", () => expect(isImported("chalk", src('await import("chalk")'))).toBe(true));
  it("matches a side-effect import", () => expect(isImported("dotenv", src('import "dotenv/config";'))).toBe(true));
  it("matches scoped packages", () => expect(isImported("@sentry/node", src("import * as S from '@sentry/node'"))).toBe(true));
  it("ignores block comments", () => expect(isImported("chalk", src("/* import c from 'chalk' */"))).toBe(false));
  it("matches export from", () => expect(isImported("zod", src("export { z } from 'zod';"))).toBe(true));
});
