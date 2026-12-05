// The feature ships dark: its flag is defined (in a flag file or code) and, optionally, defaults to off.

import { escapeRe } from '../workspace.js';
import { list } from './util.js';

/** @type {import('./util.js').CheckType} */
export default {
  type: 'feature-flag',
  title: 'Feature flag',
  description: 'The flag key is defined in a flag file or in code, and optionally defaults to off.',
  fields: {
    flag: 'flag key, e.g. team_invites (required)',
    paths: 'where to look (default: whole repo)',
    defined_in: 'file that must define the flag, e.g. config/flags.json',
    default_off: 'true to require the definition to default to off/false/0',
  },
  run(check, { ws }) {
    const flag = String(check.flag ?? '').trim();
    if (!flag) return { outcome: 'fail', summary: 'No flag key configured', fix: 'Add `flag: <key>` to this check.' };
    const re = new RegExp(`(^|[^\\w-])${escapeRe(flag)}($|[^\\w-])`);
    const file = check.defined_in ? String(check.defined_in) : '';
    if (file) {
      const text = ws.read(file);
      if (text == null) return { outcome: 'fail', summary: `${file} not found`, evidence: [{ file }], fix: `Create ${file} and define "${flag}" there, defaulting to off.` };
      const lines = text.split(/\r?\n/);
      const idx = lines.findIndex((l) => re.test(l));
      if (idx < 0) return { outcome: 'fail', summary: `"${flag}" is not defined in ${file}`, evidence: [{ file }], fix: `Define "${flag}" in ${file}, defaulting to off, so the launch can be rolled back without a deploy.` };
      const ev = [{ file, line: idx + 1, text: lines[idx].trim() }];
      if (check.default_off) {
        const window = lines.slice(idx, idx + 6).join(' ');
        const off = /\b(false|off|disabled|0)\b/i.test(window) && !/\b(default|enabled|value)["']?\s*[:=]\s*["']?(true|on|1)\b/i.test(window);
        if (!off) return { outcome: 'warn', summary: `"${flag}" is defined but does not default to off`, evidence: ev, fix: `Default "${flag}" to off and turn it on at launch, so a rollback is a flag flip.` };
      }
      return { outcome: 'pass', summary: `"${flag}" defined in ${file}${check.default_off ? ', default off' : ''}`, evidence: ev };
    }
    const hits = ws.grep(re, list(check.paths), 10);
    if (!hits.length) return { outcome: 'fail', summary: `"${flag}" not found in ${list(check.paths).join(', ') || 'the repo'}`, fix: `Wrap the feature in the "${flag}" flag before launch.` };
    return { outcome: 'pass', summary: `"${flag}" found in ${hits.length === 10 ? '10+' : hits.length} place${hits.length === 1 ? '' : 's'}`, evidence: hits.slice(0, 3) };
  },
};
