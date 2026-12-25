import { afterEach, describe, expect, it, vi } from 'vitest';
import { FhirProvider } from '../../src/providers/FhirProvider.js';
import { SnomedCtProvider } from '../../src/providers/SnomedCtProvider.js';
import { TerminologyRequestError } from '../../src/core/TerminologyRequestError.js';
import {
  createDefaultPackageProviders,
  createDefaultTerminologyConfig,
  createDefaultTerminologyServices,
  createSnomedEditionUri
} from '../../src/config/terminology-config.js';

const DEFAULT_PROVIDER_IDS = [
  'snomed-ct',
  'loinc',
  'icd-10-gm',
  'ops',
  'atc',
  'hl7-terminology-r4-package',
  'ihe-xds-class',
  'ihe-xds-type',
  'kdl'
];

const SYNTHETIC_PACKAGE_CODE_SYSTEM = {
  resourceType: 'CodeSystem',
  id: 'example-codes',
  url: 'https://example.test/CodeSystem/example-codes',
  concept: [
    {
      code: 'EXAMPLE-1',
      display: 'Example concept'
    }
  ]
};

function createSuccessfulFhirFetch() {
  return vi.fn(async () => ({
    ok: true,
    status: 200,
    json: async () => ({
      // Answers $lookup as well; the search reads only the expansion.
      resourceType: 'Parameters',
      expansion: {
        contains: [],
        total: 0
      }
    })
  }));
}

const BUNDLED_PROVIDER_IDS = [
  'hl7-terminology-r4-package',
  'ihe-xds-class',
  'ihe-xds-type',
  'kdl'
];

// A server and an edition chosen by the integrator; nothing is preconfigured.
const LICENSED_SERVER_CONFIG = Object.freeze({
  serverConfig: { fhirBaseUrl: 'https://fhir.example.test/fhir' },
  snomedConfig: { edition: '11000274103' }
});

function getProviderIds(config = {}) {
  return createDefaultTerminologyServices({
    loaderConfig: false,
    packageAutoDiscovery: false,
    ...LICENSED_SERVER_CONFIG,
    ...config
  }).terminologyRegistry.listProviders().map(provider => provider.id);
}

describe('default terminology configuration matrix', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('standard configuration registers only bundled providers and contacts no server', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const config = createDefaultTerminologyConfig();
    const providerIds = createDefaultTerminologyServices({
      loaderConfig: false
    }).terminologyRegistry.listProviders().map(provider => provider.id);

    expect(providerIds).toEqual(BUNDLED_PROVIDER_IDS);
    expect(config.providers).toEqual([]);
    expect(config.fhirProviders).toEqual([]);
    expect(config.loaderConfig).toBe(false);
  });

  it('a configured server and SNOMED CT edition register every default provider', () => {
    expect(getProviderIds()).toEqual(DEFAULT_PROVIDER_IDS);
  });

  it('warns once when licensed providers are disabled for lack of a server', async () => {
    vi.resetModules();
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const freshConfigModule = await import('../../src/config/terminology-config.js');

    freshConfigModule.createDefaultTerminologyConfig({ enablePackageDefaults: false });
    freshConfigModule.createDefaultTerminologyConfig({ enablePackageDefaults: false });

    const messages = warn.mock.calls.map(([message]) => message);
    expect(messages.filter(message => message.includes('SNOMED CT is disabled'))).toHaveLength(1);
    expect(messages.filter(message => message.includes('LOINC, ICD-10-GM, OPS, ATC are disabled')))
      .toHaveLength(1);
  });

  it('keeps SNOMED CT disabled when a server but no edition is configured', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});

    expect(getProviderIds({
      enablePackageDefaults: false,
      snomedConfig: {}
    })).toEqual([
      'loinc',
      'icd-10-gm',
      'ops',
      'atc'
    ]);
  });

  describe('dynamic loader and SNOMED CT', () => {
    const SNOMED_SYSTEM = 'http://snomed.info/sct';
    const OTHER_SYSTEM = 'http://example.org/CodeSystem/local';

    function createLoaderFetch() {
      return vi.fn(async (url) => ({
        ok: true,
        status: 200,
        json: async () => ({
          entry: [{
            resource: {
              url: new URL(url).searchParams.get('url'),
              title: 'Loaded system',
              version: 'http://snomed.info/sct/900000000000207008/version/20260101'
            }
          }]
        })
      }));
    }

    function createLoaderServices(config, fetchFn = createLoaderFetch()) {
      vi.spyOn(console, 'warn').mockImplementation(() => {});

      return {
        fetchFn,
        services: createDefaultTerminologyServices({
          serverConfig: { fhirBaseUrl: 'https://fhir.example.test/fhir' },
          enablePackageDefaults: false,
          packageAutoDiscovery: false,
          fetchFn,
          ...config
        })
      };
    }

    it.each([
      [ 'a server without an edition', {} ],
      [ 'enableSnomed: false', { enableSnomed: false, snomedConfig: { edition: '11000274103' } } ],
      [
        'disabledProviderIds: [snomed-ct]',
        { disabledProviderIds: [ 'snomed-ct' ], snomedConfig: { edition: '11000274103' } }
      ]
    ])('does not load SNOMED CT dynamically with %s', async (_label, config) => {
      const { services, fetchFn } = createLoaderServices(config);
      const { terminologyRegistry, terminologyProviderLoader } = services;

      await expect(terminologyProviderLoader.ensureProvider(SNOMED_SYSTEM))
        .rejects.toThrow(/SNOMED CT is not loaded dynamically/);

      const results = await terminologyProviderLoader.preload([ SNOMED_SYSTEM, OTHER_SYSTEM ]);

      expect(results.map(result => result.status)).toEqual([ 'rejected', 'fulfilled' ]);
      expect(terminologyRegistry.findProviderBySystem(SNOMED_SYSTEM)).toBeFalsy();
      expect(terminologyRegistry.findProviderBySystem(OTHER_SYSTEM)).toBeTruthy();
      // Only the other code system was requested from the server.
      expect(fetchFn.mock.calls.map(([ url ]) => new URL(url).searchParams.get('url')))
        .toEqual([ OTHER_SYSTEM ]);
    });

    it.each([
      'http://snomed.info/sct/11000274103',
      'http://snomed.info/sct/11000274103/version/20260815',
      'http://snomed.info/sct?fhir_vs',
      ' http://snomed.info/sct '
    ])('does not load the SNOMED CT URI "%s" dynamically', async (systemUri) => {
      const { services, fetchFn } = createLoaderServices({});

      await expect(services.terminologyProviderLoader.ensureProvider(systemUri))
        .rejects.toThrow(/SNOMED CT is not loaded dynamically/);
      expect(fetchFn).not.toHaveBeenCalled();
    });

    // One services instance per URI: the mocked server gives every code
    // system the same title, and with it the same provider id.
    it.each([
      'http://snomed.info/sctx',
      'http://snomed.info/id/1',
      'http://snomed.info.example.org/sct',
      'https://example.org/http://snomed.info/sct'
    ])('loads "%s", which only resembles the SNOMED CT URI, from the server', async (systemUri) => {
      const { services, fetchFn } = createLoaderServices({});

      const provider = await services.terminologyProviderLoader.ensureProvider(systemUri);

      expect(provider.systemUri).toBe(systemUri);
      expect(fetchFn).toHaveBeenCalledTimes(1);
      const requestUrl = new URL(fetchFn.mock.calls[0][0]);
      expect(requestUrl.pathname).toBe('/fhir/CodeSystem');
      expect(requestUrl.searchParams.get('url')).toBe(systemUri);
    });

    it('warns once on the console when it rejects SNOMED CT', async () => {
      // `warnOnce` remembers its messages per module instance.
      vi.resetModules();
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
      const freshConfigModule = await import('../../src/config/terminology-config.js');
      const { terminologyProviderLoader } = freshConfigModule.createDefaultTerminologyServices({
        serverConfig: { fhirBaseUrl: 'https://fhir.example.test/fhir' },
        enablePackageDefaults: false,
        packageAutoDiscovery: false,
        fetchFn: createLoaderFetch()
      });

      await expect(terminologyProviderLoader.ensureProvider(SNOMED_SYSTEM)).rejects.toThrow();
      await expect(terminologyProviderLoader.ensureProvider(SNOMED_SYSTEM)).rejects.toThrow();

      // The same configuration also warns that SNOMED CT is disabled.
      const loaderWarnings = warn.mock.calls
        .map(([message]) => message)
        .filter(message => message.includes('SNOMED CT is not loaded dynamically'));
      expect(loaderWarnings).toHaveLength(1);
    });

    it('returns the default SNOMED CT provider when an edition is configured', async () => {
      const { services, fetchFn } = createLoaderServices({ snomedConfig: { edition: '11000274103' } });

      const provider = await services.terminologyProviderLoader.ensureProvider(SNOMED_SYSTEM);

      expect(provider.id).toBe('snomed-ct');
      expect(fetchFn).not.toHaveBeenCalled();
    });

    it('leaves the decision to a loadProvider of the host', async () => {
      const hostProvider = {
        id: 'host-snomed',
        displayName: 'Host SNOMED CT',
        systemUri: SNOMED_SYSTEM,
        capabilities: { search: true }
      };
      const loadProvider = vi.fn(async () => hostProvider);
      const { services } = createLoaderServices({ loaderConfig: { loadProvider } });

      await expect(services.terminologyProviderLoader.ensureProvider(SNOMED_SYSTEM))
        .resolves.toBe(hostProvider);
      expect(loadProvider).toHaveBeenCalledWith(
        SNOMED_SYSTEM,
        'https://fhir.example.test/fhir',
        expect.any(Function)
      );
    });
  });

  it('snomedConfig.edition pins search, lookup and stored version to that edition', async () => {
    const fetchFn = vi.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        resourceType: 'Parameters',
        expansion: { contains: [{ code: '1', display: 'Example', system: 'http://snomed.info/sct' }], total: 1 },
        parameter: [{ name: 'display', valueString: 'Example' }]
      })
    }));
    const config = createDefaultTerminologyConfig({
      ...LICENSED_SERVER_CONFIG,
      enableFhirDefaults: false,
      enablePackageDefaults: false,
      loaderConfig: false,
      fetchFn,
      snomedConfig: { edition: '11000274103', editionVersion: '20260815' }
    });
    const provider = config.providers[0];

    const result = await provider.search('example');
    await provider.lookup('1');

    const searchUrl = new URL(fetchFn.mock.calls[0][0]);
    const lookupUrl = new URL(fetchFn.mock.calls[1][0]);
    expect(searchUrl.searchParams.get('url'))
      .toBe('http://snomed.info/sct/11000274103/version/20260815?fhir_vs');
    expect(lookupUrl.searchParams.get('version'))
      .toBe('http://snomed.info/sct/11000274103/version/20260815');
    expect(result.concepts[0].version).toBe('http://snomed.info/sct/11000274103/version/20260815');
  });

  it('snomedConfig.edition without editionVersion leaves the version to the server', async () => {
    const fetchFn = vi.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        resourceType: 'Parameters',
        expansion: {
          parameter: [{
            name: 'used-codesystem',
            valueUri: 'http://snomed.info/sct|http://snomed.info/sct/11000274103/version/20260815'
          }],
          contains: [{ code: '1', display: 'Example', system: 'http://snomed.info/sct' }],
          total: 1
        }
      })
    }));
    const services = createDefaultTerminologyServices({
      ...LICENSED_SERVER_CONFIG,
      enableFhirDefaults: false,
      enablePackageDefaults: false,
      packageAutoDiscovery: false,
      loaderConfig: false,
      fetchFn
    });
    const registry = services.terminologyRegistry;
    const provider = registry.getProvider('snomed-ct');

    expect(provider.version).toBeUndefined();

    const result = await provider.search('example');
    await provider.lookup('1');

    const lookupUrl = new URL(fetchFn.mock.calls[1][0]);
    expect(lookupUrl.searchParams.get('version')).toBe('http://snomed.info/sct/11000274103');
    expect(result.concepts[0].version)
      .toBe('http://snomed.info/sct/11000274103/version/20260815');
    expect(registry.isCodeSystemVersionOutdated(
      'http://snomed.info/sct',
      'http://snomed.info/sct/11000274103/version/20260815'
    )).toBe(false);
  });

  it('snomedConfig.editionVersion makes the pinned release the version label', () => {
    const registry = createDefaultTerminologyServices({
      ...LICENSED_SERVER_CONFIG,
      enableFhirDefaults: false,
      enablePackageDefaults: false,
      packageAutoDiscovery: false,
      loaderConfig: false,
      snomedConfig: { edition: '11000274103', editionVersion: '20260815' }
    }).terminologyRegistry;

    expect(registry.getProvider('snomed-ct').version)
      .toBe('http://snomed.info/sct/11000274103/version/20260815');
    expect(registry.isCodeSystemVersionOutdated(
      'http://snomed.info/sct',
      'http://snomed.info/sct/11000274103/version/20260815'
    )).toBe(false);
    expect(registry.isCodeSystemVersionOutdated(
      'http://snomed.info/sct',
      'http://snomed.info/sct/11000274103/version/20251115'
    )).toBe(true);
  });

  it('default FHIR providers pin no release and ATC uses the BfArM ATC-GM', () => {
    const config = createDefaultTerminologyConfig({
      ...LICENSED_SERVER_CONFIG,
      enableSnomed: false,
      enablePackageDefaults: false,
      loaderConfig: false
    });

    expect(config.fhirProviders.map(({ id, systemUri, valueSetUri }) => ({
      id,
      systemUri,
      valueSetUri
    }))).toEqual([
      { id: 'loinc', systemUri: 'http://loinc.org', valueSetUri: 'http://loinc.org/vs' },
      {
        id: 'icd-10-gm',
        systemUri: 'http://fhir.de/CodeSystem/bfarm/icd-10-gm',
        valueSetUri: 'http://fhir.de/ValueSet/bfarm/icd-10-gm'
      },
      {
        id: 'ops',
        systemUri: 'http://fhir.de/CodeSystem/bfarm/ops',
        valueSetUri: 'http://fhir.de/ValueSet/bfarm/ops'
      },
      {
        id: 'atc',
        systemUri: 'http://fhir.de/CodeSystem/bfarm/atc',
        valueSetUri: 'http://fhir.de/ValueSet/bfarm/atc'
      }
    ]);
    expect(config.fhirProviders.find(provider => provider.id === 'atc').displayName).toBe('ATC');

    for (const provider of config.fhirProviders) {
      expect(provider).not.toHaveProperty('expandParameters');
      expect(provider).not.toHaveProperty('lookupParameters');
      expect(provider).not.toHaveProperty('version');
    }
  });

  it('default FHIR providers store the release the server reports', async () => {
    const fetchFn = vi.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        expansion: {
          parameter: [{
            name: 'used-codesystem',
            valueUri: 'http://fhir.de/CodeSystem/bfarm/ops|2026'
          }],
          contains: [{ code: '5-324', display: 'Example procedure' }],
          total: 1
        }
      })
    }));
    const registry = createDefaultTerminologyServices({
      ...LICENSED_SERVER_CONFIG,
      enableSnomed: false,
      enablePackageDefaults: false,
      packageAutoDiscovery: false,
      loaderConfig: false,
      fetchFn
    }).terminologyRegistry;

    const result = await registry.search('example', 'ops');
    const requestUrl = new URL(fetchFn.mock.calls[0][0]);

    expect(requestUrl.searchParams.get('url')).toBe('http://fhir.de/ValueSet/bfarm/ops');
    expect(requestUrl.searchParams.has('valueSetVersion')).toBe(false);
    expect(requestUrl.searchParams.has('system-version')).toBe(false);
    expect(registry.getProvider('ops').version).toBeUndefined();
    expect(result.concepts[0]).toMatchObject({
      system: 'http://fhir.de/CodeSystem/bfarm/ops',
      version: '2026'
    });
    expect(registry.isCodeSystemVersionOutdated('http://fhir.de/CodeSystem/bfarm/ops', '2026'))
      .toBe(false);
  });

  it('fhirProviderOverrides can pin a release with valueSetVersion', async () => {
    const fetchFn = createSuccessfulFhirFetch();
    const registry = createDefaultTerminologyServices({
      ...LICENSED_SERVER_CONFIG,
      enableSnomed: false,
      enablePackageDefaults: false,
      packageAutoDiscovery: false,
      loaderConfig: false,
      fetchFn,
      fhirProviderOverrides: [{ id: 'icd-10-gm', expandParameters: { valueSetVersion: '2026' } }]
    }).terminologyRegistry;

    await registry.search('example', 'icd-10-gm');

    expect(new URL(fetchFn.mock.calls[0][0]).searchParams.get('valueSetVersion')).toBe('2026');
    expect(registry.getProvider('icd-10-gm').version).toBe('2026');
    expect(registry.isCodeSystemVersionOutdated('http://fhir.de/CodeSystem/bfarm/icd-10-gm', '2025'))
      .toBe(true);
  });

  it('rejects a SNOMED CT edition that is not a module id', () => {
    expect(() => createSnomedEditionUri('german')).toThrow(/not a module id/);
    expect(() => createSnomedEditionUri('11000274103', '2026-08-15')).toThrow(/YYYYMMDD/);
    // The whole value must match, not a part of it.
    for (const edition of ['x11000274103', '11000274103/version/20260815']) {
      expect(() => createSnomedEditionUri(edition)).toThrow(/not a module id/);
    }
    for (const version of ['v20260815', '202608150']) {
      expect(() => createSnomedEditionUri('11000274103', version)).toThrow(/YYYYMMDD/);
    }
    expect(createSnomedEditionUri('900000000000207008'))
      .toBe('http://snomed.info/sct/900000000000207008');
  });

  it('rejects a SNOMED CT edition given as a number, which loses digits above 2^53', () => {
    // 900000000000207008 as a number literal is already 900000000000207000.
    expect(() => createSnomedEditionUri(900000000000207008)).toThrow(/given as a string/);
    expect(() => createSnomedEditionUri(11000274103)).toThrow(/given as a string/);
    expect(() => createSnomedEditionUri(undefined)).toThrow(/given as a string/);
    expect(() => createDefaultTerminologyConfig({
      ...LICENSED_SERVER_CONFIG,
      enableFhirDefaults: false,
      enablePackageDefaults: false,
      packageAutoDiscovery: false,
      loaderConfig: false,
      snomedConfig: { edition: 900000000000207008 }
    })).toThrow(/given as a string/);
  });

  it('accepts an explicit SNOMED CT value set instead of an edition', async () => {
    const fetchFn = createSuccessfulFhirFetch();
    const config = createDefaultTerminologyConfig({
      ...LICENSED_SERVER_CONFIG,
      enableFhirDefaults: false,
      enablePackageDefaults: false,
      loaderConfig: false,
      fetchFn,
      snomedConfig: { valueSetUri: 'http://snomed.info/sct/11000274103?fhir_vs=isa/404684003' }
    });

    await config.providers[0].search('example');
    await config.providers[0].lookup('1');

    expect(new URL(fetchFn.mock.calls[0][0]).searchParams.get('url'))
      .toBe('http://snomed.info/sct/11000274103?fhir_vs=isa/404684003');
    // The implicit value set names the edition, so $lookup is scoped to it too.
    expect(new URL(fetchFn.mock.calls[1][0]).searchParams.get('version'))
      .toBe('http://snomed.info/sct/11000274103');
    expect(config.providers[0].version).toBeUndefined();
  });

  it('takes the version label from a release-specific SNOMED CT value set', async () => {
    const fetchFn = createSuccessfulFhirFetch();
    const config = createDefaultTerminologyConfig({
      ...LICENSED_SERVER_CONFIG,
      enableFhirDefaults: false,
      enablePackageDefaults: false,
      loaderConfig: false,
      fetchFn,
      snomedConfig: { valueSetUri: 'http://snomed.info/sct/11000274103/version/20260815?fhir_vs' }
    });

    await config.providers[0].lookup('1');

    expect(new URL(fetchFn.mock.calls[0][0]).searchParams.get('version'))
      .toBe('http://snomed.info/sct/11000274103/version/20260815');
    expect(config.providers[0].version)
      .toBe('http://snomed.info/sct/11000274103/version/20260815');
  });

  it('keeps an explicit lookupParameters.version over the value set edition', async () => {
    const fetchFn = createSuccessfulFhirFetch();
    const config = createDefaultTerminologyConfig({
      ...LICENSED_SERVER_CONFIG,
      enableFhirDefaults: false,
      enablePackageDefaults: false,
      loaderConfig: false,
      fetchFn,
      snomedConfig: {
        valueSetUri: 'http://snomed.info/sct/11000274103?fhir_vs=isa/404684003',
        lookupParameters: { version: 'http://snomed.info/sct/900000000000207008' }
      }
    });

    await config.providers[0].lookup('1');

    expect(new URL(fetchFn.mock.calls[0][0]).searchParams.get('version'))
      .toBe('http://snomed.info/sct/900000000000207008');
  });

  it('leaves $lookup unscoped for a SNOMED CT value set that names no edition', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const fetchFn = createSuccessfulFhirFetch();
    const config = createDefaultTerminologyConfig({
      ...LICENSED_SERVER_CONFIG,
      enableFhirDefaults: false,
      enablePackageDefaults: false,
      loaderConfig: false,
      fetchFn,
      snomedConfig: { valueSetUri: 'https://example.test/ValueSet/snomed-subset' }
    });

    await config.providers[0].lookup('1');

    expect(new URL(fetchFn.mock.calls[0][0]).searchParams.has('version')).toBe(false);
    expect(config.providers[0].version).toBeUndefined();
  });

  it('warns once when a SNOMED CT value set names no edition but keeps it enabled', async () => {
    vi.resetModules();
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const freshConfigModule = await import('../../src/config/terminology-config.js');
    const options = {
      serverConfig: { fhirBaseUrl: 'https://fhir.example.test/fhir' },
      enableFhirDefaults: false,
      enablePackageDefaults: false,
      loaderConfig: false,
      snomedConfig: { valueSetUri: 'https://example.test/ValueSet/snomed-subset' }
    };

    const config = freshConfigModule.createDefaultTerminologyConfig(options);
    freshConfigModule.createDefaultTerminologyConfig(options);

    expect(config.providers.map(provider => provider.id)).toEqual(['snomed-ct']);
    const editionWarnings = warn.mock.calls
      .map(([message]) => message)
      .filter(message => message.includes('names no edition'));
    expect(editionWarnings).toHaveLength(1);
    expect(editionWarnings[0]).toContain('https://example.test/ValueSet/snomed-subset');
    // The value set decides the edition of searches and stored versions ...
    expect(editionWarnings[0]).toContain('compose.include.version');
    expect(editionWarnings[0]).toContain('Make sure the value set pins the edition covered by your licence.');
    // ... and nothing scopes $lookup.
    expect(editionWarnings[0]).toContain('$lookup is not scoped to an edition either');
    expect(editionWarnings[0]).toContain('snomedConfig.edition');
  });

  it.each([
    ['an edition', { edition: '11000274103', valueSetUri: 'https://example.test/ValueSet/snomed-subset' }],
    ['lookupParameters.version', {
      valueSetUri: 'https://example.test/ValueSet/snomed-subset',
      lookupParameters: { version: 'http://snomed.info/sct/11000274103' }
    }]
  ])('still warns about a value set without edition when $lookup is scoped by %s', async (_, snomedConfig) => {
    vi.resetModules();
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const freshConfigModule = await import('../../src/config/terminology-config.js');

    const config = freshConfigModule.createDefaultTerminologyConfig({
      serverConfig: { fhirBaseUrl: 'https://fhir.example.test/fhir' },
      enableFhirDefaults: false,
      enablePackageDefaults: false,
      loaderConfig: false,
      snomedConfig
    });

    expect(config.providers.map(provider => provider.id)).toEqual(['snomed-ct']);
    const editionWarnings = warn.mock.calls
      .map(([message]) => message)
      .filter(message => message.includes('names no edition'));
    // edition and lookupParameters.version scope $lookup only: searches and
    // the stored version still follow the value set.
    expect(editionWarnings).toHaveLength(1);
    expect(editionWarnings[0]).toContain('Make sure the value set pins the edition covered by your licence.');
    expect(editionWarnings[0]).not.toContain('$lookup');
  });

  it('keeps searching the custom value set when an edition is set as well', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const fetchFn = createSuccessfulFhirFetch();
    const config = createDefaultTerminologyConfig({
      ...LICENSED_SERVER_CONFIG,
      enableFhirDefaults: false,
      enablePackageDefaults: false,
      loaderConfig: false,
      fetchFn,
      snomedConfig: {
        edition: '11000274103',
        valueSetUri: 'https://example.test/ValueSet/snomed-subset'
      }
    });

    await config.providers[0].search('example');
    await config.providers[0].lookup('1');

    const expandUrl = new URL(fetchFn.mock.calls[0][0]);
    expect(expandUrl.searchParams.get('url')).toBe('https://example.test/ValueSet/snomed-subset');
    // The edition does not reach $expand ...
    expect(expandUrl.searchParams.has('system-version')).toBe(false);
    // ... only $lookup.
    expect(new URL(fetchFn.mock.calls[1][0]).searchParams.get('version'))
      .toBe('http://snomed.info/sct/11000274103');
  });

  it.each([
    ['an edition', { edition: '11000274103' }],
    ['an implicit edition value set', { valueSetUri: 'http://snomed.info/sct/11000274103?fhir_vs' }],
    ['an implicit release value set', { valueSetUri: 'http://snomed.info/sct/11000274103/version/20260815?fhir_vs=isa/404684003' }]
  ])('does not warn about the edition when the configuration names %s', async (_, snomedConfig) => {
    vi.resetModules();
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const freshConfigModule = await import('../../src/config/terminology-config.js');

    freshConfigModule.createDefaultTerminologyConfig({
      serverConfig: { fhirBaseUrl: 'https://fhir.example.test/fhir' },
      enableFhirDefaults: false,
      enablePackageDefaults: false,
      loaderConfig: false,
      snomedConfig
    });

    expect(warn.mock.calls.filter(([message]) => message.includes('names no edition'))).toEqual([]);
  });

  it.each([
    ['of all concepts', 'http://snomed.info/sct?fhir_vs', 'http://snomed.info/sct/11000274103?fhir_vs'],
    ['of a part', 'http://snomed.info/sct?fhir_vs=isa/404684003', 'http://snomed.info/sct/11000274103?fhir_vs=isa/404684003']
  ])('asks for a module id in an implicit SNOMED CT value set %s that names no edition', async (_, valueSetUri, example) => {
    vi.resetModules();
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const freshConfigModule = await import('../../src/config/terminology-config.js');

    const config = freshConfigModule.createDefaultTerminologyConfig({
      serverConfig: { fhirBaseUrl: 'https://fhir.example.test/fhir' },
      enableFhirDefaults: false,
      enablePackageDefaults: false,
      loaderConfig: false,
      snomedConfig: { valueSetUri }
    });

    expect(config.providers.map(provider => provider.id)).toEqual(['snomed-ct']);
    const editionWarnings = warn.mock.calls
      .map(([message]) => message)
      .filter(message => message.includes('names no edition'));
    expect(editionWarnings).toHaveLength(1);
    expect(editionWarnings[0]).toContain("always expands the server's default edition");
    expect(editionWarnings[0]).toContain(`"${example}"`);
    // compose.include.version cannot pin an implicit value set.
    expect(editionWarnings[0]).not.toContain('compose.include.version');
    expect(editionWarnings[0]).toContain('$lookup is not scoped to an edition either');
  });

  it.each([
    ['text before it', 'https://example.test/proxy?url=http://snomed.info/sct/11000274103?fhir_vs'],
    ['text after fhir_vs', 'http://snomed.info/sct/11000274103?fhir_vsx=isa/404684003'],
    ['a further query parameter', 'http://snomed.info/sct/11000274103?fhir_vs&x=1'],
    ['a module id that is too short', 'http://snomed.info/sct/11000?fhir_vs'],
    ['a module id that is too long', 'http://snomed.info/sct/9000000000002070081?fhir_vs'],
    ['a release that is too long', 'http://snomed.info/sct/11000274103/version/202608151?fhir_vs'],
    ['another host', 'http://snomed-info/sct/11000274103?fhir_vs']
  ])('takes no edition from a value set URI with %s', async (_, valueSetUri) => {
    vi.resetModules();
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const freshConfigModule = await import('../../src/config/terminology-config.js');
    const fetchFn = createSuccessfulFhirFetch();

    const { providers: [provider] } = freshConfigModule.createDefaultTerminologyConfig({
      serverConfig: { fhirBaseUrl: 'https://fhir.example.test/fhir' },
      enableFhirDefaults: false,
      enablePackageDefaults: false,
      loaderConfig: false,
      fetchFn,
      snomedConfig: { valueSetUri }
    });
    await provider.lookup('1');

    expect(new URL(fetchFn.mock.calls[0][0]).searchParams.has('version')).toBe(false);
    expect(provider.version).toBeUndefined();
    expect(warn.mock.calls.filter(([message]) => message.includes('names no edition'))).toHaveLength(1);
  });

  it.each([
    ['text before it', 'https://example.test/proxy?url=http://snomed.info/sct?fhir_vs'],
    ['text after fhir_vs', 'http://snomed.info/sct?fhir_vsx=isa/404684003'],
    ['a further query parameter', 'http://snomed.info/sct?fhir_vs&x=1'],
    ['another host', 'http://snomed-info/sct?fhir_vs']
  ])('does not take a value set URI with %s for the implicit value set without a module id', async (_, valueSetUri) => {
    vi.resetModules();
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const freshConfigModule = await import('../../src/config/terminology-config.js');

    freshConfigModule.createDefaultTerminologyConfig({
      serverConfig: { fhirBaseUrl: 'https://fhir.example.test/fhir' },
      enableFhirDefaults: false,
      enablePackageDefaults: false,
      loaderConfig: false,
      snomedConfig: { valueSetUri }
    });

    const editionWarnings = warn.mock.calls
      .map(([message]) => message)
      .filter(message => message.includes('names no edition'));
    expect(editionWarnings).toHaveLength(1);
    // The advice for a value set of the host, not the one to insert a module id.
    expect(editionWarnings[0]).toContain('compose.include.version');
    expect(editionWarnings[0]).not.toContain("always expands the server's default edition");
  });

  it.each([
    ['another edition', { edition: '11000274103', valueSetUri: 'http://snomed.info/sct/900000000000207008?fhir_vs' },
      'snomedConfig.edition names http://snomed.info/sct/11000274103'],
    ['another release', {
      edition: '11000274103',
      editionVersion: '20260815',
      valueSetUri: 'http://snomed.info/sct/11000274103/version/20251115?fhir_vs=isa/404684003'
    }, 'snomedConfig.edition and editionVersion name http://snomed.info/sct/11000274103/version/20260815']
  ])('warns once when edition and the implicit value set name %s', async (_, snomedConfig, expected) => {
    vi.resetModules();
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const freshConfigModule = await import('../../src/config/terminology-config.js');
    const options = {
      serverConfig: { fhirBaseUrl: 'https://fhir.example.test/fhir' },
      enableFhirDefaults: false,
      enablePackageDefaults: false,
      loaderConfig: false,
      snomedConfig
    };

    freshConfigModule.createDefaultTerminologyConfig(options);
    freshConfigModule.createDefaultTerminologyConfig(options);

    const mismatchWarnings = warn.mock.calls
      .map(([message]) => message)
      .filter(message => message.includes('Make both name the same edition'));
    expect(mismatchWarnings).toHaveLength(1);
    expect(mismatchWarnings[0]).toContain(snomedConfig.valueSetUri);
    expect(mismatchWarnings[0]).toContain(expected);
  });

  it('does not warn when edition and the implicit value set name the same edition', async () => {
    vi.resetModules();
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const freshConfigModule = await import('../../src/config/terminology-config.js');

    freshConfigModule.createDefaultTerminologyConfig({
      serverConfig: { fhirBaseUrl: 'https://fhir.example.test/fhir' },
      enableFhirDefaults: false,
      enablePackageDefaults: false,
      loaderConfig: false,
      snomedConfig: {
        edition: '11000274103',
        valueSetUri: 'http://snomed.info/sct/11000274103?fhir_vs=isa/404684003'
      }
    });

    expect(warn).not.toHaveBeenCalled();
  });

  it('asks SNOMED CT over FHIR for active concepts only by default', async () => {
    const fetchFn = createSuccessfulFhirFetch();
    const config = createDefaultTerminologyConfig({
      ...LICENSED_SERVER_CONFIG,
      enableFhirDefaults: false,
      enablePackageDefaults: false,
      loaderConfig: false,
      fetchFn
    });

    await config.providers[0].search('example');

    expect(new URL(fetchFn.mock.calls[0][0]).searchParams.get('activeOnly')).toBe('true');
    expect(config.providers[0].version).toBeUndefined();
  });

  it('merges snomedConfig.expandParameters over the activeOnly default', async () => {
    const fetchFn = createSuccessfulFhirFetch();
    const inactiveConfig = createDefaultTerminologyConfig({
      ...LICENSED_SERVER_CONFIG,
      enableFhirDefaults: false,
      enablePackageDefaults: false,
      loaderConfig: false,
      fetchFn,
      snomedConfig: { edition: '11000274103', expandParameters: { activeOnly: 'false' } }
    });
    const extendedConfig = createDefaultTerminologyConfig({
      ...LICENSED_SERVER_CONFIG,
      enableFhirDefaults: false,
      enablePackageDefaults: false,
      loaderConfig: false,
      fetchFn,
      snomedConfig: { edition: '11000274103', expandParameters: { excludeNested: 'true' } }
    });

    await inactiveConfig.providers[0].search('example');
    await extendedConfig.providers[0].search('example');

    const inactiveUrl = new URL(fetchFn.mock.calls[0][0]);
    const extendedUrl = new URL(fetchFn.mock.calls[1][0]);
    expect(inactiveUrl.searchParams.get('activeOnly')).toBe('false');
    expect(extendedUrl.searchParams.get('activeOnly')).toBe('true');
    expect(extendedUrl.searchParams.get('excludeNested')).toBe('true');
  });

  it('does not add activeOnly to the Snowstorm transport, which filters with activeFilter', async () => {
    const fetchFn = vi.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({ items: [], total: 0 })
    }));
    const config = createDefaultTerminologyConfig({
      enableFhirDefaults: false,
      enablePackageDefaults: false,
      loaderConfig: false,
      snomedConfig: {
        transport: 'snowstorm',
        baseUrl: 'https://snowstorm.example.test/snomed-ct',
        branch: 'MAIN/SNOMEDCT-DE',
        fetchFn
      }
    });

    await config.providers[0].search('example');

    const requestUrl = new URL(fetchFn.mock.calls[0][0]);
    expect(requestUrl.searchParams.has('activeOnly')).toBe(false);
    expect(requestUrl.searchParams.get('activeFilter')).toBe('true');
  });

  it('shows only LOINC term codes from the default LOINC value set', async () => {
    // Synthetic LOINC-shaped codes: one term code and a Part, an Answer, a
    // group and an answer list.
    const fetchFn = vi.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        expansion: {
          total: 50,
          contains: [
            { code: 'LP00001-1', display: 'Synthetic part' },
            { code: '12345-6', display: 'Synthetic term' },
            { code: 'LA00001-1', display: 'Synthetic answer' },
            { code: 'LG00001-1', display: 'Synthetic group' },
            { code: 'LL00001-1', display: 'Synthetic answer list' }
          ]
        }
      })
    }));
    const baseOptions = {
      ...LICENSED_SERVER_CONFIG,
      enableSnomed: false,
      enablePackageDefaults: false,
      packageAutoDiscovery: false,
      loaderConfig: false,
      fetchFn
    };
    const filtered = createDefaultTerminologyServices(baseOptions).terminologyRegistry;
    const unfiltered = createDefaultTerminologyServices({
      ...baseOptions,
      fhirProviderOverrides: [{ id: 'loinc', codePattern: null }]
    }).terminologyRegistry;

    const filteredResult = await filtered.search('synthetic', 'loinc');
    const unfilteredResult = await unfiltered.search('synthetic', 'loinc');

    expect(new URL(fetchFn.mock.calls[0][0]).searchParams.get('url')).toBe('http://loinc.org/vs');
    expect(filteredResult.concepts.map(concept => concept.code)).toEqual(['12345-6']);
    expect(filteredResult.total).toBe(50);
    expect(filteredResult.filteredOut).toBe(4);
    expect(unfilteredResult.concepts).toHaveLength(5);
    expect(unfilteredResult).not.toHaveProperty('filteredOut');
  });

  it('applies the code filter only to the LOINC default provider', () => {
    const config = createDefaultTerminologyConfig({
      ...LICENSED_SERVER_CONFIG,
      enableSnomed: false,
      enablePackageDefaults: false,
      loaderConfig: false
    });

    expect(Object.fromEntries(config.fhirProviders.map(provider => [provider.id, provider.codePattern])))
      .toEqual({
        loinc: '^\\d{1,7}-\\d$',
        'icd-10-gm': undefined,
        ops: undefined,
        atc: undefined
      });
  });

  it('enableSnomed: false disables the complete SNOMED provider group', () => {
    expect(getProviderIds({
      enableSnomed: false,
      enablePackageDefaults: false
    })).toEqual([
      'loinc',
      'icd-10-gm',
      'ops',
      'atc'
    ]);
  });

  it('enableFhirDefaults: false disables the complete FHIR default provider group', () => {
    expect(getProviderIds({
      enableFhirDefaults: false,
      enablePackageDefaults: false
    })).toEqual([
      'snomed-ct'
    ]);
  });

  it('enablePackageDefaults: false disables bundled package providers without discovery', () => {
    expect(getProviderIds({
      enablePackageDefaults: false
    })).toEqual([
      'snomed-ct',
      'loinc',
      'icd-10-gm',
      'ops',
      'atc'
    ]);
  });

  it('disabledProviderIds disables an individual default provider', () => {
    const providerIds = getProviderIds({
      disabledProviderIds: ['ops']
    });

    expect(providerIds).toEqual(DEFAULT_PROVIDER_IDS.filter(id => id !== 'ops'));
  });

  it('serverConfig.fhirBaseUrl configures the default FHIR provider endpoint', async () => {
    const fetchFn = createSuccessfulFhirFetch();
    const services = createDefaultTerminologyServices({
      enableSnomed: false,
      enablePackageDefaults: false,
      loaderConfig: false,
      fetchFn,
      serverConfig: {
        fhirBaseUrl: 'https://fhir-config.example.test/r4'
      }
    });

    await services.terminologyRegistry.search('example', 'loinc');

    const requestUrl = new URL(fetchFn.mock.calls[0][0]);
    expect(requestUrl.origin).toBe('https://fhir-config.example.test');
    expect(requestUrl.pathname).toBe('/r4/ValueSet/$expand');
  });

  it('uses FHIR for the default SNOMED provider', () => {
    const config = createDefaultTerminologyConfig({
      ...LICENSED_SERVER_CONFIG,
      enablePackageDefaults: false,
      loaderConfig: false
    });

    expect(config.providers[0]).toBeInstanceOf(FhirProvider);
  });

  it('fhirProviderOverrides applies an override to the matching provider ID', async () => {
    const fetchFn = createSuccessfulFhirFetch();
    const services = createDefaultTerminologyServices({
      enableSnomed: false,
      enablePackageDefaults: false,
      loaderConfig: false,
      fetchFn,
      fhirProviderOverrides: [{
        id: 'loinc',
        displayName: 'Example LOINC',
        baseUrl: 'https://loinc-override.example.test/fhir',
        valueSetUri: 'https://example.test/ValueSet/loinc'
      }]
    });

    const provider = services.terminologyRegistry.getProvider('loinc');
    await services.terminologyRegistry.search('example', 'loinc');

    expect(provider.displayName).toBe('Example LOINC');
    const requestUrl = new URL(fetchFn.mock.calls[0][0]);
    expect(requestUrl.origin).toBe('https://loinc-override.example.test');
    expect(requestUrl.searchParams.get('url')).toBe('https://example.test/ValueSet/loinc');
  });

  it('snomedConfig.transport: fhir creates an FHIR-backed SNOMED provider', async () => {
    const fetchFn = createSuccessfulFhirFetch();
    const config = createDefaultTerminologyConfig({
      enableFhirDefaults: false,
      enablePackageDefaults: false,
      loaderConfig: false,
      snomedConfig: {
        transport: 'fhir',
        baseUrl: 'https://snomed-fhir.example.test/r4',
        edition: '11000274103',
        fetchFn
      }
    });
    const provider = config.providers[0];

    expect(provider).toBeInstanceOf(FhirProvider);
    await provider.search('example');

    const requestUrl = new URL(fetchFn.mock.calls[0][0]);
    expect(requestUrl.origin).toBe('https://snomed-fhir.example.test');
    expect(requestUrl.pathname).toBe('/r4/ValueSet/$expand');
  });

  it('snomedConfig.transport: snowstorm creates a Snowstorm-backed SNOMED provider', async () => {
    const fetchFn = vi.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        items: [],
        total: 0
      })
    }));
    const config = createDefaultTerminologyConfig({
      enableFhirDefaults: false,
      enablePackageDefaults: false,
      loaderConfig: false,
      snomedConfig: {
        transport: 'snowstorm',
        baseUrl: 'https://snowstorm.example.test/snomed-ct',
        branch: ' MAIN/SNOMEDCT-DE ',
        fetchFn
      }
    });
    const provider = config.providers[0];

    expect(provider).toBeInstanceOf(SnomedCtProvider);
    await provider.search('example');

    expect(fetchFn.mock.calls[0][0]).toContain(
      'https://snowstorm.example.test/snomed-ct/MAIN/SNOMEDCT-DE/concepts'
    );
  });

  it.each([undefined, '', '   '])(
    'keeps Snowstorm SNOMED CT disabled without an explicit branch (%j)',
    async branch => {
      vi.resetModules();
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
      const fetchFn = vi.fn();
      const freshConfigModule = await import('../../src/config/terminology-config.js');
      const options = {
        enableFhirDefaults: false,
        enablePackageDefaults: false,
        loaderConfig: false,
        snomedConfig: {
          transport: 'snowstorm',
          baseUrl: 'https://snowstorm.example.test/snomed-ct',
          branch,
          fetchFn
        }
      };

      const config = freshConfigModule.createDefaultTerminologyConfig(options);
      freshConfigModule.createDefaultTerminologyConfig(options);

      expect(config.providers).toEqual([]);
      expect(fetchFn).not.toHaveBeenCalled();
      const messages = warn.mock.calls.map(([message]) => message);
      expect(messages.filter(message => message.includes('no Snowstorm branch is configured')))
        .toHaveLength(1);
      expect(messages.find(message => message.includes('no Snowstorm branch is configured')))
        .toContain('MAIN/SNOMEDCT-DE');
    }
  );

  it('queries MAIN only when the integrator configures it explicitly', async () => {
    const fetchFn = vi.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({ items: [], total: 0 })
    }));
    const config = createDefaultTerminologyConfig({
      enableFhirDefaults: false,
      enablePackageDefaults: false,
      loaderConfig: false,
      snomedConfig: {
        transport: 'snowstorm',
        baseUrl: 'https://snowstorm.example.test/snomed-ct',
        branch: 'MAIN',
        fetchFn
      }
    });

    await config.providers[0].search('example');

    expect(fetchFn.mock.calls[0][0]).toContain('https://snowstorm.example.test/snomed-ct/MAIN/concepts');
  });

  it('requires an explicit base URL for the optional Snowstorm transport', () => {
    expect(() => createDefaultTerminologyConfig({
      enableFhirDefaults: false,
      enablePackageDefaults: false,
      loaderConfig: false,
      snomedConfig: {
        transport: 'snowstorm'
      }
    })).toThrow(
      'SNOMED Snowstorm transport requires snomedConfig.baseUrl, ' +
      'serverConfig.snomedBaseUrl, or serverConfig.snowstormBaseUrl.'
    );
  });

  it('rejects an unsupported SNOMED transport during configuration', () => {
    expect(() => createDefaultTerminologyConfig({
      enableFhirDefaults: false,
      enablePackageDefaults: false,
      loaderConfig: false,
      snomedConfig: {
        transport: 'snowstom'
      }
    })).toThrow('Unsupported SNOMED transport "snowstom". Expected "fhir" or "snowstorm".');
  });

  it('enablePackageDefaults: false registers explicit packageDiscovery.packages', async () => {
    const services = createDefaultTerminologyServices({
      enablePackageDefaults: false,
      loaderConfig: false,
      packageAutoDiscovery: false,
      packageDiscovery: {
        packages: {
          'example.terminology': [SYNTHETIC_PACKAGE_CODE_SYSTEM]
        }
      }
    });

    const provider = services.terminologyRegistry.getProvider('pkg-example-terminology');

    expect(provider).toBeDefined();
    expect(services.terminologyRegistry.listProviders().map(item => item.id))
      .not.toContain('hl7-terminology-r4-package');
    await expect(services.terminologyRegistry.search('example', provider.id))
      .resolves.toMatchObject({
        total: 1,
        concepts: [{
          code: 'EXAMPLE-1',
          system: 'https://example.test/CodeSystem/example-codes'
        }]
      });
  });

  it('enablePackageDefaults: false keeps packageDiscovery.mode: whitelist filters', () => {
    const providerIds = getProviderIds({
      enableSnomed: false,
      enableFhirDefaults: false,
      enablePackageDefaults: false,
      packageDiscovery: {
        mode: 'whitelist',
        include: ['example.allowed'],
        packages: {
          'example.allowed': [SYNTHETIC_PACKAGE_CODE_SYSTEM],
          'example.blocked': [SYNTHETIC_PACKAGE_CODE_SYSTEM]
        }
      }
    });

    expect(providerIds).toEqual(['pkg-example-allowed']);
  });

  it('enablePackageDefaults: false keeps packageDiscovery.include and exclude filters', () => {
    const providerIds = getProviderIds({
      enableSnomed: false,
      enableFhirDefaults: false,
      enablePackageDefaults: false,
      packageDiscovery: {
        include: ['*'],
        exclude: ['example.excluded'],
        packages: {
          'example.included': [SYNTHETIC_PACKAGE_CODE_SYSTEM],
          'example.excluded': [SYNTHETIC_PACKAGE_CODE_SYSTEM]
        }
      }
    });

    expect(providerIds).toEqual(['pkg-example-included']);
  });

  it('enablePackageDefaults: false with empty packageDiscovery registers no package providers', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const config = createDefaultTerminologyConfig({
      enablePackageDefaults: false,
      packageAutoDiscovery: false,
      packageDiscovery: {
        packages: {}
      }
    });

    expect(config.packageProviders).toEqual([]);
    expect(warn).toHaveBeenCalledWith(
      expect.stringContaining('No terminology packages were discovered')
    );
  });

  it('enablePackageDefaults: false dedupes packageDiscovery CodeSystem URIs', () => {
    const config = createDefaultTerminologyConfig({
      enablePackageDefaults: false,
      packageAutoDiscovery: false,
      packageDiscovery: {
        packages: {
          'example.terminology': [
            SYNTHETIC_PACKAGE_CODE_SYSTEM,
            {
              ...SYNTHETIC_PACKAGE_CODE_SYSTEM,
              id: 'example-codes-duplicate'
            }
          ]
        }
      }
    });

    expect(config.packageProviders).toHaveLength(1);
    expect(config.packageProviders[0].getAll()).toHaveLength(1);
  });

  describe('several installed versions of a bundled package', () => {
    const PACKAGE = 'hl7.terminology.r4';
    const PRESET = 'hl7-terminology-r4-package';
    const bundledVersion = createDefaultPackageProviders({ packageAutoDiscovery: false })
      .find(provider => provider.id === PRESET).packageVersion;
    const OTHER_VERSION = '0.0.1';
    const codeSystem = name => ({
      ...SYNTHETIC_PACKAGE_CODE_SYSTEM,
      id: name,
      url: `https://example.test/CodeSystem/${name}`,
      concept: [{ code: `SYN-${name}`, display: `Synthetic ${name}` }]
    });
    const matching = [`${PACKAGE}@${bundledVersion}`, [codeSystem('matching')]];
    const other = [`${PACKAGE}@${OTHER_VERSION}`, [codeSystem('other')]];
    const unversioned = [PACKAGE, [codeSystem('unversioned')]];

    // The code systems of each provider of the package, by provider id.
    const getCodes = (entries, packageProviderOptions) => Object.fromEntries(
      createDefaultPackageProviders({
        packageAutoDiscovery: false,
        packageDiscovery: { packages: Object.fromEntries(entries) },
        packageProviderOptions
      })
        .filter(provider => provider.packageName === PACKAGE)
        .map(provider => [provider.id, provider.getAll().map(concept => concept.code)])
    );

    it.each([
      ['first', [matching, other]],
      ['last', [other, matching]]
    ])('uses the version of the preset when it is listed %s, and offers the other one separately', (_, entries) => {
      expect(getCodes(entries)).toEqual({
        [PRESET]: ['SYN-matching'],
        'pkg-hl7-terminology-r4-0-0-1': ['SYN-other']
      });
    });

    it('prefers the version of the preset over an entry without a version', () => {
      expect(getCodes([unversioned, matching])[PRESET]).toEqual(['SYN-matching']);
      expect(getCodes([matching, unversioned])[PRESET]).toEqual(['SYN-matching']);
    });

    it('takes an entry without a version when no entry has the one of the preset', () => {
      expect(getCodes([other, unversioned])[PRESET]).toEqual(['SYN-unversioned']);
    });

    it('keeps the bundled data when only another version is installed', () => {
      const codes = getCodes([other]);

      expect(codes[PRESET].length).toBeGreaterThan(100);
      expect(codes[PRESET]).not.toContain('SYN-other');
      expect(codes['pkg-hl7-terminology-r4-0-0-1']).toEqual(['SYN-other']);
    });

    it('follows the version that the host sets for the preset', () => {
      const options = { [PRESET]: { packageMetadata: { version: OTHER_VERSION } } };

      expect(getCodes([matching, other], options)[PRESET]).toEqual(['SYN-other']);
    });

    it('ignores an entry of another package', () => {
      const codes = getCodes([[`example.terminology@${bundledVersion}`, [codeSystem('foreign')]]]);

      expect(Object.keys(codes)).toEqual([PRESET]);
      expect(codes[PRESET]).not.toContain('SYN-foreign');
    });
  });

  it('packageAutoDiscovery: false ignores globally exposed package providers', () => {
    const globalKey = '__FDH_TERMINOLOGY_PACKAGES__';
    const previousPackages = globalThis[globalKey];
    globalThis[globalKey] = {
      'example.global': [SYNTHETIC_PACKAGE_CODE_SYSTEM]
    };

    try {
      const providerIds = getProviderIds({
        packageAutoDiscovery: false
      });

      expect(providerIds).not.toContain('pkg-example-global');
    } finally {
      if (previousPackages === undefined) {
        delete globalThis[globalKey];
      } else {
        globalThis[globalKey] = previousPackages;
      }
    }
  });

  it('loaderConfig: false omits the dynamic terminology provider loader', () => {
    const services = createDefaultTerminologyServices({
      loaderConfig: false,
      packageAutoDiscovery: false
    });

    expect(services).not.toHaveProperty('terminologyProviderLoader');
  });

  it('server errors propagate a descriptive terminology request error', async () => {
    const fetchFn = vi.fn(async () => ({
      ok: false,
      status: 503
    }));
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const services = createDefaultTerminologyServices({
      enableSnomed: false,
      enablePackageDefaults: false,
      loaderConfig: false,
      fetchFn,
      serverConfig: {
        fhirBaseUrl: 'https://fhir-errors.example.test/r4'
      }
    });

    await expect(services.terminologyRegistry.search('example', 'loinc'))
      .rejects.toSatisfy(error =>
        error instanceof TerminologyRequestError
        && error.kind === 'server'
        && error.status === 503
        && error.message === 'Terminology server fhir-errors.example.test returned HTTP 503.'
      );
    expect(warn).toHaveBeenCalled();
  });
});
