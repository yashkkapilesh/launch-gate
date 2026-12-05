// Generic: a pattern must (or must not) appear, e.g. no "console.log" or "TODO" in the feature folder.

import { escapeRe } from '../workspace.js';
import { list, plural } from './util.js';

/**
 * Build a RegExp from config: literal text by default, `regex: true` for a pattern (length-capped).
 * @param {Record<string, any>} check
 */
export function patternOf(check) {
  const p = String(check.pattern ?? '');
  if (!p) return null;
  if (check.regex) {
    if (p.length > 200) throw new Error('pattern longer than 200 characters');
    return new RegExp(p, check.ignore_case ? 'i' : '');
  }
  return new RegExp(escapeRe(p), check.ignore_case ? 'i' : '');
}

/** @type {import('./util.js').CheckType} */
export default {
  type: 'grep',
  title: 'Pattern',
  description: 'A literal (or `regex: true`) pattern must appear (`expect: present`, default) or must not appear (`expect: absent`).',
  fields: { pattern: 'text or regex (required)', paths: 'where to look', expect: 'present (default) or absent', regex: 'true to treat pattern as a regex', ignore_case: 'true for case-insensitive' },
  run(check, { ws }) {
    let re;
    try {
      re = patternOf(check);
    } catch (e) {
      return { outcome: 'fail', summary: `Invalid pattern: ${/** @type {Error} */ (e).message}` };
    }
    if (!re) return { outcome: 'fail', summary: 'No pattern configured', fix: 'Add `pattern:` to this check.' };
    const hits = ws.grep(re, list(check.paths), 20);
    const where = list(check.paths).join(', ') || 'the repo';
    if (String(check.expect ?? 'present') === 'absent') {
      if (hits.length) return { outcome: 'fail', summary: `"${check.pattern}" found ${hits.length >= 20 ? '20+ times' : plural(hits.length, 'time')} in ${where}`, evidence: hits.slice(0, 5), fix: `Remove "${check.pattern}" before launch.` };
      return { outcome: 'pass', summary: `No "${check.pattern}" in ${where}` };
    }
    if (!hits.length) return { outcome: 'fail', summary: `"${check.pattern}" not found in ${where}` };
    return { outcome: 'pass', summary: `"${check.pattern}" found in ${where}`, evidence: hits.slice(0, 3) };
  },
};
