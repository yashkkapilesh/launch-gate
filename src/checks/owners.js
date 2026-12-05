// Every launch path has an owner in CODEOWNERS and, with an approvals file, every owner signed off.

import { ownerOf, parseCodeowners } from '../codeowners.js';
import { parseYaml } from '../yaml.js';
import { and, list, plural } from './util.js';

const CODEOWNERS = ['.github/CODEOWNERS', 'CODEOWNERS', 'docs/CODEOWNERS'];

/**
 * Approvals file: YAML or JSON list of { owner, approved, date? } or a map owner -> true.
 * @param {string} text
 * @param {string} file
 * @returns {Map<string, boolean>}
 */
export function parseApprovals(text, file) {
  const d = /** @type {any} */ (/\.json$/i.test(file) ? JSON.parse(text) : parseYaml(text));
  /** @type {Map<string, boolean>} */
  const out = new Map();
  const arr = Array.isArray(d) ? d : Array.isArray(d?.approvals) ? d.approvals : null;
  if (arr) {
    for (const a of arr) if (a && typeof a === 'object' && a.owner) out.set(String(a.owner), a.approved === true || String(a.status ?? '').toLowerCase() === 'approved');
  } else if (d && typeof d === 'object') {
    for (const [k, v] of Object.entries(d)) out.set(k, v === true || v === 'approved');
  }
  return out;
}

/** @type {import('./util.js').CheckType} */
export default {
  type: 'owners',
  title: 'Owner sign-off',
  description: 'Each launch path has a CODEOWNERS owner; with `approvals`, every owner of those paths has approved.',
  fields: {
    paths: 'launch paths that must be owned (required)',
    codeowners: 'CODEOWNERS file (default: .github/CODEOWNERS, CODEOWNERS or docs/CODEOWNERS)',
    approvals: 'optional sign-off file (YAML/JSON: - owner: "@team", approved: true)',
    require: 'extra owners who must approve, e.g. ["@acme/legal"]',
  },
  run(check, { ws }) {
    const file = check.codeowners ? String(check.codeowners) : CODEOWNERS.find((f) => ws.exists(f)) ?? '';
    const text = file ? ws.read(file) : null;
    if (text == null) return { outcome: 'fail', summary: 'No CODEOWNERS file', fix: 'Add .github/CODEOWNERS naming an owner for every launch path.' };
    const rules = parseCodeowners(text);
    const paths = list(check.paths);
    if (!paths.length) return { outcome: 'fail', summary: 'No launch paths configured', evidence: [{ file }], fix: 'List the launch paths under `paths:`.' };
    /** @type {import('./util.js').Evidence[]} */
    const evidence = [];
    const unowned = [];
    const owners = new Set(list(check.require));
    for (const p of paths) {
      const r = ownerOf(rules, p);
      if (!r || !r.owners.length) unowned.push(p);
      else {
        r.owners.forEach((o) => owners.add(o));
        if (!evidence.some((e) => e.line === r.line)) evidence.push({ file, line: r.line, text: `${r.pattern} ${r.owners.join(' ')}` });
      }
    }
    if (unowned.length) return { outcome: 'fail', summary: `No owner for ${and(unowned)}`, evidence, fix: `Add CODEOWNERS rules for ${and(unowned)}.` };
    if (!check.approvals) return { outcome: 'pass', summary: `${plural(paths.length, 'path')} owned by ${and([...owners])}`, evidence };
    const afile = String(check.approvals);
    const atext = ws.read(afile);
    if (atext == null) return { outcome: 'fail', summary: `Sign-off file ${afile} not found`, evidence, fix: `Collect sign-off from ${and([...owners])} in ${afile}.` };
    let approvals;
    try {
      approvals = parseApprovals(atext, afile);
    } catch (e) {
      return { outcome: 'fail', summary: `${afile} could not be read: ${/** @type {Error} */ (e).message}`, evidence: [{ file: afile }] };
    }
    const pending = [...owners].filter((o) => !approvals.get(o));
    const alines = atext.split(/\r?\n/);
    for (const o of [...pending].reverse()) {
      const i = alines.findIndex((l) => l.includes(o));
      evidence.unshift({ file: afile, line: i >= 0 ? i + 1 : undefined, text: i >= 0 ? alines[i].trim() : `${o} has not signed off` });
    }
    const focus = evidence.filter((e) => e.file === afile || pending.some((o) => (e.text ?? '').includes(o)));
    if (pending.length) return { outcome: 'fail', summary: `Waiting on ${and(pending)}`, evidence: focus, fix: `Get sign-off from ${and(pending)} and record it in ${afile}.` };
    return { outcome: 'pass', summary: `${owners.size} of ${owners.size} owners signed off`, evidence: evidence.concat([{ file: afile }]) };
  },
};
