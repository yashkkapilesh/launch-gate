// Self-contained 1200x630 SVG share card. Left: the call on a launch-orange field with
// launch readiness as the hero number. Right: the go/no-go console, with the countdown
// clock on top and one row of GO / HOLD / NO-GO lamps per station.

import { byUrgency, headline } from '../gate.js';
import { formatDate } from '../time.js';
import { clockSvg, clockText, clockWidth } from './clock.js';
import { escapeHtml } from './escape.js';
import { CALL_LABEL, CALL_COLOR, COLORS, SANS, fitText, fontFaces, textWidth, truncate } from './theme.js';

const W = 1200;
const H = 630;
const M = 64;
const SPLIT = 560;
const LEFT_W = SPLIT - M * 2 + 8;
const PAD = 56;
const MAX_ROWS = 10;

/**
 * @param {string} s @param {number} x @param {number} y @param {number} size @param {number} weight @param {string} fill @param {string} [extra]
 */
function text(s, x, y, size, weight, fill, extra = '') {
  return `<text x="${x}" y="${Math.round(y)}" font-size="${size}" font-weight="${weight}" fill="${fill}"${extra}>${escapeHtml(s)}</text>`;
}

/**
 * Stations shown on the card: all when they fit, else the most urgent first with a "+N more" row.
 * @param {import('../gate.js').Station[]} stations
 * @returns {{ rows: import('../gate.js').Station[], more: number }}
 */
export function cardRows(stations) {
  if (stations.length <= MAX_ROWS) return { rows: stations, more: 0 };
  const rows = byUrgency(stations).slice(0, MAX_ROWS - 1);
  return { rows, more: stations.length - rows.length };
}

/** @param {import('../gate.js').Report} r */
export function renderCard(r) {
  const h = headline(r);
  const ink = COLORS.ink;
  const parts = [];

  // --- Left: orange field -------------------------------------------------------
  parts.push(`<rect width="${SPLIT}" height="${H}" fill="${COLORS.field}"/>`);
  const name = `${r.launch.name}${r.launch.version ? ` ${r.launch.version}` : ''}`;
  parts.push(text(truncate(name, LEFT_W, 24, 600), M, M + 18, 24, 600, ink));
  const t = fitText(h.title, { maxWidth: LEFT_W, size: 54, minSize: 40, maxLines: 3, weight: 800 });
  let y = M + 18 + 40 + t.size * 0.8;
  t.lines.forEach((line, i) => parts.push(text(line, M, y + i * t.size * 1.04, t.size, 800, ink, ' letter-spacing="-1"')));
  // Hero: launch readiness, sitting above the footer.
  const hero = `${r.counts.go}/${r.counts.total}`;
  const heroSize = 112;
  const heroY = H - M - 96;
  parts.push(text(hero, M - 4, heroY, heroSize, 900, ink, ' letter-spacing="-3" class="n"'));
  const hx = M + Math.ceil(textWidth(hero, heroSize, 900) * 1.06) + 24;
  parts.push(text('launch', hx, heroY - 30, 22, 400, ink));
  parts.push(text('readiness', hx, heroY - 2, 22, 400, ink));
  // Footer lockup (two lines in the narrow column).
  const fy = H - M + 4;
  parts.push(text('launch-gate', M, fy - 26, 20, 700, ink));
  parts.push(text('Part of the PM tools family', M + Math.ceil(textWidth('launch-gate', 20, 700)) + 12, fy - 26, 20, 400, ink));
  parts.push(text('github.com/yashkkapilesh/launch-gate', M, fy, 20, 400, ink));

  // --- Right: the console ----------------------------------------------------------
  const cx = SPLIT + PAD;
  const cw = W - SPLIT - PAD * 2;
  parts.push(`<rect x="${SPLIT}" width="${W - SPLIT}" height="${H}" fill="${COLORS.console}"/>`);
  const clock = clockText(r.countdown);
  const ch = 54;
  parts.push(clockSvg(clock, { x: cx, y: M - 8, h: ch, lit: COLORS.field, unlit: '#1F1F1F' }));
  const holding = r.verdict === 'no-go' && r.countdown && r.countdown.sign === '-';
  const state = !r.countdown ? 'No launch time' : holding ? 'Holding' : r.countdown.sign === '-' ? 'Counting' : 'Time passed';
  const sx = cx + Math.ceil(clockWidth(clock, ch)) + 28;
  const sw = cx + cw - sx;
  parts.push(text(truncate(state, sw, 24, 700), sx, M + 14, 24, 700, COLORS.consoleInk));
  const when = r.launch.at ? formatDate(new Date(r.launch.at), false) : 'set launch_at';
  parts.push(text(truncate(when, sw, 18, 400), sx, M + 40, 18, 400, COLORS.consoleInk2));

  const { rows, more } = cardRows(r.stations);
  const top = M + ch + 28;
  const bottom = H - M + 12;
  const n = rows.length + (more ? 1 : 0);
  const pitch = Math.min(64, (bottom - top) / Math.max(1, n));
  const lampW = { go: 50, hold: 58, 'no-go': 70 };
  const lampH = Math.min(26, pitch - 14);
  const lampsW = lampW.go + lampW.hold + lampW['no-go'] + 8;
  const nameW = cw - lampsW - 20;
  const nameSize = pitch >= 44 ? 21 : 18;
  rows.forEach((s, i) => {
    const ry = top + i * pitch;
    parts.push(`<rect x="${cx}" y="${Math.round(ry)}" width="${cw}" height="1" fill="${COLORS.consoleRule}"/>`);
    const mid = ry + pitch / 2;
    parts.push(text(truncate(s.name, nameW, nameSize, 600), cx, mid + nameSize * 0.36, nameSize, 600, s.call === 'go' ? '#D9D9D9' : COLORS.consoleInk));
    let lx = cx + cw - lampsW;
    for (const c of /** @type {const} */ (['go', 'hold', 'no-go'])) {
      const on = s.call === c;
      const w = lampW[c];
      const ly = Math.round(mid - lampH / 2);
      parts.push(
        on
          ? `<rect x="${lx}" y="${ly}" width="${w}" height="${lampH}" fill="${CALL_COLOR[c]}"/>`
          : `<rect x="${lx + 0.5}" y="${ly + 0.5}" width="${w - 1}" height="${lampH - 1}" fill="none" stroke="${COLORS.unlit}"/>`,
      );
      parts.push(text(CALL_LABEL[c], lx + w / 2, mid + 5, 14, on ? 800 : 600, on ? ink : '#6E6E6E', ' text-anchor="middle"'));
      lx += w + 4;
    }
  });
  if (more) {
    const rest = r.stations.filter((s) => !rows.includes(s));
    const allGo = rest.every((s) => s.call === 'go');
    const ry = top + rows.length * pitch;
    parts.push(`<rect x="${cx}" y="${Math.round(ry)}" width="${cw}" height="1" fill="${COLORS.consoleRule}"/>`);
    parts.push(text(`and ${more} more ${more === 1 ? 'station' : 'stations'}${allGo ? ', all go' : ''}`, cx, ry + pitch / 2 + 6, 18, 400, COLORS.consoleInk2));
  }

  const label = `launch-gate: ${h.title}. Launch readiness ${hero}.`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${escapeHtml(label)}">
<title>${escapeHtml(label)}</title>
<style>${fontFaces()}
text{font-family:${SANS}}.n{font-variant-numeric:tabular-nums}</style>
<rect width="${W}" height="${H}" fill="${COLORS.console}"/>
${parts.join('\n')}
</svg>
`;
}
