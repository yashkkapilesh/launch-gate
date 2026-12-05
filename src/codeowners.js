// CODEOWNERS parsing and matching (GitHub semantics: the last matching rule wins).

/** @typedef {{ pattern: string, owners: string[], line: number, re: RegExp }} OwnerRule */

/**
 * Convert a CODEOWNERS / gitignore-style pattern to a RegExp over repo-relative posix paths.
 * @param {string} pattern
 */
export function patternToRegExp(pattern) {
  let p = pattern.trim();
  const anchored = p.startsWith('/') || p.slice(0, -1).includes('/');
  p = p.replace(/^\//, '');
  const dirOnly = p.endsWith('/');
  if (dirOnly) p = p.slice(0, -1);
  let re = '';
  for (let i = 0; i < p.length; i++) {
    const c = p[i];
    if (c === '*') {
      if (p[i + 1] === '*') {
        if (p[i + 2] === '/') {
          re += '(?:.*/)?';
          i += 2;
        } else {
          re += '.*';
          i++;
        }
      } else re += '[^/]*';
    } else if (c === '?') re += '[^/]';
    else re += c.replace(/[.+^${}()|[\]\\]/g, '\\$&');
  }
  const prefix = anchored ? '^' : '^(?:.*/)?';
  // A pattern matches the path itself or anything beneath it.
  return new RegExp(`${prefix}${re}${dirOnly ? '/' : '(?:/|$)'}`);
}

/**
 * @param {string} text
 * @returns {OwnerRule[]}
 */
export function parseCodeowners(text) {
  /** @type {OwnerRule[]} */
  const rules = [];
  String(text)
    .split(/\r?\n/)
    .forEach((raw, i) => {
      const l = raw.replace(/(^|\s)#.*$/, '').trim();
      if (!l || l.startsWith('[')) return;
      const [pattern, ...owners] = l.split(/\s+/);
      rules.push({ pattern, owners, line: i + 1, re: patternToRegExp(pattern) });
    });
  return rules;
}

/**
 * The rule that owns a path (last match wins), or null.
 * @param {OwnerRule[]} rules
 * @param {string} path
 */
export function ownerOf(rules, path) {
  const p = String(path).replace(/^\.?\//, '');
  let hit = null;
  for (const r of rules) if (r.re.test(p) || r.re.test(`${p.replace(/\/$/, '')}/`)) hit = r;
  return hit;
}
