import { SnomedCtProvider } from '../providers/SnomedCtProvider.js';
import { FhirProvider } from '../providers/FhirProvider.js';
import {
  DEFAULT_PACKAGE_PROVIDER_IDS,
  createPackagePresetProvider
} from '../providers/presets/index.js';
import {
  collectPackageCodeSystemsFromGlob,
  collectPackageCodeSystemsFromModules,
  discoverPackageProviders
} from '../services/PackageProviderDiscovery.js';
import {
  DEFAULT_PACKAGE_METADATA_GLOBAL_KEY,
  resolvePackageMetadata
} from '../services/PackageMetadata.js';
import {
  filterDefaultPackageRegistry
} from '../services/PackageDiscoveryDefaults.js';
import { loadCodeSystemFromFhir } from '../services/FhirCodeSystemLoader.js';
import {
  createTerminologyModule,
  createTerminologyServices,
  isProviderInstance
} from '../services/TerminologyServices.js';

// No terminology server is preconfigured. SNOMED CT, LOINC, ICD-10-GM, OPS and
// ATC are licensed content; the integrator chooses a server they are licensed
// to use and sets `serverConfig.fhirBaseUrl` explicitly.
const DEFAULT_SERVER_CONFIG = Object.freeze({
  fhirBaseUrl: undefined
});

// No Snowstorm branch is preconfigured: `MAIN` holds the International
// Edition, which the integrator may not be licensed for. Like the FHIR
// transport without `edition`, the Snowstorm transport without `branch` stays
// disabled.
const DEFAULT_SNOMED_CONFIG = Object.freeze({
  id: 'snomed-ct',
  displayName: 'SNOMED CT',
  systemUri: 'http://snomed.info/sct',
  transport: 'fhir',
  // Applies to the Snowstorm transport only. The FHIR transport ignores it and
  // uses the package language setting (displayLanguage=de).
  languageStrategy: 'header'
});

// `$expand` parameters of the FHIR-backed SNOMED CT provider. Without
// `activeOnly`, servers also return inactive concepts. `snomedConfig.expandParameters`
// is merged over these; `{ activeOnly: 'false' }` includes inactive concepts again.
const DEFAULT_SNOMED_FHIR_EXPAND_PARAMETERS = Object.freeze({
  activeOnly: 'true'
});

const SNOMED_SYSTEM_URI = 'http://snomed.info/sct';
// The SNOMED CT system URI itself, or any URI below it.
const SNOMED_URI_PATTERN = /^http:\/\/snomed\.info\/sct(?:[/?#]|$)/;
const SNOMED_MODULE_ID_PATTERN = /^\d{6,18}$/;
const SNOMED_RELEASE_VERSION_PATTERN = /^\d{8}$/;
// Implicit SNOMED CT value set of one edition, optionally of one release:
// http://snomed.info/sct/<moduleId>[/version/<YYYYMMDD>]?fhir_vs[=...].
// Group 1 is the edition URI.
const SNOMED_IMPLICIT_VALUE_SET_PATTERN =
  /^(http:\/\/snomed\.info\/sct\/\d{6,18}(?:\/version\/\d{8})?)\?fhir_vs(?:=|$)/;
// Implicit SNOMED CT value set without a module id, http://snomed.info/sct?fhir_vs[=...]:
// it always expands the server's default edition.
const SNOMED_EDITIONLESS_IMPLICIT_VALUE_SET_PATTERN = /^http:\/\/snomed\.info\/sct\?fhir_vs(?:=|$)/;

const warnedMessages = new Set();

function warnOnce(message) {
  if (warnedMessages.has(message)) {
    return;
  }

  warnedMessages.add(message);
  console.warn(message);
}

// The default FHIR providers pin no release: no `expandParameters` and no
// `lookupParameters`. The server answers from its current release, and each
// stored coding carries the release the server reports (`used-codesystem` in
// `$expand`, the `version` output of `$lookup`). A hard-coded year would break
// as soon as a server drops that release. To pin one, override the provider:
// `fhirProviderOverrides: [{ id: 'icd-10-gm', expandParameters: { valueSetVersion: '2026' } }]`
// (a server that does not hold that release then answers HTTP 404).
const DEFAULT_FHIR_PROVIDER_CONFIGS = Object.freeze([
  {
    id: 'loinc',
    displayName: 'LOINC',
    systemUri: 'http://loinc.org',
    valueSetUri: 'http://loinc.org/vs',
    // http://loinc.org/vs also expands LOINC Parts (LP…), Answers (LA…),
    // groups (LG…) and answer lists (LL…). Show only LOINC term codes such as
    // 2345-7. `fhirProviderOverrides: [{ id: 'loinc', codePattern: null }]`
    // shows every code again.
    codePattern: '^\\d{1,7}-\\d$'
  },
  {
    id: 'icd-10-gm',
    displayName: 'ICD-10-GM',
    systemUri: 'http://fhir.de/CodeSystem/bfarm/icd-10-gm',
    valueSetUri: 'http://fhir.de/ValueSet/bfarm/icd-10-gm'
  },
  {
    id: 'ops',
    displayName: 'OPS',
    systemUri: 'http://fhir.de/CodeSystem/bfarm/ops',
    valueSetUri: 'http://fhir.de/ValueSet/bfarm/ops'
  },
  {
    // ATC-GM, the German ATC classification published by BfArM.
    id: 'atc',
    displayName: 'ATC',
    systemUri: 'http://fhir.de/CodeSystem/bfarm/atc',
    valueSetUri: 'http://fhir.de/ValueSet/bfarm/atc'
  }
]);

function mergeById(defaultConfigs, overrides) {
  const configMap = new Map(defaultConfigs.map(config => [config.id, { ...config }]));

  for (const override of overrides || []) {
    if (!override?.id) {
      throw new Error('Provider override requires an id.');
    }

    const current = configMap.get(override.id) || {};
    configMap.set(override.id, { ...current, ...override });
  }

  return [...configMap.values()];
}

/**
 * Give a FHIR provider or loader configuration the shared `fetchFn` unless it
 * brings its own. Returns a copy: the configuration belongs to the caller. A provider
 * instance is returned as is, because it was built with its own transport.
 */
function withSharedFetchFn(providerOrConfig, fetchFn) {
  if (
    !fetchFn
    || !providerOrConfig
    || providerOrConfig.fetchFn
    || isProviderInstance(providerOrConfig)
  ) {
    return providerOrConfig;
  }

  return { ...providerOrConfig, fetchFn };
}

/**
 * The same for a package provider configuration, whose only requests are those
 * of the FHIR fallback built from `fallbackFhirConfig`.
 */
function withSharedFallbackFetchFn(providerOrConfig, fetchFn) {
  if (
    !fetchFn
    || !providerOrConfig?.fallbackFhirConfig
    || isProviderInstance(providerOrConfig)
  ) {
    return providerOrConfig;
  }

  return {
    ...providerOrConfig,
    fallbackFhirConfig: withSharedFetchFn(providerOrConfig.fallbackFhirConfig, fetchFn)
  };
}

function toDisabledSet(disabledProviderIds = []) {
  return new Set(disabledProviderIds.filter(Boolean));
}

function filterDisabled(providers, disabledProviderIds) {
  if (!disabledProviderIds?.size) {
    return providers;
  }

  return providers.filter(provider => !disabledProviderIds.has(provider.id));
}

/**
 * Build the FHIR edition URI for a SNOMED CT edition, for example
 * `http://snomed.info/sct/11000274103` for the German National Edition or
 * `http://snomed.info/sct/11000274103/version/20260815` for one release.
 *
 * @param {string} edition - Module id of the edition.
 * @param {string} [editionVersion] - Release date as `YYYYMMDD`.
 * @returns {string}
 * @throws {Error} When `edition` is not a string of 6 to 18 digits (a number
 *   is rejected, because it loses digits above 2^53), or when `editionVersion`
 *   is not a date in the form `YYYYMMDD`.
 */
export function createSnomedEditionUri(edition, editionVersion) {
  // Module ids have up to 18 digits. As a number, an id above 2^53 such as
  // 900000000000207008 is silently rounded, so only strings are accepted.
  if (typeof edition !== 'string') {
    throw new Error(
      'SNOMED CT edition must be a module id given as a string, for example "11000274103" ' +
      '(German National Edition) or "900000000000207008" (International Edition). ' +
      `Got ${edition === null ? 'null' : typeof edition}; a number loses digits above 2^53.`
    );
  }

  const moduleId = edition.trim();

  if (!SNOMED_MODULE_ID_PATTERN.test(moduleId)) {
    throw new Error(
      `SNOMED CT edition "${edition}" is not a module id. ` +
      'Use for example "11000274103" (German National Edition) or ' +
      '"900000000000207008" (International Edition).'
    );
  }

  if (editionVersion === undefined || editionVersion === null || editionVersion === '') {
    return `${SNOMED_SYSTEM_URI}/${moduleId}`;
  }

  const releaseVersion = String(editionVersion).trim();

  if (!SNOMED_RELEASE_VERSION_PATTERN.test(releaseVersion)) {
    throw new Error(
      `SNOMED CT edition version "${editionVersion}" must be a release date in the form YYYYMMDD.`
    );
  }

  return `${SNOMED_SYSTEM_URI}/${moduleId}/version/${releaseVersion}`;
}

function hasSnomedEditionVersion(editionVersion) {
  return editionVersion !== undefined && editionVersion !== null && editionVersion !== '';
}

/**
 * Warn once about a SNOMED CT value set that names no edition. Such a value
 * set can be legitimate, so it stays enabled; but neither the package nor the
 * configuration then decides which edition searches use and which version is
 * stored with each coding: the value set's definition does, or, without a
 * pinned version, the server's default. `edition` and
 * `lookupParameters.version` scope only `$lookup`; with either, the message
 * leaves out its `$lookup` advice.
 *
 * @param {{ valueSetUri: string, edition?: string, lookupParameters?: Record<string, string> }} resolvedConfig
 */
function warnAboutSnomedValueSetWithoutEdition(resolvedConfig) {
  const lookupScoped = Boolean(resolvedConfig.edition || resolvedConfig.lookupParameters?.version);
  const lookupAdvice = lookupScoped
    ? ''
    : ' $lookup is not scoped to an edition either: set snomedConfig.edition to the module id ' +
      'of that edition, for example "11000274103" (German National Edition), or ' +
      'snomedConfig.lookupParameters.version.';

  if (SNOMED_EDITIONLESS_IMPLICIT_VALUE_SET_PATTERN.test(resolvedConfig.valueSetUri)) {
    // An implicit value set cannot pin an edition through compose.include.version;
    // only the module id in its URI can.
    warnOnce(
      `[terminology] SNOMED CT value set "${resolvedConfig.valueSetUri}" names no edition: ` +
      "an implicit value set without a module id always expands the server's default edition. " +
      'Put the module id of the edition covered by your licence into it, for example "' +
      resolvedConfig.valueSetUri.replace(/^http:\/\/snomed\.info\/sct\?/, `${SNOMED_SYSTEM_URI}/11000274103?`) +
      '" (German National Edition).' +
      lookupAdvice
    );
    return;
  }

  warnOnce(
    `[terminology] SNOMED CT value set "${resolvedConfig.valueSetUri}" names no edition. ` +
    'Which edition searches use, and which version is stored with each coding, is decided by ' +
    "this value set's definition (compose.include.version) or, if it pins none, by the server's " +
    'default edition. Make sure the value set pins the edition covered by your licence.' +
    lookupAdvice
  );
}

/**
 * Warn once when `edition` (with `editionVersion`) and an implicit edition
 * value set name different editions or releases: searches then expand the
 * value set's edition, while `$lookup` uses `edition`.
 *
 * @param {string} editionUri - Edition URI built from `edition` and `editionVersion`.
 * @param {{ valueSetUri: string, editionVersion?: string }} resolvedConfig
 */
function warnAboutSnomedEditionMismatch(editionUri, resolvedConfig) {
  const valueSetEditionUri = SNOMED_IMPLICIT_VALUE_SET_PATTERN.exec(resolvedConfig.valueSetUri)?.[1];

  if (!valueSetEditionUri || valueSetEditionUri === editionUri) {
    return;
  }

  const editionSource = hasSnomedEditionVersion(resolvedConfig.editionVersion)
    ? 'snomedConfig.edition and editionVersion name'
    : 'snomedConfig.edition names';

  warnOnce(
    `[terminology] SNOMED CT value set "${resolvedConfig.valueSetUri}" names ${valueSetEditionUri}, ` +
    `but ${editionSource} ${editionUri}. Searches expand the value set's edition, while $lookup ` +
    'uses snomedConfig.edition. Make both name the same edition and release, the one covered by ' +
    'your licence.'
  );
}

function resolveSnomedFhirEdition(resolvedConfig) {
  if (
    resolvedConfig.valueSetUri
    && !SNOMED_IMPLICIT_VALUE_SET_PATTERN.test(resolvedConfig.valueSetUri)
  ) {
    warnAboutSnomedValueSetWithoutEdition(resolvedConfig);
  }

  if (resolvedConfig.edition) {
    const editionUri = createSnomedEditionUri(
      resolvedConfig.edition,
      resolvedConfig.editionVersion
    );

    if (resolvedConfig.valueSetUri) {
      warnAboutSnomedEditionMismatch(editionUri, resolvedConfig);
    }

    return {
      valueSetUri: resolvedConfig.valueSetUri || `${editionUri}?fhir_vs`,
      // Without `editionVersion` the server answers from its latest release of
      // the edition and reports it per coding (`…/version/YYYYMMDD`). The bare
      // edition URI never equals such a stored version, so it is no version
      // label; only a pinned release is.
      version: resolvedConfig.version
        || (hasSnomedEditionVersion(resolvedConfig.editionVersion) ? editionUri : undefined),
      lookupParameters: {
        version: editionUri,
        ...(resolvedConfig.lookupParameters || {})
      }
    };
  }

  if (resolvedConfig.valueSetUri) {
    // An implicit value set such as http://snomed.info/sct/11000274103?fhir_vs=isa/404684003
    // names the edition, and maybe the release; scope `$lookup` to it as well,
    // so lookups cannot answer from the server's default edition. Only a
    // release URI (`…/version/YYYYMMDD`) is a version label.
    const editionUri = SNOMED_IMPLICIT_VALUE_SET_PATTERN.exec(resolvedConfig.valueSetUri)?.[1];

    if (!editionUri) {
      // A custom value set stays enabled (the warning above has been given);
      // `$lookup` is scoped only by an explicit `lookupParameters.version`.
      return {
        valueSetUri: resolvedConfig.valueSetUri,
        version: resolvedConfig.version,
        lookupParameters: resolvedConfig.lookupParameters
      };
    }

    return {
      valueSetUri: resolvedConfig.valueSetUri,
      version: resolvedConfig.version
        || (editionUri.includes('/version/') ? editionUri : undefined),
      lookupParameters: {
        version: editionUri,
        ...(resolvedConfig.lookupParameters || {})
      }
    };
  }

  return null;
}

function createDefaultSnomedProvider(snomedConfig, serverConfig, fetchFn) {
  const resolvedConfig = {
    ...DEFAULT_SNOMED_CONFIG,
    ...snomedConfig
  };
  const transport = resolvedConfig.transport || 'fhir';
  const requestFetchFn = resolvedConfig.fetchFn || fetchFn;

  if (transport === 'fhir') {
    const baseUrl = resolvedConfig.baseUrl
      || serverConfig.snomedBaseUrl
      || serverConfig.fhirBaseUrl;

    if (!baseUrl) {
      warnOnce(
        '[terminology] SNOMED CT is disabled: no terminology server is configured. ' +
        'Set serverConfig.fhirBaseUrl (or snomedConfig.baseUrl) to a server you are ' +
        'licensed to use, and snomedConfig.edition to the SNOMED CT edition covered by your licence.'
      );
      return null;
    }

    const edition = resolveSnomedFhirEdition(resolvedConfig);

    if (!edition) {
      warnOnce(
        '[terminology] SNOMED CT is disabled: no edition is configured. ' +
        'Set snomedConfig.edition to the module id of the edition covered by your licence, ' +
        'for example "11000274103" (German National Edition). Without it the server would ' +
        'answer from whatever edition it defaults to.'
      );
      return null;
    }

    return new FhirProvider({
      ...resolvedConfig,
      ...edition,
      expandParameters: {
        ...DEFAULT_SNOMED_FHIR_EXPAND_PARAMETERS,
        ...(resolvedConfig.expandParameters || {})
      },
      baseUrl,
      fetchFn: requestFetchFn
    });
  }

  if (transport === 'snowstorm') {
    const baseUrl = resolvedConfig.baseUrl
      || serverConfig.snomedBaseUrl
      || serverConfig.snowstormBaseUrl;

    if (!baseUrl) {
      throw new Error(
        'SNOMED Snowstorm transport requires snomedConfig.baseUrl, ' +
        'serverConfig.snomedBaseUrl, or serverConfig.snowstormBaseUrl.'
      );
    }

    const branch = typeof resolvedConfig.branch === 'string'
      ? resolvedConfig.branch.trim()
      : '';

    if (!branch) {
      warnOnce(
        '[terminology] SNOMED CT is disabled: no Snowstorm branch is configured. ' +
        'Set snomedConfig.branch to the branch of the edition covered by your licence, ' +
        'for example "MAIN/SNOMEDCT-DE" (German National Edition). Without it Snowstorm ' +
        'would be queried on MAIN, the International Edition.'
      );
      return null;
    }

    return new SnomedCtProvider({
      ...resolvedConfig,
      branch,
      baseUrl,
      fetchFn: requestFetchFn
    });
  }

  throw new Error(
    `Unsupported SNOMED transport "${transport}". Expected "fhir" or "snowstorm".`
  );
}

/**
 * `loadProvider` of the default dynamic loader. It loads any code system from
 * the configured FHIR server, except SNOMED CT: a provider loaded that way
 * names no edition, so the server would answer from its default edition.
 * SNOMED CT is searchable only through the default `snomed-ct` provider, which
 * needs `snomedConfig.edition` or a Snowstorm `branch`, or through a provider
 * the host registers. The loader returns either of them before it gets here.
 * A host's own `loaderConfig.loadProvider` replaces this function.
 *
 * @param {string} systemUri
 * @param {string} fhirBaseUrl
 * @param {typeof fetch} [fetchFn]
 * @returns {Promise<FhirProvider>}
 */
async function loadDefaultProvider(systemUri, fhirBaseUrl, fetchFn) {
  if (SNOMED_URI_PATTERN.test(String(systemUri ?? '').trim())) {
    const message =
      'SNOMED CT is not loaded dynamically: a provider loaded without an edition would be answered ' +
      "from the server's default edition. Set snomedConfig.edition to the module id of the edition " +
      'covered by your licence, for example "11000274103" (German National Edition), set ' +
      'snomedConfig.branch for Snowstorm, or register your own SNOMED CT provider.';

    warnOnce(`[terminology] ${message}`);
    throw new Error(message);
  }

  return loadCodeSystemFromFhir(systemUri, fhirBaseUrl, fetchFn);
}

/**
 * Merge caller server endpoint overrides over the package server defaults
 * (`fhirBaseUrl` is `undefined` until configured explicitly).
 *
 * @param {import('../core/types.js').ServerConfig} [serverConfig]
 * @returns {import('../core/types.js').ServerConfig}
 */
export function createDefaultServerConfig(serverConfig = {}) {
  return {
    ...DEFAULT_SERVER_CONFIG,
    ...serverConfig
  };
}

/**
 * Assemble the built-in FHIR terminology provider configurations (LOINC,
 * ICD-10-GM, OPS, ATC-GM) merged with caller overrides and additional providers.
 * Built-in providers without a `baseUrl` stay disabled and warn once.
 * `fetchFn` applies to every configuration without its own `fetchFn`; provider
 * instances in `additionalFhirProviders` are passed through unchanged.
 *
 * @param {{
 *   fhirBaseUrl?: string,
 *   fetchFn?: typeof fetch,
 *   fhirProviderOverrides?: Array<Partial<import('../core/types.js').FhirProviderConfig> & { id: string }>,
 *   additionalFhirProviders?: Array<import('../core/TerminologyProvider.js').TerminologyProvider | import('../core/types.js').FhirProviderConfig>,
 *   disabledProviderIds?: string[]
 * }} [config]
 * @returns {Array<import('../core/TerminologyProvider.js').TerminologyProvider | import('../core/types.js').FhirProviderConfig>}
 */
export function createDefaultFhirProviderConfigs(config = {}) {
  const {
    fhirBaseUrl,
    fetchFn,
    fhirProviderOverrides = [],
    additionalFhirProviders = [],
    disabledProviderIds = []
  } = config;

  const disabledProviderIdSet = toDisabledSet(disabledProviderIds);
  const mergedDefaults = filterDisabled(
    mergeById(DEFAULT_FHIR_PROVIDER_CONFIGS, fhirProviderOverrides).map(provider => withSharedFetchFn({
      ...provider,
      baseUrl: provider.baseUrl || fhirBaseUrl
    }, fetchFn)),
    disabledProviderIdSet
  );
  const serverlessDefaults = mergedDefaults.filter(provider => !provider.baseUrl);

  if (serverlessDefaults.length > 0) {
    warnOnce(
      `[terminology] ${serverlessDefaults.map(provider => provider.displayName).join(', ')} ` +
      `${serverlessDefaults.length === 1 ? 'is' : 'are'} disabled: no terminology server is configured. ` +
      'Set serverConfig.fhirBaseUrl to a FHIR terminology server you are licensed to use.'
    );
  }

  const providers = [
    ...mergedDefaults.filter(provider => provider.baseUrl),
    ...additionalFhirProviders.map(provider => withSharedFetchFn(provider, fetchFn))
  ];

  return filterDisabled(providers, disabledProviderIdSet);
}

function validatePackageProviderOptions(packageProviderOptions) {
  const knownProviderIds = new Set(DEFAULT_PACKAGE_PROVIDER_IDS);
  const unknownProviderId = Object.keys(packageProviderOptions)
    .find(providerId => !knownProviderIds.has(providerId));

  if (unknownProviderId) {
    throw new Error(`Unknown bundled package provider "${unknownProviderId}".`);
  }
}

function getCoveredPackageCodeSystems(providers) {
  return providers.flatMap(provider => {
    if (
      !provider.packageName
      || typeof provider.getCodeSystemUris !== 'function'
    ) {
      return [];
    }

    return provider.getCodeSystemUris().map(systemUri => ({
      packageName: provider.packageName,
      version: provider.packageVersion,
      systemUri
    }));
  });
}

function findPackageCodeSystemsForPreset(
  packageCodeSystems,
  packageMetadata,
  packageName,
  packageVersion
) {
  const matchingEntries = Object.entries(packageCodeSystems || {})
    .map(([packageKey, codeSystems]) => ({
      packageKey,
      codeSystems,
      ...resolvePackageMetadata(packageKey, packageMetadata)
    }))
    .filter(entry =>
      entry.packageName === packageName
      && (!entry.version || !packageVersion || entry.version === packageVersion)
    );

  const exactVersionEntry = matchingEntries.find(entry => entry.version === packageVersion);

  return (exactVersionEntry || matchingEntries[0])?.codeSystems;
}

/**
 * Assemble the bundled offline package preset providers (`hl7.terminology.r4`,
 * IHE XDS class/type, KDL) together with any explicitly supplied or discovered
 * FHIR terminology package providers. Package data is local; `fetchFn` only
 * reaches the FHIR fallback of an `additionalPackageProviders` configuration
 * whose `fallbackFhirConfig` has no `fetchFn` of its own.
 *
 * @param {import('../core/types.js').DefaultTerminologyConfig} [config]
 * @returns {import('../core/TerminologyProvider.js').TerminologyProvider[]}
 */
export function createDefaultPackageProviders(config = {}) {
  const autoDiscoveryRequested = Object.prototype.hasOwnProperty.call(
    config,
    'packageAutoDiscovery'
  ) && config.packageAutoDiscovery !== false;
  const {
    enablePackageDefaults = true,
    packageProviderOptions = {},
    additionalPackageProviders = [],
    packageDiscovery = {},
    packageAutoDiscovery = true,
    packageMetadata: configuredPackageMetadata = {},
    disabledProviderIds = [],
    hl7CodeSystems,
    fetchFn
  } = config;

  validatePackageProviderOptions(packageProviderOptions);

  const autoDiscoveryOptions = packageAutoDiscovery === false
    ? null
    : (packageAutoDiscovery || {});
  const autoDiscoveryMetadata = autoDiscoveryOptions
    ? (
      autoDiscoveryOptions.metadata
      || globalThis?.[
        autoDiscoveryOptions.metadataGlobalKey || DEFAULT_PACKAGE_METADATA_GLOBAL_KEY
      ]
      || null
    )
    : null;
  const autoDiscoveryPackages = autoDiscoveryOptions
    ? (
      autoDiscoveryOptions.packages
      || globalThis?.[autoDiscoveryOptions.globalKey || '__FDH_TERMINOLOGY_PACKAGES__']
      || collectPackageCodeSystemsFromGlob(autoDiscoveryOptions.globFn, {
        metadata: packageDiscovery?.metadata
          || autoDiscoveryMetadata
          || configuredPackageMetadata
      })
    )
    : null;
  const packageMetadata = packageDiscovery?.metadata
    || autoDiscoveryMetadata
    || configuredPackageMetadata;
  const resolvedAutoDiscoveryPackages = autoDiscoveryOptions?.packages
    ? autoDiscoveryPackages
    : filterDefaultPackageRegistry(
      autoDiscoveryPackages || {},
      packageDiscovery?.metadata
        || autoDiscoveryMetadata
        || configuredPackageMetadata
    );

  const packageCodeSystems = packageDiscovery?.packages
    || (
      packageDiscovery?.packageNames?.length || Object.keys(packageDiscovery?.modules || {}).length
        ? collectPackageCodeSystemsFromModules(
          packageDiscovery?.modules || {},
          packageDiscovery?.packageNames || [],
          packageMetadata
        )
        : (resolvedAutoDiscoveryPackages || {})
    );
  const packageDiscoveryRequested = Boolean(
    packageDiscovery?.enabled
    || packageDiscovery?.packages
    || packageDiscovery?.packageNames?.length
    || Object.keys(packageDiscovery?.modules || {}).length
  );

  if (
    (autoDiscoveryRequested || packageDiscoveryRequested)
    && Object.keys(packageCodeSystems || {}).length === 0
  ) {
    console.warn(
      '[terminology] No terminology packages were discovered for automatic package discovery. ' +
      'If additional package-backed providers are expected, configure `packageDiscovery.packages`, ' +
      'provide `packageAutoDiscovery.globFn`, or expose ' +
      '`globalThis.__FDH_TERMINOLOGY_PACKAGES__`. Built-in providers remain available.'
    );
  }

  const discoveryInclude = packageDiscovery?.include
    || packageDiscovery?.packageNames
    || (autoDiscoveryOptions ? ['*'] : undefined);
  const discoveryMode = packageDiscovery?.mode || (packageDiscovery?.packageNames?.length ? 'whitelist' : 'auto');
  let presetProviders = [];
  if (enablePackageDefaults) {
    const hl7Options = {
      ...(packageProviderOptions['hl7-terminology-r4-package'] || {}),
      packageMetadata: packageProviderOptions['hl7-terminology-r4-package']?.packageMetadata
        || packageMetadata
    };
    const hasDiscoveredPackages = Boolean(packageCodeSystems && Object.keys(packageCodeSystems).length > 0);
    let hl7Provider = null;

    if (hl7CodeSystems) {
      hl7Provider = createPackagePresetProvider('hl7-terminology-r4-package', {
        ...hl7Options,
        codeSystems: hl7CodeSystems
      });
    } else if (!hasDiscoveredPackages) {
      hl7Provider = createPackagePresetProvider('hl7-terminology-r4-package', hl7Options);
    } else {
      const defaultHl7Provider = createPackagePresetProvider('hl7-terminology-r4-package', hl7Options);
      const discoveredHl7 = findPackageCodeSystemsForPreset(
        packageCodeSystems,
        packageMetadata,
        'hl7.terminology.r4',
        defaultHl7Provider?.packageVersion
      );
      hl7Provider = discoveredHl7
        ? createPackagePresetProvider('hl7-terminology-r4-package', {
          ...hl7Options,
          codeSystems: discoveredHl7
        })
        : defaultHl7Provider;
    }

    presetProviders = DEFAULT_PACKAGE_PROVIDER_IDS.map(providerId => (
      providerId === 'hl7-terminology-r4-package'
        ? hl7Provider
        : createPackagePresetProvider(providerId, {
          ...(packageProviderOptions[providerId] || {}),
          packageMetadata: packageProviderOptions[providerId]?.packageMetadata || packageMetadata
        })
    )).filter(Boolean);
  }

  const discoveredPackageProviders = (packageDiscoveryRequested || Boolean(autoDiscoveryOptions))
    ? discoverPackageProviders(packageCodeSystems, {
      ...packageDiscovery,
      ...(discoveryInclude ? { include: discoveryInclude } : {}),
      metadata: packageMetadata,
      mode: discoveryMode,
      excludePackageCodeSystems: getCoveredPackageCodeSystems(presetProviders)
    })
    : [];

  const providers = [
    ...presetProviders,
    ...additionalPackageProviders.map(provider => withSharedFallbackFetchFn(provider, fetchFn)),
    ...discoveredPackageProviders
  ];

  return filterDisabled(providers, toDisabledSet(disabledProviderIds));
}

/**
 * Build the normalized configuration object consumed by {@link createTerminologyServices},
 * combining bundled offline package presets with optional FHIR/Snowstorm server providers
 * and dynamic CodeSystem loading.
 *
 * @param {import('../core/types.js').DefaultTerminologyConfig} [config]
 * @returns {{
 *   providers: import('../core/TerminologyProvider.js').TerminologyProvider[],
 *   packageProviders: import('../core/TerminologyProvider.js').TerminologyProvider[],
 *   fhirProviders: Array<import('../core/TerminologyProvider.js').TerminologyProvider | import('../core/types.js').FhirProviderConfig>,
 *   loaderConfig: false | import('../core/types.js').LoaderConfig
 * }}
 */
export function createDefaultTerminologyConfig(config = {}) {
  const {
    serverConfig = {},
    loaderConfig = {},
    fetchFn,
    enableSnomed = true,
    enableFhirDefaults = true,
    enablePackageDefaults = true,
    snomedConfig = {},
    providers = [],
    fhirProviders = [],
    packageProviders = [],
    disabledProviderIds = []
  } = config;

  const resolvedServerConfig = createDefaultServerConfig(serverConfig);
  const disabledProviderIdSet = toDisabledSet(disabledProviderIds);

  const defaultProviders = enableSnomed && !disabledProviderIdSet.has(DEFAULT_SNOMED_CONFIG.id)
    ? [ createDefaultSnomedProvider(snomedConfig, resolvedServerConfig, fetchFn) ].filter(Boolean)
    : [];

  const defaultPackageProviders = createDefaultPackageProviders({
    ...config,
    enablePackageDefaults,
    disabledProviderIds
  });
  const extraPackageProviders = packageProviders
    .map(provider => withSharedFallbackFetchFn(provider, fetchFn));
  const extraFhirProviders = filterDisabled(fhirProviders, disabledProviderIdSet)
    .map(provider => withSharedFetchFn(provider, fetchFn));

  return {
    providers: filterDisabled([...defaultProviders, ...providers], disabledProviderIdSet),
    packageProviders: filterDisabled([...defaultPackageProviders, ...extraPackageProviders], disabledProviderIdSet),
    fhirProviders: enableFhirDefaults
      ? [
        ...createDefaultFhirProviderConfigs({
          ...config,
          fhirBaseUrl: resolvedServerConfig.fhirBaseUrl,
          fetchFn,
          disabledProviderIds
        }),
        ...extraFhirProviders
      ]
      : extraFhirProviders,
    loaderConfig: loaderConfig === false
      || (!resolvedServerConfig.fhirBaseUrl && !loaderConfig?.fhirBaseUrl)
      ? false
      : {
        fhirBaseUrl: resolvedServerConfig.fhirBaseUrl,
        ...withSharedFetchFn(loaderConfig || {}, fetchFn),
        // The edition gate of the default SNOMED CT provider also holds for
        // the loader; a host's own `loadProvider` wins.
        loadProvider: loaderConfig?.loadProvider || loadDefaultProvider
      }
  };
}

/**
 * Create the terminology registry and optional dynamic FHIR CodeSystem loader
 * from the default configuration without wrapping them in a bpmn-js DI module.
 *
 * @param {import('../core/types.js').DefaultTerminologyConfig} [config]
 * @returns {import('../services/TerminologyServices.js').TerminologyServices}
 */
export function createDefaultTerminologyServices(config = {}) {
  return createTerminologyServices(createDefaultTerminologyConfig(config));
}

/**
 * Primary one-call entry point for bpmn-js modelers: creates the terminology
 * registry, providers, optional dynamic loader, `MT` badge renderer, and
 * generated-comment support as a module for `additionalModules`.
 *
 * @param {import('../core/types.js').DefaultTerminologyConfig} [config]
 * @returns {import('../services/TerminologyServices.js').TerminologyModuleDefinition}
 */
export function createDefaultTerminologyModule(config = {}) {
  return createTerminologyModule(createDefaultTerminologyServices(config));
}
