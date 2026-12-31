// docs/testing.md is the one place that explains every step of the full gate.
// Its table has to name the steps of the scripts `validate` and
// `check:conformance` in package.json, all of them and in their order.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const read = file => readFileSync(fileURLToPath(new URL(`../../../${file}`, import.meta.url)), 'utf8');
const { scripts } = JSON.parse(read('package.json'));
const steps = script => script.split('&&').map(step => step.trim());

describe('the table of the full gate in docs/testing.md', () => {
  const section = read('docs/testing.md').split(/^## /m).find(part => part.startsWith('The full gate'));
  const rows = section.split('\n')
    .map(line => line.match(/^\| (?:\d+\. )?`(npm run [^`]+)` \|/)?.[1])
    .filter(Boolean);

  it('lists the steps of validate and check:conformance in their order', () => {
    const expected = steps(scripts.validate).flatMap(step => step === 'npm run check:conformance'
      ? [step, ...steps(scripts['check:conformance'])]
      : [step]);
    expect(rows).toEqual(expected);
  });

  it('names verify only as another name for validate', () => {
    expect(scripts.verify).toBe('npm run validate');
    expect(section).toContain('`npm run verify` is an older name for `npm run validate`');
  });
});
