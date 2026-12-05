# launch-gate

Launch readiness in CI, for product managers and release managers. Write the launch checklist once as
`launch.yml`; launch-gate checks it against the repo (feature flag, tracking events, docs, changelog,
support macros, rollback plan, owner sign-off, tests) and calls GO or NO-GO with evidence for each item.

![launch-gate share card: No-go, rollback plan and owner sign-off hold the launch, readiness 7/10, with a go/no-go board of ten stations](examples/team-invites/output/card.svg)

[![CI](https://github.com/yashkkapilesh/launch-gate/actions/workflows/ci.yml/badge.svg)](https://github.com/yashkkapilesh/launch-gate/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![PRs welcome](https://img.shields.io/badge/PRs-welcome-brightgreen.svg)](CONTRIBUTING.md)
![Node >= 20](https://img.shields.io/badge/node-%3E%3D20-339933)
![zero dependencies](https://img.shields.io/badge/dependencies-0-success)
[![launch readiness](https://img.shields.io/badge/launch%20readiness-7%2F10%20no--go-red)](examples/team-invites/output/report.md)

The HTML report is a mission-control go/no-go board: a countdown clock to the launch time, and one
console station per check that lights GO, HOLD or NO-GO ([open the example](examples/team-invites/output/report.html)).

![The launch-gate HTML report: the call as the title, readiness 7/10, the countdown holding at T-04:18:30 and the station board](docs/report.png)

## What's New

- **v0.1.0** (2026-12-05): first release. Ten check types, custom checks, a T-minus countdown,
  terminal, JSON, Markdown job summary, HTML board, SARIF, annotations, SVG share card, badge, a
  composite GitHub Action, an Agent Skill, `init` and a keyless demo. See the [CHANGELOG](CHANGELOG.md).

## Why

The launch checklist lives in someone's head, or in a doc nobody opens on release day. The flag
was never added, two tracking events are missing so nobody can measure the launch, support hears
about it from customers, and the rollback plan says "TBD" when it is needed.

launch-gate turns the checklist into code that runs in CI. Every item is a deterministic check of
files in the repo (or files CI wrote, like JUnit results), so it gives the same call every time and
points at the exact file and line. A required item that fails is NO-GO and the job exits 1, so a
release tag cannot ship until the board is green.

## Quickstart

```bash
# no install, no API key: run the bundled example product repo
npx launch-gate demo

# your repo
npx launch-gate init . --name "Team invites"     # starter launch.yml from what the repo has
npx launch-gate check .                          # exit 0 go, 1 no-go, 2 config error
npx launch-gate check . --out launch-report      # HTML board, card, Markdown, JSON, SARIF, badge
```

From source:

```bash
git clone https://github.com/yashkkapilesh/launch-gate && cd launch-gate
node bin/launch-gate.js demo        # zero dependencies, no npm install needed
npm test                            # 54 tests, node --test
```

## Sample output

Real output of `npx launch-gate demo` on [`examples/team-invites/`](examples/team-invites), a small
product repo with a [launch.yml](examples/team-invites/launch.yml) where most stations are go:

```text
launch-gate  Team invites 2.4.0  launch Thu 10 Dec 2026, 17:00 UTC

No-go: rollback plan and owner sign-off hold the launch
Launch readiness 7/10. 7 go, 1 hold, 2 no-go. T-4d 18h 30m, countdown holding.

  Call    Station             Evidence
  NO-GO   Rollback plan       Missing section: owner
                              docs/rollback/team-invites.md
  NO-GO   Owner sign-off      Waiting on @acme/support
                              launch/approvals.yml:8
  HOLD    Support macros      3 macros, none about "expired" and "seat"
                              support/macros/team-invites.md
  GO      Feature flag        "team_invites" defined in config/flags.json,
                              default off
  GO      Tracking events     All 3 events found in code
  GO      Help centre page    docs/team-invites.md, 131 words
  GO      Changelog entry     2.4.0 entry with 2 items
  GO      Tests passing       14 tests, 0 failures
  GO      No debug logging    No "console.log" in src/invites
  GO      Status page note    docs/status/team-invites.md exists

Before launch
  Rollback plan     Add "owner" section to docs/rollback/team-invites.md.
  Owner sign-off    Get sign-off from @acme/support and record it in
                    launch/approvals.yml.
  Support macros    Add a macro covering expired and seat.
Demo: examples/team-invites, clock fixed at 2026-12-05T22:30:00Z.
Write every artifact with: launch-gate demo --out demo-out
```

Every artifact of that run is committed in [`examples/team-invites/output/`](examples/team-invites/output):
[HTML](examples/team-invites/output/report.html), [Markdown](examples/team-invites/output/report.md),
[JSON](examples/team-invites/output/report.json), [SARIF](examples/team-invites/output/report.sarif),
[share card](examples/team-invites/output/card.svg) and [badge](examples/team-invites/output/badge.json).
[`examples/billing-export/`](examples/billing-export) is a launch where all six stations are go.

## launch.yml

```yaml
launch: Team invites
version: 2.4.0                  # or "auto": the release tag, else package.json
launch_at: 2026-12-10T17:00:00Z # starts the T-minus clock (date-only counts to 00:00 UTC)
owner: Growth squad

checks:
  - type: feature-flag
    flag: team_invites
    defined_in: config/flags.json
    default_off: true
  - type: tracking-events
    events: [invite_sent, invite_accepted, invite_revoked]
    paths: [src]
  - type: docs
    path: docs/team-invites.md
    mentions: [invite, expire, admin]
  - type: changelog              # looks for the launch version
  - type: support-macros
    path: support/macros/team-invites.md
    min: 3
    mentions: [expired, resend, seat]
  - type: rollback-plan
    path: docs/rollback/team-invites.md
  - type: owners
    paths: [src/invites/, docs/team-invites.md]
    approvals: launch/approvals.yml
  - type: tests
    report: test-results/junit.xml
  - type: file-exists
    name: Status page note
    path: docs/status/team-invites.md
    required: false              # a failure is a HOLD, not a NO-GO
```

JSON (`launch.json`) works too. Every check takes `name`, `id` and `required` (default `true`).
Run `launch-gate list-checks` for every field.

## How the calls are made

| Check type | GO when | HOLD when | NO-GO when |
| --- | --- | --- | --- |
| `feature-flag` | the flag key is defined (in `defined_in`, or anywhere in `paths`) | it does not default to off (`default_off: true`) | the key is not found |
| `tracking-events` | every event is a string literal in code, or implemented per a track-audit `report` | | any event is missing |
| `docs` | the page exists, has `min_words` (80), mentions every term | it still has TBD/TODO, or git is unavailable for `changed_since` | missing, too short, a term missing, unchanged since `changed_since` |
| `changelog` | a heading for the version with at least one item | changes only under "Unreleased", or `mentions` missing | no entry, or an empty one |
| `support-macros` | at least `min` (3) macros (headings, JSON or YAML list) | no macro mentions a listed term | file missing or too few macros |
| `rollback-plan` | a heading for each section (trigger, steps, owner) | a placeholder remains | file or a section missing |
| `owners` | every path has a CODEOWNERS owner, and every owner approved in `approvals` | | a path is unowned, or an owner has not approved |
| `tests` | JUnit / TAP / marker shows 0 failures | fewer than `min_tests` ran | failures, or no report |
| `file-exists` | every file exists and is not empty | | missing or empty |
| `grep` | the pattern is present (or absent with `expect: absent`) | | the opposite |

A failed check is NO-GO when `required` (the default) and HOLD when advisory. **Launch readiness** is
stations go / total. The verdict is NO-GO if any station is NO-GO (or any HOLD with `--strict`), and
`--fail-under N` also fails when fewer than N stations are go. The countdown never changes a call;
when the verdict is NO-GO it is shown as holding.

## Why not a Notion checklist, LaunchNotes or "just ask the agent"?

A checklist doc and launch tools like LaunchNotes or Jira release hubs track whether someone
ticked a box, not whether the flag, the docs page or the rollback plan actually exist in the repo.
An LLM can read the repo, but gives a different answer each run and no exit code to gate a release.
launch-gate checks the files themselves, deterministically, runs locally with zero dependencies and
no API key, and fails the release tag when a required station is NO-GO.

## Usage

```text
launch-gate check [DIR] [-c launch.yml] [--format terminal|json|md|html|sarif|github] [-o FILE]
                  [--out DIR] [--html FILE] [--card FILE] [--md FILE] [--badge [FILE]] [--summary]
                  [--strict] [--fail-under N] [--tag TAG] [--now TIME] [--checks-dir DIR]
                  [--llm [--dry-run]] [--no-color]
launch-gate demo [--out DIR]
launch-gate init [DIR] [--name NAME]
launch-gate list-checks
```

Badge: `launch-gate check . --badge` prints
`![launch readiness](https://img.shields.io/badge/launch%20readiness-7%2F10%20no--go-red)`;
`--badge badge.json` writes a shields.io endpoint file instead.

## GitHub Action

Gate release tags, and show the board in the job summary on pull requests:

```yaml
# .github/workflows/launch-gate.yml
name: Launch gate
on:
  push:
    tags: ['v*']
  pull_request:
permissions:
  contents: read
jobs:
  gate:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@11bd71901bbe5b1630ceea73d27597364c9af683 # v4.2.2
        with:
          fetch-depth: 0
      - uses: yashkkapilesh/launch-gate@v0.1.0
        with:
          html-file: launch-report/report.html
          fail-on-no-go: ${{ startsWith(github.ref, 'refs/tags/') }}
```

On a tag, `version: auto` reads the version from the tag (`v2.4.0` is `2.4.0`). Inputs: `directory`,
`config`, `strict`, `fail-under`, `html-file`, `card-file`, `badge-file`, `sarif-file`, `annotations`,
`step-summary`, `fail-on-no-go`. Outputs: `verdict`, `readiness`, `exit-code`. NO-GO and HOLD stations
also appear as annotations. See [`action.yml`](action.yml) and [`examples/github-workflow.yml`](examples/github-workflow.yml).

## Install for your agent harness

**Claude Code (Agent Skill)**:

```bash
mkdir -p ~/.claude/skills && cp -r skill/launch-gate ~/.claude/skills/
```

Then ask *"are we ready to launch team invites?"* or *"set up a launch gate for this repo"*. The
skill runs the CLI (deterministic), then writes commentary.

**Codex, Cursor, Gemini CLI**: point the tool at the same [`skill/launch-gate/SKILL.md`](skill/launch-gate/SKILL.md)
(for example from `AGENTS.md`, `.cursor/rules` or `GEMINI.md`).

## Privacy

- **Local-first**: every check reads files on your machine. No telemetry, no login, no network.
- **Optional LLM (`--llm`, BYOK)**: off unless you pass `--llm` *and* set a key. It sends the launch
  name and version, the countdown, and each station's name, call, one-line result and fix. No file
  contents. `--llm --dry-run` prints the exact payload and sends nothing. The reply is shown as a
  "flight director's note (unverified)" and never changes a call, the readiness or the exit code.
- Keys are read from env vars only, never written or logged. Remote endpoints must be HTTPS and
  requests time out after 30 seconds. Paths are confined to the repo, files are size-capped, and all
  text is escaped in HTML and SVG. The HTML report has a strict CSP and no scripts.

## Configuration

| Variable | Purpose |
| --- | --- |
| `GITHUB_REF` | a `refs/tags/v*` ref sets `version: auto` |
| `GITHUB_STEP_SUMMARY`, `GITHUB_OUTPUT` | job summary (`--summary`) and step outputs in Actions |
| `ANTHROPIC_API_KEY` | Anthropic (default LLM provider) |
| `OPENAI_API_KEY`, `OPENAI_BASE_URL` | OpenAI or any OpenAI-compatible endpoint |
| `OLLAMA_HOST` | local Ollama (e.g. `localhost:11434`) |
| `LAUNCH_GATE_LLM` | force `anthropic`, `openai` or `ollama` |
| `LAUNCH_GATE_MODEL` | override the model name |
| `NO_COLOR` | disable colours |

## Library use

```js
import { loadConfig, runGate, renderMarkdown } from 'launch-gate';
const report = runGate(loadConfig('launch.yml'), { root: '.' });
console.log(report.verdict, `${report.counts.go}/${report.counts.total}`);
```

## Roadmap

- Live PR review approvals as an `owners` source (GitHub API, opt-in)
- Feature-flag service adapters (LaunchDarkly, Unleash, GrowthBook exports)
- A `track-audit` integration out of the box once [track-audit](https://github.com/yashkkapilesh/track-audit) ships its JSON schema
- Stations grouped by team on the board
- A `post-launch-review` hand-off file for [post-launch-review](https://github.com/yashkkapilesh/post-launch-review)

## Contributing

Check types are small modules; see [CONTRIBUTING.md](CONTRIBUTING.md) for setup, tests and how to
add a station. Record a terminal demo with `vhs docs/demo.tape` ([vhs](https://github.com/charmbracelet/vhs)).
Please read the [Code of Conduct](CODE_OF_CONDUCT.md); security issues go through [SECURITY.md](SECURITY.md).

## Part of the PM tools family

Small, local-first, deterministic tools for product managers:

Small, local-first, deterministic tools for product managers:

- [momtest-lint](https://github.com/yashkkapilesh/momtest-lint): grades the interviewer, not the interview: a deterministic Interviewer Score for customer-interview transcripts
- [contradiction-miner](https://github.com/yashkkapilesh/contradiction-miner): research synthesis that surfaces disagreement (tensions backed by verified quotes) instead of averaging it away
- [pulse](https://github.com/yashkkapilesh/pulse): what the internet said about your product in the last 30 days, as a weekly digest
- [churn-autopsy](https://github.com/yashkkapilesh/churn-autopsy): a cause-of-death certificate and coroner's report for every customer you lost
- [interview-copilot](https://github.com/yashkkapilesh/interview-copilot): a quiet Chrome side-panel co-pilot for live interviews, with a coverage heatmap
- [prdroast](https://github.com/yashkkapilesh/prdroast): roast my PRD: a deterministic 12-dimension critic with a shareable score card
- [reqlint](https://github.com/yashkkapilesh/reqlint): ESLint for requirements: 25 EARS/INCOSE rules, SARIF, GitHub Action and VS Code extension
- [spec-bridge](https://github.com/yashkkapilesh/spec-bridge): compile a PRD into Spec Kit and OpenSpec specs with EARS acceptance criteria
- [receipts](https://github.com/yashkkapilesh/receipts): an evidence-graded PRD: every claim tagged Evidence / Assumption / Opinion and linked to its source
- [edge-oracle](https://github.com/yashkkapilesh/edge-oracle): the unhappy-path generator: turns a user story into a ranked edge-case matrix and Gherkin
- [spec-drift](https://github.com/yashkkapilesh/spec-drift): did we build what we specified?
- [trace-graph](https://github.com/yashkkapilesh/trace-graph): "why does this feature exist?"
- [rice-calibrate](https://github.com/yashkkapilesh/rice-calibrate): a forecasting score for PMs
- [hippo-detector](https://github.com/yashkkapilesh/hippo-detector): roadmap provenance
- [premortem](https://github.com/yashkkapilesh/premortem): a red-team panel for bets
- [roadmap-timemachine](https://github.com/yashkkapilesh/roadmap-timemachine): churn analytics for roadmaps
- [statusd](https://github.com/yashkkapilesh/statusd): cross-tool status diffs
- [decision-ledger](https://github.com/yashkkapilesh/decision-ledger): product decision records
- [meeting-receipt](https://github.com/yashkkapilesh/meeting-receipt): the cost and outcome of every meeting
- [alignment-radar](https://github.com/yashkkapilesh/alignment-radar): misalignment heatmap
- [exec-lens](https://github.com/yashkkapilesh/exec-lens): docs rewritten for any audience
- [ab-sanity](https://github.com/yashkkapilesh/ab-sanity): would your A/B test survive a stats reviewer?
- [track-audit](https://github.com/yashkkapilesh/track-audit): tracking plan vs code
- [metric-tree](https://github.com/yashkkapilesh/metric-tree): north-star decomposition
- [launch-gate](https://github.com/yashkkapilesh/launch-gate): **this repo**
- [post-launch-review](https://github.com/yashkkapilesh/post-launch-review): an open post-launch evaluation
- [screen2process](https://github.com/yashkkapilesh/screen2process): as-is processes from screen recordings
- [uat-runner](https://github.com/yashkkapilesh/uat-runner): from acceptance criteria to a recorded UAT run
- [rules-archaeologist](https://github.com/yashkkapilesh/rules-archaeologist): business rules from legacy code
- [change-impact](https://github.com/yashkkapilesh/change-impact): BRD diff and impact analysis
- [pm-wrapped](https://github.com/yashkkapilesh/pm-wrapped): a year-in-review for PMs
- [pm-bench](https://github.com/yashkkapilesh/pm-bench): an open benchmark of LLMs on PM work
- [product-sense-daily](https://github.com/yashkkapilesh/product-sense-daily): a daily product-sense puzzle
- [pm-interview-gym](https://github.com/yashkkapilesh/pm-interview-gym): mock PM interviews

If launch-gate held a launch that was not ready, a star helps other PMs find it. Thank you.

## License

[MIT](LICENSE) © 2026 yashkkapilesh

The HTML report and share card embed two fonts under the SIL Open Font License 1.1:
[Schibsted Grotesk](src/assets/fonts/OFL-SchibstedGrotesk.txt) and [JetBrains Mono](src/assets/fonts/OFL-JetBrainsMono.txt).
The subset files and their licences live in `src/assets/fonts/`.
