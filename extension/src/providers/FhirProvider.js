import { TerminologyProvider } from '../core/TerminologyProvider.js';
import {
  FhirTerminologyAdapter,
  resolveFhirBaseUrl
} from '../adapters/FhirTerminologyAdapter.js';

// `http://snomed.info/sct/<module id>` names a SNOMED CT edition, not a
// release. Servers report the release they used as `…/version/YYYYMMDD`, so an
// edition URI can never match a stored coding version.
const SNOMED_EDITION_URI_PATTERN = /^http:\/\/snomed\.info\/sct\/\d+$/;

/**
 * Host shown as the provider source: the host the adapter sends requests to.
 * A relative base URL such as `/api/terminology` (a same-origin route) is
 * resolved the same way as by the adapter; when there is no page to resolve
 * it against, or the URL has no host, the configured URL itself is the label.
 *
 * @param {string} baseUrl
 * @returns {string}
 */
function getSourceLabel(baseUrl) {
  const rawBaseUrl = String(baseUrl ?? '').trim();
  const resolvedBaseUrl = rawBaseUrl ? resolveFhirBaseUrl(rawBaseUrl) : null;

  try {
    return (resolvedBaseUrl && new URL(resolvedBaseUrl).host) || rawBaseUrl;
  } catch {
    return rawBaseUrl;
  }
}

/**
 * Release part of a `system|version` canonical, as used by the FHIR
 * `system-version` and `force-system-version` expansion parameters. A pin for
 * another code system of a mixed value set is not the provider's release.
 *
 * @param {Record<string, string> | undefined} expandParameters
 * @param {string} systemUri - Code system of the provider.
 * @returns {string | undefined}
 */
function getExpandSystemVersion(expandParameters, systemUri) {
  for (const name of ['system-version', 'force-system-version']) {
    const value = expandParameters?.[name];

    if (typeof value === 'string' && value.startsWith(`${systemUri}|`)) {
      return value.slice(systemUri.length + 1) || undefined;
    }
  }

  return undefined;
}

function deriveVersionLabel(config) {
  if (config.version) {
    return config.version;
  }

  const derivedVersion = config.lookupParameters?.version
    || config.expandParameters?.valueSetVersion
    || config.expandParameters?.version
    || getExpandSystemVersion(config.expandParameters, config.systemUri);

  return typeof derivedVersion === 'string' && SNOMED_EDITION_URI_PATTERN.test(derivedVersion)
    ? undefined
    : derivedVersion;
}

/**
 * Compile the `codePattern` option. `undefined`, `null` and `''` disable the
 * filter. A global or sticky RegExp would keep state between `test()` calls,
 * so those flags are dropped.
 *
 * @param {RegExp | string | null | undefined} codePattern
 * @returns {RegExp | null}
 */
function createCodePattern(codePattern) {
  if (codePattern === undefined || codePattern === null || codePattern === '') {
    return null;
  }

  if (codePattern instanceof RegExp) {
    return new RegExp(codePattern.source, codePattern.flags.replace(/[gy]/g, ''));
  }

  if (typeof codePattern === 'string') {
    return new RegExp(codePattern);
  }

  throw new TypeError('FhirProvider codePattern must be a RegExp, a regular expression string, null or an empty string.');
}

/**
 * Generic provider for any code system hosted on a FHIR Terminology Server.
 * Reusable for LOINC, ICD-10-GM, OPS, ATC, ICD-O-3, etc.
 * @category Providers
 */
export class FhirProvider extends TerminologyProvider {

  /**
   * @param {Object} config
   * @param {string} config.id - Provider ID (e.g. 'loinc', 'icd-10-gm')
   * @param {string} config.displayName
   * @param {string} config.systemUri - CodeSystem URI of the results for which
   *   the server reports no code system, and the system `lookup` queries
   * @param {string} [config.valueSetUri] - Override URI for $expand (useful for HL7 ValueSets)
   * @param {string} config.baseUrl - FHIR server base URL; a relative URL such as
   *   `/api/terminology` is resolved against the current page
   * @param {number} [config.maxResults=15]
   * @param {string} [config.version] - Release label used to flag stored codings
   *   of another release; derived from a pinned `expandParameters` or
   *   `lookupParameters` version when omitted
   * @param {Record<string, string>} [config.expandParameters]
   * @param {Record<string, string>} [config.lookupParameters]
   * @param {RegExp | string | null} [config.codePattern] - Show only search
   *   results whose code matches this pattern, for example `'^\\d{1,7}-\\d$'`
   *   for LOINC term codes. It applies to the results of every code system in
   *   the value set. The filter runs on each page the server returns,
   *   so a page may hold fewer than `maxResults` items while `offset` and
   *   `total` stay the server's; `search` then reports in `filteredOut` how
   *   many items of the page it hid. `null` or `''` disables it; `lookup` and
   *   `validate` are not filtered.
   * @param {import('../core/types.js').FhirAuthConfig} [config.auth]
   * @param {typeof fetch} [config.fetchFn]
   * @param {Record<string, string>} [config.headers] - Additional HTTP headers sent with requests
   * @param {number} [config.requestTimeoutMs=15000] - Per-request timeout in milliseconds
   */
  constructor(config) {
    super();
    /** @internal */
    this._id = config.id;
    /** @internal */
    this._displayName = config.displayName;
    /** @internal */
    this._systemUri = config.systemUri;
    /** @internal */
    this._sourceType = 'api';
    /** @internal */
    this._sourceLabel = getSourceLabel(config.baseUrl);
    /** @internal */
    this._version = deriveVersionLabel(config);
    /** @internal */
    this._maxResults = config.maxResults || 15;
    /** @internal */
    this._codePattern = createCodePattern(config.codePattern);

    // Use valueSetUri for the adapter if provided, otherwise fallback to systemUri
    /** @internal */
    this._adapter = new FhirTerminologyAdapter({
      baseUrl: config.baseUrl,
      systemUri: config.systemUri,
      valueSetUri: config.valueSetUri,
      expandParameters: config.expandParameters,
      lookupParameters: config.lookupParameters,
      auth: config.auth,
      fetchFn: config.fetchFn,
      headers: config.headers,
      requestTimeoutMs: config.requestTimeoutMs
    });
  }

  get id() { return this._id; }
  get displayName() { return this._displayName; }
  get systemUri() { return this._systemUri; }
  /**
   * Configured CodeSystem or ValueSet version, when known.
   * @returns {string | undefined}
   */
  get version() { return this._version; }
  /** Machine-readable kind of the provider's backing source. */
  get sourceType() { return this._sourceType; }
  /** Host name shown to users as the provider source. */
  get sourceLabel() { return this._sourceLabel; }
  /** Human-readable name of the source represented by this provider. */
  get sourceName() { return this._displayName; }
  /** Operations supported by the FHIR-backed provider. */
  get capabilities() {
    return { search: true, lookup: true, hierarchy: false, validate: true };
  }

  /**
   * Search matching concepts via FHIR `ValueSet/$expand`.
   *
   * Each concept keeps the code system the server reports, so a value set with
   * several code systems returns concepts whose `system` differs from
   * `systemUri`. The configured `version` is added only to concepts of
   * `systemUri` for which the server reports none.
   *
   * @param {string} term - Free-text filter term.
   * @param {import('../core/types.js').SearchOptions} [options] - Pagination, display language and cancellation.
   * @returns {Promise<import('../core/types.js').SearchResult>}
   */
  async search(term, options = {}) {
    let result;
    try {
      result = await this._adapter.search({
        term,
        limit: options.limit ?? this._maxResults,
        offset: options.offset ?? 0,
        language: options.language,
        signal: options.signal
      });
    } catch (error) {
      // A cancelled search (the caller aborted it, e.g. on the next
      // keystroke) is not a failure worth a warning.
      if (error?.kind !== 'aborted') {
        console.warn(`[terminology] Search failed for provider "${this.id}" at ${this.sourceLabel}.`, error);
      }
      throw error;
    }
    
    // `total` stays the server's count: filtering one page cannot tell how many
    // matches the whole expansion has. `filteredOut` tells the caller how many
    // items of this page the pattern hid, so an empty page is not mistaken for
    // "no matches".
    const items = result.items || [];
    const concepts = this._codePattern
      ? items.filter(concept => this._codePattern.test(concept.code))
      : items;

    // A value set can hold several code systems. The adapter keeps the one of
    // each hit; the configured version says nothing about the other ones.
    concepts.forEach(c => {
      if (!c.version && this._version && c.system === this._systemUri) {
        c.version = this._version;
      }
    });
    
    return {
      concepts,
      total: result.total,
      ...(this._codePattern ? { filteredOut: items.length - concepts.length } : {})
    };
  }

  /**
   * Look up a single concept by code via FHIR `CodeSystem/$lookup`.
   *
   * @param {string} code
   * @returns {Promise<import('../core/types.js').Concept | null>}
   */
  async lookup(code) {
    const concept = await this._adapter.lookup(code);

    if (concept && !concept.version && this._version) {
      concept.version = this._version;
    }

    return concept;
  }
}
