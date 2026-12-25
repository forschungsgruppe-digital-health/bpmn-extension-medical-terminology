import { describe, expect, it } from 'vitest';
import { FhirTerminologyAdapter } from '../../src/adapters/FhirTerminologyAdapter.js';
import { SnowstormAdapter } from '../../src/adapters/SnowstormAdapter.js';
import { createPackageKey, parsePackageKey } from '../../src/services/PackageMetadata.js';
import { anyText, fc } from '../helpers/property-testing.js';

const SYSTEM = 'https://example.invalid/CodeSystem/synthetic';
const requestedUrl = calls => new URL(calls.at(-1));

function recordingFetch(body) {
  const calls = [];
  return {
    calls,
    fetchFn: async url => {
      calls.push(url);
      return { ok: true, status: 200, json: async () => body };
    }
  };
}

describe('terminology requests (property-based)', () => {
  it('sends any search term and code to FHIR as data, never as part of the URL structure', async () => {
    const { calls, fetchFn } = recordingFetch({ resourceType: 'Parameters', expansion: { contains: [] } });
    const adapter = new FhirTerminologyAdapter({ baseUrl: 'https://fhir.example.invalid/r4', systemUri: SYSTEM, fetchFn });

    await fc.assert(fc.asyncProperty(anyText, async text => {
      await adapter.search({ term: text, limit: 10, offset: 0 });
      let url = requestedUrl(calls);
      expect(url.origin + url.pathname).toBe('https://fhir.example.invalid/r4/ValueSet/$expand');
      expect(url.searchParams.getAll('filter')).toEqual([text]);

      await adapter.lookup(text);
      url = requestedUrl(calls);
      expect(url.origin + url.pathname).toBe('https://fhir.example.invalid/r4/CodeSystem/$lookup');
      expect(url.searchParams.getAll('code')).toEqual([text]);
    }));
  });

  it('asks Snowstorm only for codes of digits, each inside its path segment', async () => {
    const { calls, fetchFn } = recordingFetch({ conceptId: '1', fsn: { term: 'Synthetic' } });
    const adapter = new SnowstormAdapter({ baseUrl: 'https://snowstorm.example.invalid', branch: 'MAIN/SYNTHETIC', fetchFn });
    const code = fc.oneof(
      fc.stringMatching(/^[0-9]{1,18}$/),
      fc.string({ unit: fc.constantFrom('1', '9', '.', '/', '%2e', '?', '#', '\n') }),
      anyText
    );

    await fc.assert(fc.asyncProperty(code, async text => {
      calls.length = 0;
      const concept = await adapter.lookup(text);

      if (/^[0-9]+$/.test(text)) {
        expect(calls).toEqual([`https://snowstorm.example.invalid/MAIN/SYNTHETIC/concepts/${text}`]);
      } else {
        expect([concept, calls]).toEqual([null, []]);
      }
    }));
  });

  it('stores the release that a used-codesystem canonical names', async () => {
    const version = fc.string({ minLength: 1 }).filter(text => !text.includes('|'));

    await fc.assert(fc.asyncProperty(version, async text => {
      const { fetchFn } = recordingFetch({
        resourceType: 'ValueSet',
        expansion: {
          parameter: [{ name: 'used-codesystem', valueUri: `${SYSTEM}|${text}` }],
          contains: [{ system: SYSTEM, code: 'SYN', display: 'Synthetic' }]
        }
      });
      const adapter = new FhirTerminologyAdapter({ baseUrl: 'https://fhir.example.invalid', systemUri: SYSTEM, fetchFn });
      const { items } = await adapter.search({ term: 'syn', limit: 10, offset: 0 });

      expect(items[0].version).toBe(text);
    }));
  });
});

describe('package keys (property-based)', () => {
  it('parses every key it creates back into name and version', () => {
    const part = fc.stringMatching(/^[a-z0-9][a-z0-9._-]{0,12}$/);
    const name = fc.oneof(part, fc.tuple(part, part).map(([scope, pkg]) => `@${scope}/${pkg}`));
    const version = fc.tuple(
      fc.nat(999), fc.nat(999), fc.nat(999),
      fc.option(fc.stringMatching(/^[-+][0-9A-Za-z][0-9A-Za-z.-]{0,8}$/), { nil: '' })
    ).map(([major, minor, patch, suffix]) => `${major}.${minor}.${patch}${suffix}`);

    fc.assert(fc.property(name, fc.option(version, { nil: undefined }), (packageName, packageVersion) => {
      expect(parsePackageKey(createPackageKey(packageName, packageVersion)))
        .toEqual({ packageName, version: packageVersion });
    }));
  });

  // Every suffix up to five characters, compared with the pattern used up to
  // 1.0.0-rc.4. That one needs exponential time only for longer input.
  it('accepts exactly the versions it accepted before the pattern was simplified', () => {
    const previous = /^\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.-]+)*$/;
    let suffixes = [''];

    for (let length = 0; length <= 5; length++) {
      const different = suffixes.filter(suffix =>
        (parsePackageKey(`pkg@1.2.3${suffix}`).version !== undefined) !== previous.test(`1.2.3${suffix}`)
      );
      expect(different).toEqual([]);
      suffixes = suffixes.flatMap(suffix => ['-', '+', '.', 'a', '1', '_'].map(char => suffix + char));
    }

    for (const version of ['', '1', '1.2', '1.2.3.4', 'a.b.c', 'v1.2.3', '1.2.x', '1..3', ' 1.2.3']) {
      expect([version, parsePackageKey(`pkg@${version}x`).version]).toEqual([version, undefined]);
    }
  });

  it('reads a long hostile key quickly', () => {
    // The previous pattern took seconds for 28 repetitions and twice as long
    // with each further one. The long key follows only if the short one was quick.
    for (const repetitions of [28, 50_000]) {
      const key = `pkg@1.2.3${'-a'.repeat(repetitions)}!`;
      const start = performance.now();
      expect(parsePackageKey(key)).toEqual({ packageName: key, version: undefined });
      expect(performance.now() - start).toBeLessThan(1000);
    }
  });
});
