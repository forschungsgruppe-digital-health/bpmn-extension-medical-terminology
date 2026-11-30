import { createPackageCollectionProvider } from '../../services/TerminologyServices.js';
import { hasCodeSystemConcepts } from '../../services/CodeSystemProviderFactory.js';
import { createPackageKey } from '../../services/PackageMetadata.js';

import iheXdsClassCodeSystem from 'de.ihe-d.terminology/CodeSystem-IHEXDSclassCode.json' with { type: 'json' };
import iheXdsTypeCodeSystem from 'de.ihe-d.terminology/CodeSystem-IHEXDStypeCode.json' with { type: 'json' };
import ihePackageMetadata from 'de.ihe-d.terminology/package.json' with { type: 'json' };
import kdlCodeSystem from 'dvmd.kdl.r4/CodeSystem-kdl-2026-0-0.json' with { type: 'json' };
import kdlPackageMetadata from 'dvmd.kdl.r4/package.json' with { type: 'json' };
import hl7PackageMetadata from 'hl7.terminology.r4/package.json' with { type: 'json' };
import hl7CodeSystems from './hl7-code-systems.json' with { type: 'json' };

const DEFAULT_PACKAGE_METADATA = Object.freeze({
  [hl7PackageMetadata.name]: hl7PackageMetadata,
  [ihePackageMetadata.name]: ihePackageMetadata,
  [kdlPackageMetadata.name]: kdlPackageMetadata
});

/**
 * Provider IDs of the four built-in offline terminology package presets
 * (`hl7-terminology-r4-package`, `ihe-xds-class`, `ihe-xds-type`, `kdl`).
 *
 * @type {readonly string[]}
 */
export const DEFAULT_PACKAGE_PROVIDER_IDS = Object.freeze([
  'hl7-terminology-r4-package',
  'ihe-xds-class',
  'ihe-xds-type',
  'kdl'
]);

function collectUniqueCodeSystems(codeSystems) {
  const uniqueCodeSystems = [];
  const seenSystemUris = new Set();

  for (const codeSystem of codeSystems) {
    const systemUri = codeSystem?.url;

    if (!systemUri || seenSystemUris.has(systemUri)) {
      continue;
    }

    seenSystemUris.add(systemUri);
    if (hasCodeSystemConcepts(codeSystem)) {
      uniqueCodeSystems.push(codeSystem);
    }
  }

  return uniqueCodeSystems;
}

function warnMissingPackageConcepts(packageName) {
  console.warn(
    `[terminology] Package "${packageName}" has no CodeSystem resources with embedded concepts; skipping.`
  );
}

function getPackageMetadata(preset, config) {
  const configuredPackageMetadata = config.packageMetadata;
  const isSingleMetadataObject = configuredPackageMetadata
    && (
      typeof configuredPackageMetadata.packageName === 'string'
      || typeof configuredPackageMetadata.title === 'string'
      || typeof configuredPackageMetadata.version === 'string'
    );
  const defaultMetadata = DEFAULT_PACKAGE_METADATA[preset.packageName];
  const defaultVersion = defaultMetadata?.version;
  const configuredMetadata = isSingleMetadataObject
    ? configuredPackageMetadata
    : configuredPackageMetadata?.[
      createPackageKey(preset.packageName, defaultVersion)
    ]
      || configuredPackageMetadata?.[preset.packageName]
      || {};
  const metadata = {
    ...defaultMetadata,
    ...configuredMetadata
  };

  if (
    preset.normalizeDefaultTitle
    && metadata.title === defaultMetadata?.title
  ) {
    return {
      ...metadata,
      title: preset.packageName
    };
  }

  return metadata;
}

export function loadHl7TerminologyR4CodeSystems() {
  return collectUniqueCodeSystems(hl7CodeSystems);
}

const PACKAGE_PROVIDER_PRESETS = Object.freeze({
  'hl7-terminology-r4-package': Object.freeze({
    id: 'hl7-terminology-r4-package',
    packageName: 'hl7.terminology.r4',
    normalizeDefaultTitle: true,
    resolveCodeSystems: config => config.codeSystems || loadHl7TerminologyR4CodeSystems()
  }),
  'ihe-xds-class': Object.freeze({
    id: 'ihe-xds-class',
    packageName: 'de.ihe-d.terminology',
    resolveCodeSystems: config => config.codeSystems || [iheXdsClassCodeSystem]
  }),
  'ihe-xds-type': Object.freeze({
    id: 'ihe-xds-type',
    packageName: 'de.ihe-d.terminology',
    resolveCodeSystems: config => config.codeSystems || [iheXdsTypeCodeSystem]
  }),
  kdl: Object.freeze({
    id: 'kdl',
    packageName: 'dvmd.kdl.r4',
    normalizeDefaultTitle: true,
    resolveCodeSystems: config => config.codeSystems || [kdlCodeSystem]
  })
});

/**
 * Instantiate one of the built-in offline package preset providers by its ID.
 *
 * @param {string} presetId - Preset ID from {@link DEFAULT_PACKAGE_PROVIDER_IDS}.
 * @param {import('../../core/types.js').PackageProviderOptions} [config] - Optional label or CodeSystem overrides.
 * @returns {import('../StaticProvider.js').StaticProvider | null}
 */
export function createPackagePresetProvider(presetId, config = {}) {
  const preset = PACKAGE_PROVIDER_PRESETS[presetId];

  if (!preset) {
    throw new Error(`Unknown package preset "${presetId}".`);
  }

  const codeSystems = collectUniqueCodeSystems(preset.resolveCodeSystems(config) || []);

  if (!codeSystems.length) {
    warnMissingPackageConcepts(preset.packageName);
    return null;
  }

  const packageMetadata = getPackageMetadata(preset, config);

  return createPackageCollectionProvider({
    id: preset.id,
    ...config,
    packageKey: config.packageKey
      || createPackageKey(preset.packageName, packageMetadata.version),
    packageName: preset.packageName,
    packageMetadata,
    componentLabel: config.componentLabel,
    sourceName: config.sourceName,
    codeSystems
  });
}

/**
 * Create the bundled offline provider for `hl7.terminology.r4` CodeSystems.
 *
 * @param {import('../../core/types.js').PackageProviderOptions} [config]
 * @returns {import('../StaticProvider.js').StaticProvider | null}
 */
export function createHl7TerminologyR4PackageProvider(config = {}) {
  return createPackagePresetProvider('hl7-terminology-r4-package', config);
}

/**
 * Create the bundled offline provider for IHE XDS document class codes (`IHEXDSclassCode`).
 *
 * @param {import('../../core/types.js').PackageProviderOptions} [config]
 * @returns {import('../StaticProvider.js').StaticProvider | null}
 */
export function createIheXdsClassCodeProvider(config = {}) {
  return createPackagePresetProvider('ihe-xds-class', config);
}

/**
 * Create the bundled offline provider for IHE XDS document type codes (`IHEXDStypeCode`).
 *
 * @param {import('../../core/types.js').PackageProviderOptions} [config]
 * @returns {import('../StaticProvider.js').StaticProvider | null}
 */
export function createIheXdsTypeCodeProvider(config = {}) {
  return createPackagePresetProvider('ihe-xds-type', config);
}

/**
 * Create the bundled offline provider for the German KDL (`dvmd.kdl.r4`) document classification.
 *
 * @param {import('../../core/types.js').PackageProviderOptions} [config]
 * @returns {import('../StaticProvider.js').StaticProvider | null}
 */
export function createKdlProvider(config = {}) {
  return createPackagePresetProvider('kdl', config);
}
