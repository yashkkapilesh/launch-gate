// Registry of check types. Add a module here (or load one with --checks-dir) to add a station.

import changelog from './changelog.js';
import docs from './docs.js';
import featureFlag from './feature-flag.js';
import fileExists from './file-exists.js';
import grep from './grep.js';
import owners from './owners.js';
import rollbackPlan from './rollback-plan.js';
import supportMacros from './support-macros.js';
import tests from './tests.js';
import trackingEvents from './tracking-events.js';

/** @type {Map<string, import('./util.js').CheckType>} */
export const REGISTRY = new Map(
  [featureFlag, trackingEvents, docs, changelog, supportMacros, rollbackPlan, owners, tests, fileExists, grep].map((c) => [c.type, c]),
);

/**
 * Register an extra check type (from --checks-dir).
 * @param {import('./util.js').CheckType} c
 */
export function register(c) {
  if (!c || typeof c.type !== 'string' || typeof c.run !== 'function') throw new Error('a check module must default-export { type, title, run }');
  if (!/^[a-z][a-z0-9-]{1,40}$/.test(c.type)) throw new Error(`invalid check type "${c.type}"`);
  REGISTRY.set(c.type, { title: c.type, description: '', fields: {}, ...c });
}
