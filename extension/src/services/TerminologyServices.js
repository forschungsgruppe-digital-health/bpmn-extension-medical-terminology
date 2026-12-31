import { TerminologyRegistry } from '../core/TerminologyRegistry.js';
import { FhirProvider } from '../providers/FhirProvider.js';
import { FallbackProvider } from '../providers/FallbackProvider.js';
import { StaticProvider } from '../providers/StaticProvider.js';
import {
  createStaticProviderFromCodeSystem
} from './CodeSystemProviderFactory.js';
import {
  getCodeSystemDisplayName,
  formatPackageProviderDisplayName
} from './PackageMetadata.js';
import { createFhirTerminologyProviderLoader } from './TerminologyProviderLoader.js';
import TerminologyBadgeModule from '../diagram/index.js';

/**
 * @typedef {Object} TerminologyServices - Runtime services consumed by the properties-panel module.
 * @property {TerminologyRegistry} terminologyRegistry - Registry containing every configured provider.
 * @property {import('./TerminologyProviderLoader.js').TerminologyProviderLoader} [terminologyProviderLoader] - Optional lazy loader for FHIR-hosted CodeSystems.
 */

function createPackageProviderId(id) {
  return `${id}-package`;
}

function createFallbackProviderId(id) {
  return `${id}-fhir`;
}

/**
 * Tell a ready-made provider from a configuration object the services still
 * have to turn into one.
 *
 * @internal
 * @param {unknown} value
 * @returns {boolean}
 */
export function isProviderInstance(value) {
  return Boolean(value)
    && typeof value.search === 'function'
    && typeof value.lookup === 'function'
    && typeof value.validate === 'function';
}

/**
 * Create a static terminology provider from an installed/package-backed FHIR
 * CodeSystem JSON resource.
 *
 * @param {Object} config
 * @param {string} config.id - Provider id.
 * @param {fhir4.CodeSystem} config.codeSystem - CodeSystem resource with a canonical `url`.
 * @param {string} [config.displayName] - Name shown in the provider list. Default: a name
 *   generated from `packageName`, `packageMetadata` and `componentLabel`, or the CodeSystem name.
 * @param {string} [config.systemUri] - CodeSystem URI of the concepts. Default: `codeSystem.url`.
 * @param {string} [config.packageName] - npm package the CodeSystem comes from; starts the
 *   generated display name.
 * @param {import('../core/types.js').PackageMetadata} [config.packageMetadata] - Metadata of
 *   that package; the generated display name uses its title and version.
 * @param {string} [config.componentLabel] - Replaces the CodeSystem name in the generated
 *   display name.
 * @returns {import('../providers/StaticProvider.js').StaticProvider}
 * @throws {Error} When `config.codeSystem` has no canonical `url`.
 */
export function createPackageTerminologyProvider(config) {
  return createStaticProviderFromCodeSystem(config.codeSystem, {
    id: config.id,
    displayName: config.displayName,
    systemUri: config.systemUri,
    packageName: config.packageName,
    packageMetadata: config.packageMetadata,
    componentLabel: config.componentLabel
  });
}

/**
 * Create one searchable provider from many package-backed FHIR CodeSystem JSON
 * resources. Each search result keeps its original `system` URI so the chosen
 * coding still points to the concrete CodeSystem entry from the package.
 *
 * @param {{
 *   id: string,
 *   displayName?: string,
 *   packageKey?: string,
 *   packageName?: string,
 *   packageMetadata?: { packageName?: string, title?: string, version?: string },
 *   componentLabel?: string,
 *   sourceName?: string,
 *   includeCodeSystemName?: boolean,
 *   codeSystems: fhir4.CodeSystem[],
 *   systemUri?: string
 * }} config
 * @returns {StaticProvider}
 */
export function createPackageCollectionProvider(config) {
  const codeSystems = config.codeSystems || [];
  const concepts = codeSystems.flatMap((codeSystem, index) =>
    createStaticProviderFromCodeSystem(codeSystem, {
      id: `${config.id}-${index}`,
      systemUri: codeSystem.url
    }).getAll()
  );
  const displayName = config.displayName
    || formatPackageProviderDisplayName({
      packageName: config.packageName,
      packageMetadata: config.packageMetadata,
      componentLabel: config.componentLabel,
      codeSystems,
      includeCodeSystemName: config.includeCodeSystemName
    })
    || config.id;

  const provider = new StaticProvider(
    config.id,
    displayName,
    config.systemUri || `package:${config.id}`,
    concepts
  );

  const codeSystemUris = codeSystems
    .map(codeSystem => codeSystem?.url)
    .filter(Boolean);
  const codeSystemVersions = new Map();

  for (const codeSystem of codeSystems) {
    const systemUri = codeSystem?.url;
    const version = codeSystem?.version;

    if (!systemUri || typeof version !== 'string' || !version.trim()) {
      continue;
    }

    const versions = codeSystemVersions.get(systemUri) || new Set();
    versions.add(version);
    codeSystemVersions.set(systemUri, versions);
  }

  provider.getCodeSystemUris = () => [...codeSystemUris];
  provider.getCodeSystemVersions = systemUri => [
    ...(codeSystemVersions.get(systemUri) || [])
  ];
  provider.sourceType = 'package';
  provider.packageKey = config.packageKey;
  provider.packageName = config.packageName;
  provider.packageVersion = config.packageMetadata?.version;
  provider.packageMetadata = config.packageMetadata;
  provider.sourceLabel = formatPackageSourceLabel(config.packageName, config.packageMetadata);
  provider.sourceName = config.sourceName
    || config.componentLabel
    || (config.includeCodeSystemName !== false && codeSystems.length === 1
      ? getCodeSystemDisplayName(codeSystems[0])
      : config.displayName || config.packageName || config.id);

  return provider;
}

function formatPackageSourceLabel(packageName, metadata = {}) {
  const version = metadata?.version?.trim();

  return version && packageName ? `${packageName}@${version}` : packageName;
}

/**
 * Create a provider that prefers a package-backed CodeSystem snapshot and falls
 * back to a live FHIR terminology server when needed.
 *
 * @param {{
 *   id: string,
 *   displayName: string,
 *   systemUri: string,
 *   codeSystem: fhir4.CodeSystem,
 *   fallbackProvider?: import('../core/TerminologyProvider.js').TerminologyProvider,
 *   fallbackFhirConfig?: ConstructorParameters<typeof FhirProvider>[0]
 * }} config
 * @returns {FallbackProvider}
 */
export function createPackageFallbackProvider(config) {
  const fallbackProvider = config.fallbackProvider
    || (config.fallbackFhirConfig
      ? new FhirProvider({
        ...config.fallbackFhirConfig,
        id: config.fallbackFhirConfig.id || createFallbackProviderId(config.id),
        displayName: config.fallbackFhirConfig.displayName || `${config.displayName} (FHIR)`
      })
      : null);

  if (!fallbackProvider || !isProviderInstance(fallbackProvider)) {
    throw new Error('createPackageFallbackProvider requires fallbackProvider or fallbackFhirConfig.');
  }

  return new FallbackProvider({
    id: config.id,
    displayName: config.displayName,
    systemUri: config.systemUri,
    primaryProvider: createStaticProviderFromCodeSystem(config.codeSystem, {
      id: createPackageProviderId(config.id),
      displayName: `${config.displayName} (Package)`,
      systemUri: config.systemUri
    }),
    fallbackProvider
  });
}

function normalizeFhirProvider(providerOrConfig) {
  return isProviderInstance(providerOrConfig)
    ? providerOrConfig
    : new FhirProvider(providerOrConfig);
}

function normalizePackageProvider(providerOrConfig) {
  if (isProviderInstance(providerOrConfig)) {
    return providerOrConfig;
  }

  if (Array.isArray(providerOrConfig.codeSystems)) {
    return createPackageCollectionProvider(providerOrConfig);
  }

  if (providerOrConfig.fallbackProvider || providerOrConfig.fallbackFhirConfig) {
    return createPackageFallbackProvider(providerOrConfig);
  }

  return createPackageTerminologyProvider(providerOrConfig);
}

/**
 * Create the terminology services needed by the properties panel from a
 * consumer-owned configuration object.
 *
 * @param {import('../core/types.js').TerminologyServicesConfig} [config]
 * @returns {TerminologyServices}
 */
export function createTerminologyServices(config = {}) {
  const terminologyRegistry = config.terminologyRegistry || new TerminologyRegistry();

  [
    ...(config.staticProviderFactories || []).map(createProvider => createProvider()),
    ...(config.providers || []),
    ...(config.fhirProviders || []).map(normalizeFhirProvider),
    ...(config.packageProviders || []).map(normalizePackageProvider)
  ].forEach(provider => terminologyRegistry.register(provider));

  if (config.loaderConfig === false) {
    return {
      terminologyRegistry
    };
  }

  return {
    terminologyRegistry,
    terminologyProviderLoader: createFhirTerminologyProviderLoader({
      terminologyRegistry,
      ...(config.loaderConfig || {})
    })
  };
}

/**
 * @typedef {Object} TerminologyModuleDefinition - bpmn-js dependency-injection module exposing terminology services and diagram badges.
 * @property {[import('../diagram/index.js').TerminologyBadgeModuleDefinition]} __depends__ - Dependent diagram module providing badges and generated comments.
 * @property {['value', TerminologyRegistry]} terminologyRegistry - Registered terminology registry service.
 * @property {['value', import('./TerminologyProviderLoader.js').TerminologyProviderLoader]} [terminologyProviderLoader] - Optional lazy CodeSystem loader service.
 */

/**
 * Expose terminology services as a bpmn-js module that can be passed into
 * `additionalModules`.
 *
 * @param {TerminologyServices} services
 * @returns {TerminologyModuleDefinition}
 */
export function createTerminologyModule(services) {
  return {
    __depends__: [ TerminologyBadgeModule ],
    terminologyRegistry: ['value', services.terminologyRegistry],
    ...(services.terminologyProviderLoader
      ? { terminologyProviderLoader: ['value', services.terminologyProviderLoader] }
      : {})
  };
}
