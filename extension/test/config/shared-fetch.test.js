import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FhirProvider } from '../../src/providers/FhirProvider.js';
import { StaticProvider } from '../../src/providers/StaticProvider.js';
import {
  createDefaultFhirProviderConfigs,
  createDefaultPackageProviders,
  createDefaultTerminologyConfig,
  createDefaultTerminologyServices
} from '../../src/config/terminology-config.js';

const SHARED_HEADER = 'Bearer synthetic-token';

/** Options that switch off everything a test does not look at. */
const ISOLATED = Object.freeze({
  enableSnomed: false,
  enableFhirDefaults: false,
  enablePackageDefaults: false,
  packageAutoDiscovery: false,
  loaderConfig: false
});

function createFhirResponse(url) {
  return {
    ok: true,
    status: 200,
    json: async () => (String(url).includes('/CodeSystem?')
      ? { entry: [ { resource: { title: 'Loaded system', version: '1.0.0' } } ] }
      : { resourceType: 'Parameters', expansion: { contains: [], total: 0 }, items: [], total: 0 })
  };
}

function createFetch() {
  return vi.fn(async url => createFhirResponse(url));
}

/** A host wrapper that attaches a token and sends the request with `transport`. */
function createTokenFetch(transport) {
  return vi.fn((url, init = {}) => transport(url, {
    ...init,
    headers: { ...init.headers, Authorization: SHARED_HEADER }
  }));
}

function createFhirConfig(id, overrides = {}) {
  return {
    id,
    displayName: `Synthetic ${id}`,
    systemUri: `https://example.test/CodeSystem/${id}`,
    valueSetUri: `https://example.test/ValueSet/${id}`,
    baseUrl: `https://${id}.example.test/fhir`,
    ...overrides
  };
}

function createPackageConfig(id, fallbackOverrides = {}, overrides = {}) {
  return {
    id,
    displayName: `Synthetic ${id}`,
    systemUri: `https://example.test/CodeSystem/${id}`,
    codeSystem: {
      resourceType: 'CodeSystem',
      url: `https://example.test/CodeSystem/${id}`,
      concept: [ { code: 'EXAMPLE-1', display: 'Example concept' } ]
    },
    fallbackFhirConfig: createFhirConfig(`${id}-live`, {
      // A fallback has to serve the code system of the package.
      systemUri: `https://example.test/CodeSystem/${id}`,
      ...fallbackOverrides
    }),
    ...overrides
  };
}

function deepFreeze(value) {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.freeze(value);
    Object.values(value).forEach(deepFreeze);
  }

  return value;
}

function requestedHosts(fetchMock) {
  return fetchMock.mock.calls.map(([ url ]) => new URL(url).hostname);
}

describe('shared fetchFn', () => {
  let pageFetch;

  beforeEach(() => {
    // Every request that bypasses the host's wrapper ends up here.
    pageFetch = createFetch();
    vi.stubGlobal('fetch', pageFetch);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('attaches a host token to the requests of every configured FHIR provider', async () => {
    const server = createFetch();
    const fetchFn = createTokenFetch(server);
    const { terminologyRegistry } = createDefaultTerminologyServices({
      ...ISOLATED,
      enableSnomed: true,
      enableFhirDefaults: true,
      serverConfig: { fhirBaseUrl: 'https://default.example.test/fhir' },
      snomedConfig: { edition: '11000274103' },
      fhirProviderOverrides: [ createFhirConfig('overridden-extra') ],
      additionalFhirProviders: [ createFhirConfig('additional') ],
      fhirProviders: [ createFhirConfig('plain') ],
      fetchFn
    });
    const providerIds = [
      'snomed-ct', 'loinc', 'icd-10-gm', 'ops', 'atc', 'overridden-extra', 'additional', 'plain'
    ];

    expect(terminologyRegistry.listProviders().map(provider => provider.id)).toEqual(providerIds);

    for (const providerId of providerIds) {
      server.mockClear();
      await terminologyRegistry.search('synthetic', providerId);
      await terminologyRegistry.getProvider(providerId).lookup('EXAMPLE-1');

      expect(server, providerId).toHaveBeenCalledTimes(2);
      for (const [ , init ] of server.mock.calls) {
        expect(init.headers.Authorization, providerId).toBe(SHARED_HEADER);
      }
    }

    expect(pageFetch).not.toHaveBeenCalled();
  });

  describe.each([ 'additionalFhirProviders', 'fhirProviders' ])('%s', option => {
    // `additionalFhirProviders` is appended to the built-in FHIR providers.
    const createServices = config => createDefaultTerminologyServices({
      ...ISOLATED,
      enableFhirDefaults: option === 'additionalFhirProviders',
      disabledProviderIds: [ 'loinc', 'icd-10-gm', 'ops', 'atc' ],
      ...config
    }).terminologyRegistry;

    it('uses the shared fetchFn for a configuration without its own', async () => {
      const fetchFn = createFetch();
      const registry = createServices({
        [option]: [
          createFhirConfig('extra'),
          createFhirConfig('extra-undefined', { fetchFn: undefined })
        ],
        fetchFn
      });

      await registry.search('synthetic', 'extra');
      await registry.search('synthetic', 'extra-undefined');

      expect(requestedHosts(fetchFn)).toEqual([
        'extra.example.test',
        'extra-undefined.example.test'
      ]);
      expect(pageFetch).not.toHaveBeenCalled();
    });

    it('prefers the fetchFn of the provider configuration', async () => {
      const fetchFn = createFetch();
      const ownFetchFn = createFetch();
      const registry = createServices({
        [option]: [ createFhirConfig('own', { fetchFn: ownFetchFn }) ],
        fetchFn
      });

      await registry.search('synthetic', 'own');

      expect(requestedHosts(ownFetchFn)).toEqual([ 'own.example.test' ]);
      expect(fetchFn).not.toHaveBeenCalled();
      expect(pageFetch).not.toHaveBeenCalled();
    });

    it('uses the page fetch when no fetchFn is given', async () => {
      const registry = createServices({ [option]: [ createFhirConfig('extra') ] });

      await registry.search('synthetic', 'extra');

      expect(requestedHosts(pageFetch)).toEqual([ 'extra.example.test' ]);
    });

    it('registers ready-made provider instances unchanged', async () => {
      const fetchFn = createFetch();
      const instanceFetchFn = createFetch();
      const fhirInstance = new FhirProvider(
        createFhirConfig('fhir-instance', { fetchFn: instanceFetchFn })
      );
      const pageFetchInstance = new FhirProvider(createFhirConfig('page-fetch-instance'));
      const duckTyped = Object.freeze({
        id: 'duck-typed',
        displayName: 'Synthetic duck-typed provider',
        systemUri: 'https://example.test/CodeSystem/duck-typed',
        search: async () => ({ concepts: [], total: 0 }),
        lookup: async () => null,
        validate: async () => false
      });
      const registry = createServices({
        [option]: [ fhirInstance, pageFetchInstance, duckTyped ],
        fetchFn
      });

      expect(registry.getProvider('fhir-instance')).toBe(fhirInstance);
      expect(registry.getProvider('page-fetch-instance')).toBe(pageFetchInstance);
      expect(registry.getProvider('duck-typed')).toBe(duckTyped);

      await registry.search('synthetic', 'fhir-instance');
      await registry.search('synthetic', 'page-fetch-instance');

      expect(requestedHosts(instanceFetchFn)).toEqual([ 'fhir-instance.example.test' ]);
      expect(requestedHosts(pageFetch)).toEqual([ 'page-fetch-instance.example.test' ]);
      expect(fetchFn).not.toHaveBeenCalled();
    });

    it('does not modify the configuration of the caller', () => {
      const providerConfig = createFhirConfig('extra');
      const list = [ providerConfig ];
      const snapshot = { ...providerConfig };

      createServices({ [option]: list, fetchFn: createFetch() });

      expect(list).toEqual([ snapshot ]);
      expect(list[0]).toBe(providerConfig);
      expect(providerConfig).not.toHaveProperty('fetchFn');
      expect(() => createServices(deepFreeze({
        [option]: [ createFhirConfig('extra') ],
        fetchFn: createFetch()
      }))).not.toThrow();
    });
  });

  it('applies to createDefaultFhirProviderConfigs used on its own', () => {
    const fetchFn = createFetch();
    const ownFetchFn = createFetch();
    const configs = createDefaultFhirProviderConfigs({
      fhirBaseUrl: 'https://default.example.test/fhir',
      fetchFn,
      fhirProviderOverrides: [ { id: 'ops', fetchFn: ownFetchFn } ],
      additionalFhirProviders: [
        createFhirConfig('extra'),
        createFhirConfig('own', { fetchFn: ownFetchFn })
      ]
    });

    expect(new Map(configs.map(config => [ config.id, config.fetchFn ]))).toEqual(new Map([
      [ 'loinc', fetchFn ],
      [ 'icd-10-gm', fetchFn ],
      [ 'ops', ownFetchFn ],
      [ 'atc', fetchFn ],
      [ 'extra', fetchFn ],
      [ 'own', ownFetchFn ]
    ]));
  });

  it('hands the auth of a provider to the shared fetchFn, which decides what is sent', async () => {
    const server = createFetch();
    const search = async fetchFn => {
      await createDefaultTerminologyServices({
        ...ISOLATED,
        fhirProviders: [ createFhirConfig('own-auth', {
          auth: { type: 'Bearer', token: 'synthetic-own' }
        }) ],
        fetchFn
      }).terminologyRegistry.search('synthetic', 'own-auth');

      return server.mock.lastCall[1].headers.Authorization;
    };

    // The documented wrapper: the token is a default below `init.headers`.
    await expect(search((url, init = {}) => server(url, {
      ...init,
      headers: { Authorization: SHARED_HEADER, ...init.headers }
    }))).resolves.toBe('Bearer synthetic-own');
    await expect(search(createTokenFetch(server))).resolves.toBe(SHARED_HEADER);
  });

  it.each([ 'fhir', 'snowstorm' ])('accepts the plain browser fetch as fetchFn (%s)', async transport => {
    const requests = [];
    // Browsers throw "Illegal invocation" unless `this` is undefined or the window.
    const browserFetch = async function(url) {
      if (this !== undefined && this !== globalThis) {
        throw new TypeError('Illegal invocation');
      }

      requests.push(new URL(url).hostname);
      return createFhirResponse(url);
    };
    const { terminologyRegistry } = createDefaultTerminologyServices({
      ...ISOLATED,
      enableSnomed: true,
      snomedConfig: {
        transport,
        baseUrl: 'https://snomed.example.test/api',
        edition: '11000274103',
        branch: 'MAIN/SNOMEDCT-DE'
      },
      fhirProviders: [ createFhirConfig('extra') ],
      fetchFn: browserFetch
    });

    await terminologyRegistry.search('synthetic', 'snomed-ct');
    await terminologyRegistry.search('synthetic', 'extra');

    expect(requests).toEqual([ 'snomed.example.test', 'extra.example.test' ]);
  });

  it('adds no fetchFn to any configuration when none is given', () => {
    const extra = createFhirConfig('extra');
    const packageConfig = createPackageConfig('hybrid');
    const config = createDefaultTerminologyConfig({
      ...ISOLATED,
      enableFhirDefaults: true,
      serverConfig: { fhirBaseUrl: 'https://default.example.test/fhir' },
      additionalFhirProviders: [ extra ],
      packageProviders: [ packageConfig ],
      loaderConfig: {}
    });

    for (const providerConfig of config.fhirProviders) {
      expect(providerConfig).not.toHaveProperty('fetchFn');
    }
    expect(config.packageProviders).toEqual([ packageConfig ]);
    expect(config.loaderConfig).not.toHaveProperty('fetchFn');
  });

  describe.each([ 'fhir', 'snowstorm' ])('SNOMED CT over %s', transport => {
    const createServices = config => createDefaultTerminologyServices({
      ...ISOLATED,
      enableSnomed: true,
      ...config,
      snomedConfig: {
        transport,
        baseUrl: 'https://snomed.example.test/api',
        edition: '11000274103',
        branch: 'MAIN/SNOMEDCT-DE',
        ...config.snomedConfig
      }
    }).terminologyRegistry;

    it('uses the shared fetchFn unless snomedConfig has its own', async () => {
      const fetchFn = createFetch();
      const ownFetchFn = createFetch();

      await createServices({ fetchFn }).search('synthetic', 'snomed-ct');
      await createServices({ fetchFn, snomedConfig: { fetchFn: ownFetchFn } })
        .search('synthetic', 'snomed-ct');

      expect(fetchFn).toHaveBeenCalledTimes(1);
      expect(ownFetchFn).toHaveBeenCalledTimes(1);
      expect(pageFetch).not.toHaveBeenCalled();
    });
  });

  describe.each([ 'additionalPackageProviders', 'packageProviders' ])('%s', option => {
    const createServices = config => createDefaultTerminologyServices({ ...ISOLATED, ...config })
      .terminologyRegistry;

    it('uses the shared fetchFn for the FHIR fallback unless fallbackFhirConfig has its own', async () => {
      const fetchFn = createFetch();
      const ownFetchFn = createFetch();
      const config = deepFreeze({
        [option]: [
          createPackageConfig('hybrid'),
          createPackageConfig('own', { fetchFn: ownFetchFn })
        ],
        fetchFn
      });
      const registry = createServices(config);

      await registry.search('missing-locally', 'hybrid');
      await registry.search('missing-locally', 'own');

      expect(requestedHosts(fetchFn)).toEqual([ 'hybrid-live.example.test' ]);
      expect(requestedHosts(ownFetchFn)).toEqual([ 'own-live.example.test' ]);
      expect(pageFetch).not.toHaveBeenCalled();
      expect(config[option][0].fallbackFhirConfig).not.toHaveProperty('fetchFn');
    });

    it('leaves ready-made providers and fallback providers unchanged', async () => {
      const fetchFn = createFetch();
      const readyMade = new StaticProvider(
        'ready-made', 'Ready-made', 'https://example.test/CodeSystem/ready-made', []
      );
      const fallbackProvider = new FhirProvider(createFhirConfig('ready-made-fallback', {
        systemUri: 'https://example.test/CodeSystem/hybrid'
      }));
      const registry = createServices({
        [option]: [
          readyMade,
          createPackageConfig('hybrid', {}, { fallbackFhirConfig: undefined, fallbackProvider })
        ],
        fetchFn
      });

      expect(registry.getProvider('ready-made')).toBe(readyMade);

      await registry.search('missing-locally', 'hybrid');

      expect(requestedHosts(pageFetch)).toEqual([ 'ready-made-fallback.example.test' ]);
      expect(fetchFn).not.toHaveBeenCalled();
    });
  });

  it('applies to createDefaultPackageProviders used on its own', () => {
    const fetchFn = createFetch();
    const [ provider ] = createDefaultPackageProviders({
      ...ISOLATED,
      additionalPackageProviders: [ createPackageConfig('hybrid') ],
      fetchFn
    });

    expect(provider.fallbackFhirConfig.fetchFn).toBe(fetchFn);
  });

  describe('dynamic loader', () => {
    const SYSTEM_URI = 'https://example.test/CodeSystem/loaded';
    const createLoader = config => createDefaultTerminologyServices({
      ...ISOLATED,
      serverConfig: { fhirBaseUrl: 'https://default.example.test/fhir' },
      loaderConfig: {},
      ...config
    }).terminologyProviderLoader;

    it.each([
      [ 'without its own fetchFn', {} ],
      [ 'with an undefined fetchFn', { fetchFn: undefined } ]
    ])('uses the shared fetchFn for metadata and searches %s', async (_, loaderConfig) => {
      const fetchFn = createFetch();
      const provider = await createLoader({ fetchFn, loaderConfig: Object.freeze(loaderConfig) })
        .ensureProvider(SYSTEM_URI);

      await provider.search('synthetic');

      expect(fetchFn).toHaveBeenCalledTimes(2);
      expect(pageFetch).not.toHaveBeenCalled();
    });

    it('prefers loaderConfig.fetchFn', async () => {
      const fetchFn = createFetch();
      const ownFetchFn = createFetch();
      const provider = await createLoader({ fetchFn, loaderConfig: { fetchFn: ownFetchFn } })
        .ensureProvider(SYSTEM_URI);

      await provider.search('synthetic');

      expect(ownFetchFn).toHaveBeenCalledTimes(2);
      expect(fetchFn).not.toHaveBeenCalled();
      expect(pageFetch).not.toHaveBeenCalled();
    });

    it('passes the shared fetchFn to a loadProvider of the host', async () => {
      const fetchFn = createFetch();
      const loadProvider = vi.fn(async systemUri => new StaticProvider(
        'loaded', 'Loaded', systemUri, []
      ));

      await createLoader({ fetchFn, loaderConfig: { loadProvider } }).ensureProvider(SYSTEM_URI);

      expect(loadProvider).toHaveBeenCalledWith(
        SYSTEM_URI, 'https://default.example.test/fhir', fetchFn
      );
    });
  });
});
