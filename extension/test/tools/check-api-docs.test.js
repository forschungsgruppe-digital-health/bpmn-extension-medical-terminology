import { afterEach, describe, expect, it } from 'vitest';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { checkApiDocs, scanGeneratedApiDocs } from '../../../tools/check-api-docs.mjs';

const tempDirs = [];

function createFixture(files) {
  const root = mkdtempSync(join(tmpdir(), 'api-docs-gate-'));
  tempDirs.push(root);
  for (const [name, content] of Object.entries(files)) {
    const target = join(root, name);
    mkdirSync(join(target, '..'), { recursive: true });
    writeFileSync(target, content);
  }
  return root;
}

afterEach(() => {
  for (const root of tempDirs.splice(0)) rmSync(root, { recursive: true, force: true });
});

describe('checkApiDocs', () => {
  it('flags missing summaries, empty-object parameters, and untyped any in generated pages', () => {
    const outDir = createFixture({
      'index.md': '# Overview\n',
      'functions/noSummary.md': [
        '---',
        'title: "noSummary"',
        '---',
        '',
        '```ts',
        'function noSummary(config?): any;',
        '```',
        '',
        'Defined in: [src/foo.js:1](https://example.org)',
        '',
        '## Parameters',
        '',
        '| Parameter | Type |',
        '| ------ | ------ |',
        '| `config` | \\{ \\} |'
      ].join('\n'),
      'functions/wellTyped.md': [
        '---',
        'title: "wellTyped"',
        '---',
        '',
        '```ts',
        'function wellTyped(config?): TerminologyServices;',
        '```',
        '',
        'Defined in: [src/bar.js:1](https://example.org)',
        '',
        'Build default terminology services.',
        '',
        '## Parameters',
        '',
        '| Parameter | Type |',
        '| ------ | ------ |',
        '| `config?` | `DefaultTerminologyConfig` |'
      ].join('\n')
    });

    const quality = scanGeneratedApiDocs(outDir);

    expect(quality.missingSummaries).toEqual(['functions/noSummary.md']);
    expect(quality.emptyObjectParams).toEqual(['functions/noSummary.md']);
    expect(quality.untypedAny).toEqual(['functions/noSummary.md']);
  });

  it('passes when coverage meets baseline and generated pages have no quality defects', () => {
    const root = createFixture({
      'coverage.json': JSON.stringify({ percent: 100, notDocumented: [], actual: 1, expected: 1 }),
      'baseline.json': JSON.stringify({ percent: 100, undocumented: 0, documented: 1, expected: 1 }),
      'out/functions/ok.md': [
        '```ts',
        'function ok(name: string): boolean;',
        '```',
        '',
        'Defined in: [src/ok.js:1](https://example.org)',
        '',
        'Check whether a name is acceptable.'
      ].join('\n')
    });

    const result = checkApiDocs({
      coveragePath: join(root, 'coverage.json'),
      baselinePath: join(root, 'baseline.json'),
      outDir: join(root, 'out')
    });

    expect(result.regressions).toEqual([]);
  });
});
