#!/usr/bin/env node
// Zero-dependency lint: syntax-checks every JS file and bans dangerous APIs in src/.
// Only src/git.js may start a process (read-only git with an argument array, no shell).

import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const SKIP = new Set(['node_modules', '.git', 'output', 'examples']);
/** @type {string[]} */
const files = [];
/** @param {string} dir */
function walk(dir) {
  for (const name of readdirSync(dir)) {
    if (SKIP.has(name)) continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p);
    else if (/\.(c|m)?js$/.test(name)) files.push(p);
  }
}
walk(root);

const banned = [/\beval\s*\(/, /\bnew\s+Function\s*\(/, /child_process/, /\bexecSync\b/, /shell:\s*true/];
let failed = 0;
for (const f of files) {
  const rel = relative(root, f).split(sep).join('/');
  try {
    execFileSync(process.execPath, ['--check', f], { stdio: 'pipe' });
  } catch (err) {
    failed++;
    console.error(`Syntax error in ${rel}:\n${/** @type {any} */ (err).stderr}`);
  }
  if (!rel.startsWith('src/')) continue;
  const src = readFileSync(f, 'utf8');
  for (const re of banned) {
    if (re.source === 'child_process' && rel === 'src/git.js') continue;
    if (re.test(src)) {
      failed++;
      console.error(`Banned API ${re} in ${rel}`);
    }
  }
  if (/claude-|gpt-|llama/.test(src) && rel !== 'src/llm.js') {
    failed++;
    console.error(`Model identifier outside src/llm.js in ${rel}`);
  }
}
if (failed) {
  console.error(`lint: ${failed} problem(s)`);
  process.exit(1);
}
console.log(`lint: ${files.length} files OK`);
