// Support has canned replies (macros) for the feature before customers start asking.

import { and, headings, list } from './util.js';

/**
 * Count macros in a file: Markdown headings, top-level JSON array items or "- title:" YAML entries.
 * @param {string} text
 * @param {string} file
 */
export function countMacros(text, file) {
  if (/\.json$/i.test(file)) {
    try {
      const d = JSON.parse(text);
      const arr = Array.isArray(d) ? d : Array.isArray(d.macros) ? d.macros : [];
      return arr.length;
    } catch {
      return 0;
    }
  }
  if (/\.ya?ml$/i.test(file)) return (text.match(/^\s*-\s+(title|name):/gm) || []).length;
  const hs = headings(text);
  const deepest = Math.max(0, ...hs.map((h) => h.level));
  return hs.filter((h) => h.level === deepest && h.level > 1).length || hs.filter((h) => h.level > 1).length;
}

/** @type {import('./util.js').CheckType} */
export default {
  type: 'support-macros',
  title: 'Support macros',
  description: 'A support macros file exists with at least `min` macros and mentions the given terms.',
  fields: {
    path: 'macros file: Markdown (one heading per macro), JSON array or YAML list (required)',
    min: 'minimum number of macros (default 3)',
    mentions: 'terms the macros must cover, e.g. [expired, resend]',
  },
  run(check, { ws }) {
    const file = String(check.path ?? '');
    const text = file ? ws.read(file) : null;
    if (text == null) return { outcome: 'fail', summary: file ? `${file} not found` : 'No macros path configured', evidence: file ? [{ file }] : [], fix: 'Write support macros for the top questions before customers ask them.' };
    const n = countMacros(text, file);
    const min = Number(check.min ?? 3);
    if (n < min) return { outcome: 'fail', summary: `${n} macro${n === 1 ? '' : 's'} in ${file}, needs ${min}`, evidence: [{ file }], fix: 'Add macros for the most likely tickets: how to enable, known limits, how to undo.' };
    const lower = text.toLowerCase();
    const missing = list(check.mentions).filter((t) => !lower.includes(t.toLowerCase()));
    if (missing.length) return { outcome: 'warn', summary: `${n} macros, none about ${and(missing.map((m) => `"${m}"`))}`, evidence: [{ file }], fix: `Add a macro covering ${and(missing)}.` };
    return { outcome: 'pass', summary: `${n} macros in ${file}`, evidence: [{ file }] };
  },
};
