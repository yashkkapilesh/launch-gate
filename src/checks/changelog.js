// CHANGELOG.md has a released entry for the launch version with at least one item.

import { escapeRe } from '../workspace.js';
import { headings } from './util.js';

/** @type {import('./util.js').CheckType} */
export default {
  type: 'changelog',
  title: 'Changelog entry',
  description: 'The changelog has a heading for the launch version (not only "Unreleased") with at least one bullet.',
  fields: {
    file: 'changelog file (default CHANGELOG.md)',
    version: 'version to look for (default: the launch version)',
    mentions: 'optional term the entry must contain, e.g. the feature name',
  },
  run(check, { ws, launch }) {
    const file = String(check.file ?? 'CHANGELOG.md');
    const version = String(check.version ?? launch.version ?? '').replace(/^v/, '');
    const text = ws.read(file);
    if (text == null) return { outcome: 'fail', summary: `${file} not found`, evidence: [{ file }], fix: 'Add a CHANGELOG.md (Keep a Changelog format works).' };
    if (!version) return { outcome: 'fail', summary: 'No launch version to look for', evidence: [{ file }], fix: 'Set `version:` in launch.yml, or run the gate on a release tag.' };
    const lines = text.split(/\r?\n/);
    const hs = headings(text);
    const re = new RegExp(`(^|[^\\d.])v?${escapeRe(version)}($|[^\\d.])`);
    const h = hs.find((x) => re.test(x.text));
    if (!h) {
      const unrel = hs.find((x) => /unreleased/i.test(x.text));
      if (unrel) return { outcome: 'warn', summary: `No ${version} heading; changes still sit under "Unreleased"`, evidence: [{ file, line: unrel.line, text: lines[unrel.line - 1].trim() }], fix: `Move the Unreleased items under "## [${version}]" with the release date.` };
      return { outcome: 'fail', summary: `No entry for ${version} in ${file}`, evidence: [{ file }], fix: `Add "## [${version}]" with what changed for users.` };
    }
    const next = hs.find((x) => x.line > h.line && x.level <= h.level);
    const body = lines.slice(h.line, next ? next.line - 1 : lines.length);
    const items = body.filter((l) => /^\s*[-*+]\s+\S/.test(l));
    const ev = [{ file, line: h.line, text: lines[h.line - 1].trim() }];
    if (!items.length) return { outcome: 'fail', summary: `${version} entry is empty`, evidence: ev, fix: 'List at least one user-facing change under the heading.' };
    if (check.mentions && !body.join('\n').toLowerCase().includes(String(check.mentions).toLowerCase())) {
      return { outcome: 'warn', summary: `${version} entry never mentions "${check.mentions}"`, evidence: ev, fix: `Name ${check.mentions} in the entry so users can find it.` };
    }
    return { outcome: 'pass', summary: `${version} entry with ${items.length} item${items.length === 1 ? '' : 's'}`, evidence: ev };
  },
};
