import { StaticProvider } from '../providers/StaticProvider.js';
import { formatPackageProviderDisplayName } from './PackageMetadata.js';

function slugify(value) {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function getCodeSystemDisplayName(codeSystem) {
  return codeSystem.title?.trim()
    || codeSystem.name?.trim()
    || codeSystem.id?.trim()
    || codeSystem.url;
}

function getConceptStatus(concept) {
  const properties = Array.isArray(concept.property) ? concept.property : [];
  const statusProperty = properties.find(property => property.code === 'status');
  const status = statusProperty?.valueCode || statusProperty?.valueString;

  return status ? !['retired', 'deprecated'].includes(status) : true;
}

function extractConcepts(items, systemUri, version, concepts) {
  for (const item of items || []) {
    if (item.code) {
      concepts.push({
        code: item.code,
        display: item.display || item.code,
        system: systemUri,
        version,
        active: getConceptStatus(item),
        definition: item.definition
      });
    }

    if (Array.isArray(item.concept) && item.concept.length > 0) {
      extractConcepts(item.concept, systemUri, version, concepts);
    }
  }
}

export function hasCodeSystemConcepts(codeSystem) {
  return (codeSystem?.concept || []).some(concept =>
    Boolean(concept?.code) || hasCodeSystemConcepts(concept)
  );
}

/**
 * Create a StaticProvider from a FHIR CodeSystem JSON resource.
 *
 * This is useful for local package-backed terminology sources such as
 * `hl7.terminology.r4`, but it also works with any other FHIR CodeSystem JSON.
 *
 * Without `displayName` the provider is named after the package and the
 * CodeSystem: `<package title> — <componentLabel or CodeSystem name>`, or the
 * CodeSystem name alone when no `packageName` is given.
 *
 * @param {fhir4.CodeSystem} codeSystem - CodeSystem resource with a canonical `url`.
 * @param {Object} [options]
 * @param {string} [options.id] - Provider id. Default: a slug of the CodeSystem `id` or `url`.
 * @param {string} [options.displayName] - Name shown in the provider list.
 * @param {string} [options.systemUri] - CodeSystem URI of the concepts. Default: `codeSystem.url`.
 * @param {string} [options.packageName] - npm package the CodeSystem comes from; starts the
 *   generated display name.
 * @param {import('../core/types.js').PackageMetadata} [options.packageMetadata] - Metadata of
 *   that package; the generated display name uses its title and version.
 * @param {string} [options.componentLabel] - Replaces the CodeSystem name in the generated
 *   display name.
 * @returns {StaticProvider}
 * @throws {Error} When `codeSystem` has no canonical `url`.
 */
export function createStaticProviderFromCodeSystem(codeSystem, options = {}) {
  if (!codeSystem?.url) {
    throw new Error('CodeSystem resource must define a canonical url.');
  }

  const concepts = [];
  extractConcepts(codeSystem.concept || [], options.systemUri || codeSystem.url, codeSystem.version, concepts);

  return new StaticProvider(
    options.id || slugify(codeSystem.id || codeSystem.url),
    options.displayName || formatPackageProviderDisplayName({
      packageName: options.packageName,
      packageMetadata: options.packageMetadata,
      componentLabel: options.componentLabel,
      codeSystems: [codeSystem]
    }) || getCodeSystemDisplayName(codeSystem),
    options.systemUri || codeSystem.url,
    concepts,
    codeSystem.version
  );
}
