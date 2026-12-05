// Run every station and call the launch: GO, HOLD (warning or failed advisory check) or NO-GO.

import { REGISTRY } from './checks/index.js';
import { countdown } from './time.js';
import { relative, sep } from 'node:path';
import { Workspace } from './workspace.js';

/**
 * @typedef {'go' | 'hold' | 'no-go'} Call
 * @typedef {{ id: string, type: string, name: string, required: boolean, call: Call, outcome: 'pass' | 'fail' | 'warn', summary: string, evidence: import('./checks/util.js').Evidence[], fix: string }} Station
 * @typedef {{
 *   tool: string, toolVersion: string,
 *   launch: { name: string, version: string, versionSource: string, at: string | null, owner: string, config: string },
 *   now: string, countdown: import('./time.js').Countdown | null,
 *   stations: Station[],
 *   counts: { go: number, hold: number, nogo: number, total: number },
 *   readiness: { go: number, total: number, percent: number },
 *   verdict: 'go' | 'no-go', strict: boolean,
 *   llm?: { provider: string, note: string }
 * }} Report
 */

/**
 * Turn a check outcome into a console call.
 * @param {'pass' | 'fail' | 'warn'} outcome
 * @param {boolean} required
 * @returns {Call}
 */
export function callFor(outcome, required) {
  if (outcome === 'pass') return 'go';
  if (outcome === 'fail' && required) return 'no-go';
  return 'hold';
}

const ORDER = { 'no-go': 0, hold: 1, go: 2 };

/**
 * Stations in reading order for "what needs attention": no-go, hold, go (stable).
 * @param {Station[]} stations
 */
export const byUrgency = (stations) => [...stations].sort((a, b) => ORDER[a.call] - ORDER[b.call]);

/**
 * @param {import('./config.js').Launch} launch
 * @param {{ root: string, now?: Date, strict?: boolean, version?: string }} o
 * @returns {Report}
 */
export function runGate(launch, o) {
  const ws = new Workspace(o.root);
  const now = o.now ?? new Date();
  /** @type {Station[]} */
  const stations = launch.checks.map((spec) => {
    const def = /** @type {import('./checks/util.js').CheckType} */ (REGISTRY.get(spec.type));
    /** @type {import('./checks/util.js').Outcome} */
    let out;
    try {
      out = def.run(spec.options, { ws, launch, root: ws.root });
    } catch (e) {
      out = { outcome: 'fail', summary: `Check crashed: ${/** @type {Error} */ (e).message}`.slice(0, 200) };
    }
    const outcome = out.outcome === 'pass' || out.outcome === 'warn' ? out.outcome : 'fail';
    return {
      id: spec.id,
      type: spec.type,
      name: spec.name,
      required: spec.required,
      call: callFor(outcome, spec.required),
      outcome,
      summary: String(out.summary ?? ''),
      evidence: (out.evidence ?? []).slice(0, 8),
      fix: String(out.fix ?? ''),
    };
  });
  const counts = { go: 0, hold: 0, nogo: 0, total: stations.length };
  for (const s of stations) {
    if (s.call === 'go') counts.go++;
    else if (s.call === 'hold') counts.hold++;
    else counts.nogo++;
  }
  const strict = !!o.strict;
  const verdict = counts.nogo || (strict && counts.hold) ? 'no-go' : 'go';
  return {
    tool: 'launch-gate',
    toolVersion: o.version ?? '0.0.0',
    launch: { name: launch.name, version: launch.version, versionSource: launch.versionSource, at: launch.at ? launch.at.toISOString() : null, owner: launch.owner, config: launch.file ? relative(ws.root, launch.file).split(sep).join('/') || launch.file : '' },
    now: now.toISOString(),
    countdown: launch.at ? countdown(launch.at, now) : null,
    stations,
    counts,
    readiness: { go: counts.go, total: counts.total, percent: counts.total ? Math.round((counts.go / counts.total) * 100) : 0 },
    verdict,
    strict,
  };
}

/**
 * Process exit code for CI: 0 go, 1 no-go or below --fail-under.
 * @param {Report} r
 * @param {{ failUnder?: number | null }} [o]
 */
export function exitCode(r, o = {}) {
  if (r.verdict === 'no-go') return 1;
  if (o.failUnder != null && r.readiness.go < o.failUnder) return 1;
  return 0;
}

/** First letter lower-cased unless the word looks like an acronym. @param {string} s */
export const lowerFirst = (s) => (/^[A-Z][a-z]/.test(s) ? s[0].toLowerCase() + s.slice(1) : s);

/**
 * The finding used as the title of every surface.
 * @param {Report} r
 * @returns {{ call: string, title: string, rest: string }}
 */
export function headline(r) {
  const { nogo, hold, total } = r.counts;
  const and = (/** @type {string[]} */ xs) => (xs.length > 1 ? `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}` : xs[0]);
  if (r.verdict === 'no-go') {
    const blockers = r.stations.filter((s) => s.call === 'no-go' || (r.strict && s.call === 'hold'));
    const rest = blockers.length <= 2 ? `${and(blockers.map((s) => lowerFirst(s.name)))} ${blockers.length === 1 ? 'holds' : 'hold'} the launch` : `${blockers.length} of ${total} stations hold the launch`;
    return { call: 'No-go', title: `No-go: ${rest}`, rest };
  }
  if (hold) {
    const rest = `${hold} ${hold === 1 ? 'station is' : 'stations are'} on hold`;
    return { call: 'Go', title: `Go for launch, ${rest}`, rest };
  }
  const rest = `all ${total} stations are go`;
  return { call: 'Go', title: `Go for launch: ${rest}`, rest };
}
