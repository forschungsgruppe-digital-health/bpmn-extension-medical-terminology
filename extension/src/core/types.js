/**
 * Core type definitions for the terminology package.
 *
 * FHIR R4 types from @types/fhir are used for JSDoc annotations.
 * When migrating to R5, update the fhir4.* references to fhir5.*.
 *
 * @module types
 */

// ─── JSDoc Type Aliases (from @types/fhir) ──────────────────
//
// These typedefs make fhir4 types available for JSDoc throughout
// the package. When switching to R5, change 'fhir4' to 'fhir5'.

/**
 * A FHIR R4 ValueSet — used by ValueSet/$expand responses.
 * @typedef {fhir4.ValueSet} FhirValueSet
 */

/**
 * A FHIR R4 ValueSet expansion contains entry.
 * @typedef {fhir4.ValueSetExpansionContains} FhirValueSetExpansionContains - One concept in a FHIR ValueSet expansion response.
 * @category Core types
 */

/**
 * A FHIR R4 Parameters resource — used for $lookup responses.
 * @typedef {fhir4.Parameters} FhirParameters
 */

// ─── Internal Types ─────────────────────────────────────────

/**
 * @typedef {Object} Concept - A terminology concept returned by a provider.
 * @property {string} code - Code value (maps to fhir4.Coding.code)
 * @property {string} [display] - Display text (maps to fhir4.Coding.display)
 * @property {string} system - CodeSystem URI (maps to fhir4.Coding.system)
 * @property {string} [version] - Code system version (maps to fhir4.Coding.version)
 * @property {boolean} [active] - Whether the concept is active; `undefined`
 *   when the source does not report it. A FHIR search result without an
 *   `inactive` flag counts as active
 * @property {Record<string, unknown>} [properties] - Provider-specific extras
 * @category Core types
 */

/**
 * @typedef {Object} SearchResult - One page of terminology search results.
 * @property {Concept[]} concepts - Matching concepts in provider order.
 * @property {number} [total] - Total matches when the provider can supply it
 * @property {number} [filteredOut] - Items of this page that the provider
 *   received but hid, for example through a FHIR provider's `codePattern`.
 *   `total` still counts them.
 * @property {string | false} [answeredByServer] - For a provider with more than
 *   one source: host of the terminology server that answered, or `false` when the
 *   concepts were found locally and no server was asked.
 * @category Core types
 */

/**
 * @typedef {Object} SearchOptions - Options shared by terminology provider searches.
 * @property {number} [limit] - Maximum number of concepts to return.
 * @property {number} [offset] - Zero-based result offset for pagination.
 * @property {string} [language] - Display language of this search, for example `'en'`. Providers that
 *   query a terminology server request it instead of their configured language; packaged terminologies
 *   have the language of the package.
 * @property {boolean} [activeOnly] - Restrict results to active concepts when supported.
 * @property {Record<string, string>} [filter] - Provider-specific filters.
 * @property {AbortSignal} [signal] - Cancels an in-flight search request when aborted.
 * @property {string} [ecl] - Optional SNOMED CT Expression Constraint Language filter.
 * @property {string} [semanticTag] - Optional SNOMED CT semantic tag filter.
 * @category Core types
 */

/**
 * @typedef {Object} TerminologyCapabilities - Operations implemented by a terminology provider.
 * @property {boolean} search - Whether free-text search is supported.
 * @property {boolean} lookup - Whether lookup by code is supported.
 * @property {boolean} hierarchy - Whether parent and child navigation is supported.
 * @property {boolean} validate - Whether code validation is supported.
 * @category Core types
 */

/**
 * @typedef {Object} FhirAuthConfig - Authentication credentials supported by FHIR terminology adapters (`Bearer` or `Basic`).
 * @property {'Bearer'|'Basic'} type - Authentication scheme sent in the `Authorization` header.
 * @property {string} [token] - Bearer access token when `type` is `'Bearer'`.
 * @property {string} [credentials] - Base64-encoded `username:password` credentials when `type` is `'Basic'`.
 * @category Core types
 */

/**
 * @typedef {Object} SnowstormAuthConfig - Authentication credentials supported by Snowstorm adapters (`Bearer`, `Basic`, or `ApiKey`).
 * @property {'Bearer'|'Basic'|'ApiKey'} type - Authentication scheme applied to requests.
 * @property {string} [token] - Bearer access token when `type` is `'Bearer'`.
 * @property {string} [credentials] - Base64-encoded `username:password` credentials when `type` is `'Basic'`.
 * @property {string} [apiKey] - API key value when `type` is `'ApiKey'`.
 * @property {string} [headerName] - Header carrying `apiKey` (defaults to `'X-Api-Key'`).
 * @category Core types
 */

/**
 * @typedef {FhirAuthConfig | SnowstormAuthConfig} TerminologyAuth - Union of supported authentication configurations.
 * @category Core types
 */

/**
 * @typedef {Object} ConnectionConfig - Connection settings shared by HTTP terminology adapters.
 * @property {string} baseUrl - Base URL of the terminology server.
 * @property {TerminologyAuth} [auth] - Authentication applied to requests.
 * @property {typeof fetch} [fetchFn] - Fetch implementation used for requests, for example a host-owned proxy wrapper.
 * @property {number} [timeoutMs] - Request timeout in milliseconds.
 * @property {Record<string, string>} [headers] - Additional HTTP headers.
 * @category Core types
 */

/**
 * @typedef {Object} ModdleDescriptor - bpmn-moddle extension descriptor defining an XML namespace and element types.
 * @property {string} name - Moddle package name, for example `'MedicalTerminology'`.
 * @property {string} uri - Versioned XML namespace URI.
 * @property {string} prefix - Conventional XML namespace prefix, for example `'mt'`.
 * @property {string} [version] - Extension package version recorded in the descriptor.
 * @property {{ tagAlias?: string }} [xml] - XML serialization settings.
 * @property {Array<{ name: string, superClass?: string[], properties?: Array<{ name: string, type: string, isAttr?: boolean, isMany?: boolean }> }>} types - Element type definitions.
 * @category Core types
 */

/**
 * @typedef {Object} PackageMetadata - Metadata resolved for an installed FHIR terminology npm package.
 * @property {string} [packageName] - Canonical npm package name.
 * @property {string} [title] - Human-readable package title from `package.json`.
 * @property {string} [version] - Installed npm package version.
 * @property {boolean} [directDependency] - Set when discovery saw the package as a direct dependency.
 * @property {boolean} [transitiveDependency] - Set when discovery saw the package as a transitive dependency.
 * @property {boolean} [deduplicated] - Set when direct and transitive requirements resolved to one installation.
 * @category Core types
 */

/**
 * @typedef {Object} CodeSystemResource - Minimal FHIR R4 `CodeSystem` resource shape accepted by package-backed providers.
 * @property {'CodeSystem'} [resourceType] - FHIR resource type discriminator.
 * @property {string} [id] - Logical resource identifier.
 * @property {string} url - Canonical CodeSystem URI.
 * @property {string} [name] - Computer-friendly CodeSystem name.
 * @property {string} [title] - Human-readable CodeSystem title.
 * @property {string} [version] - Business version of the CodeSystem content.
 * @property {unknown[]} [concept] - Embedded concept definitions.
 * @category Core types
 */

/**
 * @typedef {Object} PackageProviderOptions - Label and CodeSystem override options for a bundled offline package preset.
 * @property {string} [displayName] - Complete replacement label for the provider.
 * @property {string} [componentLabel] - Component suffix label overriding the single-CodeSystem title.
 * @property {string} [sourceName] - Explicit source name shown in dropdown options.
 * @property {string} [packageKey] - Explicit registry key, usually `packageName@version`.
 * @property {CodeSystemResource[]} [codeSystems] - Replacement CodeSystem resources for the preset.
 * @property {PackageMetadata | Record<string, PackageMetadata>} [packageMetadata] - Metadata object or package-keyed metadata map.
 * @category Core types
 */

/**
 * @typedef {Object} FhirProviderConfig - Configuration options for a FHIR-backed terminology provider (`FhirProvider`).
 * @property {string} id - Unique provider identifier, for example `'loinc'` or `'icd-10-gm'`.
 * @property {string} displayName - Human-readable provider label.
 * @property {string} systemUri - CodeSystem URI of the results for which the server reports no code system, and the system `lookup` queries.
 * @property {string} [valueSetUri] - Explicit ValueSet URI used for `$expand`.
 * @property {string} [baseUrl] - FHIR server base URL; relative paths resolve against the current page.
 * @property {string} [version] - Release label compared against stored coding versions.
 * @property {number} [maxResults] - Maximum number of concepts requested per search (default `15`).
 * @property {FhirAuthConfig} [auth] - Bearer or Basic authentication credentials.
 * @property {typeof fetch} [fetchFn] - Custom `fetch` wrapper, for example a host-owned proxy route; takes precedence over the shared `fetchFn` of `DefaultTerminologyConfig`.
 * @property {Record<string, string>} [headers] - Additional HTTP headers sent with requests.
 * @property {number} [requestTimeoutMs] - Per-request timeout in milliseconds (default `15000`).
 * @property {Record<string, string>} [expandParameters] - Extra query parameters passed to `ValueSet/$expand`.
 * @property {Record<string, string>} [lookupParameters] - Extra query parameters passed to `CodeSystem/$lookup`.
 * @property {RegExp | string | null} [codePattern] - Filter keeping only codes matching this regular expression; `null` or `''` disables filtering.
 * @category Core types
 */

/**
 * @typedef {Object} PackageProviderConfig - Configuration object for a package-backed or hybrid fallback terminology provider.
 * @property {string} id - Unique provider identifier.
 * @property {string} [displayName] - Human-readable provider label.
 * @property {string} [componentLabel] - Component suffix label when wrapping one CodeSystem.
 * @property {string} [sourceName] - Explicit source name shown in dropdown options.
 * @property {string} [packageKey] - Version-qualified package key (`packageName@version`).
 * @property {string} [packageName] - Canonical npm package name.
 * @property {string} [systemUri] - Canonical CodeSystem URI.
 * @property {CodeSystemResource} [codeSystem] - Single FHIR CodeSystem JSON resource.
 * @property {CodeSystemResource[]} [codeSystems] - Collection of FHIR CodeSystem JSON resources.
 * @property {PackageMetadata | Record<string, PackageMetadata>} [packageMetadata] - Package metadata overrides.
 * @property {import('./TerminologyProvider.js').TerminologyProvider} [fallbackProvider] - Secondary provider queried when the local snapshot misses.
 * @property {FhirProviderConfig} [fallbackFhirConfig] - FHIR provider settings used to build a secondary fallback provider.
 * @category Core types
 */

/**
 * @typedef {Object} PackageDiscoveryConfig - Explicit FHIR terminology package registration and filtering options (`packageDiscovery`).
 * @property {boolean} [enabled] - Request package discovery when package data is supplied.
 * @property {string[]} [include] - Package name or glob patterns to include.
 * @property {string[]} [exclude] - Package name or glob patterns to exclude after `include`.
 * @property {'auto'|'whitelist'} [mode] - Filtering mode (`'auto'` or `'whitelist'`).
 * @property {Record<string, CodeSystemResource[]>} [packages] - Explicit package-to-CodeSystem arrays, keyed by package name or `packageName@version`.
 * @property {string[]} [packageNames] - Package names to extract from `modules`.
 * @property {Record<string, CodeSystemResource>} [modules] - Eagerly imported CodeSystem JSON modules keyed by path.
 * @property {Record<string, PackageMetadata>} [metadata] - Metadata map keyed by `packageName@version` or `packageName`.
 * @property {Record<string, Record<string, string>>} [componentLabels] - Per-package map overriding single-CodeSystem labels by canonical URL.
 * @property {readonly string[] | ReadonlySet<string>} [excludeSystemUris] - Canonical CodeSystem URIs omitted across discovered packages.
 * @property {Array<{ packageName: string, version?: string, systemUri: string }>} [excludePackageCodeSystems] - Package-scoped CodeSystem URIs omitted because presets already cover them.
 * @category Core types
 */

/**
 * @typedef {Object} PackageAutoDiscoveryConfig - Host or bundler automatic package-discovery options (`packageAutoDiscovery`).
 * @property {Record<string, CodeSystemResource[]>} [packages] - Bundler-exposed default terminology package collections.
 * @property {Record<string, PackageMetadata>} [metadata] - Bundler-exposed package metadata map.
 * @property {string} [globalKey] - Global property holding discovered packages (default `'__FDH_TERMINOLOGY_PACKAGES__'`).
 * @property {string} [metadataGlobalKey] - Global property holding package metadata (default `'__FDH_TERMINOLOGY_PACKAGE_METADATA__'`).
 * @property {(pattern: string, options: { eager: true, import: 'default' }) => Record<string, CodeSystemResource>} [globFn] - Bundler glob import callback used when globals are absent.
 * @category Core types
 */

/**
 * @typedef {Object} LoaderConfig - Options for the on-demand FHIR CodeSystem provider loader (`loaderConfig`).
 * @property {string} [fhirBaseUrl] - FHIR server base URL queried when loading unknown CodeSystems.
 * @property {typeof fetch} [fetchFn] - Custom `fetch` implementation used by the loader; takes precedence over the shared `fetchFn` of `DefaultTerminologyConfig`.
 * @property {(systemUri: string, fhirBaseUrl: string, fetchFn?: typeof fetch) => Promise<import('./TerminologyProvider.js').TerminologyProvider>} [loadProvider] - Custom factory replacing the default FHIR CodeSystem loader.
 * @category Core types
 */

/**
 * @typedef {Object} ServerConfig - Base URLs for terminology server endpoints (`serverConfig`).
 * @property {string} [fhirBaseUrl] - Default FHIR R4 terminology server base URL.
 * @property {string} [snomedBaseUrl] - Dedicated FHIR or Snowstorm base URL for SNOMED CT.
 * @property {string} [snowstormBaseUrl] - Dedicated Snowstorm REST base URL when `snomedConfig.transport` is `'snowstorm'`.
 * @category Core types
 */

/**
 * @typedef {Object} SnomedProviderConfig - Configuration options for the default SNOMED CT provider (`snomedConfig`).
 * @property {'fhir'|'snowstorm'} [transport] - Transport protocol (`'fhir'` by default, or `'snowstorm'`).
 * @property {string} [baseUrl] - Explicit server base URL overriding `serverConfig`.
 * @property {string} [edition] - Module ID string of the licensed SNOMED CT edition (for example `'11000274103'` for the German National Edition).
 * @property {string} [editionVersion] - Pinned edition release date in `YYYYMMDD` form.
 * @property {string} [valueSetUri] - Explicit ValueSet URI overriding the implicit edition ValueSet.
 * @property {Record<string, string>} [expandParameters] - Extra `$expand` parameters merged over `{ activeOnly: 'true' }`.
 * @property {Record<string, string>} [lookupParameters] - Extra `$lookup` parameters.
 * @property {string} [displayName] - Human-readable provider label (default `'SNOMED CT'`).
 * @property {typeof fetch} [fetchFn] - Custom `fetch` wrapper for SNOMED CT requests; takes precedence over the shared `fetchFn` of `DefaultTerminologyConfig`.
 * @property {string} [branch] - Required Snowstorm edition branch (for example `'MAIN/SNOMEDCT-DE'`) when `transport` is `'snowstorm'`.
 * @property {string} [language] - Preferred language for Snowstorm requests.
 * @property {'param'|'header'} [languageStrategy] - How Snowstorm receives the language setting (default `'header'`).
 * @property {number} [maxResults] - Maximum search results requested per query (default `15`).
 * @property {string} [defaultEcl] - Default SNOMED CT ECL constraint applied to Snowstorm searches.
 * @property {string} [version] - Explicit edition/release version label.
 * @property {TerminologyAuth} [auth] - Authentication credentials (`Bearer`, `Basic`, or Snowstorm `ApiKey`).
 * @property {Record<string, string>} [headers] - Additional HTTP headers sent with requests.
 * @property {number} [requestTimeoutMs] - Per-request timeout in milliseconds (default `15000`).
 * @category Core types
 */

/**
 * @typedef {Object} TerminologyPropertiesPanelConfig - Options accepted by `createTerminologyPropertiesPanelModule`.
 * @property {boolean} [showAnnotations] - Show or hide the terminology annotation editor entry on matching elements (default `true`).
 * @property {boolean} [showBadges] - Initial visibility of round `MT` badges on annotated shapes, annotated connections and generated comment shapes (default `true`).
 * @property {string[]} [targetTypes] - Replace the built-in list of annotatable element types: BPMN types or custom types of the host, as `prefix:Name` (for example `bpmn:Task` or `custom:ClinicalNode`).
 * @property {string[]} [includeTypes] - Additional BPMN or custom element types appended to `targetTypes`.
 * @property {string[]} [excludeTypes] - BPMN or custom element types excluded after applying `targetTypes` and `includeTypes`.
 * @property {number} [serverSearchDebounceMs] - Delay in milliseconds after the last keystroke before querying server-backed providers (default `300`).
 * @property {number} [serverSearchMinLength] - Minimum query length before querying server-backed providers (default `3`).
 * @category Core types
 */

/**
 * @typedef {Object} TerminologyServicesConfig - Low-level service container configuration accepted by `createTerminologyServices`.
 * @property {import('./TerminologyRegistry.js').TerminologyRegistry} [terminologyRegistry] - Existing registry instance to populate instead of creating a new one.
 * @property {Array<() => import('./TerminologyProvider.js').TerminologyProvider>} [staticProviderFactories] - Factory callbacks invoked to instantiate static providers.
 * @property {import('./TerminologyProvider.js').TerminologyProvider[]} [providers] - Pre-constructed provider instances to register.
 * @property {Array<import('./TerminologyProvider.js').TerminologyProvider | FhirProviderConfig>} [fhirProviders] - FHIR provider instances or configurations to register.
 * @property {Array<import('./TerminologyProvider.js').TerminologyProvider | PackageProviderConfig>} [packageProviders] - Package-backed provider instances or configurations to register.
 * @property {false | LoaderConfig} [loaderConfig] - Dynamic FHIR CodeSystem loader options, or `false` to disable dynamic loading.
 * @category Core types
 */

/**
 * @typedef {Object} DefaultTerminologyConfig - High-level configuration accepted by `createDefaultTerminologyModule`, `createDefaultTerminologyServices`, and `createDefaultTerminologyConfig`.
 * @property {ServerConfig} [serverConfig] - FHIR and Snowstorm server base URLs.
 * @property {SnomedProviderConfig} [snomedConfig] - SNOMED CT edition, transport, branch, and authentication settings.
 * @property {typeof fetch} [fetchFn] - Shared `fetch` wrapper for every request of the providers built from this configuration (SNOMED CT, built-in and additional FHIR providers, FHIR fallbacks of package providers) and of the dynamic loader. A `fetchFn` set on one of them takes precedence; ready-made provider instances are not changed.
 * @property {boolean} [enableSnomed] - Enable or disable the default SNOMED CT provider (default `true`).
 * @property {boolean} [enableFhirDefaults] - Enable or disable the built-in LOINC, ICD-10-GM, OPS, and ATC providers (default `true`).
 * @property {boolean} [enablePackageDefaults] - Enable or disable the bundled HL7, IHE XDS, and KDL offline providers (default `true`).
 * @property {string[]} [disabledProviderIds] - Provider IDs to omit from registration.
 * @property {import('./TerminologyProvider.js').TerminologyProvider[]} [providers] - Extra custom provider instances to register alongside defaults.
 * @property {Array<import('./TerminologyProvider.js').TerminologyProvider | FhirProviderConfig>} [fhirProviders] - Extra FHIR providers registered when `enableFhirDefaults` is `false` or `true`.
 * @property {Array<import('./TerminologyProvider.js').TerminologyProvider | FhirProviderConfig>} [additionalFhirProviders] - Additional FHIR CodeSystem providers appended to the built-in FHIR defaults.
 * @property {Array<import('./TerminologyProvider.js').TerminologyProvider | PackageProviderConfig>} [packageProviders] - Extra package-backed providers registered alongside defaults.
 * @property {Array<import('./TerminologyProvider.js').TerminologyProvider | PackageProviderConfig>} [additionalPackageProviders] - Additional package or fallback providers appended to the bundled presets.
 * @property {Array<Partial<FhirProviderConfig> & { id: string }>} [fhirProviderOverrides] - Per-ID overrides merged into the built-in FHIR provider configurations.
 * @property {Record<string, PackageProviderOptions>} [packageProviderOptions] - Label or metadata overrides keyed by bundled preset ID.
 * @property {PackageDiscoveryConfig} [packageDiscovery] - Explicit FHIR package data and runtime package filters.
 * @property {boolean | PackageAutoDiscoveryConfig} [packageAutoDiscovery] - Enable, disable, or customize bundler automatic package discovery.
 * @property {Record<string, PackageMetadata>} [packageMetadata] - Fallback package metadata keyed by package name or `packageName@version`.
 * @property {CodeSystemResource[]} [hl7CodeSystems] - Explicit replacement CodeSystems for the bundled HL7 preset.
 * @property {false | LoaderConfig} [loaderConfig] - Dynamic FHIR CodeSystem loader settings, or `false` to disable dynamic loading.
 * @category Core types
 */
