// What bpmnlint finds in the example diagrams, with the .bpmnlintrc of this
// repository. A diagram in examples/invalid/ stands for one rule: if another
// rule reports it too, it no longer shows that this rule works.
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { BpmnModdle } from 'bpmn-moddle';
import { describe, expect, it } from 'vitest';
import descriptor from '../../src/moddle/medical-terminology.json';
import { findDiagrams } from '../../../tools/lib/diagrams.mjs';
import { lintPluginRules, ownLintPlugin } from '../../../tools/lib/lint-plugins.mjs';

const repoRoot = fileURLToPath(new URL('../../../', import.meta.url));
const read = file => readFileSync(join(repoRoot, file), 'utf8');
const diagrams = dir => findDiagrams(dir, { cwd: repoRoot });

// bpmnlint looks for the lint plugin from the root of the repository.
const require = createRequire(join(repoRoot, 'package.json'));
const { Linter } = require('bpmnlint');
const NodeResolver = require('bpmnlint/lib/resolver/node-resolver');
const config = JSON.parse(read('.bpmnlintrc'));

const REJECTED_BY = {
  'examples/invalid/missing-id.bpmn': 'terminology/annotation-requires-id',
  'examples/invalid/old-namespace.bpmn': 'terminology/no-unrecognized-extension-elements'
};

/** The rules that report something, each with the categories of its reports. */
async function lint(file) {
  const { rootElement, warnings } = await new BpmnModdle({ mt: descriptor }).fromXML(read(file));
  expect(warnings).toEqual([]);
  // A linter of its own for each diagram: some rules remember the ids they have seen.
  const results = await new Linter({ config, resolver: new NodeResolver({ require }) }).lint(rootElement);
  return Object.fromEntries(
    Object.entries(results).map(([rule, reports]) => [rule, [...new Set(reports.map(({ category }) => category))]])
  );
}

describe('invalid examples', () => {
  it('are all listed here with the rule that rejects them', () => {
    expect(Object.keys(REJECTED_BY).sort()).toEqual(diagrams('examples/invalid').sort());
  });

  it('exist for every rule of the lint plugin', () => {
    expect(Object.values(REJECTED_BY)).toEqual(expect.arrayContaining(lintPluginRules(ownLintPlugin())));
  });

  it.each(Object.entries(REJECTED_BY))('%s is rejected by %s and no other rule', async (file, rule) => {
    expect(await lint(file)).toEqual({ [rule]: ['error'] });
  });
});

it.each([...diagrams('examples/valid'), 'demo/public/sample.bpmn'])('%s has no finding', async file => {
  expect(await lint(file)).toEqual({});
});
