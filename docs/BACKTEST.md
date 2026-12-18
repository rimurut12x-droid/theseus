# Backtest

Theseus was checked against what actually happened to real Dependabot pull requests.

## Method

1. `scripts/backtest/collect.ts` listed closed Dependabot PRs (npm, single package, repository root, direct dependency) in the repositories in `backtest/repos.json`, using the GitHub API read-only.
2. Each PR was labelled from history alone, by `labelPr` in `core/backtest.ts`:
   - **safe**: merged, and the PR changed only `package.json` and lockfiles.
   - **breaking**: CI failed on a build or test job, or it was merged only after a maintainer pushed a source change.
   - **ambiguous** (dropped): superseded, lint-only CI failure, closed without a clear reason, anything else.
3. The list was written to `backtest/prs.lock.json` and committed **before any scoring** (locked 2026-12-18T07:35:28Z).
4. Theseus checked out each PR's base commit in a fresh Daytona sandbox, ran the baseline, then upgraded only that package to the PR's version and ran install, build, typecheck and tests.
5. Scoring: green matches safe, red matches breaking. **Yellow counts as a miss.** Grey is retried once; a grey that survives the retry, or a PR whose tests are already red before the upgrade, is not scored.

## Result

| | |
|---|---|
| PRs locked | 43 |
| Scored | 27 |
| Matched history (yellow counted as a miss) | **12 of 27 (44%)** |
| Green or red calls that matched history | **12 of 12** |
| Misses | 15 |
| Not scored | 16 |

Read this as two facts. When Theseus commits to green or red, it agreed with history 12 of 12 times. It also abstains a lot: most misses are yellow, mainly dev tools (`c8`, `@types/node`, `typescript`, `tsd`) that are run from the command line or config, not imported by source code, so Theseus will not call them proven safe. We did not change the rule after seeing these results.

## Every miss

| PR | Upgrade | History | Theseus |
|---|---|---|---|
| [fastify/fastify-cookie#336](https://github.com/fastify/fastify-cookie/pull/336) | `@types/node` 24.10.4 to 25.0.3 | safe | yellow |
| [fastify/fastify-cookie#339](https://github.com/fastify/fastify-cookie/pull/339) | `c8` 10.1.3 to 11.0.0 | safe | yellow |
| [fastify/fastify-cookie#365](https://github.com/fastify/fastify-cookie/pull/365) | `c8` 11.0.0 to 12.0.0 | safe | yellow |
| [fastify/fastify-cors#379](https://github.com/fastify/fastify-cors/pull/379) | `typescript` 5.8.3 to 5.9.2 | safe | yellow |
| [fastify/fastify-cors#390](https://github.com/fastify/fastify-cors/pull/390) | `@types/node` 24.10.4 to 25.0.3 | safe | yellow |
| [fastify/fastify-cors#393](https://github.com/fastify/fastify-cors/pull/393) | `c8` 10.1.3 to 11.0.0 | safe | yellow |
| [fastify/fastify-cors#414](https://github.com/fastify/fastify-cors/pull/414) | `c8` 11.0.0 to 12.0.0 | safe | yellow |
| [fastify/fastify-helmet#317](https://github.com/fastify/fastify-helmet/pull/317) | `c8` 11.0.0 to 12.0.0 | safe | yellow |
| [fastify/fastify-sensible#200](https://github.com/fastify/fastify-sensible/pull/200) | `@types/node` 22.15.34 to 24.0.8 | safe | yellow |
| [fastify/fastify-sensible#205](https://github.com/fastify/fastify-sensible/pull/205) | `borp` 0.20.2 to 0.21.0 | safe | yellow |
| [fastify/fastify-sensible#209](https://github.com/fastify/fastify-sensible/pull/209) | `@types/node` 24.10.4 to 25.0.3 | safe | yellow |
| [pinojs/pino-pretty#669](https://github.com/pinojs/pino-pretty/pull/669) | `@types/node` 25.9.4 to 26.0.1 | safe | yellow |
| [pinojs/pino-pretty#675](https://github.com/pinojs/pino-pretty/pull/675) | `typescript` 6.0.3 to 7.0.2 | breaking | yellow |
| [pinojs/pino-pretty#683](https://github.com/pinojs/pino-pretty/pull/683) | `eslint` 9.39.5 to 10.11.0 | breaking | yellow |
| [pinojs/sonic-boom#237](https://github.com/pinojs/sonic-boom/pull/237) | `@types/node` 24.10.4 to 25.0.3 | safe | yellow |

## Not scored

| PR | Upgrade | History | Why |
|---|---|---|---|
| [chaijs/chai#1671](https://github.com/chaijs/chai/pull/1671) | `esbuild` 0.19.10 to 0.25.0 | safe | tests already red before the upgrade |
| [fastify/fastify-helmet#201](https://github.com/fastify/fastify-helmet/pull/201) | `helmet` 5.1.1 to 6.0.0 | breaking | tests already red before the upgrade |
| [fastify/fastify-helmet#297](https://github.com/fastify/fastify-helmet/pull/297) | `@types/node` 24.10.4 to 25.0.3 | safe | tests already red before the upgrade |
| [fastify/fastify-helmet#300](https://github.com/fastify/fastify-helmet/pull/300) | `c8` 10.1.3 to 11.0.0 | safe | tests already red before the upgrade |
| [fastify/fastify-helmet#304](https://github.com/fastify/fastify-helmet/pull/304) | `neostandard` 0.12.2 to 0.13.0 | safe | tests already red before the upgrade |
| [fastify/fastify-static#397](https://github.com/fastify/fastify-static/pull/397) | `@typescript-eslint/eslint-plugin` 2.34.0 to 6.2.1 | breaking | tests already red before the upgrade |
| [fastify/fastify-static#552](https://github.com/fastify/fastify-static/pull/552) | `@types/node` 24.10.4 to 25.0.3 | safe | tests already red before the upgrade |
| [fastify/fastify-static#584](https://github.com/fastify/fastify-static/pull/584) | `content-disposition` 1.1.0 to 2.0.1 | breaking | tests already red before the upgrade |
| [fastify/fastify-static#590](https://github.com/fastify/fastify-static/pull/590) | `@fastify/compress` 8.3.1 to 9.0.0 | safe | tests already red before the upgrade |
| [fastify/fastify-static#602](https://github.com/fastify/fastify-static/pull/602) | `c8` 11.0.0 to 12.0.0 | safe | tests already red before the upgrade |
| [fastify/fastify-static#631](https://github.com/fastify/fastify-static/pull/631) | `autocannon` 8.0.0 to 9.0.0 | safe | tests already red before the upgrade |
| [pinojs/sonic-boom#232](https://github.com/pinojs/sonic-boom/pull/232) | `@sinonjs/fake-timers` 14.0.0 to 15.0.0 | safe | tests already red before the upgrade |
| [pinojs/sonic-boom#241](https://github.com/pinojs/sonic-boom/pull/241) | `typescript` 5.9.3 to 6.0.2 | safe | tests already red before the upgrade |
| [pinojs/sonic-boom#249](https://github.com/pinojs/sonic-boom/pull/249) | `@types/node` 25.9.4 to 26.0.1 | safe | tests already red before the upgrade |
| [pinojs/sonic-boom#252](https://github.com/pinojs/sonic-boom/pull/252) | `typescript` 6.0.3 to 7.0.2 | safe | tests already red before the upgrade |
| [pinojs/sonic-boom#257](https://github.com/pinojs/sonic-boom/pull/257) | `eslint` 9.39.5 to 10.11.0 | breaking | tests already red before the upgrade |

## Matches

| PR | Upgrade | History | Theseus |
|---|---|---|---|
| [fastify/fastify-cookie#332](https://github.com/fastify/fastify-cookie/pull/332) | `tsd` 0.32.0 to 0.33.0 | safe | green |
| [fastify/fastify-cookie#342](https://github.com/fastify/fastify-cookie/pull/342) | `neostandard` 0.12.2 to 0.13.0 | safe | green |
| [fastify/fastify-cookie#350](https://github.com/fastify/fastify-cookie/pull/350) | `sinon` 21.1.2 to 22.0.0 | safe | green |
| [fastify/fastify-cors#385](https://github.com/fastify/fastify-cors/pull/385) | `tsd` 0.32.0 to 0.33.0 | safe | green |
| [fastify/fastify-cors#400](https://github.com/fastify/fastify-cors/pull/400) | `neostandard` 0.12.2 to 0.13.0 | safe | green |
| [fastify/fastify-helmet#220](https://github.com/fastify/fastify-helmet/pull/220) | `helmet` 6.2.0 to 7.0.0 | breaking | red |
| [fastify/fastify-sensible#203](https://github.com/fastify/fastify-sensible/pull/203) | `tsd` 0.32.0 to 0.33.0 | safe | green |
| [fastify/fastify-sensible#219](https://github.com/fastify/fastify-sensible/pull/219) | `neostandard` 0.12.2 to 0.13.0 | safe | green |
| [fastify/fastify-sensible#227](https://github.com/fastify/fastify-sensible/pull/227) | `@fastify/rate-limit` 10.3.0 to 11.0.0 | safe | green |
| [pinojs/pino-pretty#520](https://github.com/pinojs/pino-pretty/pull/520) | `rimraf` 3.0.2 to 6.0.1 | breaking | red |
| [pinojs/pino-pretty#656](https://github.com/pinojs/pino-pretty/pull/656) | `sonic-boom` 4.2.1 to 5.0.0 | safe | green |
| [pinojs/pino-pretty#659](https://github.com/pinojs/pino-pretty/pull/659) | `tstyche` 6.2.0 to 7.1.0 | safe | green |

Generated 2026-12-18T09:16:02Z by `scripts/backtest/report.ts` from the live Convex data.
