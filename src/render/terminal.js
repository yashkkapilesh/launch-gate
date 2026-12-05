// Terminal output: 80 columns, one bold line for the finding, launch orange for the
// readiness number, red/yellow only for NO-GO/HOLD. NO_COLOR aware via o.color.

import { byUrgency, headline } from '../gate.js';
import { formatDate } from '../time.js';
import { CALL_LABEL } from './theme.js';

export const COLS = 80;

/** @param {boolean} on */
export function palette(on) {
  const c = (/** @type {string} */ code) => (/** @type {string} */ s) => (on && s ? `\x1b[${code}m${s}\x1b[0m` : s);
  return { bold: c('1'), dim: c('2'), red: c('1;31'), yellow: c('33'), green: c('32'), orange: c('1;38;5;202') };
}

/** Word wrap to width, hard-splitting long words. @param {string} s @param {number} width */
export function wrapCols(s, width) {
  const out = [];
  let cur = '';
  for (let w of String(s).replace(/\s+/g, ' ').trim().split(' ')) {
    while (w.length > width) {
      if (cur) out.push(cur);
      cur = '';
      out.push(w.slice(0, width));
      w = w.slice(width);
    }
    if (!cur) cur = w;
    else if (cur.length + 1 + w.length <= width) cur += ` ${w}`;
    else {
      out.push(cur);
      cur = w;
    }
  }
  if (cur) out.push(cur);
  return out.length ? out : [''];
}

/** Shorten with an ellipsis. @param {string} s @param {number} n */
export const clip = (s, n) => ([...s].length <= n ? s : `${[...s].slice(0, n - 1).join('').trimEnd()}…`);

const pad = (/** @type {string} */ s, /** @type {number} */ n) => s + ' '.repeat(Math.max(0, n - [...s].length));

/** @param {import('../checks/util.js').Evidence} e */
export const evidenceRef = (e) => `${e.file}${e.line ? `:${e.line}` : ''}`;

/**
 * @param {import('../gate.js').Report} r
 * @param {{ color?: boolean }} [o]
 */
export function renderTerminal(r, o = {}) {
  const p = palette(!!o.color);
  const h = headline(r);
  const out = [];
  const at = r.launch.at ? `launch ${formatDate(new Date(r.launch.at))}` : 'no launch date';
  out.push(`${p.bold('launch-gate')}  ${clip(`${r.launch.name}${r.launch.version ? ` ${r.launch.version}` : ''}`, 36)}  ${p.dim(at)}`);
  out.push('');
  const titleLines = wrapCols(h.title, COLS);
  const paint = r.verdict === 'no-go' ? p.red : p.green;
  titleLines.forEach((l, i) => out.push(i === 0 ? paint(p.bold(l.slice(0, h.call.length))) + p.bold(l.slice(h.call.length)) : p.bold(l)));
  const { go, hold, nogo, total } = r.counts;
  const clock = r.countdown ? ` ${r.countdown.short}${r.verdict === 'no-go' && r.countdown.sign === '-' ? ', countdown holding' : ''}.` : '';
  const ready = `${go}/${total}`;
  const lede = `Launch readiness ${ready}. ${go} go, ${hold} hold, ${nogo} no-go.${clock}`;
  wrapCols(lede, COLS).forEach((l, i) => out.push(i === 0 ? l.replace(ready, p.orange(ready)) : l));
  out.push('');
  out.push(p.dim(`  ${pad('Call', 8)}${pad('Station', 20)}Evidence`));
  const W = COLS - 30;
  for (const s of byUrgency(r.stations)) {
    const call = pad(CALL_LABEL[s.call], 8);
    const callP = s.call === 'no-go' ? p.red(call) : s.call === 'hold' ? p.yellow(call) : p.green(call);
    const lines = wrapCols(s.summary, W).slice(0, 2);
    out.push(`  ${callP}${pad(clip(s.name, 19), 20)}${lines[0]}`);
    for (const l of lines.slice(1)) out.push(`${' '.repeat(30)}${l}`);
    const ev = s.evidence[0];
    if (ev && s.call !== 'go') out.push(`${' '.repeat(30)}${p.dim(clip(evidenceRef(ev), W))}`);
  }
  const fixes = byUrgency(r.stations).filter((s) => s.call !== 'go' && s.fix);
  if (fixes.length) {
    out.push('');
    out.push(p.bold('Before launch'));
    for (const s of fixes) {
      const lines = wrapCols(s.fix, COLS - 20);
      out.push(`  ${pad(clip(s.name, 16), 18)}${lines[0]}`);
      for (const l of lines.slice(1)) out.push(`${' '.repeat(20)}${l}`);
    }
  }
  if (r.llm) {
    out.push('');
    out.push(p.bold(`Flight director's note (${r.llm.provider}, unverified)`));
    for (const l of wrapCols(r.llm.note, COLS - 2)) out.push(`  ${l}`);
  }
  out.push('');
  return out.join('\n');
}
