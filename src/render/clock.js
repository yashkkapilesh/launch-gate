// The countdown clock, drawn as a seven-segment display: lit segments in the display
// colour, unlit segments as a faint ghost "8", like a real mission-control clock.

//      a
//    f   b
//      g
//    e   c
//      d
/** @type {Record<string, string>} */
export const SEGMENTS = {
  0: 'abcdef', 1: 'bc', 2: 'abdeg', 3: 'abcdg', 4: 'bcfg', 5: 'acdfg', 6: 'acdefg', 7: 'abc', 8: 'abcdefg', 9: 'abcdfg',
  '-': 'g', T: 'defg', t: 'defg', ' ': '',
};

/**
 * Width of one glyph cell for a digit height h.
 * @param {string} ch
 * @param {number} h
 */
export function glyphWidth(ch, h) {
  if (ch === ':') return h * 0.28;
  if (ch === '+') return h * 0.56;
  return h * 0.56;
}

/**
 * @param {string} text characters from SEGMENTS, ':' or '+'
 * @param {number} h digit height
 * @param {number} [gap] space between glyphs as a fraction of h
 */
export function clockWidth(text, h, gap = 0.12) {
  const chars = [...text];
  return chars.reduce((w, c) => w + glyphWidth(c, h), 0) + gap * h * Math.max(0, chars.length - 1);
}

const r1 = (/** @type {number} */ v) => Math.round(v * 10) / 10;

/**
 * Hexagonal segment polygon.
 * @param {number} x1 @param {number} y1 @param {number} x2 @param {number} y2 @param {number} t thickness
 */
function seg(x1, y1, x2, y2, t) {
  const h = t / 2;
  if (y1 === y2) return `M${r1(x1 + h)} ${r1(y1)}L${r1(x1 + t)} ${r1(y1 - h)}H${r1(x2 - t)}L${r1(x2 - h)} ${r1(y1)}L${r1(x2 - t)} ${r1(y1 + h)}H${r1(x1 + t)}Z`;
  return `M${r1(x1)} ${r1(y1 + h)}L${r1(x1 + h)} ${r1(y1 + t)}V${r1(y2 - t)}L${r1(x1)} ${r1(y2 - h)}L${r1(x1 - h)} ${r1(y2 - t)}V${r1(y1 + t)}Z`;
}

/**
 * Paths for one glyph at (x, y) (top-left), split into lit and unlit.
 * @param {string} ch @param {number} x @param {number} y @param {number} h
 */
function glyph(ch, x, y, h) {
  const w = h * 0.56;
  const t = h * 0.13;
  const m = t * 0.3;
  const mid = y + h / 2;
  if (ch === ':') {
    const s = t * 0.95;
    const cx = x + glyphWidth(':', h) / 2;
    const dot = (/** @type {number} */ cy) => `M${r1(cx - s / 2)} ${r1(cy - s / 2)}h${r1(s)}v${r1(s)}h${r1(-s)}Z`;
    return { lit: dot(y + h * 0.3) + dot(y + h * 0.7), unlit: '' };
  }
  /** @type {Record<string, string>} */
  const d = {
    a: seg(x + m, y + t / 2, x + w - m, y + t / 2, t),
    b: seg(x + w - t / 2, y + m, x + w - t / 2, mid - m / 2, t),
    c: seg(x + w - t / 2, mid + m / 2, x + w - t / 2, y + h - m, t),
    d: seg(x + m, y + h - t / 2, x + w - m, y + h - t / 2, t),
    e: seg(x + t / 2, mid + m / 2, x + t / 2, y + h - m, t),
    f: seg(x + t / 2, y + m, x + t / 2, mid - m / 2, t),
    g: seg(x + m, mid, x + w - m, mid, t),
  };
  if (ch === '+') {
    const v = seg(x + w / 2, mid - w / 2 + m, x + w / 2, mid + w / 2 - m, t);
    return { lit: d.g + v, unlit: '' };
  }
  const on = SEGMENTS[ch] ?? '';
  let lit = '';
  let unlit = '';
  for (const k of 'abcdefg') {
    if (on.includes(k)) lit += d[k];
    else unlit += d[k];
  }
  return { lit, unlit };
}

/**
 * Seven-segment text as SVG markup.
 * @param {string} text
 * @param {{ x: number, y: number, h: number, lit: string, unlit: string, gap?: number, litClass?: string, unlitClass?: string }} o
 */
export function clockSvg(text, o) {
  const gap = o.gap ?? 0.12;
  let x = o.x;
  let lit = '';
  let unlit = '';
  for (const ch of text) {
    const g = glyph(ch, x, o.y, o.h);
    lit += g.lit;
    unlit += g.unlit;
    x += glyphWidth(ch, o.h) + gap * o.h;
  }
  const lc = o.litClass ? ` class="${o.litClass}"` : '';
  const uc = o.unlitClass ? ` class="${o.unlitClass}"` : '';
  return `${unlit ? `<path${uc} d="${unlit}" fill="${o.unlit}"/>` : ''}<path${lc} d="${lit}" fill="${o.lit}"/>`;
}

/**
 * Display text for a countdown ("T-04:18:30"), or dashes when there is no launch time.
 * @param {import('../time.js').Countdown | null} c
 */
export const clockText = (c) => (c ? c.clock : 'T-  :  :  ');
