/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as backtest from "../backtest.js";
import type * as changelog from "../changelog.js";
import type * as crons from "../crons.js";
import type * as events from "../events.js";
import type * as presets from "../presets.js";
import type * as rehearse from "../rehearse.js";
import type * as runs from "../runs.js";
import type * as sandbox from "../sandbox.js";
import type * as telemetry from "../telemetry.js";
import type * as validate from "../validate.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  backtest: typeof backtest;
  changelog: typeof changelog;
  crons: typeof crons;
  events: typeof events;
  presets: typeof presets;
  rehearse: typeof rehearse;
  runs: typeof runs;
  sandbox: typeof sandbox;
  telemetry: typeof telemetry;
  validate: typeof validate;
}>;

/**
 * A utility for referencing Convex functions in your app's public API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = api.myModule.myFunction;
 * ```
 */
export declare const api: FilterApi<
  typeof fullApi,
  FunctionReference<any, "public">
>;

/**
 * A utility for referencing Convex functions in your app's internal API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = internal.myModule.myFunction;
 * ```
 */
export declare const internal: FilterApi<
  typeof fullApi,
  FunctionReference<any, "internal">
>;

export declare const components: {
  staticHosting: import("@convex-dev/static-hosting/_generated/component.js").ComponentApi<"staticHosting">;
};
