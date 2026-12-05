// A small, safe YAML subset parser for launch.yml. No tags, anchors, aliases or code:
// block mappings, block sequences, flow sequences ([a, b]), quoted and plain scalars,
// numbers, booleans, null, comments and literal/folded block scalars (| and >).
// Anything outside the subset is a clear error with a line number, never a guess.

export class YamlError extends Error {
  /** @param {string} message @param {number} line */
  constructor(message, line) {
    super(`launch.yml line ${line}: ${message}`);
    this.line = line;
  }
}

/** @typedef {{ indent: number, text: string, line: number }} Line */

/**
 * Strip a trailing comment that is outside quotes.
 * @param {string} s
 */
export function stripComment(s) {
  let q = '';
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q) {
      if (c === '\\' && q === '"') i++;
      else if (c === q) q = '';
    } else if (c === '"' || c === "'") {
      if (i === 0 || /[\s:[,-]/.test(s[i - 1])) q = c;
    } else if (c === '#' && (i === 0 || /\s/.test(s[i - 1]))) return s.slice(0, i).trimEnd();
  }
  return s.trimEnd();
}

/**
 * Parse one scalar.
 * @param {string} raw
 * @param {number} line
 * @returns {unknown}
 */
export function scalar(raw, line) {
  const s = raw.trim();
  if (s === '' || s === '~' || s === 'null') return null;
  if (s === 'true' || s === 'yes') return true;
  if (s === 'false' || s === 'no') return false;
  if (/^-?\d+(\.\d+)?$/.test(s) && !/^-?0\d/.test(s)) return Number(s);
  if (s.startsWith('"')) {
    if (!s.endsWith('"') || s.length < 2) throw new YamlError('unterminated double-quoted string', line);
    try {
      return JSON.parse(s);
    } catch {
      throw new YamlError('invalid escape in double-quoted string', line);
    }
  }
  if (s.startsWith("'")) {
    if (!s.endsWith("'") || s.length < 2) throw new YamlError('unterminated single-quoted string', line);
    return s.slice(1, -1).replace(/''/g, "'");
  }
  if (s.startsWith('[')) return flowSeq(s, line);
  if (s === '{}') return {};
  if (s.startsWith('{')) throw new YamlError('flow mappings ({ a: b }) are not supported; use an indented block', line);
  if (/^[&*!]/.test(s)) throw new YamlError('anchors, aliases and tags are not supported', line);
  return s;
}

/**
 * @param {string} s
 * @param {number} line
 */
function flowSeq(s, line) {
  if (!s.endsWith(']')) throw new YamlError('unterminated flow sequence', line);
  const body = s.slice(1, -1).trim();
  if (!body) return [];
  /** @type {string[]} */
  const parts = [];
  let cur = '';
  let q = '';
  for (let i = 0; i < body.length; i++) {
    const c = body[i];
    if (q) {
      cur += c;
      if (c === '\\' && q === '"') cur += body[++i] ?? '';
      else if (c === q) q = '';
    } else if (c === '"' || c === "'") {
      q = c;
      cur += c;
    } else if (c === '[' || c === '{') throw new YamlError('nested flow collections are not supported', line);
    else if (c === ',') {
      parts.push(cur);
      cur = '';
    } else cur += c;
  }
  if (q) throw new YamlError('unterminated string in flow sequence', line);
  parts.push(cur);
  return parts.map((p) => scalar(p, line));
}

/**
 * Split "key: value" at the first colon followed by space or end, outside quotes.
 * @param {string} s
 * @returns {[string, string] | null}
 */
function splitKey(s) {
  let q = '';
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q) {
      if (c === q) q = '';
    } else if ((c === '"' || c === "'") && i === 0) q = c;
    else if (c === ':' && (i + 1 === s.length || s[i + 1] === ' ')) {
      let key = s.slice(0, i).trim();
      if (/^(["']).*\1$/.test(key)) key = key.slice(1, -1);
      return [key, s.slice(i + 1).trim()];
    }
  }
  return null;
}

/**
 * Parse YAML text into plain objects.
 * @param {string} text
 * @returns {unknown}
 */
export function parseYaml(text) {
  const src = String(text).replace(/^﻿/, '').split(/\r?\n/);
  /** @type {Line[]} */
  const lines = [];
  /** @type {Map<number, string[]>} raw lines for block scalars, by index into lines */
  for (let i = 0; i < src.length; i++) {
    const rawLine = src[i];
    if (/^\t/.test(rawLine) || /^ *\t/.test(rawLine)) throw new YamlError('tabs are not allowed for indentation', i + 1);
    if (rawLine.trim() === '---' || rawLine.trim() === '...') continue;
    const text2 = stripComment(rawLine);
    if (!text2.trim()) {
      lines.push({ indent: -1, text: '', line: i + 1 });
      continue;
    }
    lines.push({ indent: text2.length - text2.trimStart().length, text: text2.trim(), line: i + 1, raw: rawLine });
  }
  let pos = 0;

  const skipBlank = () => {
    while (pos < lines.length && lines[pos].indent < 0) pos++;
  };

  /**
   * Read a literal (|) or folded (>) block more indented than parent.
   * @param {number} parent
   * @param {string} style
   */
  const blockScalar = (parent, style) => {
    /** @type {string[]} */
    const out = [];
    let base = -1;
    while (pos < lines.length) {
      const l = /** @type {any} */ (lines[pos]);
      if (l.indent < 0) {
        out.push('');
        pos++;
        continue;
      }
      if (l.indent <= parent) break;
      if (base < 0) base = l.indent;
      out.push(String(l.raw).slice(base).trimEnd());
      pos++;
    }
    while (out.length && !out[out.length - 1]) out.pop();
    if (style.startsWith('|')) return out.join('\n') + (style === '|-' ? '' : '\n');
    return out.join('\n').replace(/([^\n])\n(?=[^\n])/g, '$1 ').replace(/\n\n/g, '\n') + (style === '>-' ? '' : '\n');
  };

  /**
   * @param {string} rest value text after "key:" or "- "
   * @param {number} indent indent of the owning line
   * @param {number} line
   */
  const valueAfter = (rest, indent, line) => {
    if (rest === '' ) {
      skipBlank();
      if (pos < lines.length && lines[pos].indent > indent) return node(lines[pos].indent);
      if (pos < lines.length && lines[pos].indent === indent && lines[pos].text.startsWith('- ')) return node(indent);
      return null;
    }
    if (/^[|>][-+]?$/.test(rest)) return blockScalar(indent, rest);
    return scalar(rest, line);
  };

  /** @param {number} indent */
  const node = (indent) => {
    skipBlank();
    const first = lines[pos];
    if (first.text === '-' || first.text.startsWith('- ')) return seq(indent);
    return map(indent);
  };

  /** @param {number} indent */
  const seq = (indent) => {
    /** @type {unknown[]} */
    const out = [];
    while (true) {
      skipBlank();
      if (pos >= lines.length) break;
      const l = lines[pos];
      if (l.indent < indent) break;
      if (l.indent > indent) throw new YamlError('unexpected indentation', l.line);
      if (!(l.text === '-' || l.text.startsWith('- '))) break;
      pos++;
      const rest = l.text === '-' ? '' : l.text.slice(2).trim();
      const kv = rest && !/^["'[]/.test(rest) ? splitKey(rest) : null;
      if (kv) {
        // "- key: value" starts a mapping whose other keys are indented to the key column.
        const col = l.indent + 2 + (l.text.slice(2).length - l.text.slice(2).trimStart().length);
        lines.splice(pos, 0, { indent: col, text: rest, line: l.line, raw: ' '.repeat(col) + rest });
        out.push(map(col));
      } else out.push(valueAfter(rest, l.indent, l.line));
    }
    return out;
  };

  /** @param {number} indent */
  const map = (indent) => {
    /** @type {Record<string, unknown>} */
    const out = {};
    while (true) {
      skipBlank();
      if (pos >= lines.length) break;
      const l = lines[pos];
      if (l.indent < indent) break;
      if (l.indent > indent) throw new YamlError('unexpected indentation', l.line);
      if (l.text.startsWith('- ')) break;
      const kv = splitKey(l.text);
      if (!kv) throw new YamlError(`expected "key: value", got "${l.text.slice(0, 40)}"`, l.line);
      const [key, rest] = kv;
      if (key === '__proto__' || key === 'constructor' || key === 'prototype') throw new YamlError(`key "${key}" is not allowed`, l.line);
      if (Object.prototype.hasOwnProperty.call(out, key)) throw new YamlError(`duplicate key "${key}"`, l.line);
      pos++;
      out[key] = valueAfter(rest, l.indent, l.line);
    }
    return out;
  };

  skipBlank();
  if (pos >= lines.length) return null;
  const root = node(lines[pos].indent);
  skipBlank();
  if (pos < lines.length) throw new YamlError('unexpected content (check indentation)', lines[pos].line);
  return root;
}
