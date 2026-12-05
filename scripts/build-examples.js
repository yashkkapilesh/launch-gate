#!/usr/bin/env node
// Regenerate every committed example output at a fixed clock so outputs are reproducible.
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const bin = 'bin/launch-gate.js';
const NOW = '2026-12-05T22:30:00Z';
const run = (/** @type {string[]} */ args) => {
  try {
    execFileSync(process.execPath, [bin, ...args], { cwd: root, stdio: 'inherit' });
  } catch (e) {
    if (/** @type {any} */ (e).status !== 1) throw e; // 1 = no-go, expected for team-invites
  }
};
run(['check', 'examples/team-invites', '--now', NOW, '--out', 'examples/team-invites/output', '-f', 'json', '-o', 'examples/team-invites/output/report.json']);
run(['check', 'examples/billing-export', '--now', NOW, '--out', 'examples/billing-export/output', '-f', 'json', '-o', 'examples/billing-export/output/report.json']);
console.log('examples rebuilt');
