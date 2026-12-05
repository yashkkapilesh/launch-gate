// Safe, read-only access to the repository being gated. Every path is resolved inside
// the root (no "..", no absolute paths, no symlink escapes), files are size-capped and
// directory walks skip vendored and generated folders.

import { existsSync, lstatSync, readdirSync, readFileSync, realpathSync, statSync } from 'node:fs';
import { isAbsolute, join, relative, resolve, sep } from 'node:path';

export const MAX_FILE_BYTES = 2 * 1024 * 1024;
export const MAX_WALK_FILES = 20000;
const SKIP_DIRS = new Set(['node_modules', '.git', 'dist', 'build', 'coverage', 'vendor', '.next', '.venv', '__pycache__', 'target']);
const BINARY = /\.(png|jpe?g|gif|webp|ico|pdf|zip|gz|tgz|woff2?|ttf|otf|mp4|mov|wasm|jar|class|exe|dll|so|dylib|bin|lock)$/i;

export class Workspace {
  /** @param {string} root */
  constructor(root) {
    this.root = realpathSync(resolve(root));
    /** @type {Map<string, string | null>} */
    this.cache = new Map();
  }

  /**
   * Absolute path for a repo-relative path, or null when it leaves the root.
   * @param {string} rel
   */
  abs(rel) {
    const p = String(rel ?? '').replace(/\\/g, '/');
    if (!p || isAbsolute(p) || /^[a-zA-Z]:/.test(p) || p.split('/').includes('..')) return null;
    const full = resolve(this.root, p);
    if (full !== this.root && !full.startsWith(this.root + sep)) return null;
    if (existsSync(full)) {
      const real = realpathSync(full);
      if (real !== this.root && !real.startsWith(this.root + sep)) return null;
    }
    return full;
  }

  /** @param {string} rel */
  exists(rel) {
    const a = this.abs(rel);
    return !!a && existsSync(a);
  }

  /** @param {string} rel */
  isDir(rel) {
    const a = this.abs(rel);
    return !!a && existsSync(a) && statSync(a).isDirectory();
  }

  /**
   * File text, or null when missing, outside the root, a directory, binary or too large.
   * @param {string} rel
   */
  read(rel) {
    const key = String(rel).replace(/\\/g, '/').replace(/^\.\//, '');
    if (this.cache.has(key)) return /** @type {string | null} */ (this.cache.get(key));
    let text = null;
    const a = this.abs(key);
    if (a && existsSync(a)) {
      const st = statSync(a);
      if (st.isFile() && st.size <= MAX_FILE_BYTES && !BINARY.test(a)) {
        const buf = readFileSync(a);
        text = buf.includes(0) ? null : buf.toString('utf8');
      }
    }
    this.cache.set(key, text);
    return text;
  }

  /**
   * Repo-relative posix paths of files under the given paths (files or directories).
   * @param {string[]} paths
   */
  files(paths) {
    /** @type {string[]} */
    const out = [];
    const seen = new Set();
    /** @param {string} abs */
    const walk = (abs) => {
      if (out.length >= MAX_WALK_FILES) return;
      let st;
      try {
        st = lstatSync(abs);
      } catch {
        return;
      }
      if (st.isSymbolicLink()) return;
      if (st.isDirectory()) {
        for (const name of readdirSync(abs).sort()) if (!SKIP_DIRS.has(name)) walk(join(abs, name));
      } else if (st.isFile() && !BINARY.test(abs)) {
        const rel = relative(this.root, abs).split(sep).join('/');
        if (!seen.has(rel)) {
          seen.add(rel);
          out.push(rel);
        }
      }
    };
    for (const p of paths.length ? paths : ['.']) {
      const a = p === '.' ? this.root : this.abs(p);
      if (a) walk(a);
    }
    return out;
  }

  /**
   * Find lines matching a RegExp across files. Lines are capped at 2000 characters.
   * @param {RegExp} re
   * @param {string[]} paths
   * @param {number} [limit]
   * @returns {{ file: string, line: number, text: string }[]}
   */
  grep(re, paths, limit = 50) {
    /** @type {{ file: string, line: number, text: string }[]} */
    const hits = [];
    for (const f of this.files(paths)) {
      const text = this.read(f);
      if (text == null) continue;
      const lines = text.split(/\r?\n/);
      for (let i = 0; i < lines.length; i++) {
        const l = lines[i].length > 2000 ? lines[i].slice(0, 2000) : lines[i];
        re.lastIndex = 0;
        if (re.test(l)) {
          hits.push({ file: f, line: i + 1, text: l.trim().slice(0, 200) });
          if (hits.length >= limit) return hits;
        }
      }
    }
    return hits;
  }
}

/** Escape a literal for use inside a RegExp. @param {string} s */
export const escapeRe = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
