/**
 * Names of the code systems the default configuration can query on a
 * terminology server. Without a configured server no provider is registered
 * for them, but diagrams still carry their codings; the name is then taken
 * from here. Names only, no terminology content. The first five equal the
 * display names of the default providers in `config/terminology-config.js`.
 *
 * WHO ATC is no default provider any more (the default `atc` provider is
 * ATC-GM), but diagrams written by earlier versions carry its codings and
 * generated comments that read "ATC: …". It keeps that name, so those
 * comments stay unchanged instead of being rewritten to "atc: …".
 */
const WELL_KNOWN_SYSTEM_NAMES = Object.freeze({
  'http://snomed.info/sct': 'SNOMED CT',
  'http://loinc.org': 'LOINC',
  'http://fhir.de/CodeSystem/bfarm/icd-10-gm': 'ICD-10-GM',
  'http://fhir.de/CodeSystem/bfarm/ops': 'OPS',
  'http://fhir.de/CodeSystem/bfarm/atc': 'ATC',
  'http://www.whocc.no/atc': 'ATC'
});

/**
 * Short, human-readable name of a code system.
 *
 * Uses the display name of the registered provider. When no provider is
 * registered, it uses the name of a well-known code system (SNOMED CT, LOINC,
 * ICD-10-GM, OPS, ATC) and otherwise the last segment of the system URI.
 *
 * @param {string} [uri] - Code system URI.
 * @param {{ listProviders(): Array<{ systemUri?: string, displayName?: string }> }} [registry]
 * @returns {string}
 */
export function getSystemShortName(uri, registry) {
  if (!uri) return '';
  const provider = registry?.listProviders().find((p) => p.systemUri === uri);
  if (provider?.displayName) return provider.displayName;
  if (Object.prototype.hasOwnProperty.call(WELL_KNOWN_SYSTEM_NAMES, uri)) {
    return WELL_KNOWN_SYSTEM_NAMES[uri];
  }
  return uri.split('/').pop();
}
