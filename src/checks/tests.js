// The test suite passed: JUnit XML, TAP output or a marker file written by CI.

import { summarizeTests } from '../junit.js';
import { and, plural } from './util.js';

/** @type {import('./util.js').CheckType} */
export default {
  type: 'tests',
  title: 'Tests passing',
  description: 'A JUnit XML, TAP or marker file shows the suite passed with no failures, and at least min_tests tests ran.',
  fields: {
    report: 'test result file, e.g. test-results/junit.xml (required)',
    min_tests: 'minimum number of tests (default 1; ignored for marker files)',
  },
  run(check, { ws }) {
    const file = String(check.report ?? check.marker ?? '');
    const text = file ? ws.read(file) : null;
    if (text == null) return { outcome: 'fail', summary: file ? `${file} not found` : 'No test report configured', evidence: file ? [{ file }] : [], fix: 'Run the tests before the gate and write the results (e.g. node --test --test-reporter=junit).' };
    const s = summarizeTests(text);
    if (s.format === 'unknown') return { outcome: 'fail', summary: `${file} is not JUnit XML, TAP or a pass/fail marker`, evidence: [{ file }] };
    if (s.passed === false) {
      const names = s.failed.slice(0, 3);
      return { outcome: 'fail', summary: `${plural(s.failures, 'failing test')}${s.tests ? ` of ${s.tests}` : ''}${names.length ? `: ${and(names)}` : ''}`, evidence: [{ file }], fix: 'Fix the failing tests; the launch waits for a green suite.' };
    }
    if (s.format === 'marker') return { outcome: 'pass', summary: `Marker says passed`, evidence: [{ file }] };
    const min = Number(check.min_tests ?? 1);
    if (s.tests < min) return { outcome: 'warn', summary: `Only ${plural(s.tests, 'test')} ran, expected ${min}`, evidence: [{ file }], fix: 'Check that the whole suite ran.' };
    return { outcome: 'pass', summary: `${s.tests} tests, 0 failures${s.skipped ? `, ${s.skipped} skipped` : ''}`, evidence: [{ file }] };
  },
};
