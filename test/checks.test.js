import assert from 'node:assert/strict';
import { test } from 'node:test';
import { REGISTRY } from '../src/checks/index.js';
import { auditStatuses } from '../src/checks/tracking-events.js';
import { countMacros } from '../src/checks/support-macros.js';
import { parseApprovals } from '../src/checks/owners.js';
import { Workspace } from '../src/workspace.js';
import { repo } from './helpers.js';

/** @param {string} type @param {Record<string, any>} opts @param {Record<string, string>} files @param {any} [launch] */
function run(type, opts, files, launch = { version: '2.0.0' }) {
  const root = repo(files);
  const ws = new Workspace(root);
  return /** @type {any} */ (REGISTRY.get(type)).run(opts, { ws, launch, root: ws.root });
}

test('feature-flag: defined in file, default off, missing, default on', () => {
  const flags = { 'flags.json': '{\n "new_ui": { "default": false }\n}' };
  assert.equal(run('feature-flag', { flag: 'new_ui', defined_in: 'flags.json', default_off: true }, flags).outcome, 'pass');
  assert.equal(run('feature-flag', { flag: 'other', defined_in: 'flags.json' }, flags).outcome, 'fail');
  assert.equal(run('feature-flag', { flag: 'new_ui', defined_in: 'flags.json', default_off: true }, { 'flags.json': '{"new_ui": {"default": true}}' }).outcome, 'warn');
  const g = run('feature-flag', { flag: 'new_ui', paths: ['src'] }, { 'src/a.js': "if (on('new_ui')) {}" });
  assert.equal(g.outcome, 'pass');
  assert.equal(g.evidence[0].line, 1);
});

test('feature-flag does not match a longer key', () => {
  assert.equal(run('feature-flag', { flag: 'invites' }, { 'a.js': "on('team_invites_v2')" }).outcome, 'fail');
});

test('tracking-events: lists missing events with evidence for found ones', () => {
  const r = run('tracking-events', { events: ['a_sent', 'a_seen'] }, { 'src/x.ts': "track('a_sent')" });
  assert.equal(r.outcome, 'fail');
  assert.match(r.summary, /1 of 2 events missing: a_seen/);
  assert.equal(r.evidence[0].file, 'src/x.ts');
});

test('tracking-events: trusts a track-audit report and reads a plan file', () => {
  const rep = JSON.stringify({ events: [{ name: 'a', status: 'implemented' }, { name: 'b', status: 'missing' }] });
  assert.equal(run('tracking-events', { events: ['a'], report: 'r.json' }, { 'r.json': rep }).outcome, 'pass');
  assert.equal(run('tracking-events', { events: ['a', 'b'], report: 'r.json' }, { 'r.json': rep }).outcome, 'fail');
  assert.equal(run('tracking-events', { plan: 'p.json' }, { 'p.json': '["a"]', 'src/a.js': '"a"' }).outcome, 'pass');
  assert.equal(auditStatuses([{ event: 'x', found: true }]).get('x'), true);
});

test('docs: missing, too short, missing mention, placeholder, ok', () => {
  const long = 'Invite people. '.repeat(40);
  assert.equal(run('docs', { path: 'd.md' }, {}).outcome, 'fail');
  assert.match(run('docs', { path: 'd.md' }, { 'd.md': 'short' }).summary, /needs 80/);
  assert.equal(run('docs', { path: 'd.md', mentions: ['expire'] }, { 'd.md': long }).outcome, 'fail');
  assert.equal(run('docs', { path: 'd.md' }, { 'd.md': `${long}\nTBD` }).outcome, 'warn');
  assert.equal(run('docs', { path: 'd.md', mentions: ['INVITE'] }, { 'd.md': long }).outcome, 'pass');
});

test('changelog: released entry, unreleased only, empty entry, missing', () => {
  assert.equal(run('changelog', {}, { 'CHANGELOG.md': '## [2.0.0] - 2026\n- thing\n## [1.0.0]\n- x' }).outcome, 'pass');
  assert.equal(run('changelog', {}, { 'CHANGELOG.md': '## Unreleased\n- thing' }).outcome, 'warn');
  assert.equal(run('changelog', {}, { 'CHANGELOG.md': '## 2.0.0\n## 1.0.0\n- x' }).outcome, 'fail');
  assert.equal(run('changelog', {}, { 'CHANGELOG.md': '## 12.0.0\n- x' }).outcome, 'fail', '2.0.0 must not match 12.0.0');
  assert.equal(run('changelog', {}, {}).outcome, 'fail');
});

test('support-macros: counts headings, JSON and YAML macros', () => {
  assert.equal(countMacros('# T\n## a\n## b\n', 'm.md'), 2);
  assert.equal(countMacros('[{"t":1},{"t":2},{"t":3}]', 'm.json'), 3);
  assert.equal(countMacros('- title: a\n- title: b\n', 'm.yml'), 2);
  assert.equal(run('support-macros', { path: 'm.md', min: 2 }, { 'm.md': '## a\n## b' }).outcome, 'pass');
  assert.equal(run('support-macros', { path: 'm.md', min: 3 }, { 'm.md': '## a\n## b' }).outcome, 'fail');
  assert.equal(run('support-macros', { path: 'm.md', min: 1, mentions: ['refund'] }, { 'm.md': '## a' }).outcome, 'warn');
});

test('rollback-plan: missing sections and placeholders', () => {
  const r = run('rollback-plan', { path: 'r.md' }, { 'r.md': '# R\n## Trigger\n## Steps\n' });
  assert.equal(r.outcome, 'fail');
  assert.match(r.summary, /owner/);
  assert.equal(run('rollback-plan', { path: 'r.md' }, { 'r.md': '## Trigger\n## Steps\n## Owner\nTODO' }).outcome, 'warn');
  assert.equal(run('rollback-plan', { path: 'r.md' }, { 'r.md': '## Trigger\n## Steps\n## Owner\nJo' }).outcome, 'pass');
});

test('owners: unowned path, pending approval, all approved', () => {
  const base = { '.github/CODEOWNERS': '/src/ @a\n/docs/ @b\n' };
  assert.equal(run('owners', { paths: ['lib/'] }, base).outcome, 'fail');
  assert.equal(run('owners', { paths: ['src/', 'docs/'] }, base).outcome, 'pass');
  const pend = run('owners', { paths: ['src/', 'docs/'], approvals: 'ap.yml' }, { ...base, 'ap.yml': '- owner: "@a"\n  approved: true\n- owner: "@b"\n  approved: false\n' });
  assert.equal(pend.outcome, 'fail');
  assert.match(pend.summary, /@b/);
  assert.equal(pend.evidence[0].file, 'ap.yml');
  assert.equal(parseApprovals('{"@a": true}', 'a.json').get('@a'), true);
});

test('tests: failing JUnit and too few tests', () => {
  assert.equal(run('tests', { report: 'j.xml' }, { 'j.xml': '<testsuite tests="2" failures="1"/>' }).outcome, 'fail');
  assert.equal(run('tests', { report: 'j.xml', min_tests: 5 }, { 'j.xml': '<testsuite tests="2" failures="0"/>' }).outcome, 'warn');
  assert.equal(run('tests', { report: 'j.xml' }, {}).outcome, 'fail');
});

test('grep present/absent and invalid regex', () => {
  assert.equal(run('grep', { pattern: 'console.log', expect: 'absent' }, { 'a.js': 'console.log(1)' }).outcome, 'fail');
  assert.equal(run('grep', { pattern: 'console.log', expect: 'absent' }, { 'a.js': 'consoleXlog' }).outcome, 'pass', 'literal by default');
  assert.equal(run('grep', { pattern: '(', regex: true }, { 'a.js': '' }).outcome, 'fail');
});

test('file-exists flags empty files', () => {
  assert.equal(run('file-exists', { path: ['a.md', 'b.md'] }, { 'a.md': 'x', 'b.md': '  ' }).outcome, 'fail');
});

test('workspace refuses paths outside the root', () => {
  const ws = new Workspace(repo({ 'a.txt': 'x' }));
  assert.equal(ws.read('../etc/passwd'), null);
  assert.equal(ws.read('/etc/passwd'), null);
  assert.equal(ws.read('a.txt'), 'x');
});
