# Hackathon log

- **Project:** Theseus
- **Event:** Build Break
- **What it does:** Rehearses every outdated npm dependency of a public GitHub repo in its own Daytona sandbox and says which upgrades break the build, backed by a backtest against real Dependabot PRs.
- **Live app:** https://giddy-leopard-663.convex.site
- **Repo:** https://github.com/rimurut12x-droid/theseus
- **Frontend:** Convex static hosting
- **Convex deployment:** https://giddy-leopard-663.convex.cloud
- **Components:** @convex-dev/static-hosting
- **Partner stack:** convex, firecrawl, daytona, sentry
- **Convex features:** schema, indexes, queries, mutations, actions, scheduled functions, crons, realtime queries, registered component
- **Auth:** none
- **AI models:** none
- **Started:** 2026-12-18T05:45:35Z
- **Last updated:** 2026-12-18T14:19:08Z

## Partner evidence

- **Convex:** runs, jobs, events and backtest tables; scheduler fan-out of one job per package; daily cron for preset repos; realtime run view; static hosting of the site (`convex/schema.ts`, `convex/events.ts`, `convex/crons.ts`, `convex/convex.config.ts`, `src/components/RunView.tsx`)
- **Firecrawl:** scrapes GitHub releases pages of red packages for breaking-change lines (`convex/changelog.ts`, `core/changelog.ts`)
- **Daytona:** one sandbox for the baseline and one per upgraded package (`convex/sandbox.ts`, `convex/rehearse.ts`)
- **Sentry:** server traces for runs and stages plus error capture in Convex actions, browser SDK on the site (`convex/telemetry.ts`, `convex/rehearse.ts`, `src/main.tsx`)

## Log

### 2026-12-18 - 4c69b0b
Wrote the design and implementation plan: per-package upgrade rehearsal in sandboxes, four verdicts (green, red, yellow, grey), and a backtest against locked Dependabot history (`docs/superpowers/specs/`, `docs/superpowers/plans/`).

### 2026-12-18 - 941286e
Pure core logic with tests: GitHub URL parsing, package manager detection, `npm outdated` parsing and target selection, verdicts, import scan, failing-test extraction, Node version picker. Convex schema with indexes and live-run admission under a daily cap; Daytona sandbox adapter (`core/`, `convex/schema.ts`, `convex/runs.ts`, `convex/sandbox.ts`).

### 2026-12-18 - be08daf
Rehearsal pipeline in Convex actions: baseline sandbox, then one sandbox per package fanned out with the scheduler, five in parallel, with every log line written to Convex. Firecrawl changelog fetch for red packages, Sentry spans per stage, React site with realtime run view, preset repos and a daily 03:00 UTC cron (`convex/rehearse.ts`, `convex/events.ts`, `convex/changelog.ts`, `convex/telemetry.ts`, `src/`, `convex/crons.ts`).

### 2026-12-18 - db6a03b
Backtest collector labels closed Dependabot PRs from GitHub history and locks the list (43 PRs from 8 repos) before any scoring. Backtest runs check out each PR's base commit and rehearse exactly that version. Clone retries and Node 22 for open `engines` ranges after real sandbox failures (`scripts/backtest/collect.ts`, `convex/backtest.ts`, `backtest/prs.lock.json`).

### 2026-12-18 - f9ec6b5
Scored the backtest (yellow counted as a miss) and published every miss and unscored PR (`docs/BACKTEST.md`). Changelog parsing now reads x.y headings, new-major release notes, GitHub releases pages and HISTORY.md files (`core/changelog.ts`).

### 2026-12-18 - c0a54ce
Deployed to production with the site on Convex static hosting and re-ran both preset replays and the full 43-PR backtest there: 13 of 13 green or red calls matched history, 13 of 28 scored with yellow counted as a miss. Every sandbox action now keeps to a 9 minute budget under the Convex action limit, a 5 minute cron sweeps runs whose action died, unreadable `npm outdated` output stops the run instead of reading as up to date, and a baseline that runs out of time says so (`core/budget.ts`, `convex/events.ts`, `convex/crons.ts`, `convex/rehearse.ts`, `convex/convex.config.ts`).
