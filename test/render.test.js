import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { loadConfig } from '../src/config.js';
import { runGate } from '../src/gate.js';
import { badgeEndpoint, badgeUrl } from '../src/render/badge.js';
import { cardRows, renderCard } from '../src/render/card.js';
import { nowrapCompounds, renderHtml } from '../src/render/html.js';
import { renderMarkdown } from '../src/render/markdown.js';
import { renderSarif } from '../src/render/sarif.js';
import { renderTerminal } from '../src/render/terminal.js';
import { normalizeConfig } from '../src/config.js';
import { repo } from './helpers.js';

const EX = fileURLToPath(new URL('../examples/team-invites/', import.meta.url));
const report = () => runGate(loadConfig(`${EX}launch.yml`), { root: EX, now: new Date('2026-12-05T22:30:00Z') });

/** A report whose names try to inject markup. */
function evil() {
  const root = repo({ 'a.md': 'x' });
  const launch = normalizeConfig({ launch: '<script>alert(1)</script>', checks: [{ type: 'file-exists', name: '<img src=x onerror=alert(1)>', path: 'missing"<b>.md' }] });
  return runGate(launch, { root, now: new Date('2026-12-05T00:00:00Z') });
}

test('HTML has a strict CSP, no scripts and escapes every user string', () => {
  const html = renderHtml(evil());
  assert.match(html, /default-src 'none'; style-src 'unsafe-inline'; img-src data:; font-src data:/);
  assert.ok(!/<script/i.test(html));
  assert.ok(!html.includes('<img src=x'));
  assert.ok(html.includes('&lt;img src=x'));
});

test('HTML shows the clock, every station and the footer lockup', () => {
  const html = renderHtml(report());
  assert.ok(html.includes('aria-label="Countdown T-4d 18h 30m"'));
  assert.equal((html.match(/<li class="st /g) || []).length, 10);
  assert.ok(html.includes('Part of the PM tools family'));
  assert.ok(html.includes('What holds the launch'));
});

test('hyphenated words do not break at the hyphen in titles', () => {
  assert.equal(nowrapCompounds('owner sign-off'), 'owner <span class="nb">sign-off</span>');
});

test('SVG card is 1200x630, full bleed, escaped and font-embedded', () => {
  const svg = renderCard(evil());
  assert.match(svg, /^<svg xmlns="http:\/\/www.w3.org\/2000\/svg" width="1200" height="630" viewBox="0 0 1200 630"/);
  assert.ok(svg.includes('<rect width="1200" height="630"'));
  assert.ok(!svg.includes('<script>'));
  assert.ok(svg.includes('font/woff2'));
});

test('card shows the most urgent stations first when there are too many', () => {
  const stations = Array.from({ length: 14 }, (_, i) => /** @type {any} */ ({ name: `s${i}`, call: i === 12 ? 'no-go' : 'go' }));
  const { rows, more } = cardRows(stations);
  assert.equal(rows.length, 9);
  assert.equal(more, 5);
  assert.equal(rows[0].name, 's12');
});

test('terminal output fits 80 columns and respects colour off', () => {
  const t = renderTerminal(report(), { color: false });
  assert.ok(!t.includes('\x1b['));
  for (const line of t.split('\n')) assert.ok([...line].length <= 80, line);
  assert.match(t, /Launch readiness 7\/10/);
  assert.ok(renderTerminal(report(), { color: true }).includes('\x1b['));
});

test('markdown job summary has the table, fixes and no raw HTML from input', () => {
  const md = renderMarkdown(report());
  assert.match(md, /\| \*\*NO-GO\*\* \| Rollback plan/);
  assert.match(md, /### Before launch/);
  assert.ok(!renderMarkdown(evil()).includes('<script>'));
});

test('badge colour and shields escaping', () => {
  const r = report();
  assert.deepEqual(badgeEndpoint(r), { schemaVersion: 1, label: 'launch readiness', message: '7/10 no-go', color: 'red' });
  assert.equal(badgeUrl(r), 'https://img.shields.io/badge/launch%20readiness-7%2F10%20no--go-red');
});

test('SARIF has one result per non-go station with levels', () => {
  const s = renderSarif(report());
  const res = s.runs[0].results;
  assert.equal(res.length, 3);
  assert.deepEqual(res.map((x) => x.level).sort(), ['error', 'error', 'warning']);
});
