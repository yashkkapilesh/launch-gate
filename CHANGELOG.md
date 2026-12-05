# Changelog

## Unreleased

- Improve report navigation, keyboard focus, mobile controls, and print behavior while retaining the tool-specific visual system.

All notable changes to this project are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses
[Semantic Versioning](https://semver.org/).

## [0.1.0] - 2026-12-05

### Added
- `launch-gate check`: polls every station in `launch.yml` and calls GO, HOLD or NO-GO with evidence.
- Ten check types: `feature-flag`, `tracking-events` (code or a track-audit report), `docs` (with
  optional `changed_since` via git), `changelog`, `support-macros`, `rollback-plan`, `owners`
  (CODEOWNERS plus an approvals file), `tests` (JUnit, TAP or marker), `file-exists`, `grep`.
- Custom check types with `--checks-dir`.
- A safe YAML subset parser for `launch.yml` (JSON also accepted), `version: auto` from release tags.
- T-minus countdown from `launch_at`.
- Outputs: terminal, JSON, Markdown job summary, HTML go/no-go board, SARIF, GitHub annotations,
  1200x630 SVG share card, shields.io badge.
- Composite GitHub Action, Agent Skill, `launch-gate init` and a keyless `launch-gate demo`.
- Optional BYOK flight director's note (Anthropic, OpenAI-compatible, Ollama); off by default.
