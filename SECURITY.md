# Security Policy

## Supported versions

| Version | Supported |
| ------- | --------- |
| 0.1.x   | Yes       |
| < 0.1   | No        |

## Reporting a vulnerability

Please report vulnerabilities privately through GitHub: open the repository's **Security** tab and
choose **Report a vulnerability** (private vulnerability reporting). Do not open a public issue.

We aim to acknowledge reports within **3 business days** and to ship a fix or mitigation for
confirmed high-severity issues within **30 days**. We credit reporters unless you ask us not to.

## Scope

In scope: the CLI and library (`bin/`, `src/`), the GitHub Action (`action.yml`), and generated
reports (HTML, SVG, Markdown, JSON, SARIF). Out of scope: third-party LLM providers and GitHub itself.

## Threat model (local-first)

- `launch.yml` is parsed by a small YAML subset parser: no tags, anchors, aliases or code; prototype
  keys are rejected; the file is capped at 256 KB.
- Every path in a check is resolved inside the repository root. Absolute paths, `..` and symlinks
  that escape the root are refused. Files over 2 MB and binary files are skipped; walks are capped.
- No `eval` or `new Function` (enforced by `npm run lint`). The only process launched is read-only
  `git diff --name-only` in `src/git.js`, with an argument array (never a shell), a validated ref and
  a timeout, and only when a docs check sets `changed_since`.
- `grep` patterns are literal by default; `regex: true` patterns are length-capped and only run on
  lines capped at 2000 characters.
- Custom checks (`--checks-dir`) are JavaScript and run with your permissions. Never point it at a
  directory a pull request from a fork can change.
- All user-derived text is escaped in HTML and SVG. The HTML report has a strict CSP
  (`default-src 'none'; style-src 'unsafe-inline'; img-src data:; font-src data:`) and no scripts.
  Fonts are embedded; nothing loads from the network.
- The Action passes inputs through environment variables, never by interpolating them into scripts,
  and needs only `contents: read`.

**Network:** none unless you pass `--llm` with a provider key. Then only station names, calls and
one-line results are sent (no file contents). HTTPS is required for remote providers, requests time
out after 30 seconds, and keys are read from the environment and never logged or written.
