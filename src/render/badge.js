// README badge: a shields.io static URL and an endpoint JSON ("launch readiness 7/10").

/** @param {import('../gate.js').Report} r */
export function badgeColor(r) {
  if (r.verdict === 'no-go') return 'red';
  return r.counts.hold ? 'yellow' : 'brightgreen';
}

/** @param {import('../gate.js').Report} r */
export function badgeMessage(r) {
  return `${r.counts.go}/${r.counts.total} ${r.verdict === 'no-go' ? 'no-go' : 'go'}`;
}

/** @param {import('../gate.js').Report} r */
export function badgeUrl(r) {
  const enc = (/** @type {string} */ s) => encodeURIComponent(s.replace(/-/g, '--').replace(/_/g, '__'));
  return `https://img.shields.io/badge/${enc('launch readiness')}-${enc(badgeMessage(r))}-${badgeColor(r)}`;
}

/** shields.io endpoint JSON. @param {import('../gate.js').Report} r */
export function badgeEndpoint(r) {
  return { schemaVersion: 1, label: 'launch readiness', message: badgeMessage(r), color: badgeColor(r) };
}

/** Markdown snippet. @param {import('../gate.js').Report} r */
export const badgeMarkdown = (r) => `![launch readiness](${badgeUrl(r)})`;
