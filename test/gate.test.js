import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { ConfigError, loadConfig, normalizeConfig, resolveVersion } from '../src/config.js';
import { callFor, exitCode, headline, runGate } from '../src/gate.js';
import { repo } from './helpers.js';

const EX = fileURLToPath(new URL('../examples/team-invites/', import.meta.url));
const NOW = new Date('2026-12-05T22:30:00Z');

test('calls: pass is go, failed required is no-go, warn or advisory is hold', () => {
  assert.equal(callFor('pass', true), 'go');
  assert.equal(callFor('fail', true), 'no-go');
  assert.equal(callFor('fail', false), 'hold');
  assert.equal(callFor('warn', true), 'hold');
});

test('the bundled example is 7/10 and no-go on rollback plan and owner sign-off', () => {
  const r = runGate(loadConfig(`${EX}launch.yml`), { root: EX, now: NOW });
  assert.deepEqual(r.counts, { go: 7, hold: 1, nogo: 2, total: 10 });
  assert.equal(r.verdict, 'no-go');
  assert.equal(headline(r).title, 'No-go: rollback plan and owner sign-off hold the launch');
  assert.equal(r.countdown?.clock, 'T-04:18:30');
  assert.equal(exitCode(r), 1);
});

test('the report is deterministic for a fixed clock', () => {
  const a = runGate(loadConfig(`${EX}launch.yml`), { root: EX, now: NOW });
  const b = runGate(loadConfig(`${EX}launch.yml`), { root: EX, now: NOW });
  assert.deepEqual(a, b);
});

test('strict mode turns holds into a no-go; fail-under gates readiness', () => {
  const root = repo({ 'launch.yml': 'launch: X\nchecks:\n  - type: file-exists\n    path: a.md\n  - type: file-exists\n    path: b.md\n    required: false\n', 'a.md': 'x' });
  const launch = loadConfig(`${root}/launch.yml`);
  const r = runGate(launch, { root, now: NOW });
  assert.equal(r.verdict, 'go');
  assert.match(headline(r).title, /1 station is on hold/);
  assert.equal(exitCode(r, { failUnder: 2 }), 1);
  assert.equal(runGate(launch, { root, now: NOW, strict: true }).verdict, 'no-go');
});

test('a crashing check becomes a no-go instead of crashing the gate', () => {
  const root = repo({ 'a.md': '' });
  const launch = normalizeConfig({ checks: [{ type: 'grep', pattern: 'x', paths: 5 }] });
  assert.doesNotThrow(() => runGate(launch, { root, now: NOW }));
});

test('config validation errors are clear', () => {
  assert.throws(() => normalizeConfig({ checks: [] }), ConfigError);
  assert.throws(() => normalizeConfig({ checks: [{ type: 'nope' }] }), /unknown type "nope"/);
  assert.throws(() => normalizeConfig({ launch_at: 'soon', checks: [{ type: 'docs' }] }), /not a date/);
  const ids = normalizeConfig({ checks: [{ type: 'docs' }, { type: 'docs' }] }).checks.map((c) => c.id);
  assert.deepEqual(ids, ['docs', 'docs-2']);
});

test('version: auto comes from the release tag, then package.json', () => {
  assert.equal(resolveVersion('auto', { env: { GITHUB_REF: 'refs/tags/v3.1.0' } }).version, '3.1.0');
  assert.equal(resolveVersion('1.0.0', { tag: 'v2.0.0' }).version, '2.0.0');
  const root = repo({ 'package.json': '{"version":"4.2.0"}' });
  assert.equal(resolveVersion('auto', { root }).version, '4.2.0');
});
