// Helpers shared by check modules.

/**
 * @typedef {{ file: string, line?: number, text?: string }} Evidence
 * @typedef {{ outcome: 'pass' | 'fail' | 'warn', summary: string, evidence?: Evidence[], fix?: string }} Outcome
 * @typedef {{ ws: import('../workspace.js').Workspace, launch: import('../config.js').Launch, root: string }} CheckContext
 * @typedef {{ type: string, title: string, description: string, fields: Record<string, string>, run: (check: Record<string, any>, ctx: CheckContext) => Outcome }} CheckType
 */

/** @param {unknown} v @returns {string[]} */
export function list(v) {
  if (v == null || v === '') return [];
  return (Array.isArray(v) ? v : [v]).map((x) => String(x)).filter(Boolean);
}

/** @param {number} n @param {string} one @param {string} [many] */
export const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** "a, b and c" @param {string[]} items */
export function and(items) {
  if (items.length <= 1) return items.join('');
  return `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;
}

/**
 * Markdown headings with their line numbers.
 * @param {string} text
 */
export function headings(text) {
  return String(text)
    .split(/\r?\n/)
    .map((l, i) => ({ m: /^(#{1,6})\s+(.+?)\s*#*\s*$/.exec(l), line: i + 1 }))
    .filter((h) => h.m)
    .map((h) => ({ level: /** @type {RegExpExecArray} */ (h.m)[1].length, text: /** @type {RegExpExecArray} */ (h.m)[2].trim(), line: h.line }));
}

/** Words of prose (markdown syntax stripped). @param {string} text */
export const wordCount = (text) => (String(text).replace(/```[\s\S]*?```/g, ' ').replace(/[#>*_`[\]()|-]/g, ' ').match(/[\p{L}\p{N}']+/gu) || []).length;

/** Placeholder text a launch document should not still contain. */
export const PLACEHOLDER = /\b(TBD|TODO|FIXME|XXX|lorem ipsum|fill (this )?in)\b/i;
