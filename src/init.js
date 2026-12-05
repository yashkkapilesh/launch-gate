// `launch-gate init`: write a starter launch.yml from what the repo already has.

import { Workspace } from './workspace.js';

/**
 * @param {string} root
 * @param {{ name?: string }} [o]
 */
export function starterConfig(root, o = {}) {
  const ws = new Workspace(root);
  const has = (/** @type {string} */ p) => ws.exists(p);
  const codeowners = ['.github/CODEOWNERS', 'CODEOWNERS', 'docs/CODEOWNERS'].find(has);
  const src = ['src', 'lib', 'app'].find((d) => ws.isDir(d)) ?? 'src';
  const name = o.name || 'My feature';
  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'feature';
  const flag = slug.replace(/-/g, '_');
  return `# launch-gate checklist. Docs: https://github.com/yashkkapilesh/launch-gate
launch: ${name}
version: auto            # from the release tag, else package.json
# launch_at: 2027-01-15T17:00:00Z

checks:
  - type: feature-flag
    flag: ${flag}
    paths: [${src}]

  - type: tracking-events
    events: [${flag}_viewed, ${flag}_used]
    paths: [${src}]

  - type: docs
    path: docs/${slug}.md

  - type: changelog
    file: ${has('CHANGELOG.md') ? 'CHANGELOG.md' : 'CHANGELOG.md   # not found yet'}

  - type: support-macros
    path: support/macros/${slug}.md

  - type: rollback-plan
    path: docs/rollback/${slug}.md

  - type: owners
    paths: [${src}/]${codeowners ? `\n    codeowners: ${codeowners}` : ''}

  - type: tests
    report: test-results/junit.xml
`;
}
