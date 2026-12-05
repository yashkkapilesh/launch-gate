// Command-line interface. Exit codes: 0 go, 1 no-go (or below --fail-under), 2 usage or config error.

import { appendFileSync, existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { REGISTRY, register } from './checks/index.js';
import { ConfigError, findConfig, loadConfig } from './config.js';
import { exitCode, runGate } from './gate.js';
import { starterConfig } from './init.js';
import { addNote, detectProvider, payload } from './llm.js';
import { badgeEndpoint, badgeMarkdown } from './render/badge.js';
import { renderCard } from './render/card.js';
import { renderHtml } from './render/html.js';
import { renderMarkdown } from './render/markdown.js';
import { renderSarif } from './render/sarif.js';
import { renderTerminal } from './render/terminal.js';
import { parseWhen } from './time.js';
import { VERSION } from './version.js';

export const DEMO_DIR = fileURLToPath(new URL('../examples/team-invites/', import.meta.url));
export const DEMO_NOW = '2026-12-05T22:30:00Z';

export const HELP = `launch-gate ${VERSION}: launch readiness in CI

Usage
  launch-gate check [DIR] [options]   poll every station in DIR/launch.yml (default: .)
  launch-gate demo [--out DIR]        keyless demo on the bundled example repo
  launch-gate init [DIR] [--name N]   write a starter launch.yml
  launch-gate list-checks             show the check types and their fields

Options
  -c, --config FILE      checklist file (default: launch.yml, launch.yaml, .github/launch.yml, launch.json)
  -f, --format FMT       terminal (default), json, md, html, sarif, github
  -o, --output FILE      write the chosen format to FILE instead of stdout
      --out DIR          write report.html, report.md, report.json, report.sarif, card.svg, badge.json
      --html FILE        also write the HTML report
      --card FILE        also write the 1200x630 SVG share card
      --md FILE          also write the Markdown report
      --badge [FILE]     write a shields.io endpoint JSON to FILE, or print the badge Markdown
      --summary          append the Markdown report to $GITHUB_STEP_SUMMARY
      --strict           HOLD counts as NO-GO
      --fail-under N     also fail when fewer than N stations are go
      --tag TAG          release tag for "version: auto" (default: $GITHUB_REF when it is a tag)
      --now TIME         clock time for the countdown (ISO), for reproducible reports
      --checks-dir DIR   load extra check types from DIR/*.js (trusted code only)
      --llm              add a flight director's note from your LLM (BYOK, opt-in)
      --dry-run          with --llm: print what would be sent and send nothing
      --no-color         plain terminal output (also NO_COLOR=1)
  -h, --help             this help
  -v, --version          version

Exit codes: 0 go, 1 no-go or below --fail-under, 2 usage or config error.
Nothing leaves your machine unless you pass --llm with a provider key set.`;

/** @typedef {{ cmd: string, dir: string, config: string, format: string, output: string, out: string, html: string, card: string, md: string, badge: string | boolean, summary: boolean, strict: boolean, failUnder: number | null, tag: string, now: string, checksDir: string, llm: boolean, dryRun: boolean, color: boolean, name: string, help: boolean, version: boolean }} Args */

/**
 * @param {string[]} argv
 * @returns {Args}
 */
export function parseArgs(argv) {
  /** @type {Args} */
  const a = { cmd: '', dir: '', config: '', format: 'terminal', output: '', out: '', html: '', card: '', md: '', badge: false, summary: false, strict: false, failUnder: null, tag: '', now: '', checksDir: '', llm: false, dryRun: false, color: true, name: '', help: false, version: false };
  const rest = [...argv];
  const need = (/** @type {string} */ flag) => {
    const v = rest.shift();
    if (v == null || (v.startsWith('-') && v !== '-')) throw new ConfigError(`${flag} needs a value`);
    return v;
  };
  while (rest.length) {
    const t = /** @type {string} */ (rest.shift());
    const [flag, inline] = t.startsWith('--') && t.includes('=') ? [t.slice(0, t.indexOf('=')), t.slice(t.indexOf('=') + 1)] : [t, null];
    if (inline != null) rest.unshift(inline);
    switch (flag) {
      case '-h': case '--help': a.help = true; break;
      case '-v': case '--version': a.version = true; break;
      case '-c': case '--config': a.config = need(flag); break;
      case '-f': case '--format': a.format = need(flag); break;
      case '-o': case '--output': a.output = need(flag); break;
      case '--out': a.out = need(flag); break;
      case '--html': a.html = need(flag); break;
      case '--card': a.card = need(flag); break;
      case '--md': a.md = need(flag); break;
      case '--badge': a.badge = rest[0] && !rest[0].startsWith('-') && /\.json$/i.test(rest[0]) ? /** @type {string} */ (rest.shift()) : true; break;
      case '--summary': a.summary = true; break;
      case '--strict': a.strict = true; break;
      case '--fail-under': {
        const n = Number(need(flag));
        if (!Number.isInteger(n) || n < 0) throw new ConfigError('--fail-under needs a whole number');
        a.failUnder = n;
        break;
      }
      case '--tag': a.tag = need(flag); break;
      case '--now': a.now = need(flag); break;
      case '--checks-dir': a.checksDir = need(flag); break;
      case '--name': a.name = need(flag); break;
      case '--llm': a.llm = true; break;
      case '--dry-run': a.dryRun = true; break;
      case '--no-color': a.color = false; break;
      default:
        if (flag.startsWith('-')) throw new ConfigError(`unknown option ${flag}`);
        if (!a.cmd && ['check', 'demo', 'init', 'list-checks'].includes(flag)) a.cmd = flag;
        else if (!a.dir) a.dir = flag;
        else throw new ConfigError(`unexpected argument ${flag}`);
    }
  }
  if (!['terminal', 'json', 'md', 'html', 'sarif', 'github'].includes(a.format)) throw new ConfigError(`unknown format ${a.format}`);
  return a;
}

/**
 * GitHub workflow command annotations for NO-GO and HOLD stations.
 * @param {import('./gate.js').Report} r
 */
export function githubAnnotations(r) {
  const esc = (/** @type {string} */ s) => s.replace(/%/g, '%25').replace(/\r/g, '%0D').replace(/\n/g, '%0A');
  const prop = (/** @type {string} */ s) => esc(s).replace(/:/g, '%3A').replace(/,/g, '%2C');
  return r.stations
    .filter((s) => s.call !== 'go')
    .map((s) => {
      const e = s.evidence[0];
      const loc = e ? ` file=${prop(e.file)}${e.line ? `,line=${e.line}` : ''},title=${prop(`launch-gate: ${s.name}`)}` : ` title=${prop(`launch-gate: ${s.name}`)}`;
      return `::${s.call === 'no-go' ? 'error' : 'warning'}${loc}::${esc(`${s.summary}${s.fix ? `. ${s.fix}` : ''}`)}`;
    })
    .join('\n');
}

/**
 * @param {import('./gate.js').Report} r
 * @param {string} format
 * @param {boolean} color
 */
export function render(r, format, color) {
  switch (format) {
    case 'json': return `${JSON.stringify(r, null, 2)}\n`;
    case 'md': return renderMarkdown(r);
    case 'html': return renderHtml(r);
    case 'sarif': return `${JSON.stringify(renderSarif(r), null, 2)}\n`;
    case 'github': return `${githubAnnotations(r)}\n`;
    default: return renderTerminal(r, { color });
  }
}

/** @param {string} file @param {string} data */
function write(file, data) {
  mkdirSync(dirname(resolve(file)), { recursive: true });
  writeFileSync(file, data);
}

/**
 * Write every artifact into a directory.
 * @param {import('./gate.js').Report} r
 * @param {string} dir
 */
export function writeAll(r, dir) {
  mkdirSync(dir, { recursive: true });
  write(join(dir, 'report.html'), renderHtml(r));
  write(join(dir, 'report.md'), renderMarkdown(r));
  write(join(dir, 'report.json'), `${JSON.stringify(r, null, 2)}\n`);
  write(join(dir, 'report.sarif'), `${JSON.stringify(renderSarif(r), null, 2)}\n`);
  write(join(dir, 'card.svg'), renderCard(r));
  write(join(dir, 'badge.json'), `${JSON.stringify(badgeEndpoint(r))}\n`);
  write(join(dir, 'terminal.txt'), renderTerminal(r, { color: false }));
}

/** @param {string} dir */
async function loadChecks(dir) {
  for (const f of readdirSync(dir).filter((n) => /\.m?js$/.test(n)).sort()) {
    const mod = await import(pathToFileURL(resolve(dir, f)).href);
    register(mod.default);
  }
}

/**
 * @param {string[]} argv
 * @param {{ env?: Record<string, string | undefined>, stdout?: (s: string) => void, stderr?: (s: string) => void, fetchImpl?: typeof fetch }} [io]
 * @returns {Promise<number>}
 */
export async function main(argv, io = {}) {
  const env = io.env ?? process.env;
  const out = io.stdout ?? ((s) => process.stdout.write(s));
  const err = io.stderr ?? ((s) => process.stderr.write(s));
  let a;
  try {
    a = parseArgs(argv);
  } catch (e) {
    err(`launch-gate: ${/** @type {Error} */ (e).message}\nRun launch-gate --help for usage.\n`);
    return 2;
  }
  if (a.help) {
    out(`${HELP}\n`);
    return 0;
  }
  if (a.version) {
    out(`${VERSION}\n`);
    return 0;
  }
  const color = a.color && !env.NO_COLOR && env.TERM !== 'dumb' && (io.stdout ? false : !!process.stdout.isTTY);
  try {
    if (a.checksDir) await loadChecks(a.checksDir);
    if (a.cmd === 'list-checks') {
      for (const c of REGISTRY.values()) {
        out(`${c.type}\n  ${c.description}\n`);
        for (const [k, v] of Object.entries(c.fields)) out(`    ${k.padEnd(14)}${v}\n`);
        out('\n');
      }
      out('Every check also takes name, id and required (default true; false makes a failure a HOLD).\n');
      return 0;
    }
    if (a.cmd === 'init') {
      const root = resolve(a.dir || '.');
      const file = join(root, 'launch.yml');
      if (existsSync(file)) {
        err(`launch-gate: ${file} already exists\n`);
        return 2;
      }
      writeFileSync(file, starterConfig(root, { name: a.name }));
      out(`Wrote ${file}. Edit it, then run: launch-gate check ${a.dir || '.'}\n`);
      return 0;
    }
    const demo = a.cmd === 'demo';
    if (!a.cmd && !a.dir && !a.config) {
      out(`${HELP}\n`);
      return 2;
    }
    const root = resolve(demo ? DEMO_DIR : a.dir || '.');
    const configFile = a.config ? resolve(a.config) : findConfig(root);
    if (!configFile) throw new ConfigError(`no launch.yml in ${root}. Create one with: launch-gate init`);
    const launch = loadConfig(configFile, { tag: a.tag, env: demo ? {} : env, root });
    const nowStr = a.now || (demo ? DEMO_NOW : '');
    const now = nowStr ? parseWhen(nowStr) : new Date();
    if (!now) throw new ConfigError(`--now "${nowStr}" is not a date`);
    const report = runGate(launch, { root, now, strict: a.strict, version: VERSION });
    if (a.llm) {
      if (a.dryRun) {
        const p = detectProvider(env);
        err(`launch-gate: --llm --dry-run. Would send to ${p ? `${p.name} (${p.model})` : 'no provider (none configured)'}:\n\n${payload(report)}\n\n`);
      } else await addNote(report, { env, fetchImpl: io.fetchImpl, log: (s) => err(`${s}\n`) });
    }
    if (a.out) writeAll(report, a.out);
    if (a.html) write(a.html, renderHtml(report));
    if (a.card) write(a.card, renderCard(report));
    if (a.md) write(a.md, renderMarkdown(report));
    if (typeof a.badge === 'string') write(a.badge, `${JSON.stringify(badgeEndpoint(report))}\n`);
    if (a.summary && env.GITHUB_STEP_SUMMARY) appendFileSync(env.GITHUB_STEP_SUMMARY, renderMarkdown(report));
    if (env.GITHUB_OUTPUT && !demo) appendFileSync(env.GITHUB_OUTPUT, `verdict=${report.verdict}\nreadiness=${report.counts.go}/${report.counts.total}\ngo=${report.counts.go}\nhold=${report.counts.hold}\nno-go=${report.counts.nogo}\n`);
    const text = render(report, a.format, color);
    if (a.output) write(a.output, text);
    else out(text);
    if (a.badge === true) out(`${badgeMarkdown(report)}\n`);
    if (demo && a.format === 'terminal' && !a.output) out(`Demo: examples/team-invites, clock fixed at ${DEMO_NOW}.\nWrite every artifact with: launch-gate demo --out demo-out\n`);
    // The demo always exits 0: it shows a no-go on purpose.
    return demo ? 0 : exitCode(report, { failUnder: a.failUnder });
  } catch (e) {
    if (e instanceof ConfigError || /launch\.yml line/.test(String(/** @type {Error} */ (e).message))) {
      err(`launch-gate: ${/** @type {Error} */ (e).message}\n`);
      return 2;
    }
    throw e;
  }
}
