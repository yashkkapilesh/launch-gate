import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ownerOf, parseCodeowners, patternToRegExp } from '../src/codeowners.js';
import { summarizeTests } from '../src/junit.js';
import { countdown, formatDate, parseWhen } from '../src/time.js';
import { clockWidth, clockSvg, SEGMENTS } from '../src/render/clock.js';
import { fitText, textWidth, truncate } from '../src/render/theme.js';
import { escapeHtml, escapeMd } from '../src/render/escape.js';

test('CODEOWNERS: last matching rule wins, anchored and unanchored patterns', () => {
  const rules = parseCodeowners('* @all\n/src/invites/ @growth\n*.md @docs\n');
  assert.deepEqual(ownerOf(rules, 'src/invites/a.ts')?.owners, ['@growth']);
  assert.deepEqual(ownerOf(rules, 'docs/x.md')?.owners, ['@docs']);
  assert.deepEqual(ownerOf(rules, 'src/other.ts')?.owners, ['@all']);
  assert.ok(patternToRegExp('docs/**/api').test('docs/a/b/api'));
  assert.ok(!patternToRegExp('/src/').test('lib/src/x'));
});

test('JUnit, TAP and marker files', () => {
  const j = summarizeTests('<testsuites><testsuite tests="3" failures="1" errors="0"><testcase name="a"><failure/></testcase></testsuite></testsuites>');
  assert.equal(j.passed, false);
  assert.deepEqual(j.failed, ['a']);
  assert.equal(summarizeTests('TAP version 13\nok 1 - x\n1..1\n# pass 1\n# fail 0').passed, true);
  assert.equal(summarizeTests('status: passed').passed, true);
  assert.equal(summarizeTests('FAILED').passed, false);
  assert.equal(summarizeTests('hello').format, 'unknown');
});

test('countdown before and after launch', () => {
  const at = /** @type {Date} */ (parseWhen('2026-12-10T17:00Z'));
  assert.equal(countdown(at, new Date('2026-12-05T22:30:00Z')).clock, 'T-04:18:30');
  const after = countdown(at, new Date('2026-12-11T18:05:00Z'));
  assert.equal(after.sign, '+');
  assert.equal(after.clock, 'T+01:01:05');
});

test('dates: date-only is 00:00 UTC, offsets are honoured, junk is null', () => {
  assert.equal(parseWhen('2026-12-10')?.toISOString(), '2026-12-10T00:00:00.000Z');
  assert.equal(parseWhen('2026-12-10T09:00+0100')?.toISOString(), '2026-12-10T08:00:00.000Z');
  assert.equal(parseWhen('next friday'), null);
  assert.equal(formatDate(new Date('2026-12-10T17:00Z')), 'Thu 10 Dec 2026, 17:00 UTC');
});

test('seven-segment clock lights the right segments', () => {
  assert.equal(SEGMENTS[1], 'bc');
  const svg = clockSvg('8', { x: 0, y: 0, h: 50, lit: '#f00', unlit: '#111' });
  assert.ok(!svg.includes('#111'), 'an 8 has no unlit segments');
  assert.ok(clockWidth('T-04:18:30', 72) > clockWidth('04', 72));
});

test('text fitting wraps, shrinks and truncates with an ellipsis', () => {
  const t = fitText('No-go: rollback plan and owner sign-off hold the launch', { maxWidth: 440, size: 54, minSize: 40, maxLines: 3, weight: 800 });
  assert.ok(t.lines.length <= 3);
  for (const l of t.lines) assert.ok(textWidth(l, t.size, 800) <= 440);
  const long = fitText('word '.repeat(80), { maxWidth: 200, size: 40, minSize: 30, maxLines: 2, weight: 800 });
  assert.ok(long.lines[1].endsWith('…'));
  assert.ok(truncate('a very long station name indeed', 100, 20).endsWith('…'));
});

test('escaping for HTML and Markdown', () => {
  assert.equal(escapeHtml('<a href="x">\'&'), '&lt;a href=&quot;x&quot;&gt;&#39;&amp;');
  assert.equal(escapeMd('a|b<c>*'), 'a\\|b&lt;c&gt;\\*');
});
