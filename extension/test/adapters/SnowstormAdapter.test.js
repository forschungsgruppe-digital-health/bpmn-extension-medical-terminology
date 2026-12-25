import { describe, it, expect, vi } from 'vitest';
import { SnowstormAdapter } from '../../src/adapters/SnowstormAdapter.js';
import { TerminologyRequestError } from '../../src/core/TerminologyRequestError.js';

function createMockFetch(responseBody, ok = true) {
  return vi.fn(async () => ({
    ok,
    status: ok ? 200 : 500,
    json: async () => responseBody
  }));
}

describe('SnowstormAdapter', () => {
  const BASE_URL = 'https://snowstorm.example.com/snomed-ct';

  describe('branch', () => {
    it('queries MAIN without a branch, as before, but warns once', async () => {
      vi.resetModules();
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});

      try {
        const { SnowstormAdapter: FreshSnowstormAdapter } =
          await import('../../src/adapters/SnowstormAdapter.js');
        const mockFetch = createMockFetch({ items: [], total: 0 });
        const adapter = new FreshSnowstormAdapter({ baseUrl: BASE_URL, fetchFn: mockFetch });
        new FreshSnowstormAdapter({ baseUrl: BASE_URL, fetchFn: mockFetch });

        await adapter.search({ term: 'heart', limit: 15, offset: 0 });

        expect(new URL(mockFetch.mock.calls[0][0]).pathname).toBe('/snomed-ct/MAIN/concepts');
        expect(warn).toHaveBeenCalledTimes(1);
        expect(warn.mock.calls[0][0]).toContain('SnowstormAdapter has no branch configured');
        expect(warn.mock.calls[0][0]).toContain('MAIN/SNOMEDCT-DE');
      } finally {
        warn.mockRestore();
      }
    });

    it('does not warn when a branch is configured', async () => {
      vi.resetModules();
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});

      try {
        const { SnowstormAdapter: FreshSnowstormAdapter } =
          await import('../../src/adapters/SnowstormAdapter.js');
        new FreshSnowstormAdapter({ baseUrl: BASE_URL, branch: 'MAIN/SNOMEDCT-DE' });

        expect(warn).not.toHaveBeenCalled();
      } finally {
        warn.mockRestore();
      }
    });
  });

  describe('search()', () => {
    it('should call correct URL with parameters', async () => {
      const mockFetch = createMockFetch({ items: [], total: 0 });
      const adapter = new SnowstormAdapter({ baseUrl: BASE_URL, fetchFn: mockFetch });

      await adapter.search({ term: 'pneumonia', limit: 10, offset: 0 });

      const calledUrl = new URL(mockFetch.mock.calls[0][0]);
      expect(calledUrl.pathname).toContain('/MAIN/concepts');
      expect(calledUrl.searchParams.get('term')).toBe('pneumonia');
      expect(calledUrl.searchParams.get('limit')).toBe('10');
      expect(calledUrl.searchParams.get('offset')).toBe('0');
      expect(calledUrl.searchParams.get('activeFilter')).toBe('true');
      expect(calledUrl.searchParams.get('language')).toBe('de');
    });

    it('should map Snowstorm response to Concept objects with a canonical FHIR version URI', async () => {
      const mockResponse = {
        items: [
          {
            conceptId: '233604007',
            pt: { term: 'Pneumonia' },
            fsn: { term: 'Pneumonia (disorder)' },
            releasedEffectiveTime: 20240901,
            moduleId: '900000000000207008',
            active: true,
            definitionStatus: 'PRIMITIVE'
          }
        ],
        total: 1
      };
      const adapter = new SnowstormAdapter({ baseUrl: BASE_URL, fetchFn: createMockFetch(mockResponse) });

      const result = await adapter.search({ term: 'pneumonia', limit: 10, offset: 0 });
      expect(result.items).toHaveLength(1);
      expect(result.items[0]).toEqual({
        code: '233604007',
        display: 'Pneumonia',
        system: 'http://snomed.info/sct',
        // 🟢 Erwartet jetzt die offizielle FHIR-konforme URI im version-Feld
        version: 'http://snomed.info/sct/900000000000207008/version/20240901',
        active: true,
        properties: {
          fsn: 'Pneumonia (disorder)',
          semanticTag: 'disorder',
          definitionStatus: 'PRIMITIVE'
        }
      });
      expect(result.total).toBe(1);
    });

    it('should pass additional params like ECL', async () => {
      const mockFetch = createMockFetch({ items: [], total: 0 });
      const adapter = new SnowstormAdapter({ baseUrl: BASE_URL, fetchFn: mockFetch });

      await adapter.search({
        term: 'CT',
        limit: 5,
        offset: 0,
        additionalParams: { ecl: '<71388002', semanticTag: 'procedure' }
      });

      const calledUrl = new URL(mockFetch.mock.calls[0][0]);
      expect(calledUrl.searchParams.get('ecl')).toBe('<71388002');
      expect(calledUrl.searchParams.get('semanticTag')).toBe('procedure');
    });

    it('should use custom branch', async () => {
      const mockFetch = createMockFetch({ items: [], total: 0 });
      const adapter = new SnowstormAdapter({ baseUrl: BASE_URL, branch: 'MAIN/SNOMEDCT-DE', fetchFn: mockFetch });

      await adapter.search({ term: 'test', limit: 5, offset: 0 });

      const calledUrl = mockFetch.mock.calls[0][0];
      expect(calledUrl).toContain('MAIN/SNOMEDCT-DE/concepts');
    });

    it('forwards base URL, branch, language header, and ECL to Snowstorm', async () => {
      const mockFetch = createMockFetch({ items: [], total: 0 });
      const adapter = new SnowstormAdapter({
        baseUrl: 'https://snowstorm.example.com/snowstorm/snomed-ct',
        branch: 'MAIN',
        language: 'de-DE',
        languageStrategy: 'header',
        fetchFn: mockFetch
      });

      await adapter.search({
        term: 'pneumonia',
        limit: 5,
        offset: 10,
        additionalParams: { ecl: '< 404684003' }
      });

      const calledUrl = new URL(mockFetch.mock.calls[0][0]);
      const requestOptions = mockFetch.mock.calls[0][1];
      expect(calledUrl.origin).toBe('https://snowstorm.example.com');
      expect(calledUrl.pathname).toBe('/snowstorm/snomed-ct/MAIN/concepts');
      expect(calledUrl.searchParams.get('ecl')).toBe('< 404684003');
      expect(requestOptions.headers['Accept-Language']).toBe('de');
    });

    it('does not mutate caller headers and honours per-search language override', async () => {
      const mockFetch = createMockFetch({ items: [], total: 0 });
      const callerHeaders = { 'X-Client': 'demo' };
      const adapter = new SnowstormAdapter({
        baseUrl: 'https://snowstorm.example.com/snowstorm/snomed-ct',
        branch: 'MAIN',
        language: 'de',
        languageStrategy: 'header',
        headers: callerHeaders,
        fetchFn: mockFetch
      });

      await adapter.search({ term: 'pneumonia', limit: 5, offset: 0, language: 'fr-FR' });

      expect(callerHeaders).toEqual({ 'X-Client': 'demo' });
      expect(mockFetch.mock.calls[0][1].headers['Accept-Language']).toBe('fr');
    });

    it('resolves protocol-relative base URLs against the current origin', async () => {
      const mockFetch = createMockFetch({ items: [], total: 0 });
      const adapter = new SnowstormAdapter({
        baseUrl: '//snowstorm.example.com/snowstorm/snomed-ct',
        branch: 'MAIN',
        fetchFn: mockFetch
      });

      await adapter.search({ term: 'pneumonia', limit: 5, offset: 0 });

      const calledUrl = new URL(mockFetch.mock.calls[0][0]);
      expect(calledUrl.hostname).toBe('snowstorm.example.com');
      expect(calledUrl.pathname).toBe('/snowstorm/snomed-ct/MAIN/concepts');
    });

    it('should resolve relative base URLs against the current origin', async () => {
      const mockFetch = createMockFetch({ items: [], total: 0 });
      const adapter = new SnowstormAdapter({ baseUrl: '/snowstorm-api', fetchFn: mockFetch });

      await adapter.search({ term: 'pneumonia', limit: 5, offset: 0 });

      const calledUrl = new URL(mockFetch.mock.calls[0][0]);
      expect(calledUrl.pathname).toContain('/snowstorm-api/MAIN/concepts');
    });

    it('should handle empty items', async () => {
      const adapter = new SnowstormAdapter({ baseUrl: BASE_URL, fetchFn: createMockFetch({ items: [] }) });
      const result = await adapter.search({ term: 'xyz', limit: 5, offset: 0 });
      expect(result.items).toEqual([]);
      expect(result.total).toBeUndefined();
    });

    it('classifies a browser CORS or network failure as a network error', async () => {
      const adapter = new SnowstormAdapter({
        baseUrl: BASE_URL,
        fetchFn: vi.fn(async () => { throw new TypeError('Failed to fetch'); })
      });

      await expect(adapter.search({ term: 'test', limit: 5, offset: 0 }))
        .rejects.toMatchObject({
          kind: 'network',
          host: 'snowstorm.example.com'
        });
    });

    it('forwards an abort signal for an in-flight search', async () => {
      const controller = new AbortController();
      const mockFetch = vi.fn((_, { signal }) => new Promise((_, reject) => {
        signal.addEventListener('abort', () => reject(new Error('aborted')));
      }));
      const adapter = new SnowstormAdapter({ baseUrl: BASE_URL, fetchFn: mockFetch });

      const result = adapter.search({ term: 'test', limit: 5, offset: 0, signal: controller.signal });
      controller.abort();

      await expect(result).rejects.toMatchObject({ kind: 'aborted' });
    });

    it('classifies an HTTP redirect as a redirect error', async () => {
      const adapter = new SnowstormAdapter({
        baseUrl: BASE_URL,
        fetchFn: vi.fn(async () => ({ ok: false, status: 302 }))
      });

      await expect(adapter.search({ term: 'test', limit: 5, offset: 0 }))
        .rejects.toMatchObject({
          kind: 'redirect',
          status: 302,
          host: 'snowstorm.example.com'
        });
    });

    it('rejects a followed Snowstorm redirect instead of parsing its target response', async () => {
      const adapter = new SnowstormAdapter({
        baseUrl: BASE_URL,
        fetchFn: vi.fn(async () => ({
          ok: true,
          status: 200,
          redirected: true,
          url: 'https://static-web.example.com/html/denied.html'
        }))
      });

      await expect(adapter.search({ term: 'test', limit: 5, offset: 0 }))
        .rejects.toMatchObject({ kind: 'redirect', status: 200 });
    });

    it('should reject with a server error on an HTTP failure', async () => {
      const adapter = new SnowstormAdapter({
        baseUrl: BASE_URL,
        fetchFn: vi.fn(async () => ({ ok: false, status: 503 }))
      });

      await expect(adapter.search({ term: 'test', limit: 5, offset: 0 }))
        .rejects.toMatchObject({
          kind: 'server',
          status: 503
        });
    });

    it('should reject with a data error for an invalid response', async () => {
      const adapter = new SnowstormAdapter({
        baseUrl: BASE_URL,
        fetchFn: createMockFetch({ items: [{ pt: { term: 'Missing concept id' } }] })
      });

      await expect(adapter.search({ term: 'test', limit: 5, offset: 0 }))
        .rejects.toMatchObject({ kind: 'data' });
    });
  });

  describe('lookup()', () => {
    it('should build canonical URI even if moduleId is returned as a number', async () => {
      const mockResponse = {
        conceptId: '169069000',
        pt: { term: 'CT of chest' },
        fsn: { term: 'CT of chest (procedure)' },
        releasedEffectiveTime: 20240901,
        moduleId: 11000274103, // Als Nummer geliefert
        active: true,
        definitionStatus: 'FULLY_DEFINED'
      };
      const adapter = new SnowstormAdapter({ baseUrl: BASE_URL, fetchFn: createMockFetch(mockResponse) });

      const concept = await adapter.lookup('169069000');
      expect(concept.code).toBe('169069000');
      expect(concept.display).toBe('CT of chest');
      expect(concept.system).toBe('http://snomed.info/sct');
      // 🟢 Prüft, ob auch Zahlen-ModuleIDs sauber in die URI fließen
      expect(concept.version).toBe('http://snomed.info/sct/11000274103/version/20240901');
    });

    it('should fallback to raw effectiveTime string if moduleId is missing', async () => {
      const mockResponse = {
        conceptId: '169069000',
        pt: { term: 'CT of chest' },
        fsn: { term: 'CT of chest (procedure)' },
        releasedEffectiveTime: 20240901, // Keine moduleId vorhanden
        active: true
      };
      const adapter = new SnowstormAdapter({ baseUrl: BASE_URL, fetchFn: createMockFetch(mockResponse) });

      const concept = await adapter.lookup('169069000');
      // 🟢 Abwärtskompatibilität: Wenn das Modul fehlt, nutzen wir die nackte Zeit als String
      expect(concept.version).toBe('20240901');
    });

    it('should return null when a concept is not found', async () => {
      const adapter = new SnowstormAdapter({
        baseUrl: BASE_URL,
        fetchFn: vi.fn(async () => ({ ok: false, status: 404 }))
      });
      const concept = await adapter.lookup('100001');
      expect(concept).toBeNull();
    });
  });

  describe('getParents()', () => {
    it('should return mapped parent concepts', async () => {
      const mockResponse = [
        { conceptId: '71388002', pt: { term: 'Procedure' }, fsn: { term: 'Procedure (procedure)' }, active: true }
      ];
      const adapter = new SnowstormAdapter({ baseUrl: BASE_URL, fetchFn: createMockFetch(mockResponse) });

      const parents = await adapter.getParents('169069000');
      expect(parents).toHaveLength(1);
      expect(parents[0].code).toBe('71388002');
    });

    it('should propagate a hierarchy server failure', async () => {
      const adapter = new SnowstormAdapter({
        baseUrl: BASE_URL,
        fetchFn: vi.fn(async () => ({ ok: false, status: 503 }))
      });
      await expect(adapter.getParents('100001')).rejects.toMatchObject({ kind: 'server', status: 503 });
    });
  });

  describe('getChildren()', () => {
    it('should return mapped child concepts', async () => {
      const mockResponse = {
        items: [
          { conceptId: '12345', pt: { term: 'Child' }, fsn: { term: 'Child (procedure)' }, active: true }
        ]
      };
      const adapter = new SnowstormAdapter({ baseUrl: BASE_URL, fetchFn: createMockFetch(mockResponse) });

      const children = await adapter.getChildren('169069000');
      expect(children).toHaveLength(1);
      expect(children[0].code).toBe('12345');
    });
  });

  describe('authentication headers', () => {
    it('should add Bearer auth header', async () => {
      const mockFetch = createMockFetch({ items: [], total: 0 });
      const adapter = new SnowstormAdapter({
        baseUrl: BASE_URL,
        auth: { type: 'Bearer', token: 'my-token' },
        fetchFn: mockFetch
      });

      await adapter.search({ term: 'test', limit: 5, offset: 0 });
      const headers = mockFetch.mock.calls[0][1].headers;
      expect(headers['Authorization']).toBe('Bearer my-token');
    });

    it('should add Basic auth header', async () => {
      const mockFetch = createMockFetch({ items: [], total: 0 });
      const adapter = new SnowstormAdapter({
        baseUrl: BASE_URL,
        auth: { type: 'Basic', credentials: 'dXNlcjpwYXNz' },
        fetchFn: mockFetch
      });

      await adapter.search({ term: 'test', limit: 5, offset: 0 });
      const headers = mockFetch.mock.calls[0][1].headers;
      expect(headers['Authorization']).toBe('Basic dXNlcjpwYXNz');
    });

    it('should add ApiKey header', async () => {
      const mockFetch = createMockFetch({ items: [], total: 0 });
      const adapter = new SnowstormAdapter({
        baseUrl: BASE_URL,
        auth: { type: 'ApiKey', apiKey: 'secret-key', headerName: 'X-Custom-Key' },
        fetchFn: mockFetch
      });

      await adapter.search({ term: 'test', limit: 5, offset: 0 });
      const headers = mockFetch.mock.calls[0][1].headers;
      expect(headers['X-Custom-Key']).toBe('secret-key');
    });

    it('should merge extra headers', async () => {
      const mockFetch = createMockFetch({ items: [], total: 0 });
      const adapter = new SnowstormAdapter({
        baseUrl: BASE_URL,
        headers: { 'X-Custom': 'value' },
        fetchFn: mockFetch
      });

      await adapter.search({ term: 'test', limit: 5, offset: 0 });
      const headers = mockFetch.mock.calls[0][1].headers;
      expect(headers['X-Custom']).toBe('value');
    });
  });

  describe('language', () => {
    const requestedLanguage = async (navigator, options) => {
      vi.stubGlobal('navigator', navigator);
      const fetchFn = vi.fn(async () => ({ ok: true, json: async () => ({ items: [], total: 0 }) }));

      try {
        await new SnowstormAdapter({ baseUrl: 'https://snowstorm.example.invalid', branch: 'MAIN', fetchFn, ...options })
          .search({ term: 'synthetic', limit: 10, offset: 0 });
        return new URL(fetchFn.mock.calls[0][0]).searchParams.get('language');
      } finally {
        vi.unstubAllGlobals();
      }
    };

    it('uses the configured language, narrowed to its primary subtag, or German by default', async () => {
      expect(await requestedLanguage({ languages: ['fr-CH'] }, { language: 'it-IT' })).toBe('it');
      expect(await requestedLanguage({ languages: ['fr-CH'] })).toBe('de');
    });

    it('follows the browser, then English, only when the language is set to an empty string', async () => {
      expect(await requestedLanguage({ languages: ['fr-CH', 'de'] }, { language: '' })).toBe('fr');
      expect(await requestedLanguage({ language: 'it-IT' }, { language: '' })).toBe('it');
      expect(await requestedLanguage({}, { language: '' })).toBe('en');
    });
  });

  describe('single concept and hierarchy responses', () => {
    const adapterFor = response => new SnowstormAdapter({
      baseUrl: 'https://snowstorm.example.invalid', branch: 'MAIN', fetchFn: vi.fn(async () => response)
    });
    const ok = body => ({ ok: true, status: 200, json: async () => body });

    it('reports no parents and no children for an unknown code', async () => {
      const adapter = adapterFor({ ok: false, status: 404 });

      await expect(adapter.getParents('1')).resolves.toEqual([]);
      await expect(adapter.getChildren('1')).resolves.toEqual([]);
    });

    it.each(['..', '.', '%2e%2e', '', ' ', '1/../..', '12A', '1234-5', '-1', undefined, null])(
      'sends no request for %j, which is no SNOMED CT code', async code => {
        const fetchFn = vi.fn(async () => ok({ conceptId: '1', fsn: { term: 'Wrong concept' } }));
        const adapter = new SnowstormAdapter({ baseUrl: 'https://snowstorm.example.invalid', branch: 'MAIN', fetchFn });

        await expect(adapter.lookup(code)).resolves.toBeNull();
        await expect(adapter.getParents(code)).resolves.toEqual([]);
        await expect(adapter.getChildren(code)).resolves.toEqual([]);
        expect(fetchFn).not.toHaveBeenCalled();
      }
    );

    it('accepts children as a plain list as well as wrapped in items', async () => {
      const child = { conceptId: '2', fsn: { term: 'Synthetic child (finding)' } };

      for (const body of [[child], { items: [child] }]) {
        expect(await adapterFor(ok(body)).getChildren('1')).toMatchObject([{ code: '2', properties: { semanticTag: 'finding' } }]);
      }
    });

    it.each([
      ['lookup', { fsn: { term: 'Synthetic without code' } }],
      ['lookup', null],
      ['getParents', { items: [] }],
      ['getParents', [{ conceptId: ' ' }]],
      ['getChildren', { items: 'none' }]
    ])('rejects an unusable %s response with a data error: %j', async (method, body) => {
      await expect(adapterFor(ok(body))[method]('1')).rejects.toMatchObject({ kind: 'data' });
    });
  });

  describe('malformed server responses', () => {
    const SEARCH = { term: 'synthetic', limit: 10, offset: 0 };
    const CONCEPT = { conceptId: '1', fsn: { term: 'Synthetic (finding)' }, active: true };
    const adapterFor = json => new SnowstormAdapter({
      baseUrl: BASE_URL, branch: 'MAIN', fetchFn: vi.fn(async () => ({ ok: true, status: 200, json }))
    });
    const answer = body => adapterFor(async () => body);
    const parseError = new SyntaxError('Unexpected token \'<\'');
    const failToParse = async () => { throw parseError; };

    it.each([
      [null],
      [undefined],
      ['text'],
      [7],
      [[CONCEPT]],
      [{}],
      [{ items: null }],
      [{ items: { 0: CONCEPT, length: 1 } }],
      [{ items: [CONCEPT], total: '1' }],
      [{ items: [CONCEPT], total: null }],
      [{ items: [CONCEPT, null] }],
      [{ items: [CONCEPT, '2'] }],
      [{ items: [CONCEPT, { conceptId: 2 }] }],
      [{ items: [CONCEPT, { conceptId: ' ' }] }],
      [{ items: [{ conceptId: '1', fsn: { term: 7 } }] }]
    ])('search() rejects %j with a data error', async body => {
      const error = await answer(body).search(SEARCH).catch(reason => reason);

      expect(error).toBeInstanceOf(TerminologyRequestError);
      expect(error).toMatchObject({ kind: 'data', host: 'snowstorm.example.com' });
    });

    it.each([
      ['lookup', undefined],
      ['lookup', '1'],
      ['lookup', []],
      ['lookup', { conceptId: 1 }],
      ['lookup', { conceptId: ' ' }],
      ['getParents', null],
      ['getParents', CONCEPT],
      ['getParents', [CONCEPT, null]],
      ['getParents', [CONCEPT, '2']],
      ['getParents', { items: [CONCEPT] }],
      ['getChildren', null],
      ['getChildren', {}],
      ['getChildren', { items: { 0: CONCEPT, length: 1 } }],
      ['getChildren', { items: [CONCEPT, { conceptId: 2 }] }]
    ])('%s() rejects %j with a data error', async (method, body) => {
      const error = await answer(body)[method]('1').catch(reason => reason);

      expect(error).toBeInstanceOf(TerminologyRequestError);
      expect(error).toMatchObject({ kind: 'data', host: 'snowstorm.example.com' });
    });

    it.each([
      ['search', SEARCH],
      ['lookup', '1'],
      ['getParents', '1'],
      ['getChildren', '1']
    ])('%s() reports a body that is no JSON as a data error and keeps the cause', async (method, argument) => {
      const error = await adapterFor(failToParse)[method](argument).catch(reason => reason);

      expect(error).toBeInstanceOf(TerminologyRequestError);
      expect(error).toMatchObject({ kind: 'data', host: 'snowstorm.example.com', cause: parseError });
    });

    it('shows the code of a concept that has only an identifier, in every method', async () => {
      const expected = {
        code: '1',
        display: '1',
        system: 'http://snomed.info/sct',
        version: undefined,
        active: undefined,
        properties: { fsn: '', semanticTag: undefined, definitionStatus: undefined }
      };

      for (const names of [{}, { pt: null, fsn: null }, { pt: {}, fsn: {} }]) {
        const concept = { conceptId: '1', ...names };

        await expect(answer({ items: [concept] }).search(SEARCH)).resolves.toMatchObject({ items: [expected] });
        await expect(answer(concept).lookup('1')).resolves.toMatchObject(expected);
        await expect(answer([concept]).getParents('2')).resolves.toMatchObject([expected]);
        await expect(answer({ items: [concept] }).getChildren('2')).resolves.toMatchObject([expected]);
      }
    });
  });
});
