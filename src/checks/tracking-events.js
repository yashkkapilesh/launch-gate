// Analytics events from the tracking plan exist in code, or a track-audit report says they do.

import { escapeRe } from '../workspace.js';
import { and, list, plural } from './util.js';

/**
 * Event names and statuses from a track-audit style JSON report.
 * Accepts { events: [{ name|event, status|found|implemented }] } or a bare array.
 * @param {unknown} data
 * @returns {Map<string, boolean>}
 */
export function auditStatuses(data) {
  /** @type {Map<string, boolean>} */
  const out = new Map();
  const d = /** @type {any} */ (data);
  const arr = Array.isArray(d) ? d : Array.isArray(d?.events) ? d.events : Array.isArray(d?.results) ? d.results : [];
  for (const e of arr) {
    if (!e || typeof e !== 'object') continue;
    const name = String(e.name ?? e.event ?? '');
    if (!name) continue;
    const st = String(e.status ?? '').toLowerCase();
    const ok = e.found === true || e.implemented === true || ['implemented', 'found', 'ok', 'pass', 'passed', 'present', 'match'].includes(st);
    out.set(name, ok);
  }
  return out;
}

/** @type {import('./util.js').CheckType} */
export default {
  type: 'tracking-events',
  title: 'Tracking events',
  description: 'Every launch event appears in code as a string literal, or is marked implemented in a track-audit JSON report.',
  fields: {
    events: 'event names, e.g. [invite_sent, invite_accepted]',
    plan: 'or a tracking plan JSON/YAML-free list file ({"events": [...]} or ["a","b"])',
    paths: 'where to look in code (default: src)',
    report: 'optional track-audit JSON report to trust instead of grepping',
  },
  run(check, { ws }) {
    let events = list(check.events);
    if (!events.length && check.plan) {
      const text = ws.read(String(check.plan));
      if (text == null) return { outcome: 'fail', summary: `Tracking plan ${check.plan} not found`, evidence: [{ file: String(check.plan) }], fix: 'Commit the tracking plan or list the events in launch.yml.' };
      try {
        const data = JSON.parse(text);
        const arr = Array.isArray(data) ? data : data.events ?? [];
        events = arr.map((/** @type {any} */ e) => String(typeof e === 'string' ? e : e.name ?? e.event ?? '')).filter(Boolean);
      } catch {
        return { outcome: 'fail', summary: `Tracking plan ${check.plan} is not valid JSON`, evidence: [{ file: String(check.plan) }] };
      }
    }
    if (!events.length) return { outcome: 'fail', summary: 'No events configured', fix: 'List the launch events under `events:` or point `plan:` at the tracking plan.' };
    if (check.report) {
      const file = String(check.report);
      const text = ws.read(file);
      if (text == null) return { outcome: 'fail', summary: `track-audit report ${file} not found`, evidence: [{ file }], fix: 'Run track-audit and commit or upload its JSON report before the gate.' };
      let st;
      try {
        st = auditStatuses(JSON.parse(text));
      } catch {
        return { outcome: 'fail', summary: `${file} is not valid JSON`, evidence: [{ file }] };
      }
      const missing = events.filter((e) => !st.get(e));
      if (missing.length) return { outcome: 'fail', summary: `${plural(missing.length, 'event')} not implemented per track-audit: ${and(missing)}`, evidence: [{ file }], fix: `Implement ${and(missing)} or drop them from the plan.` };
      return { outcome: 'pass', summary: `All ${events.length} events implemented per track-audit`, evidence: [{ file }] };
    }
    const paths = list(check.paths).length ? list(check.paths) : ['src'];
    /** @type {import('./util.js').Evidence[]} */
    const evidence = [];
    const missing = [];
    for (const e of events) {
      const hit = ws.grep(new RegExp(`["'\`]${escapeRe(e)}["'\`]`), paths, 1)[0];
      if (hit) evidence.push(hit);
      else missing.push(e);
    }
    if (missing.length) {
      return {
        outcome: 'fail',
        summary: `${missing.length} of ${events.length} events missing: ${and(missing)}`,
        evidence,
        fix: `Add tracking calls for ${and(missing.map((m) => `"${m}"`))} in ${and(paths)}, or the launch cannot be measured.`,
      };
    }
    return { outcome: 'pass', summary: events.length === 1 ? `"${events[0]}" found in code` : `All ${events.length} events found in code`, evidence: evidence.slice(0, 4) };
  },
};
