import { readFileSync } from 'node:fs';

/** Package version, read once. */
export const VERSION = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version;
