import { describe, it, expect, vi } from 'vitest';
import { FhirTerminologyAdapter } from '../../src/adapters/FhirTerminologyAdapter.js';
import { TerminologyRequestError } from '../../src/core/TerminologyRequestError.js';

function createMockFetch(responseBody, ok = true) {
  return vi.fn(async () => ({
    ok,
    status: ok ? 200 : 500,
    json: async () => responseBody
  }));
}

const BASE_URL = 'https://fhir.bfarm.de/fhir';
const SYSTEM_URI = 'http://fhir.de/CodeSystem/bfarm/icd-10-gm';

describe('FhirTerminologyAdapter', () => {

  describe('search()', () => {
    it('should call ValueSet/$expand with correct parameters', async () => {
      const mockFetch = createMockFetch({
        expansion: {
          contains: [
            { code: 'C34.1', display: 'Bösartige Neubildung: Oberlappen', system: SYSTEM_URI, version: '2024' }
          ],
          total: 1
        }
      });

      const adapter = new FhirTerminologyAdapter({
        baseUrl: BASE_URL,
        systemUri: SYSTEM_URI,
        fetchFn: mockFetch,
        language: 'de'
      });

      const result = await adapter.search({ term: 'Lunge', limit: 10, offset: 0 });

      const calledUrl = new URL(mockFetch.mock.calls[0][0]);
      expect(calledUrl.pathname).toContain('ValueSet/$expand');
      expect(calledUrl.searchParams.get('filter')).toBe('Lunge');
      expect(calledUrl.searchParams.get('count')).toBe('10');
      expect(calledUrl.searchParams.get('offset')).toBe('0');
      expect(calledUrl.searchParams.get('displayLanguage')).toBe('de');

      expect(result.items).toHaveLength(1);
      expect(result.items[0]).toEqual({
        code: 'C34.1',
        display: 'Bösartige Neubildung: Oberlappen',
        system: SYSTEM_URI,
        version: '2024',
        active: true
      });
      expect(result.total).toBe(1);
    });

    it('should append configured expand parameters', async () => {
      const mockFetch = createMockFetch({ expansion: { contains: [] } });

      const adapter = new FhirTerminologyAdapter({
        baseUrl: BASE_URL,
        systemUri: 'http://fhir.de/ValueSet/bfarm/icd-10-gm',
        expandParameters: {
          valueSetVersion: '2026',
          'system-version': 'http://fhir.de/CodeSystem/bfarm/icd-10-gm|2026'
        },
        fetchFn: mockFetch
      });

      await adapter.search({ term: '', limit: 10, offset: 0 });

      const calledUrl = new URL(mockFetch.mock.calls[0][0]);
      expect(calledUrl.searchParams.get('valueSetVersion')).toBe('2026');
      expect(calledUrl.searchParams.get('system-version')).toBe('http://fhir.de/CodeSystem/bfarm/icd-10-gm|2026');
    });

    it('should use an explicit valueSetUri without appending ?fhir_vs', async () => {
      const mockFetch = createMockFetch({ expansion: { contains: [] } });

      const adapter = new FhirTerminologyAdapter({
        baseUrl: BASE_URL,
        systemUri: 'http://loinc.org',
        valueSetUri: 'http://loinc.org/vs',
        fetchFn: mockFetch
      });

      await adapter.search({ term: 'discharge', limit: 10, offset: 0 });

      const calledUrl = new URL(mockFetch.mock.calls[0][0]);
      expect(calledUrl.searchParams.get('url')).toBe('http://loinc.org/vs');
    });

    it('treats an empty ValueSet expansion as a successful search without matches', async () => {
      const adapter = new FhirTerminologyAdapter({
        baseUrl: BASE_URL,
        systemUri: SYSTEM_URI,
        fetchFn: createMockFetch({
          expansion: {
            contains: [],
            total: 0
          }
        })
      });

      await expect(adapter.search({ term: 'absent', limit: 10, offset: 0 }))
        .resolves.toEqual({ items: [], total: 0 });
    });

    it('should handle inactive concepts', async () => {
      const mockFetch = createMockFetch({
        expansion: {
          contains: [
            { code: 'OLD', display: 'Old Code', inactive: true }
          ],
          total: 1
        }
      });

      const adapter = new FhirTerminologyAdapter({
        baseUrl: BASE_URL,
        systemUri: SYSTEM_URI,
        fetchFn: mockFetch
      });

      const result = await adapter.search({ term: 'old', limit: 10, offset: 0 });
      expect(result.items[0].active).toBe(false);
    });

    it('should reject with an authorization error on a forbidden response', async () => {
      const adapter = new FhirTerminologyAdapter({
        baseUrl: BASE_URL,
        systemUri: SYSTEM_URI,
        fetchFn: vi.fn(async () => ({ ok: false, status: 403 }))
      });

      await expect(adapter.search({ term: 'test', limit: 10, offset: 0 }))
        .rejects.toMatchObject({
          kind: 'authorization',
          host: 'fhir.bfarm.de',
          status: 403
        });
    });

    it('should reject with a network error on fetch failure', async () => {
      const adapter = new FhirTerminologyAdapter({
        baseUrl: BASE_URL,
        systemUri: SYSTEM_URI,
        fetchFn: vi.fn(async () => { throw new Error('network error'); })
      });

      await expect(adapter.search({ term: 'test', limit: 10, offset: 0 }))
        .rejects.toMatchObject({
          kind: 'network',
          host: 'fhir.bfarm.de'
        });
    });

    it('classifies an externally aborted search request', async () => {
      const controller = new AbortController();
      const adapter = new FhirTerminologyAdapter({
        baseUrl: BASE_URL,
        systemUri: SYSTEM_URI,
        fetchFn: vi.fn((_, { signal }) => new Promise((_, reject) => {
          signal.addEventListener('abort', () => reject(new Error('aborted')));
        }))
      });

      const result = adapter.search({ term: 'test', limit: 10, offset: 0, signal: controller.signal });
      controller.abort();

      await expect(result).rejects.toMatchObject({ kind: 'aborted' });
    });

    it('enforces the configured search request timeout', async () => {
      vi.useFakeTimers();
      const adapter = new FhirTerminologyAdapter({
        baseUrl: BASE_URL,
        systemUri: SYSTEM_URI,
        requestTimeoutMs: 100,
        fetchFn: vi.fn((_, { signal }) => new Promise((_, reject) => {
          signal.addEventListener('abort', () => reject(new Error('timed out')));
        }))
      });

      const result = adapter.search({ term: 'test', limit: 10, offset: 0 });
      const assertion = expect(result).rejects.toMatchObject({ kind: 'timeout' });
      await vi.advanceTimersByTimeAsync(100);

      await assertion;
      vi.useRealTimers();
    });

    it('should reject a followed redirect in search() instead of parsing the target response', async () => {
      const adapter = new FhirTerminologyAdapter({
        baseUrl: BASE_URL,
        systemUri: SYSTEM_URI,
        fetchFn: vi.fn().mockResolvedValue({
          ok: true,
          status: 200,
          statusText: 'OK',
          redirected: true,
          url: 'https://login.example.org/auth',
          json: async () => ({ expansion: { contains: [] } })
        })
      });

      await expect(adapter.search({ term: 'test', limit: 10, offset: 0 }))
        .rejects.toMatchObject({ kind: 'redirect', status: 200 });
    });

    it('should reject with a data error for an invalid expansion response', async () => {
      const adapter = new FhirTerminologyAdapter({
        baseUrl: BASE_URL,
        systemUri: SYSTEM_URI,
        fetchFn: createMockFetch({ expansion: { contains: 'invalid' } })
      });

      await expect(adapter.search({ term: 'test', limit: 10, offset: 0 }))
        .rejects.toMatchObject({
          kind: 'data',
          host: 'fhir.bfarm.de'
        });
    });

    it('should reject with a data error for an invalid expansion entry', async () => {
      const adapter = new FhirTerminologyAdapter({
        baseUrl: BASE_URL,
        systemUri: SYSTEM_URI,
        fetchFn: createMockFetch({
          expansion: {
            contains: [{ display: 'Missing code' }]
          }
        })
      });

      await expect(adapter.search({ term: 'test', limit: 10, offset: 0 }))
        .rejects.toMatchObject({ kind: 'data' });
    });

    it('should use system URI as fallback for concept system', async () => {
      const mockFetch = createMockFetch({
        expansion: {
          contains: [{ code: 'X', display: 'Test' }] // no system in response
        }
      });

      const adapter = new FhirTerminologyAdapter({
        baseUrl: BASE_URL,
        systemUri: SYSTEM_URI,
        fetchFn: mockFetch
      });

      const result = await adapter.search({ term: 'test', limit: 10, offset: 0 });
      expect(result.items[0].system).toBe(SYSTEM_URI);
      expect(result.total).toBeUndefined();
    });

    it('should use the CodeSystem version from expansion parameters', async () => {
      const mockFetch = createMockFetch({
        expansion: {
          parameter: [
            {
              name: 'version',
              valueUri: 'http://loinc.org|2.82'
            }
          ],
          contains: [
            { code: 'LP149706-6', display: 'Discharge', system: 'http://loinc.org' }
          ],
          total: 1
        }
      });

      const adapter = new FhirTerminologyAdapter({
        baseUrl: BASE_URL,
        systemUri: 'http://loinc.org',
        valueSetUri: 'http://loinc.org/vs',
        fetchFn: mockFetch
      });

      const result = await adapter.search({ term: 'discharge', limit: 10, offset: 0 });

      expect(result.items[0].version).toBe('2.82');
    });

    it('expands the FHIR implicit value set <systemUri>?fhir_vs without a valueSetUri', async () => {
      const mockFetch = createMockFetch({ expansion: { contains: [] } });

      const adapter = new FhirTerminologyAdapter({
        baseUrl: BASE_URL,
        systemUri: SYSTEM_URI,
        fetchFn: mockFetch
      });

      await adapter.search({ term: 'Lunge', limit: 10, offset: 0 });

      const calledUrl = new URL(mockFetch.mock.calls[0][0]);
      expect(calledUrl.searchParams.get('url')).toBe(`${SYSTEM_URI}?fhir_vs`);
    });

    it('keeps a system URI that already names a value set', async () => {
      const mockFetch = createMockFetch({ expansion: { contains: [] } });

      const adapter = new FhirTerminologyAdapter({
        baseUrl: BASE_URL,
        systemUri: 'http://fhir.de/ValueSet/bfarm/icd-10-gm',
        fetchFn: mockFetch
      });

      await adapter.search({ term: 'Lunge', limit: 10, offset: 0 });

      const calledUrl = new URL(mockFetch.mock.calls[0][0]);
      expect(calledUrl.searchParams.get('url')).toBe('http://fhir.de/ValueSet/bfarm/icd-10-gm');
    });

    it('prefers the used-codesystem release of its own code system', async () => {
      const mockFetch = createMockFetch({
        expansion: {
          parameter: [
            { name: 'version', valueUri: 'http://example.test/CodeSystem/other|9.9' },
            { name: 'used-codesystem', valueUri: 'http://example.test/CodeSystem/other|9.9' },
            { name: 'used-codesystem', valueUri: `${SYSTEM_URI}|2026` }
          ],
          contains: [{ code: 'C34.1', display: 'Bösartige Neubildung: Oberlappen' }],
          total: 1
        }
      });

      const adapter = new FhirTerminologyAdapter({
        baseUrl: BASE_URL,
        systemUri: SYSTEM_URI,
        valueSetUri: 'http://fhir.de/ValueSet/bfarm/icd-10-gm',
        fetchFn: mockFetch
      });

      const result = await adapter.search({ term: 'Lunge', limit: 10, offset: 0 });

      expect(result.items[0].version).toBe('2026');
    });

    it('keeps a SNOMED CT release URI reported by used-codesystem', async () => {
      const mockFetch = createMockFetch({
        expansion: {
          parameter: [{
            name: 'used-codesystem',
            valueUri: 'http://snomed.info/sct|http://snomed.info/sct/11000274103/version/20260815'
          }],
          contains: [{ code: '1', display: 'Example' }],
          total: 1
        }
      });

      const adapter = new FhirTerminologyAdapter({
        baseUrl: BASE_URL,
        systemUri: 'http://snomed.info/sct',
        valueSetUri: 'http://snomed.info/sct/11000274103?fhir_vs',
        fetchFn: mockFetch
      });

      const result = await adapter.search({ term: 'example', limit: 10, offset: 0 });

      expect(result.items[0].version).toBe('http://snomed.info/sct/11000274103/version/20260815');
    });

    it('stores no version when only the release of another code system is reported', async () => {
      const mockFetch = createMockFetch({
        expansion: {
          parameter: [
            { name: 'used-codesystem', valueUri: 'http://loinc.org|2.81' }
          ],
          contains: [{ code: 'LP149706-6', display: 'Discharge' }]
        }
      });

      const adapter = new FhirTerminologyAdapter({
        baseUrl: BASE_URL,
        systemUri: 'http://loinc.org/other',
        fetchFn: mockFetch
      });

      const result = await adapter.search({ term: 'discharge', limit: 10, offset: 0 });

      expect(result.items[0].version).toBeUndefined();
    });

    it('stores no version when used-codesystem names its own system without a release', async () => {
      const mockFetch = createMockFetch({
        expansion: {
          parameter: [
            { name: 'used-codesystem', valueUri: 'http://example.test/CodeSystem/other|1.0' },
            { name: 'used-codesystem', valueUri: SYSTEM_URI }
          ],
          contains: [{ code: 'C34.1', display: 'Bösartige Neubildung: Oberlappen' }],
          total: 1
        }
      });

      const adapter = new FhirTerminologyAdapter({
        baseUrl: BASE_URL,
        systemUri: SYSTEM_URI,
        valueSetUri: 'http://fhir.de/ValueSet/bfarm/icd-10-gm',
        fetchFn: mockFetch
      });

      const result = await adapter.search({ term: 'Lunge', limit: 10, offset: 0 });

      expect(result.items[0].version).toBeUndefined();
    });

    it.each([
      ['used-codesystem', 'valueUri'],
      ['system-version', 'valueCanonical']
    ])('stores no version for a %s canonical without a release', async (name, valueKey) => {
      const mockFetch = createMockFetch({
        expansion: {
          parameter: [{ name, [valueKey]: 'http://example.test/CodeSystem/other' }],
          contains: [{ code: 'C34.1', display: 'Bösartige Neubildung: Oberlappen' }],
          total: 1
        }
      });

      const adapter = new FhirTerminologyAdapter({
        baseUrl: BASE_URL,
        systemUri: SYSTEM_URI,
        fetchFn: mockFetch
      });

      const result = await adapter.search({ term: 'Lunge', limit: 10, offset: 0 });

      expect(result.items[0].version).toBeUndefined();
    });

    it('keeps a plain version parameter value as the release', async () => {
      const mockFetch = createMockFetch({
        expansion: {
          parameter: [{ name: 'version', valueString: '2026' }],
          contains: [{ code: 'C34.1', display: 'Bösartige Neubildung: Oberlappen' }],
          total: 1
        }
      });

      const adapter = new FhirTerminologyAdapter({
        baseUrl: BASE_URL,
        systemUri: SYSTEM_URI,
        fetchFn: mockFetch
      });

      const result = await adapter.search({ term: 'Lunge', limit: 10, offset: 0 });

      expect(result.items[0].version).toBe('2026');
    });

    describe('value set with several code systems', () => {
      const OTHER_URI = 'http://example.test/CodeSystem/other';
      const VALUE_SET_URI = 'http://example.test/fhir/mixed';

      async function searchMixed(contains, parameter, valueSetUri = VALUE_SET_URI) {
        const adapter = new FhirTerminologyAdapter({
          baseUrl: BASE_URL,
          systemUri: SYSTEM_URI,
          valueSetUri,
          fetchFn: createMockFetch({ expansion: { parameter, contains } })
        });
        const { items } = await adapter.search({ term: 'synthetic', limit: 10, offset: 0 });

        return items.map(({ code, system, version }) => ({ code, system, version }));
      }

      it('gives each hit the release of its own code system only', async () => {
        await expect(searchMixed([
          { code: 'OWN', system: SYSTEM_URI },
          { code: 'OTHER', system: OTHER_URI },
          { code: 'UNNAMED', system: 'http://example.test/CodeSystem/unnamed' },
          { code: 'STATED', system: OTHER_URI, version: '1.0' }
        ], [
          { name: 'version', valueUri: `${OTHER_URI}|9.9` },
          { name: 'used-codesystem', valueUri: `${OTHER_URI}|9.9` },
          { name: 'used-codesystem', valueUri: `${SYSTEM_URI}|2026` }
        ])).resolves.toEqual([
          { code: 'OWN', system: SYSTEM_URI, version: '2026' },
          { code: 'OTHER', system: OTHER_URI, version: '9.9' },
          { code: 'UNNAMED', system: 'http://example.test/CodeSystem/unnamed', version: undefined },
          { code: 'STATED', system: OTHER_URI, version: '1.0' }
        ]);
      });

      it('finds the release in version parameters that name the code system', async () => {
        await expect(searchMixed([
          { code: 'OWN', system: SYSTEM_URI },
          { code: 'OTHER', system: OTHER_URI }
        ], [
          { name: 'version', valueUri: `${OTHER_URI}|9.9` },
          { name: 'version', valueUri: `${SYSTEM_URI}|2026` }
        ])).resolves.toEqual([
          { code: 'OWN', system: SYSTEM_URI, version: '2026' },
          { code: 'OTHER', system: OTHER_URI, version: '9.9' }
        ]);
      });

      it.each(['used-codesystem', 'version', 'system-version'])(
        'reads %s only for the code system it names', async name => {
          const contains = [{ code: 'OWN', system: SYSTEM_URI }, { code: 'NONE' }];
          const versions = async valueUri =>
            (await searchMixed(contains, [{ name, valueUri }])).map(({ version }) => version);

          expect(await versions(`${OTHER_URI}|9.9`)).toEqual([undefined, undefined]);
          expect(await versions(`${SYSTEM_URI}|2026`)).toEqual(['2026', '2026']);
        }
      );

      it('prefers the release the server used over the requested one', async () => {
        await expect(searchMixed([{ code: 'OWN', system: SYSTEM_URI }], [
          { name: 'version', valueUri: `${SYSTEM_URI}|2025` },
          { name: 'used-codesystem', valueUri: `${SYSTEM_URI}|2026` }
        ])).resolves.toEqual([{ code: 'OWN', system: SYSTEM_URI, version: '2026' }]);
      });

      it('applies a version without a code system to its own code system only', async () => {
        await expect(searchMixed([
          { code: 'OWN', system: SYSTEM_URI },
          { code: 'OTHER', system: OTHER_URI }
        ], [{ name: 'version', valueString: '2026' }])).resolves.toEqual([
          { code: 'OWN', system: SYSTEM_URI, version: '2026' },
          { code: 'OTHER', system: OTHER_URI, version: undefined }
        ]);
      });

      it.each([
        ['no system', undefined],
        ['an empty system', ''],
        ['the requested value set', VALUE_SET_URI],
        ['a ValueSet URI', 'http://example.test/ValueSet/part'],
        ['an implicit value set', `${OTHER_URI}?fhir_vs`]
      ])('uses its own code system when the server sends %s', async (_label, system) => {
        await expect(searchMixed(
          [{ code: 'OWN', system }],
          [{ name: 'used-codesystem', valueUri: `${SYSTEM_URI}|2026` }]
        )).resolves.toEqual([{ code: 'OWN', system: SYSTEM_URI, version: '2026' }]);
      });

      it('recognises the requested value set when only the request names its version', async () => {
        await expect(searchMixed([{ code: 'OWN', system: VALUE_SET_URI }], [], `${VALUE_SET_URI}|1.0`))
          .resolves.toEqual([{ code: 'OWN', system: SYSTEM_URI, version: undefined }]);
      });
    });

    it('should strip trailing slash from baseUrl', async () => {
      const mockFetch = createMockFetch({ expansion: { contains: [] } });
      const adapter = new FhirTerminologyAdapter({
        baseUrl: BASE_URL + '/',
        systemUri: SYSTEM_URI,
        fetchFn: mockFetch
      });

      await adapter.search({ term: 'test', limit: 10, offset: 0 });
      const calledUrl = mockFetch.mock.calls[0][0];
      expect(calledUrl).not.toContain('fhir//ValueSet');
    });

    it('fails every request for a relative base URL outside a web page', async () => {
      const mockFetch = createMockFetch({ expansion: { contains: [] } });
      let adapter;

      expect(() => {
        adapter = new FhirTerminologyAdapter({
          baseUrl: '/fhir',
          systemUri: SYSTEM_URI,
          fetchFn: mockFetch
        });
      }).not.toThrow();

      const expectedError = {
        name: 'TerminologyRequestError',
        kind: 'network',
        message: 'Cannot resolve the relative terminology server URL "/fhir" outside a web page.'
      };
      await expect(adapter.search({ term: 'Lunge', limit: 10, offset: 0 }))
        .rejects.toMatchObject(expectedError);
      await expect(adapter.lookup('C34.1')).rejects.toBeInstanceOf(TerminologyRequestError);
      await expect(adapter.lookup('C34.1')).rejects.toMatchObject(expectedError);
      expect(mockFetch).not.toHaveBeenCalled();
    });

    it('resolves a same-origin route against the current page', async () => {
      vi.stubGlobal('location', {
        href: 'https://modeler.example.test/app/index.html',
        origin: 'https://modeler.example.test'
      });

      try {
        const mockFetch = createMockFetch({ resourceType: 'Parameters', expansion: { contains: [] } });
        const adapter = new FhirTerminologyAdapter({
          baseUrl: '/api/terminology/',
          systemUri: SYSTEM_URI,
          fetchFn: mockFetch
        });

        await adapter.search({ term: 'Lunge', limit: 10, offset: 0 });
        await adapter.lookup('C34.1');

        const searchUrl = new URL(mockFetch.mock.calls[0][0]);
        const lookupUrl = new URL(mockFetch.mock.calls[1][0]);
        expect(searchUrl.origin).toBe('https://modeler.example.test');
        expect(searchUrl.pathname).toBe('/api/terminology/ValueSet/$expand');
        expect(lookupUrl.pathname).toBe('/api/terminology/CodeSystem/$lookup');
      } finally {
        vi.unstubAllGlobals();
      }
    });

    it('resolves a relative base URL against the inherited document base on about:srcdoc', async () => {
      vi.stubGlobal('location', { href: 'about:srcdoc', origin: 'null' });
      vi.stubGlobal('document', { baseURI: 'https://modeler.example.test/app/' });

      try {
        const mockFetch = createMockFetch({ expansion: { contains: [] } });
        const adapter = new FhirTerminologyAdapter({
          baseUrl: '/api/terminology',
          systemUri: SYSTEM_URI,
          fetchFn: mockFetch
        });

        await adapter.search({ term: 'Lunge', limit: 10, offset: 0 });

        const calledUrl = new URL(mockFetch.mock.calls[0][0]);
        expect(calledUrl.origin).toBe('https://modeler.example.test');
        expect(calledUrl.pathname).toBe('/api/terminology/ValueSet/$expand');
      } finally {
        vi.unstubAllGlobals();
      }
    });

    it('resolves a relative base URL against <base href> before the page URL', async () => {
      vi.stubGlobal('location', {
        href: 'https://modeler.example.test/app/index.html',
        origin: 'https://modeler.example.test'
      });
      vi.stubGlobal('document', { baseURI: 'https://static.example.test/modeler/' });

      try {
        const mockFetch = createMockFetch({ expansion: { contains: [] } });
        const adapter = new FhirTerminologyAdapter({
          baseUrl: 'api/fhir',
          systemUri: SYSTEM_URI,
          fetchFn: mockFetch
        });

        await adapter.search({ term: 'Lunge', limit: 10, offset: 0 });

        expect(mockFetch.mock.calls[0][0])
          .toMatch(/^https:\/\/static\.example\.test\/modeler\/api\/fhir\/ValueSet\/\$expand\?/);
      } finally {
        vi.unstubAllGlobals();
      }
    });

    it('fails requests instead of guessing a host when the page has no resolvable base', async () => {
      vi.stubGlobal('location', { href: 'about:blank', origin: 'null' });
      vi.stubGlobal('document', { baseURI: 'about:blank' });

      try {
        const mockFetch = createMockFetch({ expansion: { contains: [] } });
        let adapter;

        expect(() => {
          adapter = new FhirTerminologyAdapter({
            baseUrl: '/api/terminology',
            systemUri: SYSTEM_URI,
            fetchFn: mockFetch
          });
        }).not.toThrow();

        await expect(adapter.search({ term: 'Lunge', limit: 10, offset: 0 }))
          .rejects.toMatchObject({
            name: 'TerminologyRequestError',
            kind: 'network',
            message: 'Cannot resolve the relative terminology server URL "/api/terminology" outside a web page.'
          });
        expect(mockFetch).not.toHaveBeenCalled();
      } finally {
        vi.unstubAllGlobals();
      }
    });

    it('resolves a protocol-relative base URL against the current page', async () => {
      vi.stubGlobal('location', {
        href: 'https://example.test/app/',
        origin: 'https://example.test'
      });

      try {
        const mockFetch = createMockFetch({ resourceType: 'Parameters', expansion: { contains: [] } });
        const adapter = new FhirTerminologyAdapter({
          baseUrl: '//tx.example/fhir',
          systemUri: SYSTEM_URI,
          fetchFn: mockFetch
        });

        await adapter.search({ term: 'Lunge', limit: 10, offset: 0 });
        await adapter.lookup('C34.1');

        expect(mockFetch.mock.calls[0][0])
          .toMatch(/^https:\/\/tx\.example\/fhir\/ValueSet\/\$expand\?/);
        expect(mockFetch.mock.calls[1][0])
          .toMatch(/^https:\/\/tx\.example\/fhir\/CodeSystem\/\$lookup\?/);
      } finally {
        vi.unstubAllGlobals();
      }
    });

    it('rejects a protocol-relative base URL outside a web page with a request error', async () => {
      const mockFetch = createMockFetch({ expansion: { contains: [] } });
      const adapter = new FhirTerminologyAdapter({
        baseUrl: '//tx.example/fhir',
        systemUri: SYSTEM_URI,
        fetchFn: mockFetch
      });

      await expect(adapter.search({ term: 'Lunge', limit: 10, offset: 0 }))
        .rejects.toMatchObject({ name: 'TerminologyRequestError', kind: 'network' });
      expect(mockFetch).not.toHaveBeenCalled();
    });

    it('rejects an absolute base URL that is not a valid URL with a request error', async () => {
      const mockFetch = createMockFetch({ expansion: { contains: [] } });
      const adapter = new FhirTerminologyAdapter({
        baseUrl: 'https://exa mple.test/fhir',
        systemUri: SYSTEM_URI,
        fetchFn: mockFetch
      });

      await expect(adapter.search({ term: 'Lunge', limit: 10, offset: 0 }))
        .rejects.toMatchObject({ name: 'TerminologyRequestError', kind: 'network' });
      await expect(adapter.lookup('C34.1'))
        .rejects.toMatchObject({ name: 'TerminologyRequestError', kind: 'network' });
      expect(mockFetch).not.toHaveBeenCalled();
    });
  });

  describe('lookup()', () => {
    it('should call CodeSystem/$lookup and return concept', async () => {
      const mockFetch = createMockFetch({
        resourceType: 'Parameters',
        parameter: [
          { name: 'display', valueString: 'Bösartige Neubildung des Bronchus' },
          { name: 'name', valueString: 'ICD-10-GM' },
          { name: 'version', valueString: '2024' },
          {
            name: 'property',
            part: [{ name: 'code', valueCode: 'inactive' }, { name: 'value', valueBoolean: false }]
          }
        ]
      });

      const adapter = new FhirTerminologyAdapter({
        baseUrl: BASE_URL,
        systemUri: SYSTEM_URI,
        fetchFn: mockFetch
      });

      const concept = await adapter.lookup('C34.1');

      const calledUrl = new URL(mockFetch.mock.calls[0][0]);
      expect(calledUrl.pathname).toContain('CodeSystem/$lookup');
      expect(calledUrl.searchParams.get('system')).toBe(SYSTEM_URI);
      expect(calledUrl.searchParams.get('code')).toBe('C34.1');

      expect(concept).toEqual({
        code: 'C34.1',
        display: 'Bösartige Neubildung des Bronchus',
        system: SYSTEM_URI,
        version: '2024',
        active: true
      });
    });

    it('should use name as fallback if display not present', async () => {
      const mockFetch = createMockFetch({
        resourceType: 'Parameters',
        parameter: [
          { name: 'name', valueString: 'ICD-10-GM Code' }
        ]
      });

      const adapter = new FhirTerminologyAdapter({
        baseUrl: BASE_URL,
        systemUri: SYSTEM_URI,
        fetchFn: mockFetch
      });

      const concept = await adapter.lookup('X99');
      expect(concept.display).toBe('ICD-10-GM Code');
    });

    it('should append configured lookup parameters', async () => {
      const mockFetch = createMockFetch({ resourceType: 'Parameters', parameter: [] });

      const adapter = new FhirTerminologyAdapter({
        baseUrl: BASE_URL,
        systemUri: SYSTEM_URI,
        lookupParameters: {
          version: '2026'
        },
        fetchFn: mockFetch
      });

      await adapter.lookup('C34.1');

      const calledUrl = new URL(mockFetch.mock.calls[0][0]);
      expect(calledUrl.searchParams.get('version')).toBe('2026');
    });

    it('requests the display language with the param strategy', async () => {
      const mockFetch = createMockFetch({ resourceType: 'Parameters', parameter: [] });

      const adapter = new FhirTerminologyAdapter({
        baseUrl: BASE_URL,
        systemUri: SYSTEM_URI,
        language: 'de',
        languageStrategy: 'param',
        fetchFn: mockFetch
      });

      await adapter.lookup('C34.1');

      const calledUrl = new URL(mockFetch.mock.calls[0][0]);
      expect(calledUrl.searchParams.get('displayLanguage')).toBe('de');
      expect(mockFetch.mock.calls[0][1].headers['Accept-Language']).toBeUndefined();
    });

    it('lets an explicit lookup parameter override the display language', async () => {
      const mockFetch = createMockFetch({ resourceType: 'Parameters', parameter: [] });

      const adapter = new FhirTerminologyAdapter({
        baseUrl: BASE_URL,
        systemUri: SYSTEM_URI,
        language: 'de',
        languageStrategy: 'param',
        lookupParameters: { displayLanguage: 'en' },
        fetchFn: mockFetch
      });

      await adapter.lookup('C34.1');

      const calledUrl = new URL(mockFetch.mock.calls[0][0]);
      expect(calledUrl.searchParams.getAll('displayLanguage')).toEqual(['en']);
    });

    it('sends the display language as Accept-Language with the header strategy', async () => {
      const mockFetch = createMockFetch({ resourceType: 'Parameters', parameter: [] });

      const adapter = new FhirTerminologyAdapter({
        baseUrl: BASE_URL,
        systemUri: SYSTEM_URI,
        language: 'de-DE',
        languageStrategy: 'header',
        fetchFn: mockFetch
      });

      await adapter.lookup('C34.1');

      const calledUrl = new URL(mockFetch.mock.calls[0][0]);
      expect(calledUrl.searchParams.has('displayLanguage')).toBe(false);
      expect(mockFetch.mock.calls[0][1].headers['Accept-Language']).toBe('de');
    });

    describe('activity status', () => {
      const lookup = (body, lookupParameters) => {
        const fetchFn = createMockFetch(body);
        const adapter = new FhirTerminologyAdapter({
          baseUrl: BASE_URL,
          systemUri: SYSTEM_URI,
          lookupParameters,
          fetchFn
        });

        return { fetchFn, concept: adapter.lookup('X1') };
      };
      const property = (code, value) => ({
        name: 'property',
        part: [{ name: 'code', ...code }, { name: 'value', ...value }]
      });
      const status = property({ valueCode: 'STATUS' }, { valueString: 'true' });

      it.each([
        ['a boolean property', property({ valueCode: 'inactive' }, { valueBoolean: true }), false],
        ['a string property', property({ valueString: 'inactive' }, { valueString: 'true' }), false],
        ['a code property', property({ valueCode: 'inactive' }, { valueCode: 'true' }), false],
        ['a top-level parameter', { name: 'inactive', valueBoolean: true }, false],
        ['a false boolean property', property({ valueCode: 'inactive' }, { valueBoolean: false }), true],
        ['a false string property', property({ valueCode: 'inactive' }, { valueString: 'false' }), true],
        ['a false top-level parameter', { name: 'inactive', valueBoolean: false }, true]
      ])('reads inactive from %s', async (_label, parameter, active) => {
        const { concept } = lookup({ resourceType: 'Parameters', parameter: [status, parameter] });

        await expect(concept).resolves.toMatchObject({ code: 'X1', active });
      });

      it.each([
        ['nothing', []],
        ['other properties only', [status]],
        ['an unusable value', [property({ valueCode: 'inactive' }, { valueString: 'unknown' })]],
        ['a property without parts', [{ name: 'property' }]],
        ['the code in another parameter', [{ ...property({ valueCode: 'inactive' }, { valueBoolean: true }), name: 'designation' }]]
      ])('leaves active undefined when the server sends %s', async (_label, parameter) => {
        const { concept } = lookup({ resourceType: 'Parameters', parameter });

        expect((await concept).active).toBeUndefined();
      });

      it('lets a report of inactive win over a contradicting one', async () => {
        const { concept } = lookup({
          resourceType: 'Parameters',
          parameter: [
            { name: 'inactive', valueBoolean: false },
            property({ valueCode: 'inactive' }, { valueBoolean: true })
          ]
        });

        await expect(concept).resolves.toMatchObject({ active: false });
      });

      it.each([
        ['by default', undefined, ['inactive', 'version']],
        ['next to a configured property', { property: 'STATUS' }, ['STATUS', 'inactive', 'version']],
        ['only once', { property: 'inactive' }, ['inactive', 'version']]
      ])('requests the inactive and version properties %s', async (_label, lookupParameters, expected) => {
        const { fetchFn, concept } = lookup({ resourceType: 'Parameters' }, lookupParameters);
        await concept;

        expect(new URL(fetchFn.mock.calls[0][0]).searchParams.getAll('property')).toEqual(expected);
      });

      it('keeps the release of a server that returns only requested properties', async () => {
        const adapter = new FhirTerminologyAdapter({
          baseUrl: BASE_URL,
          systemUri: SYSTEM_URI,
          fetchFn: async url => {
            const requested = new URL(url).searchParams.getAll('property');
            const all = requested.length === 0;

            return {
              ok: true,
              status: 200,
              json: async () => ({
                resourceType: 'Parameters',
                parameter: all || requested.includes('version')
                  ? [{ name: 'version', valueString: '2026' }]
                  : []
              })
            };
          }
        });

        await expect(adapter.lookup('X1')).resolves.toMatchObject({ version: '2026' });
      });

      it.each([
        [{ resourceType: 'OperationOutcome', issue: [] }],
        [{ parameter: [{ name: 'display', valueString: 'Synthetic' }] }],
        [{ resourceType: 'Parameters', parameter: 'invalid' }],
        [null]
      ])('rejects %j with a data error although the status is 200', async body => {
        await expect(lookup(body).concept).rejects.toMatchObject({ kind: 'data' });
      });
    });

    it('should return null only when the code is not found', async () => {
      const adapter = new FhirTerminologyAdapter({
        baseUrl: BASE_URL,
        systemUri: SYSTEM_URI,
        fetchFn: vi.fn(async () => ({ ok: false, status: 404 }))
      });

      const concept = await adapter.lookup('INVALID');
      expect(concept).toBeNull();
    });

    it('should propagate a network failure', async () => {
      const adapter = new FhirTerminologyAdapter({
        baseUrl: BASE_URL,
        systemUri: SYSTEM_URI,
        fetchFn: vi.fn(async () => { throw new Error('network error'); })
      });

      await expect(adapter.lookup('INVALID')).rejects.toMatchObject({ kind: 'network' });
    });

    it('should propagate server failures instead of treating them as a missing code', async () => {
      const adapter = new FhirTerminologyAdapter({
        baseUrl: BASE_URL,
        systemUri: SYSTEM_URI,
        fetchFn: vi.fn(async () => ({ ok: false, status: 503 }))
      });

      await expect(adapter.lookup('INVALID')).rejects.toMatchObject({ kind: 'server', status: 503 });
    });

    it('should set Accept: application/fhir+json header', async () => {
      const mockFetch = createMockFetch({ resourceType: 'Parameters', parameter: [] });
      const adapter = new FhirTerminologyAdapter({
        baseUrl: BASE_URL,
        systemUri: SYSTEM_URI,
        fetchFn: mockFetch
      });

      await adapter.lookup('C34.1');
      const headers = mockFetch.mock.calls[0][1].headers;
      expect(headers['Accept']).toBe('application/fhir+json');
    });
  });

  describe('authentication', () => {
    it('should add Bearer auth header', async () => {
      const mockFetch = createMockFetch({ resourceType: 'Parameters', parameter: [] });
      const adapter = new FhirTerminologyAdapter({
        baseUrl: BASE_URL,
        systemUri: SYSTEM_URI,
        auth: { type: 'Bearer', token: 'tok' },
        fetchFn: mockFetch
      });

      await adapter.lookup('X');
      expect(mockFetch.mock.calls[0][1].headers['Authorization']).toBe('Bearer tok');
    });

    it('should add Basic auth header', async () => {
      const mockFetch = createMockFetch({ resourceType: 'Parameters', parameter: [] });
      const adapter = new FhirTerminologyAdapter({
        baseUrl: BASE_URL,
        systemUri: SYSTEM_URI,
        auth: { type: 'Basic', credentials: 'abc' },
        fetchFn: mockFetch
      });

      await adapter.lookup('X');
      expect(mockFetch.mock.calls[0][1].headers['Authorization']).toBe('Basic abc');
    });
  });

  describe('display in the requested language', () => {
    const createAdapter = (fetchFn, options) => new FhirTerminologyAdapter({
      baseUrl: 'https://fhir.example.invalid', systemUri: 'https://example.invalid/CodeSystem/synthetic', fetchFn, ...options
    });
    const expansion = contains => vi.fn(async () => ({ ok: true, status: 200, json: async () => ({ expansion: { contains } }) }));
    const SEARCH = { term: 'synthetic', limit: 10, offset: 0 };

    it('takes display first, then the designation in the language, then any designation, then the code', async () => {
      const designation = [{ language: 'en', value: 'English' }, { language: 'de-DE', value: 'Deutsch' }];
      const { items } = await createAdapter(expansion([
        { code: '1', display: 'Display', designation },
        { code: '2', designation },
        { code: '3', designation: [{ value: 'Without language' }] },
        { code: '4' }
      ]), { language: 'de' }).search(SEARCH);

      expect(items.map(item => item.display)).toEqual(['Display', 'Deutsch', 'Without language', '4']);
    });

    it('follows the browser, then English, only when the language is set to an empty string', async () => {
      const languages = [];

      for (const navigator of [{ languages: ['fr-CH'] }, { language: 'it-IT' }, {}]) {
        vi.stubGlobal('navigator', navigator);
        const fetchFn = expansion([]);
        await createAdapter(fetchFn, { language: '' }).search(SEARCH);
        languages.push(new URL(fetchFn.mock.calls[0][0]).searchParams.get('displayLanguage'));
      }
      vi.unstubAllGlobals();

      expect(languages).toEqual(['fr', 'it', 'en']);
    });

    it('sends the language of a search as a header with the header strategy', async () => {
      const fetchFn = expansion([]);
      await createAdapter(fetchFn, { language: 'de', languageStrategy: 'header' }).search(SEARCH);

      const [url, { headers }] = fetchFn.mock.calls[0];
      expect(headers['Accept-Language']).toBe('de');
      expect(new URL(url).searchParams.has('displayLanguage')).toBe(false);
    });

    it.each(['param', 'header'])('requests the language given for one search (%s strategy)', async languageStrategy => {
      const fetchFn = expansion([]);
      const adapter = createAdapter(fetchFn, {
        language: 'de', languageStrategy, expandParameters: { displayLanguage: 'fr' }
      });
      await adapter.search({ ...SEARCH, language: 'en-GB' });

      const [url, { headers }] = fetchFn.mock.calls[0];
      expect(new URL(url).searchParams.getAll('displayLanguage')).toEqual(languageStrategy === 'param' ? ['en'] : []);
      expect(headers['Accept-Language']).toBe(languageStrategy === 'header' ? 'en' : undefined);
    });

    it('keeps the configured language for the next search and for an empty language', async () => {
      const fetchFn = expansion([]);
      const adapter = createAdapter(fetchFn, { language: 'de' });
      await adapter.search({ ...SEARCH, language: 'en' });
      await adapter.search(SEARCH);
      await adapter.search({ ...SEARCH, language: '' });

      expect(fetchFn.mock.calls.map(([url]) => new URL(url).searchParams.get('displayLanguage')))
        .toEqual(['en', 'de', 'de']);
    });

    it('picks the designation in the language given for one search', async () => {
      const designation = [{ language: 'de', value: 'Deutsch' }, { language: 'en', value: 'English' }];
      const adapter = createAdapter(expansion([{ code: '1', designation }]), { language: 'de' });

      expect((await adapter.search({ ...SEARCH, language: 'en' })).items[0].display).toBe('English');
    });
  });

  describe('malformed server responses', () => {
    const SEARCH = { term: 'synthetic', limit: 10, offset: 0 };
    const adapterFor = json => new FhirTerminologyAdapter({
      baseUrl: BASE_URL,
      systemUri: SYSTEM_URI,
      fetchFn: vi.fn(async () => ({ ok: true, status: 200, json }))
    });
    const search = body => adapterFor(async () => body).search(SEARCH);
    const lookup = body => adapterFor(async () => body).lookup('X1');
    const parseError = new SyntaxError('Unexpected token \'<\'');
    const failToParse = async () => { throw parseError; };

    it.each([
      [null],
      [undefined],
      ['text'],
      [7],
      [[]],
      [{}],
      [{ resourceType: 'OperationOutcome', issue: [] }],
      [{ expansion: null }],
      [{ expansion: 'text' }],
      [{ expansion: 7 }],
      [{ expansion: { contains: null } }],
      [{ expansion: { contains: { 0: { code: 'X1' }, length: 1 } } }],
      [{ expansion: { contains: [{ code: 'X1' }], total: '1' } }],
      [{ expansion: { contains: [{ code: 'X1' }], total: null } }],
      [{ expansion: { contains: [{ code: 'X1' }, null] } }],
      [{ expansion: { contains: [{ code: 'X1' }, 'X2'] } }],
      [{ expansion: { contains: [{ code: 'X1' }, { code: 7 }] } }],
      [{ expansion: { contains: [{ code: 'X1' }, { code: ' ' }] } }],
      [{ expansion: { contains: [{ code: 'X1', system: 7 }] } }],
      [{ expansion: { contains: [{ code: 'X1', designation: [null] }] } }]
    ])('search() rejects %j with a data error', async body => {
      const error = await search(body).catch(reason => reason);

      expect(error).toBeInstanceOf(TerminologyRequestError);
      expect(error).toMatchObject({ kind: 'data', host: 'fhir.bfarm.de' });
    });

    it.each([
      [{ resourceType: 'Parameters', parameter: { name: 'display' } }],
      [{ resourceType: 'Parameters', parameter: [null] }],
      [{ resourceType: 'Parameters', parameter: [{ name: 'property', part: 'text' }] }],
      [{ resourceType: 'Parameters', parameter: [{ name: 'property', part: [null] }] }]
    ])('lookup() rejects %j with a data error', async body => {
      const error = await lookup(body).catch(reason => reason);

      expect(error).toBeInstanceOf(TerminologyRequestError);
      expect(error).toMatchObject({ kind: 'data', host: 'fhir.bfarm.de' });
    });

    it.each([
      ['search', adapter => adapter.search(SEARCH)],
      ['lookup', adapter => adapter.lookup('X1')]
    ])('%s() reports a body that is no JSON as a data error and keeps the cause', async (_method, call) => {
      const error = await call(adapterFor(failToParse)).catch(reason => reason);

      expect(error).toBeInstanceOf(TerminologyRequestError);
      expect(error).toMatchObject({ kind: 'data', host: 'fhir.bfarm.de', cause: parseError });
    });

    it.each([
      [{}, undefined],
      [{ total: 0 }, 0],
      [{ contains: [], total: 3 }, 3]
    ])('reads the expansion %j as a search without hits', async (expansion, total) => {
      await expect(search({ expansion })).resolves.toEqual({ items: [], total });
    });

    it.each([
      ['text'],
      [{ name: 'version', valueString: '2026' }],
      [[null]],
      [[{ valueString: '2026' }]],
      [[{ name: 'version' }]],
      [[{ name: 'version', valueString: 2026 }]],
      [[{ name: 'used-codesystem', valueUri: `${SYSTEM_URI}|` }]]
    ])('keeps the hits without a release when the expansion parameters are %j', async parameter => {
      const { items } = await search({ expansion: { parameter, contains: [{ code: 'X1', display: 'Synthetic' }] } });

      expect(items).toEqual([
        { code: 'X1', display: 'Synthetic', system: SYSTEM_URI, version: undefined, active: true }
      ]);
    });

    it('shows the code when neither display nor designation is usable', async () => {
      const { items } = await search({ expansion: { contains: [
        { code: 'X1', designation: [] },
        { code: 'X2', designation: [{}] },
        { code: 'X3', display: '', designation: null }
      ] } });

      expect(items.map(({ display }) => display)).toEqual(['X1', 'X2', 'X3']);
    });

    it.each([
      [undefined],
      [[]],
      [[{ name: 'display' }, { name: 'name' }, { name: 'version' }]]
    ])('lookup() returns the code alone when the parameters are %j', async parameter => {
      await expect(lookup({ resourceType: 'Parameters', parameter })).resolves.toEqual({
        code: 'X1', display: 'X1', system: SYSTEM_URI, version: undefined, active: undefined
      });
    });
  });
});
