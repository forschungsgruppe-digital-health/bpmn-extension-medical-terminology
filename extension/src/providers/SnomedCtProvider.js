import { TerminologyProvider } from '../core/TerminologyProvider.js';
import {
  SnowstormAdapter,
  resolveSnowstormBaseUrl,
  resolveSnowstormBranch
} from '../adapters/SnowstormAdapter.js';

function applyProviderVersion(concept, version) {
  if (!concept || concept.version || !version) {
    return concept;
  }

  return { ...concept, version };
}

/**
 * Provider for SNOMED CT backed by a Snowstorm REST server, supporting
 * free-text search, ECL filtering, code lookup, and hierarchy navigation.
 *
 * @category Providers
 */
export class SnomedCtProvider extends TerminologyProvider {

  /**
   * @param {Object} config
   * @param {string} config.baseUrl - Snowstorm base URL
   * @param {string} [config.displayName='SNOMED CT'] - Human-readable provider label
   * @param {string} [config.branch] - Branch of the SNOMED CT edition your
   *   licence covers, for example `'MAIN/SNOMEDCT-DE'`. Without it the provider
   *   queries `MAIN` (the International Edition) and the console warns once.
   * @param {string} [config.language='de'] - Language of the search results; `language` in the
   *   options of a single search wins
   * @param {'param'|'header'} [config.languageStrategy='header']
   * @param {number} [config.maxResults=15]
   * @param {string} [config.defaultEcl] - Default ECL constraint
   * @param {string} [config.version] - Optional SNOMED edition/release version
   * @param {import('../core/types.js').SnowstormAuthConfig} [config.auth]
   * @param {typeof fetch} [config.fetchFn]
   * @param {Record<string, string>} [config.headers] - Additional HTTP headers sent with requests
   * @param {number} [config.requestTimeoutMs=15000] - Per-request timeout in milliseconds
   */
  constructor(config) {
    super();
    /** @internal */
    this._id = 'snomed-ct';
    /** @internal */
    this._displayName = config.displayName || 'SNOMED CT';
    /** @internal */
    this._sourceType = 'api';
    /** @internal */
    this._sourceLabel = new URL(resolveSnowstormBaseUrl(config.baseUrl)).host;
    /** @internal */
    this._branch = resolveSnowstormBranch(config.branch, 'SnomedCtProvider');
    /** @internal */
    this._version = config.version;
    /** @internal */
    this._maxResults = config.maxResults || 15;
    /** @internal */
    this._defaultEcl = config.defaultEcl;
    /** @internal */
    this._adapter = new SnowstormAdapter({
      baseUrl: config.baseUrl,
      branch: this._branch,
      language: config.language,
      languageStrategy: config.languageStrategy ?? 'header',
      auth: config.auth,
      fetchFn: config.fetchFn,
      headers: config.headers,
      requestTimeoutMs: config.requestTimeoutMs
    });
  }

  get id() { return this._id; }
  get displayName() { return this._displayName; }
  get systemUri() { return 'http://snomed.info/sct'; }
  /**
   * Configured SNOMED CT edition or release version, when known.
   * @returns {string | undefined}
   */
  get version() { return this._version; }
  /** Machine-readable kind of the provider's backing source. */
  get sourceType() { return this._sourceType; }
  /** Host name shown to users as the provider source. */
  get sourceLabel() { return this._sourceLabel; }
  /** Human-readable name of the source represented by this provider. */
  get sourceName() { return this._displayName; }
  /** Operations supported by the SNOMED CT provider. */
  get capabilities() {
    return { search: true, lookup: true, hierarchy: true, validate: true };
  }

  /**
   * Search SNOMED CT concepts by term and optional ECL or semantic-tag filter.
   *
   * @param {string} term
   * @param {import('../core/types.js').SearchOptions} [options]
   * @returns {Promise<import('../core/types.js').SearchResult>}
   */
  async search(term, options = {}) {
    const additionalParams = { ...options.filter };
    if (options.ecl || this._defaultEcl) {
      additionalParams.ecl = options.ecl || this._defaultEcl;
    }
    if (options.semanticTag) {
      additionalParams.semanticTag = options.semanticTag;
    }
    let result;
    try {
      result = await this._adapter.search({
        term,
        limit: options.limit ?? this._maxResults,
        offset: options.offset ?? 0,
        language: options.language,
        additionalParams,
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

    return {
      concepts: (result.items || []).map(concept =>
        applyProviderVersion(concept, this._version)
      ),
      total: result.total
    };
  }

  /**
   * Look up a single SNOMED CT concept by identifier.
   *
   * @param {string} code
   * @returns {Promise<import('../core/types.js').Concept | null>}
   */
  async lookup(code) {
    return applyProviderVersion(
      await this._adapter.lookup(code),
      this._version
    );
  }

  /**
   * Retrieve the direct parent and child concepts of a SNOMED CT concept.
   *
   * @param {string} code
   * @returns {Promise<{ parents: import('../core/types.js').Concept[], children: import('../core/types.js').Concept[] }>}
   */
  async getHierarchy(code) {
    const [parents, children] = await Promise.all([
      this._adapter.getParents(code),
      this._adapter.getChildren(code)
    ]);
    return { parents, children };
  }

  /**
   * Run a SNOMED CT Expression Constraint Language (ECL) query.
   *
   * @param {string} ecl - ECL constraint expression.
   * @param {string} [term=''] - Optional text filter combined with `ecl`.
   * @returns {Promise<import('../core/types.js').SearchResult>}
   */
  async eclQuery(ecl, term = '') {
    return this.search(term, { ecl });
  }
}
