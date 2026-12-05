# Contributing to launch-gate

Thanks for helping. launch-gate is plain modern JavaScript (ESM, JSDoc types), Node 20+, with zero
runtime dependencies and no build step.

## Setup

```bash
git clone https://github.com/yashkkapilesh/launch-gate && cd launch-gate
node bin/launch-gate.js demo     # no npm install needed
npm run check                    # lint + tests (node --test)
npm run examples                 # regenerate examples/*/output after rendering changes
```

## Add a check type (a new station)

Every station is one small module in `src/checks/` that default-exports:

```js
/** @type {import('./util.js').CheckType} */
export default {
  type: 'pricing-page',                 // used as `type:` in launch.yml
  title: 'Pricing page',                // default station name
  description: 'The pricing page lists the plan the feature ships in.',
  fields: { path: 'pricing page file (required)', plan: 'plan name' },
  run(check, { ws, launch }) {
    const text = ws.read(String(check.path ?? ''));   // safe, root-confined, size-capped
    if (text == null) return { outcome: 'fail', summary: `${check.path} not found`, fix: 'Add the pricing page.' };
    return { outcome: 'pass', summary: 'Plan listed', evidence: [{ file: String(check.path) }] };
  },
};
```

Then register it in `src/checks/index.js` and add tests in `test/checks.test.js` for pass, warn and fail.

Rules for a good check:

- Deterministic: same repo, same call. Read files through `ws` only (never `fs` directly), so paths
  stay inside the repo and files stay size-capped.
- `outcome`: `pass` (GO), `warn` (HOLD) or `fail` (NO-GO when required, HOLD when advisory).
- Always give `evidence` (file and line when you have one) and a `fix` written in plain words.
- No network. If a check needs data from a service, read a file CI wrote (like `tests` reads JUnit).

Teams can also keep private checks in their own repo and load them with `--checks-dir`.

## Recording the terminal demo

`docs/demo.tape` is a [vhs](https://github.com/charmbracelet/vhs) script: `vhs docs/demo.tape`.

## Pull requests

Keep PRs small, add tests, run `npm run check` and `npm run examples`, and update the CHANGELOG for
user-facing changes. Please follow the [Code of Conduct](CODE_OF_CONDUCT.md).
