// The user-facing docs page exists, has substance, mentions the feature and (optionally) changed in this release.

import { changedFiles } from '../git.js';
import { PLACEHOLDER, and, list, wordCount } from './util.js';

/** @type {import('./util.js').CheckType} */
export default {
  type: 'docs',
  title: 'Docs page',
  description: 'A docs page exists with at least min_words words, mentions the given terms, and optionally changed since a git ref.',
  fields: {
    path: 'docs page, e.g. docs/team-invites.md (required)',
    min_words: 'minimum words (default 80)',
    mentions: 'terms the page must contain',
    changed_since: 'git ref the page must have changed since, e.g. origin/main (needs git)',
  },
  run(check, { ws, root }) {
    const file = String(check.path ?? '');
    if (!file) return { outcome: 'fail', summary: 'No docs path configured', fix: 'Add `path:` to this check.' };
    const text = ws.read(file);
    if (text == null) return { outcome: 'fail', summary: `${file} does not exist`, evidence: [{ file }], fix: `Write the docs page at ${file} before launch.` };
    const words = wordCount(text);
    const min = Number(check.min_words ?? 80);
    if (words < min) return { outcome: 'fail', summary: `${file} has ${words} words, needs ${min}`, evidence: [{ file }], fix: 'Finish the page: what it does, who can use it, how to turn it on, limits.' };
    const lower = text.toLowerCase();
    const missing = list(check.mentions).filter((t) => !lower.includes(t.toLowerCase()));
    if (missing.length) return { outcome: 'fail', summary: `${file} never mentions ${and(missing.map((m) => `"${m}"`))}`, evidence: [{ file }], fix: `Cover ${and(missing)} on the page.` };
    const lines = text.split(/\r?\n/);
    const ph = lines.findIndex((l) => PLACEHOLDER.test(l));
    if (check.changed_since) {
      const changed = changedFiles(root, String(check.changed_since));
      if (!changed) return { outcome: 'warn', summary: `${file} exists; could not ask git whether it changed since ${check.changed_since}`, evidence: [{ file }], fix: 'Run the gate in a git checkout with history (actions/checkout with fetch-depth: 0).' };
      if (!changed.includes(file)) return { outcome: 'fail', summary: `${file} has not changed since ${check.changed_since}`, evidence: [{ file }], fix: 'Update the docs page for this release.' };
    }
    if (ph >= 0) return { outcome: 'warn', summary: `${file} still has a placeholder`, evidence: [{ file, line: ph + 1, text: lines[ph].trim() }], fix: 'Replace the placeholder before launch.' };
    return { outcome: 'pass', summary: `${file}, ${words} words`, evidence: [{ file }] };
  },
};
