import { readFileSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, it, expect } from 'vitest';

const bundlePath = fileURLToPath(
  new URL('../../src/providers/presets/hl7-code-systems.json', import.meta.url)
);
const codeSystems = JSON.parse(readFileSync(bundlePath, 'utf8'));

// The narrative (CodeSystem.text) is generated HTML that no code reads. It was
// half of the bundled data, so tools/generate-hl7-code-systems.mjs leaves it out.
describe('bundled HL7 code systems', () => {
  it('carry no HTML narrative', () => {
    const withNarrative = codeSystems
      .filter(codeSystem => Object.hasOwn(codeSystem, 'text'))
      .map(codeSystem => codeSystem.url);

    expect(withNarrative).toEqual([]);
  });

  it('stay below 7.3 MB', () => {
    expect(statSync(bundlePath).size).toBeLessThanOrEqual(7.3 * 1000 * 1000);
  });

  it('keep the elements the providers and the notices read', () => {
    expect(codeSystems.length).toBeGreaterThan(0);

    for (const codeSystem of codeSystems) {
      expect(codeSystem.resourceType).toBe('CodeSystem');
      expect(typeof codeSystem.url).toBe('string');
    }

    expect(codeSystems.some(codeSystem => codeSystem.copyright)).toBe(true);
    expect(codeSystems.some(codeSystem => codeSystem.publisher)).toBe(true);
    expect(codeSystems.some(codeSystem => codeSystem.concept?.length)).toBe(true);
  });
});
