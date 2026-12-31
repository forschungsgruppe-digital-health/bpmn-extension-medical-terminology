export interface PackageMetadata {
  /** Canonical package name used by generated discovery registries. */
  packageName?: string;
  title?: string;
  version?: string;
  /** Set when discovery saw the package as a direct dependency. */
  directDependency?: boolean;
  /** Set when discovery saw the package as a transitive dependency. */
  transitiveDependency?: boolean;
  /** Set when direct and transitive requirements resolved to one installation. */
  deduplicated?: boolean;
}

export interface Concept {
  code: string;
  display?: string;
  /**
   * CodeSystem URI. A FHIR value set can hold several code systems, so it can
   * differ from the `systemUri` of the provider that returned the concept.
   */
  system: string;
  /** Version of the concrete CodeSystem; packageVersion is separate metadata. */
  version?: string;
  /**
   * `undefined` when the source does not report whether the concept is active.
   * A FHIR search result without an `inactive` flag counts as active.
   */
  active?: boolean;
  properties?: Record<string, unknown>;
}

/** Input concept accepted by `StaticProvider`; omitted `system` falls back to `systemUri`. */
export type StaticConceptInput = Omit<Concept, 'system'> & {
  system?: string;
};

export interface SearchOptions {
  limit?: number;
  offset?: number;
  /**
   * Display language of this search, for example `'en'`. Providers that query a
   * terminology server request it instead of their configured language.
   */
  language?: string;
  activeOnly?: boolean;
  filter?: Record<string, string>;
  /** Cancels an in-flight search request when aborted. */
  signal?: AbortSignal;
  /** Optional SNOMED CT Expression Constraint Language filter. */
  ecl?: string;
  /** Optional SNOMED CT semantic tag filter. */
  semanticTag?: string;
}

export interface SearchResult {
  concepts: Concept[];
  /** Total matches when the provider can supply a reliable value. */
  total?: number;
  /**
   * Items of this page that the provider received but hid, for example
   * through a FHIR provider's `codePattern`. `total` still counts them.
   */
  filteredOut?: number;
  /**
   * For a provider with more than one source: host of the terminology server
   * that answered, or `false` when the concepts were found locally and no
   * server was asked.
   */
  answeredByServer?: string | false;
}

export interface TerminologyCapabilities {
  search: boolean;
  lookup: boolean;
  hierarchy: boolean;
  validate: boolean;
}

export type TerminologyRequestErrorKind =
  | 'network'
  | 'authorization'
  | 'server'
  | 'data'
  | 'redirect'
  | 'timeout'
  | 'aborted';

/** Authentication options supported by FHIR terminology adapters (`Bearer` or `Basic`). */
export interface FhirAuthConfig {
  type: 'Bearer' | 'Basic';
  token?: string;
  credentials?: string;
}

/** Authentication options supported by Snowstorm terminology adapters (`Bearer`, `Basic`, or `ApiKey`). */
export interface SnowstormAuthConfig {
  type: 'Bearer' | 'Basic' | 'ApiKey';
  token?: string;
  credentials?: string;
  apiKey?: string;
  headerName?: string;
}

/** Union of supported authentication configuration shapes. */
export type TerminologyAuth = FhirAuthConfig | SnowstormAuthConfig;

export interface ConnectionConfig {
  baseUrl: string;
  auth?: TerminologyAuth;
  fetchFn?: typeof fetch;
  timeoutMs?: number;
  headers?: Record<string, string>;
}

export type FhirVersionCode = 'R4' | 'R5';

export interface FhirVersionConfig {
  version: FhirVersionCode;
  fhirRelease: string;
  mimeType: string;
  expandOperation: string;
  lookupOperation: string;
}

export interface FhirValueSetExpansionContains {
  system?: string;
  abstract?: boolean;
  inactive?: boolean;
  version?: string;
  code?: string;
  display?: string;
  designation?: Array<{
    language?: string;
    value?: string;
    [key: string]: unknown;
  }>;
  contains?: FhirValueSetExpansionContains[];
  [key: string]: unknown;
}

export interface ModdleElement {
  $type: string;
  $parent?: ModdleElement;
  [key: string]: unknown;
}

export interface Moddle {
  create(type: string, properties?: Record<string, unknown>): ModdleElement;
}

export interface TerminologyCoding {
  system: string;
  code: string;
  display?: string;
  version?: string;
}

export interface ModdleDescriptor {
  name: string;
  uri: string;
  prefix: string;
  version?: string;
  xml?: { tagAlias?: string };
  types: Array<{
    name: string;
    superClass?: string[];
    properties?: Array<{
      name: string;
      type: string;
      isAttr?: boolean;
      isMany?: boolean;
    }>;
  }>;
}

export declare class TerminologyProvider {
  get id(): string;
  get displayName(): string;
  get systemUri(): string;
  get version(): string | undefined;
  get packageKey(): string | undefined;
  get packageName(): string | undefined;
  /** Version of the installed npm terminology package. */
  get packageVersion(): string | undefined;
  get packageMetadata(): PackageMetadata | undefined;
  /**
   * `'api'` for a provider that sends searches to a terminology server; the
   * properties panel throttles its searches (`serverSearchDebounceMs`,
   * `serverSearchMinLength`). `'package'` for bundled package data. A custom
   * provider that queries a server should report `'api'`.
   */
  get sourceType(): 'api' | 'package' | string | undefined;
  /**
   * `true` for a provider whose searches may reach a terminology server
   * although it does not report `sourceType: 'api'`, such as a
   * `FallbackProvider` (offline package with FHIR fallback).
   */
  get remoteSearch(): boolean | undefined;
  /**
   * Package source label, usually `packageName@packageVersion`, or server host.
   * With `sourceType: 'api'` it must be the `host` that the errors of the
   * provider name: a search that works then ends the warning about this server.
   */
  get sourceLabel(): string | undefined;
  /** Dynamic resource or package name; explicit sourceName overrides it. */
  get sourceName(): string | undefined;
  get capabilities(): TerminologyCapabilities;
  search(term: string, options?: SearchOptions): Promise<SearchResult>;
  lookup(code: string): Promise<Concept | null>;
  /**
   * Whether the code exists and is not reported as inactive. A code whose
   * status the source does not report counts as valid; `message` says why a
   * code is not valid.
   */
  validate(code: string): Promise<{ valid: boolean; message?: string }>;
  getHierarchy(code: string): Promise<{ parents: Concept[]; children: Concept[] }>;
  /** Locally known versions for the requested CodeSystem URI, when available. */
  getCodeSystemVersions?(systemUri: string): string[];
}

export interface TerminologyProviderSummary {
  id: string;
  displayName: string;
  systemUri: string;
  version?: string;
  packageKey?: string;
  packageName?: string;
  packageVersion?: string;
  sourceType?: 'api' | 'package' | string;
  sourceLabel?: string;
  sourceName?: string;
  remoteSearch?: boolean;
  capabilities: TerminologyCapabilities;
}

export declare class TerminologyRegistry {
  register(provider: TerminologyProvider): void;
  unregister(providerId: string): void;
  getProvider(providerId: string): TerminologyProvider;
  findProviderBySystem(systemUri: string): TerminologyProvider | null;
  getCodeSystemVersions(systemUri: string): string[];
  listProviders(): TerminologyProviderSummary[];
  search(term: string, providerId: string, options?: SearchOptions): Promise<SearchResult>;
  lookup(code: string, providerId: string): Promise<Concept | null>;
  validate(code: string, providerId: string): Promise<{ valid: boolean; message?: string }>;
  isCodeSystemVersionOutdated(systemUri: string, version: string): boolean;
  on(event: string, listener: (...args: unknown[]) => void): void;
  off(event: string, listener: (...args: unknown[]) => void): void;
}

export interface CodeSystemResource {
  resourceType?: 'CodeSystem';
  id?: string;
  url: string;
  name?: string;
  title?: string;
  version?: string;
  concept?: unknown[];
}

export interface PackageProviderOptions {
  displayName?: string;
  componentLabel?: string;
  sourceName?: string;
  packageKey?: string;
  codeSystems?: CodeSystemResource[];
  /** A single metadata object or the legacy package-name keyed metadata map. */
  packageMetadata?: PackageMetadata | Record<string, PackageMetadata>;
}

export interface FhirProviderConfig {
  id: string;
  displayName: string;
  /** CodeSystem URI of the results for which the server reports no code system. */
  systemUri: string;
  valueSetUri?: string;
  /**
   * FHIR base URL. A relative URL such as `/api/terminology` (or a
   * protocol-relative `//host/fhir`) resolves against the current page, like
   * `fetch`; without a page to resolve it against, every request fails.
   */
  baseUrl?: string;
  /** Optional release label used to compare against stored coding versions. */
  version?: string;
  maxResults?: number;
  auth?: FhirAuthConfig;
  /** Takes precedence over the shared `fetchFn` of `DefaultTerminologyConfig`. */
  fetchFn?: typeof fetch;
  headers?: Record<string, string>;
  requestTimeoutMs?: number;
  /**
   * Extra `$expand` parameters. The default providers pin no release; to pin
   * one, set for example `{ valueSetVersion: '2026' }`. A server that does not
   * hold that release answers HTTP 404.
   */
  expandParameters?: Record<string, string>;
  /** Extra `$lookup` parameters, for example `{ version: '2026' }`. */
  lookupParameters?: Record<string, string>;
  /**
   * Show only search results whose code matches this pattern. The default
   * `loinc` provider sets `'^\\d{1,7}-\\d$'` (LOINC term codes, no Parts,
   * Answers, groups or answer lists). `null` or `''` disables it.
   */
  codePattern?: RegExp | string | null;
}

export interface PackageProviderConfig extends PackageProviderOptions {
  id: string;
  /** Stable registry key, usually `packageName@packageVersion` for parallel versions. */
  packageKey?: string;
  packageName?: string;
  systemUri?: string;
  codeSystem?: CodeSystemResource;
  codeSystems?: CodeSystemResource[];
  fallbackProvider?: TerminologyProvider;
  fallbackFhirConfig?: FhirProviderConfig;
}

export interface PackageDiscoveryConfig {
  /**
   * Request discovery when package data comes from a host or bundler.
   * Supplying `packages`, `packageNames`, or `modules` also requests discovery.
   */
  enabled?: boolean;
  /** Restrict explicitly supplied or discovered packages by package name. */
  include?: string[];
  /** Exclude package names after applying `include`. */
  exclude?: string[];
  mode?: 'auto' | 'whitelist';
  /**
   * Explicit package data, registered independently of `enablePackageDefaults`.
   * Keys may be plain package names or version-qualified `packageName@version`
   * keys when multiple installed versions are supplied.
   */
  packages?: Record<string, CodeSystemResource[]>;
  /** Package names or version-qualified package keys to include. */
  packageNames?: string[];
  modules?: Record<string, CodeSystemResource>;
  /** Metadata uses the same keys as `packages`; plain package-name fallbacks are supported. */
  metadata?: Record<string, PackageMetadata>;
  /** Labels may be keyed by a version-qualified package key or package name. */
  componentLabels?: Record<string, Record<string, string>>;
  /** Omit individual canonical CodeSystem URIs across discovered packages. */
  excludeSystemUris?: readonly string[] | ReadonlySet<string>;
  /** Omit package-scoped CodeSystem URIs already covered by presets. */
  excludePackageCodeSystems?: Array<{
    packageName: string;
    version?: string;
    systemUri: string;
  }>;
}

export interface PackageAutoDiscoveryConfig {
  /**
   * Bundler-exposed default terminology package collections may use
   * version-qualified package keys. Use packageDiscovery for other packages.
   */
  packages?: Record<string, CodeSystemResource[]>;
  metadata?: Record<string, PackageMetadata>;
  globalKey?: string;
  metadataGlobalKey?: string;
  globFn?: (
    pattern: string,
    options: { eager: true; import: 'default' }
  ) => Record<string, CodeSystemResource>;
}

export interface LoaderConfig {
  fhirBaseUrl?: string;
  /** Takes precedence over the shared `fetchFn` of `DefaultTerminologyConfig`. */
  fetchFn?: typeof fetch;
  /**
   * Replaces how the loader creates a provider for a code system. The default
   * of `createDefaultTerminologyConfig` loads the code system from the FHIR
   * server, except SNOMED CT (`http://snomed.info/sct`), which it rejects: a
   * provider loaded that way would name no edition.
   */
  loadProvider?: (
    systemUri: string,
    fhirBaseUrl: string,
    fetchFn?: typeof fetch
  ) => Promise<TerminologyProvider>;
}

export interface ServerConfig {
  fhirBaseUrl?: string;
  snomedBaseUrl?: string;
  snowstormBaseUrl?: string;
}

export interface SnomedProviderConfig {
  transport?: 'fhir' | 'snowstorm';
  baseUrl?: string;
  /**
   * Module id of the SNOMED CT edition covered by your licence, for example
   * `'11000274103'` (German National Edition) or `'900000000000207008'`
   * (International Edition). Always a string: a number loses digits above
   * 2^53 and is rejected. Required for the FHIR transport unless
   * `valueSetUri` is set explicitly; without either, SNOMED CT stays disabled.
   */
  edition?: string;
  /**
   * Release of the edition as `YYYYMMDD`, for example `20260815`; omit to use
   * the server's latest release of it.
   */
  editionVersion?: string;
  /** Explicit ValueSet URI for `$expand`; overrides the one derived from `edition`. */
  valueSetUri?: string;
  /** Extra `$expand` parameters for the FHIR transport, merged over `{ activeOnly: 'true' }`. */
  expandParameters?: Record<string, string>;
  lookupParameters?: Record<string, string>;
  displayName?: string;
  /** Takes precedence over the shared `fetchFn` of `DefaultTerminologyConfig`. */
  fetchFn?: typeof fetch;
  /**
   * Snowstorm edition branch, without the `/concepts` path, for example
   * `MAIN/SNOMEDCT-DE`. Required for the Snowstorm transport.
   */
  branch?: string;
  /** Snowstorm transport only. The FHIR transport uses `displayLanguage=de`. */
  language?: string;
  /** Snowstorm transport only (default `'header'`). */
  languageStrategy?: 'param' | 'header';
  maxResults?: number;
  defaultEcl?: string;
  version?: string;
  auth?: TerminologyAuth;
  headers?: Record<string, string>;
  requestTimeoutMs?: number;
}

export interface TerminologyPropertiesPanelConfig {
  /** Show or hide the terminology annotation entry on matching elements. */
  showAnnotations?: boolean;
  /** Show or hide `MT` badges on annotated shapes, on annotated connections and on generated comment shapes. */
  showBadges?: boolean;
  /** Replace the package's default annotatable types: BPMN types or custom types of the host, as `prefix:Name` (for example `bpmn:Task` or `custom:ClinicalNode`). */
  targetTypes?: string[];
  /** Add BPMN or custom types to the defaults, or to the `targetTypes` override. */
  includeTypes?: string[];
  /** Exclude matching BPMN or custom types; exclusions take precedence over inclusions. */
  excludeTypes?: string[];
  /**
   * Milliseconds a search with a provider that queries a terminology server
   * (`sourceType: 'api'` or `remoteSearch: true`) waits after the last
   * keystroke (default `300`).
   */
  serverSearchDebounceMs?: number;
  /**
   * Minimum number of characters before such a provider is queried (default
   * `3`); shorter terms show a hint. Local providers search from one character.
   */
  serverSearchMinLength?: number;
}

export interface DefaultTerminologyConfig {
  serverConfig?: ServerConfig;
  snomedConfig?: SnomedProviderConfig;
  /**
   * Shared `fetch` wrapper for every request of the providers built from this
   * configuration (SNOMED CT, built-in and additional FHIR providers, FHIR
   * fallbacks of package providers) and of the dynamic loader. A `fetchFn` set
   * on one of them takes precedence; ready-made provider instances are not
   * changed.
   */
  fetchFn?: typeof fetch;
  enableSnomed?: boolean;
  enableFhirDefaults?: boolean;
  /** Enable bundled package providers; explicit package discovery remains available. */
  enablePackageDefaults?: boolean;
  disabledProviderIds?: string[];
  providers?: TerminologyProvider[];
  fhirProviders?: Array<TerminologyProvider | FhirProviderConfig>;
  additionalFhirProviders?: Array<TerminologyProvider | FhirProviderConfig>;
  packageProviders?: Array<TerminologyProvider | PackageProviderConfig>;
  additionalPackageProviders?: Array<TerminologyProvider | PackageProviderConfig>;
  fhirProviderOverrides?: Array<Partial<FhirProviderConfig> & { id: string }>;
  packageProviderOptions?: Record<string, PackageProviderOptions>;
  /** Register explicitly supplied package data and configure package filters. */
  packageDiscovery?: PackageDiscoveryConfig;
  /** Enable or disable host/bundler package auto-discovery only. */
  packageAutoDiscovery?: boolean | PackageAutoDiscoveryConfig;
  packageMetadata?: Record<string, PackageMetadata>;
  hl7CodeSystems?: CodeSystemResource[];
  loaderConfig?: false | LoaderConfig;
}

export interface TerminologyProviderLoader {
  baseUrl: string | undefined;
  ensureProvider(systemUri: string): Promise<TerminologyProvider>;
  preload(
    systemUris: string[],
    options?: { onError?: (systemUri: string, error: unknown) => void }
  ): Promise<PromiseSettledResult<TerminologyProvider>[]>;
}

export interface TerminologyServices {
  terminologyRegistry: TerminologyRegistry;
  terminologyProviderLoader?: TerminologyProviderLoader;
}

export interface TerminologyServicesConfig {
  terminologyRegistry?: TerminologyRegistry;
  staticProviderFactories?: Array<() => TerminologyProvider>;
  providers?: TerminologyProvider[];
  fhirProviders?: Array<TerminologyProvider | FhirProviderConfig>;
  packageProviders?: Array<TerminologyProvider | PackageProviderConfig>;
  loaderConfig?: false | LoaderConfig;
}

/**
 * Global switch for BPMN text annotations generated from terminology data.
 * Get it with `modeler.get('terminologyCommentVisibility')`. The `eventBus`
 * fires `terminology.comments.changed` with `{ visible }` when it changes.
 */
export interface TerminologyCommentVisibility {
  /** Whether the switch is on. It is off until comments are generated or imported. */
  isVisible(): boolean;
  /**
   * Generate the comments, or remove them and give back the space inserted for
   * them. This is one undo step. If it fails, the diagram and the switch stay
   * as they were and the error is thrown.
   */
  setVisible(visible: boolean): void;
}

export interface TerminologyBadgeModuleDefinition {
  __init__: string[];
  terminologyBadgeRenderer: [string, unknown];
  terminologyCommentVisibility: [string, new (...args: any[]) => TerminologyCommentVisibility];
  /** Keeps a diagram storable that binds `mt` to a foreign namespace. */
  terminologyForeignNamespaceGuard: [string, unknown];
  /** Keeps extension data of packages that are not loaded on a type change. */
  terminologyForeignExtensionCopy: [string, unknown];
}

export interface TerminologyModuleDefinition {
  __depends__: [TerminologyBadgeModuleDefinition];
  terminologyRegistry: ['value', TerminologyRegistry];
  terminologyProviderLoader?: ['value', TerminologyProviderLoader];
}

export interface TerminologyPropertiesPanelModuleDefinition {
  /** Panel adapter of `@forschungsgruppe-digital-health/bpm-plus-diagnostics`. */
  __depends__: object[];
  __init__: string[];
  terminologyDiagnostics: [string, unknown];
  terminologyPropertiesProvider: [string, unknown];
  terminologyPropertiesConfig: ['value', Required<TerminologyPropertiesPanelConfig>];
}

export declare const ACTIVE_FHIR_VERSION: FhirVersionConfig;
export declare const FHIR_R4: FhirVersionConfig;
export declare const FHIR_R5: FhirVersionConfig;
export declare const FHIR_MIME_TYPE: string;

export declare class FhirTerminologyAdapter {
  constructor(config: {
    baseUrl: string;
    systemUri: string;
    valueSetUri?: string;
    auth?: FhirAuthConfig;
    fetchFn?: typeof fetch;
    headers?: Record<string, string>;
    expandParameters?: Record<string, string>;
    lookupParameters?: Record<string, string>;
    requestTimeoutMs?: number;
    language?: string;
    languageStrategy?: 'param' | 'header';
  });
  search(params: {
    term: string;
    limit: number;
    offset: number;
    language?: string;
    signal?: AbortSignal;
  }): Promise<{ items: Concept[]; total?: number }>;
  lookup(code: string): Promise<Concept | null>;
}

export declare class SnowstormAdapter {
  constructor(config: {
    baseUrl: string;
    branch?: string;
    language?: string;
    languageStrategy?: 'param' | 'header';
    auth?: SnowstormAuthConfig;
    fetchFn?: typeof fetch;
    headers?: Record<string, string>;
    requestTimeoutMs?: number;
  });
  search(params: {
    term: string;
    limit: number;
    offset: number;
    language?: string;
    additionalParams?: Record<string, string>;
    signal?: AbortSignal;
  }): Promise<{ items: Concept[]; total?: number }>;
  lookup(code: string): Promise<Concept | null>;
  getParents(code: string): Promise<Concept[]>;
  getChildren(code: string): Promise<Concept[]>;
}

export declare class SnomedCtProvider extends TerminologyProvider {
  constructor(config: SnomedProviderConfig & { baseUrl: string; auth?: SnowstormAuthConfig });
  eclQuery(ecl: string, term?: string): Promise<SearchResult>;
}

export declare class FhirProvider extends TerminologyProvider {
  constructor(config: FhirProviderConfig & { baseUrl: string });
}

export declare class StaticProvider extends TerminologyProvider {
  constructor(
    id: string,
    displayName: string,
    systemUri: string,
    concepts: StaticConceptInput[],
    version?: string
  );
  getAll(): Concept[];
  getCodeSystemVersions(systemUri: string): string[];
}

export declare class FallbackProvider extends TerminologyProvider {
  constructor(config: {
    id: string;
    displayName?: string;
    systemUri?: string;
    primaryProvider: TerminologyProvider;
    fallbackProvider: TerminologyProvider;
  });
  get remoteSearch(): boolean;
}

export declare const TerminologyModdleDescriptor: ModdleDescriptor;
export declare const TerminologyPropertiesPanelModule: TerminologyPropertiesPanelModuleDefinition;
export declare const DEFAULT_TERMINOLOGY_PROPERTIES_CONFIG: Readonly<Required<TerminologyPropertiesPanelConfig>>;
export declare const TERMINOLOGY_ERROR_EVENT: 'medicalTerminology.error';
export declare const TerminologyBadgeModule: TerminologyBadgeModuleDefinition;

export declare function createTerminologyPropertiesPanelModule(
  config?: TerminologyPropertiesPanelConfig
): TerminologyPropertiesPanelModuleDefinition;

export declare function getAnnotations(bo: ModdleElement): ModdleElement[];
export declare function getAnnotationsContainer(bo: ModdleElement): ModdleElement | undefined;
export declare function ensureAnnotationsContainer(bo: ModdleElement, moddle: Moddle): ModdleElement;
export declare function getUsedIds(bo: ModdleElement): string[];
export declare function getUsedCodingKeys(bo: ModdleElement): string[];
export declare function addAnnotation(
  bo: ModdleElement,
  moddle: Moddle,
  options: {
    id?: string;
    text?: string;
    codings?: TerminologyCoding[];
    existingIds?: string[];
  }
): ModdleElement;
export declare function removeAnnotation(bo: ModdleElement, index: number): void;

/** @internal */
export declare function createId(existingIds?: string[]): string;
/** @internal */
export declare function getCodingKey(coding: TerminologyCoding | undefined): string;
/** @internal */
export declare function isValidId(id: string | undefined): boolean;
/** @internal */
export declare function ensureExtensionElements(bo: ModdleElement, moddle: Moddle): ModdleElement;

export declare function createStaticProviderFromCodeSystem(
  codeSystem: CodeSystemResource,
  options?: {
    id?: string;
    displayName?: string;
    systemUri?: string;
    packageName?: string;
    packageMetadata?: PackageMetadata;
    componentLabel?: string;
  }
): StaticProvider;
export declare function loadCodeSystemFromFhir(
  systemUri: string,
  fhirBaseUrl: string,
  fetchFn?: typeof fetch
): Promise<FhirProvider>;
export declare function createFhirTerminologyProviderLoader(config: {
  terminologyRegistry: TerminologyRegistry;
  fhirBaseUrl: string;
  fetchFn?: typeof fetch;
  loadProvider?: (
    systemUri: string,
    fhirBaseUrl: string,
    fetchFn?: typeof fetch
  ) => Promise<TerminologyProvider>;
}): TerminologyProviderLoader;

export declare const DEFAULT_DISCOVERY_INCLUDE: readonly string[];
export declare const DEFAULT_DISCOVERY_EXCLUDE: readonly string[];
export declare function collectPackageCodeSystemsFromGlob(
  globFn: (pattern: string, options: { eager: true; import: 'default' }) => Record<string, CodeSystemResource>,
  config?: { patterns?: string[]; metadata?: Record<string, PackageMetadata> }
): Record<string, CodeSystemResource[]>;
export declare function collectPackageCodeSystemsFromModules(
  modules?: Record<string, CodeSystemResource>,
  packageNames?: string[],
  metadata?: Record<string, PackageMetadata>
): Record<string, CodeSystemResource[]>;
export declare function discoverPackageProviders(
  packages?: Record<string, CodeSystemResource[]>,
  config?: PackageDiscoveryConfig
): TerminologyProvider[];
export declare function formatPackageDisplayName(
  packageName: string,
  metadata?: PackageMetadata,
  fallbackName?: string
): string;
export declare function formatPackageProviderDisplayName(options: {
  packageName?: string;
  packageMetadata?: PackageMetadata;
  componentLabel?: string;
  codeSystems?: CodeSystemResource[];
  includeCodeSystemName?: boolean;
}): string | null;

export declare function createPackageTerminologyProvider(config: {
  id: string;
  displayName?: string;
  systemUri?: string;
  packageName?: string;
  packageMetadata?: PackageMetadata;
  componentLabel?: string;
  codeSystem: CodeSystemResource;
}): StaticProvider;
export declare function createPackageCollectionProvider(config: {
  id: string;
  displayName?: string;
  packageKey?: string;
  packageName?: string;
  packageMetadata?: PackageMetadata;
  componentLabel?: string;
  sourceName?: string;
  includeCodeSystemName?: boolean;
  codeSystems: CodeSystemResource[];
  systemUri?: string;
}): StaticProvider;
export declare function createPackageFallbackProvider(config: {
  id: string;
  displayName: string;
  systemUri: string;
  codeSystem: CodeSystemResource;
  fallbackProvider?: TerminologyProvider;
  fallbackFhirConfig?: FhirProviderConfig & { baseUrl: string };
}): FallbackProvider;

export declare function createTerminologyServices(
  config?: TerminologyServicesConfig
): TerminologyServices;
export declare function createTerminologyModule(
  services: TerminologyServices
): TerminologyModuleDefinition;

export declare const DEFAULT_PACKAGE_PROVIDER_IDS: readonly string[];
export declare function createPackagePresetProvider(
  presetId: string,
  config?: PackageProviderOptions
): StaticProvider | null;
export declare function createHl7TerminologyR4PackageProvider(
  config?: PackageProviderOptions
): StaticProvider | null;
export declare function createIheXdsClassCodeProvider(
  config?: PackageProviderOptions
): StaticProvider | null;
export declare function createIheXdsTypeCodeProvider(
  config?: PackageProviderOptions
): StaticProvider | null;
export declare function createKdlProvider(
  config?: PackageProviderOptions
): StaticProvider | null;

export declare function createSnomedEditionUri(
  edition: string,
  editionVersion?: string
): string;
export declare function createDefaultServerConfig(
  serverConfig?: ServerConfig
): ServerConfig;
export declare function createDefaultFhirProviderConfigs(config?: {
  fhirBaseUrl?: string;
  /** Applied to every configuration without its own `fetchFn`; instances are not changed. */
  fetchFn?: typeof fetch;
  fhirProviderOverrides?: Array<Partial<FhirProviderConfig> & { id: string }>;
  additionalFhirProviders?: Array<TerminologyProvider | FhirProviderConfig>;
  disabledProviderIds?: string[];
}): Array<TerminologyProvider | FhirProviderConfig>;
export declare function createDefaultPackageProviders(
  config?: DefaultTerminologyConfig
): Array<TerminologyProvider | PackageProviderConfig>;
export declare function createDefaultTerminologyConfig(
  config?: DefaultTerminologyConfig
): {
  providers: TerminologyProvider[];
  packageProviders: Array<TerminologyProvider | PackageProviderConfig>;
  fhirProviders: Array<TerminologyProvider | FhirProviderConfig>;
  loaderConfig: false | Required<Pick<LoaderConfig, 'loadProvider'>> & LoaderConfig;
};
export declare function createDefaultTerminologyServices(
  config?: DefaultTerminologyConfig
): TerminologyServices;
export declare function createDefaultTerminologyModule(
  config?: DefaultTerminologyConfig
): TerminologyModuleDefinition;
