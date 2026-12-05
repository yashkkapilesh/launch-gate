// Escaping for HTML/SVG and Markdown output.

/** @param {unknown} s */
export function escapeHtml(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

/** Escape text for a Markdown table cell or line. @param {unknown} s */
export function escapeMd(s) {
  return String(s).replace(/\\/g, '\\\\').replace(/\|/g, '\\|').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/([*_`[\]])/g, '\\$1').replace(/\r?\n/g, ' ');
}
