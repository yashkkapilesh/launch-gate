// Markdown for the GitHub job summary and PR comments. No emoji: calls are words.

import { byUrgency, headline } from '../gate.js';
import { formatDate } from '../time.js';
import { escapeMd } from './escape.js';
import { CALL_LABEL } from './theme.js';
import { evidenceRef } from './terminal.js';
import { badgeUrl } from './badge.js';

/** @param {import('../gate.js').Report} r */
export function renderMarkdown(r) {
  const h = headline(r);
  const { go, hold, nogo, total } = r.counts;
  const out = [];
  out.push(`## ${escapeMd(h.title)}`);
  out.push('');
  out.push(`![launch readiness ${go}/${total}](${badgeUrl(r)})`);
  out.push('');
  const meta = [`**${escapeMd(r.launch.name)}${r.launch.version ? ` ${escapeMd(r.launch.version)}` : ''}**`];
  if (r.launch.at) meta.push(`launch ${formatDate(new Date(r.launch.at))}`);
  if (r.countdown) meta.push(`\`${r.countdown.clock}\`${r.verdict === 'no-go' && r.countdown.sign === '-' ? ' (countdown holding)' : ''}`);
  out.push(`${meta.join(', ')}. Launch readiness **${go}/${total}**: ${go} go, ${hold} hold, ${nogo} no-go.`);
  out.push('');
  out.push('| Call | Station | Result | Evidence |');
  out.push('| --- | --- | --- | --- |');
  for (const s of byUrgency(r.stations)) {
    const ev = s.evidence.slice(0, 2).map((e) => `\`${escapeMd(evidenceRef(e)).replace(/\\([*_[\]])/g, '$1')}\``).join('<br>');
    out.push(`| **${CALL_LABEL[s.call]}** | ${escapeMd(s.name)}${s.required ? '' : ' (advisory)'} | ${escapeMd(s.summary)} | ${ev} |`);
  }
  const fixes = byUrgency(r.stations).filter((s) => s.call !== 'go' && s.fix);
  if (fixes.length) {
    out.push('');
    out.push('### Before launch');
    out.push('');
    for (const s of fixes) out.push(`- **${escapeMd(s.name)}**: ${escapeMd(s.fix)}`);
  }
  if (r.llm) {
    out.push('');
    out.push(`> Flight director's note (${escapeMd(r.llm.provider)}, unverified): ${escapeMd(r.llm.note)}`);
  }
  out.push('');
  out.push(`<sub>launch-gate ${escapeMd(r.toolVersion)}: deterministic checks run locally. Part of the PM tools family, github.com/yashkkapilesh/launch-gate</sub>`);
  out.push('');
  return out.join('\n');
}
