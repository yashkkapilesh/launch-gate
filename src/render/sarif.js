// SARIF 2.1.0: one result per NO-GO (error) or HOLD (warning) station, located at its first evidence file.

/**
 * @param {import('../gate.js').Report} r
 */
export function renderSarif(r) {
  const failing = r.stations.filter((s) => s.call !== 'go');
  const types = [...new Set(r.stations.map((s) => s.type))];
  return {
    $schema: 'https://json.schemastore.org/sarif-2.1.0.json',
    version: '2.1.0',
    runs: [
      {
        tool: { driver: { name: 'launch-gate', version: r.toolVersion, informationUri: 'https://github.com/yashkkapilesh/launch-gate', rules: types.map((t) => ({ id: t, name: t, shortDescription: { text: `launch-gate ${t} check` } })) } },
        results: failing.map((s) => {
          const ev = s.evidence[0];
          return {
            ruleId: s.type,
            level: s.call === 'no-go' ? 'error' : 'warning',
            message: { text: `${s.name}: ${s.summary}${s.fix ? `. ${s.fix}` : ''}` },
            locations: [{ physicalLocation: { artifactLocation: { uri: ev?.file || r.launch.config.split(/[\\/]/).pop() || 'launch.yml' }, ...(ev?.line ? { region: { startLine: ev.line } } : {}) } }],
          };
        }),
      },
    ],
  };
}
