import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseYaml, stripComment } from '../src/yaml.js';

test('parses mappings, sequences of mappings and flow lists', () => {
  const d = /** @type {any} */ (parseYaml('launch: X\nchecks:\n  - type: docs\n    mentions: [a, "b c"]\n  - type: tests\n'));
  assert.equal(d.launch, 'X');
  assert.deepEqual(d.checks[0], { type: 'docs', mentions: ['a', 'b c'] });
  assert.equal(d.checks[1].type, 'tests');
});

test('scalars: numbers, booleans, null, quoted, versions stay strings', () => {
  const d = /** @type {any} */ (parseYaml("a: 3\nb: true\nc: ~\nd: 'it''s'\ne: 2.4.0\nf: \"x\\ty\"\ng: 007"));
  assert.deepEqual(d, { a: 3, b: true, c: null, d: "it's", e: '2.4.0', f: 'x\ty', g: '007' });
});

test('comments are stripped outside quotes only', () => {
  assert.equal(stripComment('a: b # c'), 'a: b');
  assert.equal(stripComment('a: "b # c"'), 'a: "b # c"');
  assert.equal(stripComment('url: http://x/#frag'), 'url: http://x/#frag');
});

test('block scalars', () => {
  const d = /** @type {any} */ (parseYaml('note: |\n  one\n  two\nnext: 1\n'));
  assert.equal(d.note, 'one\ntwo\n');
  assert.equal(d.next, 1);
});

test('rejects anchors, tabs, duplicate keys and prototype keys', () => {
  assert.throws(() => parseYaml('a: &x 1'), /anchors/);
  assert.throws(() => parseYaml('a:\n\tb: 1'), /tabs/);
  assert.throws(() => parseYaml('a: 1\na: 2'), /duplicate/);
  assert.throws(() => parseYaml('__proto__: 1'), /not allowed/);
});

test('reports the line of bad indentation', () => {
  assert.throws(() => parseYaml('a: 1\n    b: 2'), /line 2/);
});
