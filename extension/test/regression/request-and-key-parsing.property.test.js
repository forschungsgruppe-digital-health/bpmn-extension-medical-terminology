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

  it('keeps any code inside its Snowstorm path segment', async () => {
    const { calls, fetchFn } = recordingFetch({ conceptId: '1', fsn: { term: 'Synthetic' } });
    const adapter = new SnowstormAdapter({ baseUrl: 'https://snowstorm.example.invalid', branch: 'MAIN/SYNTHETIC', fetchFn });
    // The URL parser resolves the segments `.` and `..` even when encoded.
    const code = anyText.filter(text => text !== '' && !/^(\.|%2e){1,2}$/i.test(text));

    await fc.assert(fc.asyncProperty(code, async text => {
      await adapter.lookup(text);
      const url = requestedUrl(calls);
      const [concepts, segment, ...rest] = url.pathname.replace('/MAIN/SYNTHETIC/', '').split('/');

      expect([concepts, decodeURIComponent(segment), rest, url.search, url.hash])
        .toEqual(['concepts', text, [], '', '']);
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
});
