/**
 * Medical terminology for BPMN process models.
 *
 * This package is a bpmn.io extension. It adds a `mt:` namespace to the BPMN
 * model so that coded concepts from clinical code systems can be bound to BPMN
 * elements, and it ships a properties-panel group for doing so interactively.
 *
 * The public surface has four layers:
 *
 * 1. **Composition roots** such as {@link createDefaultTerminologyModule} wire
 *    everything together with one call and are where most integrations start.
 * 2. **Providers** such as {@link SnomedCtProvider} answer terminology queries
 *    for one code system each.
 * 3. **Extension points** such as {@link TerminologyProvider} and
 *    {@link FhirTerminologyAdapter} are what you build on to support a code
 *    system or a server this package does not ship.
 * 4. **Model access** such as {@link getAnnotations} and {@link addAnnotation}
 *    reads and writes the annotations themselves.
 *
 * Package subpath entry points:
 *
 * - `@forschungsgruppe-digital-health/bpmn-extension-medical-terminology` — main runtime barrel (this page)
 * - `@forschungsgruppe-digital-health/bpmn-extension-medical-terminology/vite` — `terminologyVitePlugin(options)` for build-time FHIR package discovery in Vite (see {@link TerminologyVitePluginOptions})
 * - `@forschungsgruppe-digital-health/bpmn-extension-medical-terminology/moddle` — raw JSON moddle descriptor ({@link TerminologyModdleDescriptor})
 * - `@forschungsgruppe-digital-health/bpmn-extension-medical-terminology/properties-panel` — properties-panel module only
 * - `@forschungsgruppe-digital-health/bpmn-extension-medical-terminology/diagram` — diagram badge & comment module only
 * - `@forschungsgruppe-digital-health/bpmn-extension-medical-terminology/properties-panel.css` — structural stylesheet for the properties panel
 * - `@forschungsgruppe-digital-health/bpmn-extension-medical-terminology/types` — standalone TypeScript declarations
 * - `@forschungsgruppe-digital-health/bpmn-extension-medical-terminology/vite/types` — TypeScript declarations for the Vite plugin
 *
 * The main barrel is consumed through a bundler. A plain Node `import` of this
 * entry point fails because two upstream bpmn.io packages are not resolvable
 * outside a bundler.
 *
 * @packageDocumentation
 *
 * @categoryDescription Getting started
 * One-call wiring for a bpmn-js modeler, and the service container behind it.
 *
 * @categoryDescription Configuration
 * Building and adjusting the terminology configuration, including the shipped
 * defaults and the FHIR version constants.
 *
 * @categoryDescription Providers
 * The terminology providers that ship with the package, and the factories that
 * build providers from FHIR CodeSystem resources or npm packages.
 *
 * @categoryDescription Extensibility
 * The seams you implement or reuse to support a code system or a terminology
 * server that is not shipped: the provider base class, the transport adapters
 * and the lazy provider loader.
 *
 * @categoryDescription Annotations
 * Reading and writing `mt:Annotations` on a BPMN business object.
 *
 * @categoryDescription XML schema
 * The bpmn-moddle extension descriptor defining the `mt:` namespace.
 *
 * @categoryDescription Properties panel
 * The bpmn-js properties-panel integration and its configuration.
 *
 * @categoryDescription Diagram
 * The bpmn-js module that draws `MT` badges and generated BPMN comments.
 *
 * @categoryDescription Core types
 * Shared data shapes, configuration contracts, and module definitions.
 *
 * @categoryDescription Discovery
 * Finding terminology packages at build time, and labelling what was found.
 */

import terminologyModdleDescriptorJson from './moddle/medical-terminology.json' with { type: 'json' };

/**
 * A single concept returned by a provider.
 *
 * @typedef {import('./core/types.js').Concept} Concept
 */

/**
 * One page of provider search results.
 *
 * @typedef {import('./core/types.js').SearchResult} SearchResult
 */

/**
 * Options accepted by {@link TerminologyProvider.search}.
 *
 * @typedef {import('./core/types.js').SearchOptions} SearchOptions
 */

/**
 * What a provider is able to do, as advertised to the properties panel.
 *
 * @typedef {import('./core/types.js').TerminologyCapabilities} TerminologyCapabilities
 */

/**
 * Authentication credentials supported by FHIR terminology adapters (`Bearer` or `Basic`).
 *
 * @typedef {import('./core/types.js').FhirAuthConfig} FhirAuthConfig
 */

/**
 * Authentication credentials supported by Snowstorm terminology adapters (`Bearer`, `Basic`, or `ApiKey`).
 *
 * @typedef {import('./core/types.js').SnowstormAuthConfig} SnowstormAuthConfig
 */

/**
 * Union of supported terminology server authentication options.
 *
 * @typedef {import('./core/types.js').TerminologyAuth} TerminologyAuth
 */

/**
 * Connection details for a terminology server.
 *
 * @typedef {import('./core/types.js').ConnectionConfig} ConnectionConfig
 */

/**
 * A FHIR R4 ValueSet expansion entry, as returned by `$expand`.
 *
 * @typedef {import('./core/types.js').FhirValueSetExpansionContains} FhirValueSetExpansionContains
 */

/**
 * Version-specific FHIR operation names and media type.
 *
 * @typedef {import('./core/fhir-version.js').FhirVersionConfig} FhirVersionConfig
 */

/**
 * Supported FHIR release family identifier.
 *
 * @typedef {import('./core/fhir-version.js').FhirVersionCode} FhirVersionCode
 */

/**
 * Minimal shape shared by BPMN and terminology moddle elements.
 *
 * @typedef {import('./services/AnnotationHelper.js').ModdleElement} ModdleElement
 */

/**
 * Factory used to create BPMN and terminology moddle elements.
 *
 * @typedef {import('./services/AnnotationHelper.js').Moddle} Moddle
 */

/**
 * Coded concept persisted inside a terminology annotation.
 *
 * @typedef {import('./services/AnnotationHelper.js').TerminologyCoding} TerminologyCoding
 */

/**
 * Shape of a bpmn-moddle extension descriptor such as {@link TerminologyModdleDescriptor}.
 *
 * @typedef {import('./core/types.js').ModdleDescriptor} ModdleDescriptor
 */

/**
 * Loader that registers FHIR-backed providers on demand.
 *
 * @typedef {import('./services/TerminologyProviderLoader.js').TerminologyProviderLoader} TerminologyProviderLoader
 */

/**
 * Runtime services consumed by the properties-panel module.
 *
 * @typedef {import('./services/TerminologyServices.js').TerminologyServices} TerminologyServices
 */

/**
 * Configuration object accepted by {@link createTerminologyServices}.
 *
 * @typedef {import('./core/types.js').TerminologyServicesConfig} TerminologyServicesConfig
 */

/**
 * bpmn-js dependency-injection module returned by {@link createTerminologyModule} and {@link createDefaultTerminologyModule}.
 *
 * @typedef {import('./services/TerminologyServices.js').TerminologyModuleDefinition} TerminologyModuleDefinition
 */

/**
 * bpmn-js dependency-injection module for the terminology properties group.
 *
 * @typedef {import('./properties-panel/index.js').TerminologyPropertiesPanelModuleDefinition} TerminologyPropertiesPanelModuleDefinition
 */

/**
 * Options accepted by {@link createTerminologyPropertiesPanelModule}.
 *
 * @typedef {import('./core/types.js').TerminologyPropertiesPanelConfig} TerminologyPropertiesPanelConfig
 */

/**
 * bpmn-js module for terminology badges and generated comments.
 *
 * @typedef {import('./diagram/index.js').TerminologyBadgeModuleDefinition} TerminologyBadgeModuleDefinition
 */

/**
 * Options accepted by {@link createDefaultTerminologyModule}, {@link createDefaultTerminologyServices}, and {@link createDefaultTerminologyConfig}.
 *
 * @typedef {import('./core/types.js').DefaultTerminologyConfig} DefaultTerminologyConfig
 */

/**
 * Endpoint URLs configured under `serverConfig`.
 *
 * @typedef {import('./core/types.js').ServerConfig} ServerConfig
 */

/**
 * Configuration options for the default SNOMED CT provider (`snomedConfig`).
 *
 * @typedef {import('./core/types.js').SnomedProviderConfig} SnomedProviderConfig
 */

/**
 * Configuration options for a FHIR-backed terminology provider (`FhirProvider`).
 *
 * @typedef {import('./core/types.js').FhirProviderConfig} FhirProviderConfig
 */

/**
 * Minimal FHIR CodeSystem JSON resource shape accepted by package-backed providers.
 *
 * @typedef {import('./core/types.js').CodeSystemResource} CodeSystemResource
 */

/**
 * Resolved metadata of an installed FHIR terminology npm package.
 *
 * @typedef {import('./core/types.js').PackageMetadata} PackageMetadata
 */

/**
 * Label and CodeSystem override options for a bundled package preset.
 *
 * @typedef {import('./core/types.js').PackageProviderOptions} PackageProviderOptions
 */

/**
 * Configuration object for a package-backed or fallback provider.
 *
 * @typedef {import('./core/types.js').PackageProviderConfig} PackageProviderConfig
 */

/**
 * Explicit package registration and filtering options (`packageDiscovery`).
 *
 * @typedef {import('./core/types.js').PackageDiscoveryConfig} PackageDiscoveryConfig
 */

/**
 * Automatic bundler package-discovery options (`packageAutoDiscovery`).
 *
 * @typedef {import('./core/types.js').PackageAutoDiscoveryConfig} PackageAutoDiscoveryConfig
 */

/**
 * Options for the on-demand FHIR CodeSystem loader (`loaderConfig`).
 *
 * @typedef {import('./core/types.js').LoaderConfig} LoaderConfig
 */

/**
 * Options accepted by `terminologyVitePlugin(options)` from the
 * `@forschungsgruppe-digital-health/bpmn-extension-medical-terminology/vite` subpath.
 *
 * @typedef {import('./vite/types.js').TerminologyVitePluginOptions} TerminologyVitePluginOptions
 */

/** @category Configuration */
export {
  ACTIVE_FHIR_VERSION,
  FHIR_R4,
  FHIR_R5,
  FHIR_MIME_TYPE
} from './core/fhir-version.js';

/** @category Extensibility */
export { TerminologyProvider } from './core/TerminologyProvider.js';
/** @category Extensibility */
export { TerminologyRegistry } from './core/TerminologyRegistry.js';

/** @category Extensibility */
export { SnowstormAdapter } from './adapters/SnowstormAdapter.js';
/** @category Extensibility */
export { FhirTerminologyAdapter } from './adapters/FhirTerminologyAdapter.js';

/** @category Providers */
export { SnomedCtProvider } from './providers/SnomedCtProvider.js';
/** @category Providers */
export { FhirProvider } from './providers/FhirProvider.js';
/** @category Providers */
export { StaticProvider } from './providers/StaticProvider.js';
/** @category Providers */
export { FallbackProvider } from './providers/FallbackProvider.js';

/**
 * bpmn-moddle extension descriptor defining the `mt:` XML namespace
 * (`mt:Annotations`, `mt:Annotation`, `mt:Coding`, and `mt:GeneratedComment`).
 * Register it under `moddleExtensions: { mt: TerminologyModdleDescriptor }`.
 *
 * @type {ModdleDescriptor}
 * @category XML schema
 */
export const TerminologyModdleDescriptor = terminologyModdleDescriptorJson;

/** @category Properties panel */
export { default as TerminologyPropertiesPanelModule } from './properties-panel/index.js';
/** @category Properties panel */
export { createTerminologyPropertiesPanelModule } from './properties-panel/index.js';
/** @category Properties panel */
export { DEFAULT_TERMINOLOGY_PROPERTIES_CONFIG } from './properties-panel/config.js';
/** @category Properties panel */
export { TERMINOLOGY_ERROR_EVENT } from './properties-panel/error-contract.js';

/** @category Diagram */
export { default as TerminologyBadgeModule } from './diagram/index.js';

/** @category Annotations */
export {
  getAnnotations,
  addAnnotation,
  getUsedIds,
  getUsedCodingKeys,
  removeAnnotation,
  getAnnotationsContainer,
  ensureAnnotationsContainer
} from './services/AnnotationHelper.js';
/** @internal */
export {
  createId,
  getCodingKey,
  isValidId,
  ensureExtensionElements
} from './services/AnnotationHelper.js';

/** @category Providers */
export { createStaticProviderFromCodeSystem } from './services/CodeSystemProviderFactory.js';
/** @category Providers */
export { loadCodeSystemFromFhir } from './services/FhirCodeSystemLoader.js';
/** @category Extensibility */
export { createFhirTerminologyProviderLoader } from './services/TerminologyProviderLoader.js';
/** @category Discovery */
export {
  DEFAULT_DISCOVERY_INCLUDE,
  DEFAULT_DISCOVERY_EXCLUDE,
  collectPackageCodeSystemsFromGlob,
  collectPackageCodeSystemsFromModules,
  discoverPackageProviders
} from './services/PackageProviderDiscovery.js';
/** @category Discovery */
export {
  formatPackageDisplayName,
  formatPackageProviderDisplayName
} from './services/PackageMetadata.js';
/** @category Providers */
export {
  createPackageTerminologyProvider,
  createPackageCollectionProvider,
  createPackageFallbackProvider
} from './services/TerminologyServices.js';
/** @category Getting started */
export {
  createTerminologyServices,
  createTerminologyModule
} from './services/TerminologyServices.js';
/** @category Providers */
export {
  DEFAULT_PACKAGE_PROVIDER_IDS,
  createPackagePresetProvider,
  createHl7TerminologyR4PackageProvider,
  createIheXdsClassCodeProvider,
  createIheXdsTypeCodeProvider,
  createKdlProvider
} from './providers/presets/index.js';
/** @category Getting started */
export {
  createDefaultTerminologyServices,
  createDefaultTerminologyModule
} from './config/terminology-config.js';
/** @category Configuration */
export {
  createDefaultServerConfig,
  createSnomedEditionUri,
  createDefaultFhirProviderConfigs,
  createDefaultPackageProviders,
  createDefaultTerminologyConfig
} from './config/terminology-config.js';
