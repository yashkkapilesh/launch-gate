import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

/** Make a temp repo from { path: content }. @param {Record<string, string>} files */
export function repo(files) {
  const root = mkdtempSync(join(tmpdir(), 'launch-gate-'));
  for (const [p, c] of Object.entries(files)) {
    mkdirSync(dirname(join(root, p)), { recursive: true });
    writeFileSync(join(root, p), c);
  }
  return root;
}
