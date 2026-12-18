# Theseus

**Replace every plank. Prove it still sails.**

Dependabot opened 40 PRs. Theseus rehearses each upgrade in its own clean sandbox and tells you which ones break your build, before anyone merges.

- **Live app:** https://giddy-leopard-663.convex.site
- **Demo video:** https://youtu.be/gEhm93PC1Q4
- **Backtest report:** [docs/BACKTEST.md](docs/BACKTEST.md)
- **Build log:** [hackathon.md](hackathon.md)
- Built for [Build Break](https://buildbreak.sh) week 1.

## How it works

1. Paste a public GitHub repo (npm, pnpm or yarn, with a `test` script).
2. **Baseline.** A Daytona sandbox clones the repo, picks a Node version from `engines`, installs, builds (if there is a build script), typechecks (if there is a `typecheck` script) and runs the tests. If the tests are already red, Theseus stops and says so.
3. **One sandbox per package.** Up to 15 outdated direct dependencies (majors first) are each upgraded **alone** in a fresh sandbox, five at a time, and run through the same stages.
4. **Verdict per package:**

| Verdict | Meaning |
|---|---|
| Green: safe to merge | Install, build, typecheck and tests all pass. |
| Red: breaks your build | A stage fails. You get the stage, the failing test names and an error excerpt. |
| Yellow: not proven | Tests pass, but no source file imports the package, so the tests never exercised it. |
| Grey: infrastructure error | Timeout or sandbox failure. Never shown as green. In the backtest it is retried once. |

5. For red packages, Firecrawl reads the package's GitHub releases page (or its CHANGELOG / HISTORY file) and pulls out the breaking-change lines for the version range.
6. Every log line and state change is written to Convex and streams live to everyone watching.

Live runs need no login. A global cap (10 runs per UTC day by default, `THESEUS_DAILY_RUNS`) protects sandbox credits, and `THESEUS_LIVE_DISABLED=1` turns live runs off. Two preset repos (`chalk/chalk`, `expressjs/multer`) are re-rehearsed every day at 03:00 UTC and shown as recorded runs.

## Does it work? The backtest

Theseus was scored against what really happened to 43 closed Dependabot PRs in 8 open-source repos (10 repos searched). Each PR was labelled from history alone (safe: merged with only manifest and lockfile changes; breaking: CI failed on build or test, or a maintainer had to push a source fix). The list was committed in [`backtest/prs.lock.json`](backtest/prs.lock.json) **before any scoring**. Theseus then checked out each PR's base commit and rehearsed exactly that upgrade.

Result on the production deployment (2026-12-18, UTC):

| | |
|---|---|
| PRs locked | 43 |
| Scored | 28 |
| Matched history, yellow counted as a miss | **13 of 28 (46%)** |
| Green or red calls that matched history | **13 of 13** |
| Misses (all yellow: dev tools such as `c8`, `@types/node`, `typescript` that source code never imports) | 15 |
| Not scored (tests already red or out of time before the upgrade) | 15 |

When Theseus commits to green or red, it agreed with history every time. It also abstains a lot, and those abstentions are counted against it. An earlier full run on the development deployment gave the same picture: 12 of 12 decisive calls matched.

Full method, every miss and every unscored PR with its reason: [docs/BACKTEST.md](docs/BACKTEST.md).

## Partners

| Partner | What it does in Theseus | Code |
|---|---|---|
| **Convex** | Stores runs, jobs and log lines; pushes them to the page in real time; fans out one job per package with the scheduler; re-rehearses presets with a daily cron; hosts the site with the static hosting component. | `convex/`, `convex/convex.config.ts` |
| **Daytona** | One clean, throwaway sandbox for the baseline and one per package. | `convex/sandbox.ts`, `convex/rehearse.ts` |
| **Firecrawl** | Scrapes release notes for red packages. | `convex/changelog.ts`, `core/changelog.ts` |
| **Sentry** | Traces every run and stage (`baseline`, `rehearse.package`, `stage.*`), captures infrastructure errors and shows the Sentry event ID next to grey results caused by one; browser SDK on the site. | `convex/telemetry.ts`, `src/main.tsx` |

## Limits

- **Yellow is not green.** Tests passing without the package being imported proves nothing.
- **Your tests are the judge.** A green is only as strong as the test suite that ran.
- **Direct dependencies only**, one at a time. Transitive and combined upgrades are not rehearsed.
- **Public npm repos only.** No private repos, no other ecosystems, nothing is ever written to your repo.
- **No LLM.** Verdicts come from real install, build and test runs.

## Run it locally

```bash
npm install
cp .env.example .env.local   # fill in your own keys
npx convex dev               # creates a dev deployment and pushes functions
npx convex env set DAYTONA_API_KEY ...
npx convex env set FIRECRAWL_API_KEY ...
npx convex env set SENTRY_DSN ...        # optional
npm run dev
```

```bash
npm test                     # unit and Convex function tests (vitest + convex-test)
npm run deploy               # production backend + static site on *.convex.site
```

Backtest scripts: `scripts/backtest/collect.ts` (needs a read-only `GITHUB_TOKEN`), `scripts/backtest/run.ts [--prod]`, `scripts/backtest/report.ts`.

## License

MIT
