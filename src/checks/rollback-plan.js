// A rollback plan exists with the sections an on-call engineer needs at 2am, and no placeholders.

import { PLACEHOLDER, and, headings, list } from './util.js';

export const DEFAULT_SECTIONS = ['trigger', 'steps', 'owner'];

/** @type {import('./util.js').CheckType} */
export default {
  type: 'rollback-plan',
  title: 'Rollback plan',
  description: 'A rollback document exists with a heading for each required section (default: trigger, steps, owner) and no TBD/TODO.',
  fields: {
    path: 'rollback document (required)',
    sections: 'words that must each appear in a heading (default [trigger, steps, owner])',
  },
  run(check, { ws }) {
    const file = String(check.path ?? '');
    const text = file ? ws.read(file) : null;
    if (text == null) return { outcome: 'fail', summary: file ? `${file} not found` : 'No rollback plan path configured', evidence: file ? [{ file }] : [], fix: 'Write a rollback plan: what triggers it, the exact steps, and who decides.' };
    const want = list(check.sections).length ? list(check.sections) : DEFAULT_SECTIONS;
    const hs = headings(text);
    const missing = want.filter((w) => !hs.some((h) => h.text.toLowerCase().includes(w.toLowerCase())));
    if (missing.length) return { outcome: 'fail', summary: `Missing ${missing.length === 1 ? 'section' : 'sections'}: ${and(missing)}`, evidence: [{ file }], fix: `Add ${and(missing.map((m) => `"${m}"`))} ${missing.length === 1 ? 'section' : 'sections'} to ${file}.` };
    const lines = text.split(/\r?\n/);
    const ph = lines.findIndex((l) => PLACEHOLDER.test(l));
    if (ph >= 0) return { outcome: 'warn', summary: `Placeholder on line ${ph + 1}`, evidence: [{ file, line: ph + 1, text: lines[ph].trim() }], fix: 'Replace the placeholder: a rollback plan is read under pressure.' };
    return { outcome: 'pass', summary: `${want.length} sections present`, evidence: [{ file }] };
  },
};
