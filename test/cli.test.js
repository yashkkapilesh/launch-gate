import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { githubAnnotations, main, parseArgs } from '../src/cli.js';
import { payload, detectProvider, addNote } from '../src/llm.js';
import { loadConfig } from '../src/config.js';
import { runGate } from '../src/gate.js';
import { fileURLToPath } from 'node:url';
import { repo } from './helpers.js';

const EX = fileURLToPath(new URL('../examples/team-invites/', import.meta.url));

/** @param {string[]} argv @param {Record<string, string>} [env] */
async function cli(argv, env = {}) {
  let out = '';
  let err = '';
  const code = await main(argv, { env, stdout: (s) => (out += s), stderr: (s) => (err += s) });
  return { code, out, err };
}

test('demo runs keyless and exits 0', async () => {
  const r = await cli(['demo']);
  assert.equal(r.code, 0);
  assert.match(r.out, /No-go: rollback plan and owner sign-off hold the launch/);
});

test('check exits 1 on no-go and 0 on go', async () => {
  assert.equal((await cli(['check', EX, '--now', '2026-12-05T22:30:00Z'])).code, 1);
  const root = repo({ 'launch.yml': 'launch: X\nchecks:\n  - type: file-exists\n    path: a.md\n', 'a.md': 'x' });
  assert.equal((await cli(['check', root])).code, 0);
});

test('usage and config errors exit 2', async () => {
  assert.equal((await cli(['check', '--bogus'])).code, 2);
  assert.equal((await cli(['check', repo({})])).code, 2);
  assert.equal((await cli(['check', repo({ 'launch.yml': 'checks:\n  - type: nope\n' })])).code, 2);
  assert.throws(() => parseArgs(['--format', 'pdf']), /unknown format/);
});

test('--out writes every artifact', async () => {
  const dir = repo({});
  await cli(['demo', '--out', dir]);
  for (const f of ['report.html', 'report.md', 'report.json', 'report.sarif', 'card.svg', 'badge.json']) assert.ok(existsSync(join(dir, f)), f);
});

test('--summary appends markdown to GITHUB_STEP_SUMMARY and outputs are set', async () => {
  const dir = repo({ 's.md': '', 'o.txt': '' });
  await cli(['check', EX, '--summary'], { GITHUB_STEP_SUMMARY: join(dir, 's.md'), GITHUB_OUTPUT: join(dir, 'o.txt') });
  assert.match(readFileSync(join(dir, 's.md'), 'utf8'), /## No-go/);
  assert.match(readFileSync(join(dir, 'o.txt'), 'utf8'), /verdict=no-go\nreadiness=7\/10/);
});

test('version comes from the release tag', async () => {
  const r = await cli(['check', EX, '--tag', 'v9.9.9', '-f', 'json']);
  assert.equal(JSON.parse(r.out).launch.version, '9.9.9');
});

test('github annotations escape and locate', () => {
  const r = runGate(loadConfig(`${EX}launch.yml`), { root: EX });
  const a = githubAnnotations(r);
  assert.match(a, /^::error file=docs\/rollback\/team-invites.md,title=launch-gate%3A Rollback plan::/m);
});

test('init writes a starter launch.yml that loads', async () => {
  const root = repo({ 'CHANGELOG.md': '# c', 'src/a.js': '' });
  assert.equal((await cli(['init', root, '--name', 'Dark mode'])).code, 0);
  assert.equal(loadConfig(join(root, 'launch.yml')).checks.length, 8);
  assert.equal((await cli(['init', root])).code, 2, 'refuses to overwrite');
});

test('LLM: never runs without --llm, dry run sends nothing, payload has no file contents', async () => {
  let called = 0;
  const fetchImpl = /** @type {any} */ (async () => { called++; return { ok: true, json: async () => ({ content: [{ text: 'Hold.' }] }) }; });
  const r = await main(['check', EX, '--llm', '--dry-run', '-f', 'json'], { env: { ANTHROPIC_API_KEY: 'k' }, stdout: () => {}, stderr: () => {}, fetchImpl });
  assert.equal(r, 1);
  assert.equal(called, 0);
  const rep = runGate(loadConfig(`${EX}launch.yml`), { root: EX });
  assert.ok(!payload(rep).includes('Roll back if invite emails bounce'));
  await addNote(rep, { env: { ANTHROPIC_API_KEY: 'k' }, fetchImpl, log: () => {} });
  assert.equal(called, 1);
  assert.equal(rep.llm?.note, 'Hold.');
  assert.equal(rep.verdict, 'no-go');
});

test('LLM provider refuses plain HTTP to remote hosts', () => {
  assert.throws(() => detectProvider({ OPENAI_API_KEY: 'k', OPENAI_BASE_URL: 'http://example.com/v1' }), /non-HTTPS/);
  assert.equal(detectProvider({ OLLAMA_HOST: 'localhost:11434' })?.name, 'ollama');
  assert.equal(detectProvider({}), null);
});

test('--checks-dir loads a custom check type', async () => {
  const dir = repo({ 'checks/always.js': "export default { type: 'always-go', title: 'Always', run: () => ({ outcome: 'pass', summary: 'ok' }) };" });
  const root = repo({ 'launch.yml': 'launch: X\nchecks:\n  - type: always-go\n' });
  const r = await cli(['check', root, '--checks-dir', join(dir, 'checks')]);
  assert.equal(r.code, 0);
});
