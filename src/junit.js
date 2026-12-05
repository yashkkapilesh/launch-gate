// Read test results without an XML library: JUnit XML (<testsuite(s) tests= failures= errors= skipped=>),
// TAP ("# pass N / # fail N") or a plain marker file ("passed", "status: passed", "ok").

/**
 * @typedef {{ format: 'junit' | 'tap' | 'marker' | 'unknown', tests: number, failures: number, skipped: number, passed: boolean | null, failed: string[] }} TestSummary
 */

/** @param {string} tag @param {string} name */
const attr = (tag, name) => {
  const m = new RegExp(`\\b${name}\\s*=\\s*["']([^"']*)["']`).exec(tag);
  return m ? m[1] : '';
};

/**
 * @param {string} text
 * @returns {TestSummary}
 */
export function summarizeTests(text) {
  const t = String(text);
  if (/<testsuites?\b/.test(t)) {
    const suites = [...t.matchAll(/<testsuite\b[^>]*>/g)].map((m) => m[0]);
    let tests = 0;
    let failures = 0;
    let skipped = 0;
    for (const s of suites) {
      tests += Number(attr(s, 'tests')) || 0;
      failures += (Number(attr(s, 'failures')) || 0) + (Number(attr(s, 'errors')) || 0);
      skipped += Number(attr(s, 'skipped')) || 0;
    }
    if (!suites.length) {
      const root = /<testsuites\b[^>]*>/.exec(t)?.[0] ?? '';
      tests = Number(attr(root, 'tests')) || 0;
      failures = (Number(attr(root, 'failures')) || 0) + (Number(attr(root, 'errors')) || 0);
    }
    /** @type {string[]} */
    const failed = [];
    for (const m of t.matchAll(/<testcase\b([^>]*?)(?:\/>|>([\s\S]*?)<\/testcase>)/g)) {
      if (m[2] && /<(failure|error)\b/.test(m[2])) failed.push(attr(m[1], 'name') || 'unnamed test');
    }
    if (failed.length > failures) failures = failed.length;
    return { format: 'junit', tests, failures, skipped, passed: tests > 0 && failures === 0, failed: failed.slice(0, 20) };
  }
  if (/^TAP version|^1\.\.\d+|^(not )?ok \d+/m.test(t)) {
    const pass = /^# pass\s+(\d+)/m.exec(t);
    const fail = /^# fail\s+(\d+)/m.exec(t);
    const notOk = [...t.matchAll(/^not ok \d+\s*-?\s*(.*)$/gm)].map((m) => m[1].trim());
    const okCount = (t.match(/^ok \d+/gm) || []).length;
    const failures = fail ? Number(fail[1]) : notOk.length;
    const tests = pass ? Number(pass[1]) + failures : okCount + notOk.length;
    return { format: 'tap', tests, failures, skipped: 0, passed: tests > 0 && failures === 0, failed: notOk.slice(0, 20) };
  }
  const s = t.trim().toLowerCase();
  if (/^(status\s*[:=]\s*)?(passed|pass|ok|success|green)\b/.test(s)) return { format: 'marker', tests: 0, failures: 0, skipped: 0, passed: true, failed: [] };
  if (/^(status\s*[:=]\s*)?(failed|fail|failure|red|error)\b/.test(s)) return { format: 'marker', tests: 0, failures: 1, skipped: 0, passed: false, failed: [] };
  return { format: 'unknown', tests: 0, failures: 0, skipped: 0, passed: null, failed: [] };
}
