import { enhanceHtml } from './presentation.js';
// Self-contained HTML report with a strict CSP and no scripts.
// Layout: a launch-orange band with the call as the title and the key figures, then the
// mission-control console (countdown clock and one station per check, each lighting
// GO, HOLD or NO-GO), then what holds the launch with evidence and fixes.

import { byUrgency, headline } from '../gate.js';
import { formatDate } from '../time.js';
import { clockSvg, clockText, clockWidth, glyphWidth } from './clock.js';
import { escapeHtml } from './escape.js';
import { evidenceRef } from './terminal.js';
import { CALL_LABEL, COLORS, MONO, SANS, fontFaces } from './theme.js';

/** @param {number} n @param {string} one @param {string} [many] */
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/**
 * The countdown clock as inline SVG with unit labels under each pair of digits.
 * @param {import('../gate.js').Report} r
 */
export function clockFigure(r) {
  const text = clockText(r.countdown);
  const h = 72;
  const gap = 0.12;
  const w = Math.ceil(clockWidth(text, h, gap));
  // Centre of each two-digit group, for the labels.
  const xs = [];
  let x = 0;
  for (const ch of text) {
    xs.push(x + glyphWidth(ch, h) / 2);
    x += glyphWidth(ch, h) + gap * h;
  }
  const units = ['days', 'hours', 'minutes'];
  const labels = r.countdown
    ? [2, 5, 8].map((i, k) => `<text x="${Math.round((xs[i] + xs[i + 1]) / 2)}" y="${h + 26}" text-anchor="middle">${units[k]}</text>`).join('')
    : '';
  const label = r.countdown ? `Countdown ${r.countdown.short}` : 'No launch time set';
  return `<svg class="clock" viewBox="-2 -2 ${w + 4} ${h + 34}" width="${w + 4}" height="${h + 34}" role="img" aria-label="${escapeHtml(label)}">${clockSvg(text, { x: 0, y: 0, h, lit: COLORS.field, unlit: '#1F1F1F', gap })}${labels}</svg>`;
}

/**
 * One station on the console.
 * @param {import('../gate.js').Station} s
 */
export function stationHtml(s) {
  const lamps = /** @type {const} */ (['go', 'hold', 'no-go'])
    .map((c) => `<span class="lamp ${c === 'no-go' ? 'nogo' : c}${s.call === c ? ' on' : ''}"${s.call === c ? '' : ' aria-hidden="true"'}>${CALL_LABEL[c]}</span>`)
    .join('');
  const ev = s.evidence[0];
  return `<li class="st ${s.call === 'no-go' ? 'nogo' : s.call}">
<div class="st-head"><h3>${escapeHtml(s.name)}</h3><div class="lamps" role="img" aria-label="${escapeHtml(`${s.name}: ${CALL_LABEL[s.call]}`)}">${lamps}</div></div>
<p class="st-sum">${escapeHtml(s.summary)}</p>
${ev ? `<p class="st-ev">${escapeHtml(evidenceRef(ev))}</p>` : `<p class="st-ev">${escapeHtml(s.type)}${s.required ? '' : ', advisory'}</p>`}
</li>`;
}

/**
 * Keep hyphenated words (sign-off, T-04:18:30) from breaking at the hyphen.
 * @param {string} html already escaped
 */
export const nowrapCompounds = (html) => html.replace(/(^|\s)([^\s<>]+-[^\s<>]+)/g, '$1<span class="nb">$2</span>');

/** @param {'go' | 'hold' | 'no-go'} c */
const tag = (c) => `<span class="tag ${c === 'no-go' ? 'nogo' : c}">${CALL_LABEL[c]}</span>`;

/**
 * @param {import('../gate.js').Report} r
 */
function raw_renderHtml(r) {
  const h = headline(r);
  const { go, hold, nogo, total } = r.counts;
  const at = r.launch.at ? formatDate(new Date(r.launch.at)) : '';
  const holding = r.verdict === 'no-go' && r.countdown && r.countdown.sign === '-';

  const blockers = r.stations.filter((s) => s.call === 'no-go');
  let lede;
  if (r.verdict === 'no-go') {
    lede = `${plural(blockers.length || hold, 'required station')} called no-go${hold && blockers.length ? ` and ${hold} ${hold === 1 ? 'is' : 'are'} on hold` : ''}.`;
    lede += r.countdown ? (holding ? ` The countdown holds at ${r.countdown.clock} until every required station is go.` : ` The launch time passed ${r.countdown.short.slice(2)} ago.`) : ' Fix them and run the gate again.';
  } else if (hold) {
    lede = `Every required station is go. ${plural(hold, 'station')} on hold will not block the launch, but ${hold === 1 ? 'it deserves' : 'they deserve'} a look.`;
  } else {
    lede = `Every station checked the repo and called go.${r.countdown && r.countdown.sign === '-' ? ` Launch in ${r.countdown.short.slice(2)}.` : ''}`;
  }

  const figures = [
    [`${go}/${total}`, 'launch readiness', ''],
    [String(go), 'go', 'go'],
    [String(hold), 'hold', 'hold'],
    [String(nogo), 'no-go', 'nogo'],
  ]
    .map(([n, label, key]) => `<div><dd>${n}</dd><dt>${key ? `<i class="key ${key}"></i>` : ''}${label}</dt></div>`)
    .join('');

  const state = r.countdown
    ? holding
      ? 'Countdown holding'
      : r.verdict === 'go'
        ? r.countdown.sign === '-'
          ? 'Counting down'
          : 'Launch time passed'
        : 'Launch time passed'
    : 'No launch time set';
  const stateNote = r.countdown
    ? `${holding ? `${plural(blockers.length, 'station')} ${blockers.length === 1 ? 'is' : 'are'} no-go. ` : ''}Launch ${escapeHtml(at)}.`
    : 'Add <code>launch_at:</code> to launch.yml to start the clock.';

  const meta = `<b>launch-gate</b> report for ${escapeHtml(r.launch.name)}${r.launch.version ? ` ${escapeHtml(r.launch.version)}` : ''}${r.launch.owner ? `, ${escapeHtml(r.launch.owner)}` : ''}`;

  const attention = byUrgency(r.stations).filter((s) => s.call !== 'go');
  const attentionRows = attention
    .map((s) => {
      const ev = s.evidence
        .slice(0, 4)
        .map((e) => `<li><code>${escapeHtml(evidenceRef(e))}</code>${e.text ? `<span>${escapeHtml(e.text)}</span>` : ''}</li>`)
        .join('');
      return `<tr><td class="call">${tag(s.call)}</td><td class="finding"><p class="what"><b>${escapeHtml(s.name)}</b>${s.required ? '' : ' <span class="adv">advisory</span>'}</p><p>${escapeHtml(s.summary)}</p>${s.fix ? `<p class="fix">${escapeHtml(s.fix)}</p>` : ''}</td><td class="ev">${ev ? `<ul>${ev}</ul>` : '<span class="none">No file</span>'}</td></tr>`;
    })
    .join('\n');
  const goRows = r.stations
    .filter((s) => s.call === 'go')
    .map((s) => {
      const e = s.evidence[0];
      return `<tr><td class="call">${tag('go')}</td><td><b>${escapeHtml(s.name)}</b><span class="sub">${escapeHtml(s.summary)}</span></td><td class="ev">${e ? `<code>${escapeHtml(evidenceRef(e))}</code>` : ''}</td></tr>`;
    })
    .join('\n');

  const llm = r.llm
    ? `<section class="note"><h2>Flight director's note</h2><p>${escapeHtml(r.llm.note)}</p><p class="small">Written by ${escapeHtml(r.llm.provider)} from the station results above. Unverified, and it never changes a call.</p></section>`
    : '';

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data:; font-src data:">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light dark">
<title>launch-gate: ${escapeHtml(h.title)}</title>
<style>
${fontFaces({ mono: true })}
${CSS}
</style>
</head>
<body>
<header class="band ${r.verdict === 'go' ? 'is-go' : 'is-nogo'}">
<div class="wrap">
<p class="meta">${meta}</p>
<h1>${nowrapCompounds(escapeHtml(h.title))}</h1>
<p class="lede">${nowrapCompounds(escapeHtml(lede))}</p>
<dl class="figures">${figures}</dl>
</div>
</header>
<section class="console" aria-label="Go/no-go board">
<div class="wrap">
<div class="clockrow">
${clockFigure(r)}
<div class="clockinfo"><p class="state">${state}</p><p>${stateNote}</p></div>
</div>
<ol class="stations">
${r.stations.map(stationHtml).join('\n')}
</ol>
</div>
</section>
<main class="wrap">
${
  attention.length
    ? `<section class="block"><h2>${r.verdict === 'no-go' ? 'What holds the launch' : 'On hold'}</h2>
<p class="intro">${r.verdict === 'no-go' ? 'Required stations that called no-go block the launch. Holds are warnings or advisory checks.' : 'Holds do not block the launch. Use <code>--strict</code> to make them block.'}</p>
<div class="table"><table><thead><tr><th class="call">Call</th><th>Station, result and fix</th><th class="ev">Evidence</th></tr></thead><tbody>
${attentionRows}
</tbody></table></div></section>`
    : ''
}
${
  goRows
    ? `<section class="block"><h2>Go</h2>
<div class="table"><table class="go"><thead><tr><th class="call">Call</th><th>Station and result</th><th class="ev">Evidence</th></tr></thead><tbody>
${goRows}
</tbody></table></div></section>`
    : ''
}
${llm}
<section class="block how"><h2>How the calls are made</h2>
<p>Each station is a deterministic check of the repository against <code>${escapeHtml(r.launch.config.split(/[\\/]/).pop() || 'launch.yml')}</code>. A check that passes calls <b>GO</b>. A failed required check calls <b>NO-GO</b> and blocks the launch. A warning, or a failed advisory check, calls <b>HOLD</b>${r.strict ? ', and in strict mode holds block too' : ''}. Launch readiness is the number of stations that are go.${r.launch.version ? ` Version ${escapeHtml(r.launch.version)} came from ${escapeHtml(r.launch.versionSource)}.` : ''}</p>
</section>
</main>
<footer class="wrap">
<p class="lockup"><b>launch-gate</b><span>Part of the PM tools family</span><a href="https://github.com/yashkkapilesh/launch-gate">github.com/yashkkapilesh/launch-gate</a></p>
<p class="small">Generated locally at ${escapeHtml(r.now.replace('T', ' ').replace(/:\d\d\.\d+Z$/, ' UTC'))}. Every check read files on this machine; nothing was sent anywhere${r.llm ? ' except the flight director note request' : ''}.</p>
</footer>
</body>
</html>
`;
}

const DARK = `--paper:#121212;--ink:#F2F2F2;--ink2:#ABABAB;--rule:#2C2C2C;--code:#1C1C1C;--goT:#4ADE80;--holdT:#FBBF24;--nogoT:#FF6B7A;--consoleEdge:#2E2E2E;color-scheme:dark`;

const CSS = `
:root{--paper:${COLORS.paper};--ink:${COLORS.ink};--ink2:${COLORS.ink2};--rule:${COLORS.rule};--field:${COLORS.field};--code:#F5F5F5;
--go:${COLORS.go};--hold:${COLORS.hold};--nogo:${COLORS.nogo};--goT:${COLORS.goText};--holdT:${COLORS.holdText};--nogoT:${COLORS.nogoText};--consoleEdge:${COLORS.console};color-scheme:light}
:root[data-theme="dark"]{${DARK}}
@media (prefers-color-scheme:dark){:root:not([data-theme="light"]){${DARK}}}
*{box-sizing:border-box}
html{-webkit-text-size-adjust:100%}
body{margin:0;background:var(--paper);color:var(--ink);font:400 16px/1.55 ${SANS}}
code,.st-ev{font-family:${MONO};font-size:13px}
a{color:inherit;text-decoration-thickness:1px;text-underline-offset:3px}
a:hover{text-decoration-thickness:2px}
a:focus-visible{outline:2px solid currentColor;outline-offset:2px}
.wrap{max-width:calc(1120px + 2 * max(5vw,16px));margin:0 auto;padding:0 max(5vw,16px)}
.small{font-size:13px;color:var(--ink2);margin:8px 0 0}
.band{background:var(--field);color:#111;padding:40px 0 36px}
.band code{font-size:14px}
.nb{white-space:nowrap}
.meta{margin:0 0 20px;font-size:13px}
.meta b{font-weight:700}
h1{font-size:clamp(34px,5.4vw,52px);font-weight:800;line-height:1.05;letter-spacing:-.02em;margin:0;max-width:24ch;text-wrap:balance}
.lede{margin:16px 0 0;max-width:62ch;font-size:18px;line-height:1.5}
.figures{display:flex;flex-wrap:wrap;margin:28px 0 0;padding:0}
.figures div{display:flex;flex-direction:column;padding:0 32px 0 0;margin:0 32px 8px 0;border-right:1px solid rgba(17,17,17,.3);min-width:0}
.figures div:last-child{border-right:0;margin-right:0;padding-right:0}
.figures dd{margin:0;font-size:48px;font-weight:800;line-height:1;letter-spacing:-.02em;font-variant-numeric:tabular-nums}
.figures div:first-child dd{font-weight:900}
.figures dt{font-size:13px;margin-top:8px;display:flex;align-items:center;gap:6px}
.key{display:inline-block;width:10px;height:10px;flex:none;border:1px solid #111}
.key.go{background:var(--go)}.key.hold{background:var(--hold)}.key.nogo{background:var(--nogo)}
.console{background:${COLORS.console};color:${COLORS.consoleInk};padding:40px 0 44px;border-bottom:1px solid var(--consoleEdge)}
.clockrow{display:flex;flex-wrap:wrap;align-items:center;gap:16px 40px;padding-bottom:28px;border-bottom:1px solid ${COLORS.consoleRule}}
.clock{display:block;max-width:100%;height:auto}
.clock text{font:400 13px ${SANS};fill:${COLORS.consoleInk2}}
.clockinfo{min-width:0;flex:1 1 240px}
.clockinfo p{margin:0;color:${COLORS.consoleInk2};max-width:46ch}
.clockinfo .state{font-size:24px;font-weight:700;color:${COLORS.consoleInk};margin-bottom:4px}
.clockinfo code{color:${COLORS.consoleInk}}
.stations{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));column-gap:48px}
.st{padding:18px 0 16px;border-bottom:1px solid ${COLORS.consoleRule};min-width:0}
.st-head{display:flex;align-items:center;justify-content:space-between;gap:16px}
.st h3{margin:0;font-size:18px;font-weight:700;line-height:1.25;min-width:0}
.lamps{display:flex;gap:4px;flex:none}
.lamp{display:inline-flex;align-items:center;justify-content:center;min-width:52px;height:26px;padding:0 8px;font-size:13px;font-weight:700;line-height:1;color:#6E6E6E;border:1px solid ${COLORS.unlit};letter-spacing:.01em}
.lamp.nogo{min-width:64px}
.lamp.on{color:#111;font-weight:800;border-color:transparent}
.lamp.go.on{background:var(--go)}.lamp.hold.on{background:var(--hold)}.lamp.nogo.on{background:var(--nogo)}
.st-sum{margin:10px 0 0;color:${COLORS.consoleInk};overflow-wrap:anywhere}
.st-ev{margin:4px 0 0;color:${COLORS.consoleInk2};overflow-wrap:anywhere}
.st.go .st-sum{color:#CFCFCF}
h2{font-size:24px;font-weight:700;line-height:1.2;margin:0 0 8px;letter-spacing:-.01em}
.block{padding:48px 0 0}
.intro{margin:0 0 16px;color:var(--ink2);max-width:70ch}
.table{overflow-x:auto}
table{border-collapse:collapse;width:100%}
th{font-size:13px;font-weight:600;color:var(--ink2);text-align:left;padding:8px 16px 8px 0;border-bottom:1px solid var(--ink)}
td{padding:16px 16px 16px 0;border-bottom:1px solid var(--rule);vertical-align:top;min-width:0}
th:last-child,td:last-child{padding-right:0}
.call{width:96px;white-space:nowrap}
.tag{display:inline-flex;align-items:center;gap:6px;font-size:13px;font-weight:800}
.tag:before{content:"";width:10px;height:10px;display:inline-block}
.tag.go{color:var(--goT)}.tag.go:before{background:var(--go)}
.tag.hold{color:var(--holdT)}.tag.hold:before{background:var(--hold)}
.tag.nogo{color:var(--nogoT)}.tag.nogo:before{background:var(--nogo)}
td.call{padding-top:19px}
.finding p{margin:0;max-width:62ch}
.finding .what{margin-bottom:2px}
.adv{font-size:13px;color:var(--ink2);font-weight:400}
.fix{color:var(--ink2);margin-top:8px!important}
td.ev{width:38%}
.ev ul{list-style:none;margin:0;padding:0}
.ev li{margin:0 0 8px}
.ev li:last-child{margin:0}
.ev code{overflow-wrap:anywhere}
.ev li span{display:block;font-family:${MONO};font-size:13px;color:var(--ink2);overflow-wrap:anywhere}
.none{color:var(--ink2);font-size:13px}
table.go td{padding:12px 16px 12px 0}
table.go td.call{padding-top:15px}
table.go .sub{display:block;color:var(--ink2);font-size:14px}
.note p{max-width:70ch;margin:0}
.how{padding-bottom:16px}
.how p{max-width:70ch;margin:0;color:var(--ink2)}
.how b{color:var(--ink)}
footer{margin-top:64px;padding-top:24px;padding-bottom:48px;border-top:1px solid var(--rule)}
.lockup{display:flex;flex-wrap:wrap;gap:4px 16px;margin:0;font-size:13px}
.lockup b{font-weight:700}
@media (max-width:900px){.stations{grid-template-columns:minmax(0,1fr)}}
@media (max-width:560px){.band{padding:28px 0}.figures{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:16px 0}.figures div{margin:0;padding:0 12px 0 0}.figures div:first-child{grid-column:1/-1;border-right:0}.figures div:nth-child(2){padding-right:12px}.figures div:not(:first-child)+div{padding-left:12px}.figures dd{font-size:40px}
.lede{font-size:16px}.console{padding:28px 0 32px}.clockinfo .state{font-size:20px}
.st-head{flex-direction:column;align-items:flex-start;gap:10px}
table,thead,tbody,tr,td{display:block}thead{display:none}tr{border-bottom:1px solid var(--rule);padding:14px 0}td{border:0;padding:0!important;width:auto!important}td.call{margin-bottom:6px}td.ev{margin-top:10px}}
@media (prefers-reduced-motion:reduce){*{scroll-behavior:auto}}
`;

export function renderHtml(...args) { return enhanceHtml(raw_renderHtml(...args)); }
