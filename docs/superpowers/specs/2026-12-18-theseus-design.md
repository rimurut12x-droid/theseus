# Theseus — design

Date: 2026-12-18 (UTC). Event: Build Break week 1 (buildbreak.sh). Week 1 closes Sunday 2026-12-20 23:59 PT = **2026-12-21 07:59 UTC**. Winners 2027-01-22.

## Intent

Dependabot and Renovate open one pull request per outdated package. They do not tell a team which ones are safe to merge. Teams either ignore the pile or merge blindly and break production.

Theseus answers "which upgrades break my app?" before anyone merges. It is named after the Ship of Theseus: replace every plank one at a time and prove the ship still sails. Tagline: *"Replace every plank. Prove it still sails."* Hero hook: *"Dependabot opened 40 PRs. We already know which ones break your build."*

The user wants a genuinely useful developer tool with real proof, at the level of itsolaph's Canary (canary-lime.vercel.app), which the user called clean, tidy and clear. Canary is the design reference, not something to copy. Theseus must not be a docs tester.

## Goals

1. Given a public GitHub repo (npm, pnpm or yarn, with a `test` script), rehearse each outdated direct dependency in its own clean sandbox and give a verdict per package.
2. Prove the verdicts are trustworthy with a **backtest against repository history** (required by the user, not optional).
3. Make the evidence visible: real logs, real failing test names, real error text, links to real PRs.
4. Use Convex and the Build Break partners so that each one is load-bearing (judges check the repo for real use).
5. A clean, clear website in the spirit of Canary.

## Non-goals

- Ecosystems other than npm (no Python, Go, etc.).
- Opening or merging PRs, writing to the user's repo, or private repos.
- Transitive dependencies (direct deps only).
- LLM features. No model calls, no LLM API key.
- User accounts or auth.

## Anti-goals (failure even if it "works")

- Any fabricated or mocked result shown as real. Every green/red on screen must come from a recorded sandbox run. Fixtures must be labelled as such.
- Hiding misses in the backtest, or counting yellow as correct.
- A partner wired in only for show.
- Any Indonesian text, local time zones, or personal data in public artifacts. All public text in English, all times in UTC.
- Secrets in the repo, logs, `hackathon.md`, or chat.

## Constraints

- Deadline 2026-12-21 07:59 UTC (about 3 days from start).
- App must be new (started on or after 2026-12-14). Public GitHub repo under `rimurut12x-droid/theseus`, MIT licence, live URL, `hackathon.md` build log per the Build Break skill (https://github.com/waynesutton/buildbreak).
- No upfront spend. Free tiers only: Convex, Daytona (USD 100 credits for every builder), Firecrawl free tier, Sentry free tier, GitHub fine-grained read-only token.
- The user creates every account and pastes every key into `.env.local` / Convex env themself. Keys never appear in chat or commits.
- Commits with `TZ=UTC`, identity `rimurut12x-droid <rimurut12x-droid@users.noreply.github.com>`. Push with a repo-scoped deploy key (`gh` is not installed).
- Daytona credits are finite: cap 15 packages per run, 5 sandboxes in parallel, hard per-step timeouts.

## What the user decided

- Idea: dependency upgrade rehearsal (picked over "install tripwire" and "repro box").
- Real proof is mandatory: run on real open-source repos, and the history backtest must ship.
- Name: Theseus.
- Clean, clear website like Canary.

## How it works

### Live rehearsal (one repo)

1. User pastes a public GitHub repo URL.
2. **Baseline sandbox** (Daytona): clone, detect package manager from the lockfile, install, run build if a `build` script exists, run `test`.
   - If baseline tests already fail, stop and say so honestly ("your tests are already red").
   - Collect outdated direct dependencies (e.g. `npm outdated --json`), keep at most 15, majors first.
3. **One sandbox per package**, 5 in parallel: bump only that package to latest, install, build, test.
4. Verdict per package:
   - **Green:** install, build and tests pass.
   - **Red:** something fails. Show the stage (install / build / test), failing test names, and an error excerpt.
   - **Yellow:** tests pass, but no source file imports the package, so the tests did not exercise it. Not proven safe.
   - **Grey / skipped:** timed out or infrastructure error, shown as such, never as green.
5. For red packages, **Firecrawl** fetches the package's release notes or CHANGELOG for the version range and the UI highlights breaking-change lines.
6. Every stdout chunk and state change is written to **Convex** and streams live to all viewers.

### Who can start a live run (user decision)

- **Anyone** may paste **any public repo** and start a live run. No login.
- A **global daily cap** protects Daytona credits (default 10 live runs per UTC day, configurable), plus a **kill switch** env flag that disables live runs entirely.
- Runs queue in Convex; the page shows the remaining runs for today.
- When the cap is reached or the kill switch is on, "Run live" is disabled with a clear message and the page falls back to the recorded replays.
- Basic URL validation (github.com, public, has `package.json` with a `test` script) happens before any sandbox starts, so invalid repos do not spend credits.

### Backtest (required)

- Ground truth: closed Dependabot PRs on real open-source JS/TS repos that have tests.
  - **Safe:** merged as-is, changing only `package.json` and lockfiles.
  - **Breaking:** CI failed on the PR, the PR was closed without merge, or the maintainer added commits that change source before merging.
  - Ambiguous cases (e.g. flaky CI, superseded by a newer Dependabot PR) are labelled separately and not scored.
- Method: for each PR, take its base commit, rehearse only that bump in a sandbox, compare the verdict with the outcome.
- Scale: about 8–10 repos, 5–6 PRs each, about 50 runs.
- Honesty rules: lock the method and the PR list before scoring; show every miss; yellow is not counted as correct.
- Output on the site: an agreement number (for example "matched 41 of 50") and a table of every PR with a link to the real GitHub PR, our verdict, the real outcome, and the run log.

### Default view: replay

Like Canary, the page opens on a **replay of a real recorded run** on a real repo, so judges see results instantly without spending credits. "Run live" is a button.

## Partner roles (all load-bearing)

| Partner | Role |
|---|---|
| Convex | Runs, jobs, packages, log events, backtest results; realtime queries for the live matrix and log; scheduled functions to fan out jobs; cron for nightly re-rehearsal of watched repos; static hosting for the frontend. |
| Daytona | Clean, disposable sandboxes for baseline and per-package runs. Without it there is no product. |
| Firecrawl | Fetch changelogs / release notes for red packages and extract breaking-change sections. |
| Sentry | Tracing spans per run and per job; capture infrastructure errors with event IDs shown next to grey results. |

## Website (Canary lessons)

1. Hero: one hook line, one CTA.
2. Right below: the product as the demo, preset real repos with a recorded replay as the default view. A package matrix that fills grey → green / red / yellow. Click a red cell: failing stage, test names, error excerpt, changelog breaking lines.
3. Live log panel with timestamps.
4. Backtest section with the agreement number and the full PR table.
5. "Load-bearing partners" section, one line each.
6. Honesty section: what yellow means, what Theseus does not claim (no transitive deps, tests only as good as the repo's tests, flaky CI excluded).

All copy in English, all times in UTC.

## Deliverables

- Public repo `rimurut12x-droid/theseus` (MIT) with README, `hackathon.md`, backtest data and method.
- Live URL on Convex static hosting.
- Demo video under 3 minutes (Remotion + ElevenLabs voice, as in previous entries).
- Submission on buildbreak.sh, done by the user.

## Calls made by the designer (not the user), open to change

- **Grey runs in the backtest:** retry once. If still grey, exclude from the score and list it in the table as "not scored: infra".
- **Closed without merge:** counts as breaking only if the PR's CI failed on build or test, or a maintainer comment/commit links it to a breakage. Otherwise ambiguous, not scored.
- **"CI failed" means build or test jobs.** Theseus also runs a `typecheck` script when one exists. PRs that failed only on lint or formatting are ambiguous, not scored.
- **Node version:** read `.nvmrc` / `.node-version` / `engines.node` and switch Node in the sandbox. PRs whose base commit cannot install on any available Node are dropped as ambiguous before the list is locked.
- **Watched repos for the cron:** a fixed list of the preset demo repos (3 at most), re-rehearsed once a day. No visitor-added repos.
- **Hosting fallback:** Convex static hosting first. If blocked on day 1, fall back to Vercel (the user already has a Vercel account).

## Left to the builder

- Exact Daytona SDK calls, sandbox image, timeouts per stage.
- How to detect "no source file imports the package" (static import scan is fine).
- Which repos to use for the replay demo and the backtest, within the rules above (popular, has tests, has closed Dependabot PRs).
- Frontend framework details (React + Vite is the default), visual design within the Canary lessons.
- Convex schema and function layout.
