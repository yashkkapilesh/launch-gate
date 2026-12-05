// Generic: a file (status page note, legal review, pricing page...) exists and is not empty.

import { list } from './util.js';

/** @type {import('./util.js').CheckType} */
export default {
  type: 'file-exists',
  title: 'File exists',
  description: 'Every listed file exists and is not empty.',
  fields: { path: 'file or list of files (required)' },
  run(check, { ws }) {
    const files = list(check.path ?? check.paths);
    if (!files.length) return { outcome: 'fail', summary: 'No path configured', fix: 'Add `path:` to this check.' };
    const missing = files.filter((f) => !(ws.isDir(f) || (ws.read(f) ?? '').trim()));
    if (missing.length) return { outcome: 'fail', summary: `${missing.join(', ')} ${missing.length === 1 ? 'is' : 'are'} missing or empty`, evidence: missing.map((file) => ({ file })), fix: `Add ${missing.join(', ')}.` };
    return { outcome: 'pass', summary: files.length === 1 ? `${files[0]} exists` : `${files.length} files exist`, evidence: files.slice(0, 3).map((file) => ({ file })) };
  },
};
