// Load and validate launch.yml (or launch.json).

import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { REGISTRY } from './checks/index.js';
import { parseYaml } from './yaml.js';
import { parseWhen } from './time.js';

export const CONFIG_NAMES = ['launch.yml', 'launch.yaml', '.github/launch.yml', 'launch.json'];
export const MAX_CONFIG_BYTES = 256 * 1024;

export class ConfigError extends Error {}

/**
 * @typedef {{ id: string, type: string, name: string, required: boolean, options: Record<string, any> }} CheckSpec
 * @typedef {{ name: string, version: string, versionSource: string, at: Date | null, owner: string, checks: CheckSpec[], file: string }} Launch
 */

/**
 * Find the config file in a repo root.
 * @param {string} root
 */
export function findConfig(root) {
  for (const n of CONFIG_NAMES) if (existsSync(join(root, n))) return join(root, n);
  return null;
}

/**
 * Resolve `version: auto` from a release tag (GITHUB_REF / --tag) or package.json.
 * @param {unknown} v
 * @param {{ tag?: string, env?: Record<string, string | undefined>, root?: string }} o
 * @returns {{ version: string, source: string }}
 */
export function resolveVersion(v, o = {}) {
  const env = o.env ?? {};
  const tag = o.tag || (env.GITHUB_REF?.startsWith('refs/tags/') ? env.GITHUB_REF.slice(10) : '');
  if (tag) return { version: tag.replace(/^v/, ''), source: `tag ${tag}` };
  if (v != null && v !== '' && v !== 'auto') return { version: String(v).replace(/^v/, ''), source: 'launch.yml' };
  if (o.root && existsSync(join(o.root, 'package.json'))) {
    try {
      const pkg = JSON.parse(readFileSync(join(o.root, 'package.json'), 'utf8'));
      if (pkg.version) return { version: String(pkg.version), source: 'package.json' };
    } catch {
      /* fall through */
    }
  }
  return { version: '', source: 'none' };
}

/**
 * Validate parsed config data.
 * @param {unknown} data
 * @param {{ file?: string, tag?: string, env?: Record<string, string | undefined>, root?: string }} [o]
 * @returns {Launch}
 */
export function normalizeConfig(data, o = {}) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw new ConfigError('launch.yml must be a mapping with `launch:` and `checks:`');
  const d = /** @type {Record<string, any>} */ (data);
  if (!Array.isArray(d.checks) || !d.checks.length) throw new ConfigError('launch.yml needs a non-empty `checks:` list');
  if (d.checks.length > 60) throw new ConfigError('launch.yml has more than 60 checks');
  const at = d.launch_at ?? d.date ?? null;
  const when = parseWhen(at);
  if (at != null && !when) throw new ConfigError(`launch_at "${at}" is not a date (use 2026-12-10 or 2026-12-10T17:00Z)`);
  const ids = new Set();
  const checks = d.checks.map((c, i) => {
    if (!c || typeof c !== 'object' || Array.isArray(c)) throw new ConfigError(`check ${i + 1} must be a mapping with a \`type:\``);
    const type = String(c.type ?? '');
    const def = REGISTRY.get(type);
    if (!def) throw new ConfigError(`check ${i + 1}: unknown type "${type}". Known types: ${[...REGISTRY.keys()].join(', ')}`);
    let id = String(c.id ?? type);
    for (let n = 2; ids.has(id); n++) id = `${c.id ?? type}-${n}`;
    ids.add(id);
    const { type: _t, id: _i, name, required, ...options } = c;
    return { id, type, name: String(name ?? def.title).slice(0, 80), required: required !== false && required !== 'false', options };
  });
  const v = resolveVersion(d.version, o);
  return { name: String(d.launch ?? d.name ?? 'Untitled launch').slice(0, 120), version: v.version, versionSource: v.source, at: when, owner: String(d.owner ?? ''), checks, file: o.file ?? '' };
}

/**
 * Parse config text (YAML or JSON).
 * @param {string} text
 * @param {string} file
 */
export function parseConfigText(text, file = 'launch.yml') {
  const t = String(text).trim();
  if (/\.json$/i.test(file) || t.startsWith('{')) {
    try {
      return JSON.parse(t);
    } catch (e) {
      throw new ConfigError(`${file} is not valid JSON: ${/** @type {Error} */ (e).message}`);
    }
  }
  try {
    return parseYaml(text);
  } catch (e) {
    throw new ConfigError(/** @type {Error} */ (e).message);
  }
}

/**
 * @param {string} file
 * @param {{ tag?: string, env?: Record<string, string | undefined>, root?: string }} [o]
 */
export function loadConfig(file, o = {}) {
  if (!existsSync(file)) throw new ConfigError(`${file} not found`);
  if (statSync(file).size > MAX_CONFIG_BYTES) throw new ConfigError(`${file} is larger than 256 KB`);
  return normalizeConfig(parseConfigText(readFileSync(file, 'utf8'), file), { ...o, file });
}
