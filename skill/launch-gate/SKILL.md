---
name: launch-gate
description: Check whether a feature is ready to launch by running a launch.yml checklist against the repo (feature flag, tracking events, docs page, changelog entry, support macros, rollback plan, CODEOWNERS sign-off, tests) and calling GO, HOLD or NO-GO per station with evidence. Use when someone asks "are we ready to launch", "launch readiness", "go/no-go", "release checklist", "can we ship v2.4", "what's blocking the launch", "set up a launch gate", or wants a launch checklist enforced in CI.
---

# launch-gate: launch readiness in CI

launch-gate is a deterministic CLI. Run it first, then add your judgement. Never invent calls,
evidence or the readiness number.

## 1. Run the CLI (deterministic)

```bash
npx -y launch-gate check .                      # poll every station in ./launch.yml
npx -y launch-gate check . --format md          # Markdown, good for pasting into a PR or channel
npx -y launch-gate check . --out launch-report  # HTML board, share card, JSON, SARIF, badge
npx -y launch-gate demo                         # keyless demo on the bundled example
npx -y launch-gate list-checks                  # check types and their fields
```

- No launch.yml yet? Run `npx -y launch-gate init . --name "Feature name"`, then edit the paths with the
  user: ask where the flag, docs, macros and rollback plan live. Do not guess an owner or approval.
- `--strict` makes HOLD block; `--fail-under N` requires N stations go; `--tag v2.4.0` sets the version.
- Exit codes: 0 go, 1 no-go, 2 config error.
- Only use `--llm` if the user asks. It sends station names, calls and one-line results (no file
  contents) to their configured provider. `--llm --dry-run` shows the payload.

## 2. Write commentary (your judgement)

1. Lead with the call and readiness exactly as printed ("No-go: rollback plan and owner sign-off hold the launch. 7/10.").
2. For each NO-GO, say who most likely owns the fix (from CODEOWNERS or the approvals file) and the
   smallest change that turns it GO. Offer to draft missing documents (rollback plan sections, macros,
   changelog entry) but never mark an approval as given.
3. HOLDs: say whether each is worth fixing before launch.
4. If a check looks misconfigured (wrong path, an event name typo), say so and suggest the launch.yml edit.

## Fallback (CLI unavailable)

Read launch.yml yourself and check each item by hand in the same shape: for every check, report
GO (passes), NO-GO (required and fails) or HOLD (warning or advisory), with the file and line you
looked at. Readiness = number of GO stations / total. Say clearly that the result was produced
without the deterministic tool.
