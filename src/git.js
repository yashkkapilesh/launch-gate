// The only module that starts a process: read-only `git` calls with an argument array
// (never a shell), a timeout and a size cap. Used by the docs check's `changed_since`.

import { execFileSync } from 'node:child_process';

/**
 * Files changed between a ref and HEAD (plus uncommitted changes), or null when git is unavailable.
 * @param {string} root
 * @param {string} ref
 * @returns {string[] | null}
 */
export function changedFiles(root, ref) {
  if (!/^[\w./@^~-]{1,200}$/.test(ref) || ref.startsWith('-')) return null;
  const run = (/** @type {string[]} */ args) =>
    execFileSync('git', args, { cwd: root, encoding: 'utf8', timeout: 15000, maxBuffer: 8 * 1024 * 1024, stdio: ['ignore', 'pipe', 'ignore'] });
  try {
    const prefix = run(['rev-parse', '--show-prefix']).trim();
    const committed = run(['diff', '--name-only', `${ref}...HEAD`, '--', '.']);
    const working = run(['diff', '--name-only', 'HEAD', '--', '.']);
    return [...new Set(`${committed}\n${working}`.split('\n').filter(Boolean))].map((f) => (prefix && f.startsWith(prefix) ? f.slice(prefix.length) : f));
  } catch {
    return null;
  }
}
