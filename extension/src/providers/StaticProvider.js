import { TerminologyProvider } from '../core/TerminologyProvider.js';

/**
 * Provider for small, static code systems loaded from memory.
 * No server required. Suitable for IHE XDS codes, KDL, custom value sets.
 * @category Providers
 */
export class StaticProvider extends TerminologyProvider {

  /**
   * @param {string} id
   * @param {string} displayName
   * @param {string} systemUri
   * @param {import('../core/types.js').Concept[]} concepts
   * @param {string} [version]
   */
  constructor(id, displayName, systemUri, concepts, version) {
    super();
    /** @internal */
    this._id = id;
    /** @internal */
    this._displayName = displayName;
    /** @internal */
    this._systemUri = systemUri;
    /** @internal */
    this._concepts = concepts;
    /** @internal */
    this._version = version;
  }

  get id() { return this._id; }
  get displayName() { return this._displayName; }
  get systemUri() { return this._systemUri; }
  /**
   * Version of the in-memory CodeSystem snapshot, when known.
   * @returns {string | undefined}
   */
  get version() { return this._version; }
  /** Operations supported by an in-memory provider. */
  get capabilities() {
    return { search: true, lookup: true, hierarchy: false, validate: true };
  }

  /**
   * Filter the in-memory concepts by case-insensitive display or code match.
   *
   * @param {string} term
   * @param {import('../core/types.js').SearchOptions} [options]
   * @returns {Promise<import('../core/types.js').SearchResult>}
   */
  async search(term, options = {}) {
    const lower = term.toLowerCase();
    const matches = this._concepts.filter(c =>
      (c.display || '').toLowerCase().includes(lower) ||
      (c.code || '').toLowerCase().includes(lower)
    );
    const limit = options.limit ?? 20;
    const offset = options.offset ?? 0;
    return {
      concepts: matches.slice(offset, offset + limit).map(concept => (
        concept.version || !this._version
          ? concept
          : { ...concept, version: this._version }
      )),
      total: matches.length
    };
  }

  /**
   * Look up a single in-memory concept by exact code.
   *
   * @param {string} code
   * @returns {Promise<import('../core/types.js').Concept | null>}
   */
  async lookup(code) {
    const concept = this._concepts.find(c => c.code === code) ?? null;
    if (!concept || concept.version || !this._version) {
      return concept;
    }

    return { ...concept, version: this._version };
  }

  /**
   * Validate whether a code exists in memory and is not marked inactive.
   *
   * @param {string} code
   * @returns {Promise<{ valid: boolean, message?: string }>}
   */
  async validate(code) {
    const concept = this._concepts.find(c => c.code === code) ?? null;
    return {
      valid: concept !== null && concept.active !== false,
      message: concept ? undefined : `Code ${code} not found in ${this._id}`
    };
  }

  /**
   * Return every concept held in memory.
   *
   * @returns {import('../core/types.js').Concept[]}
   */
  getAll() {
    return this._concepts.map(concept => (
      concept.version || !this._version
        ? concept
        : { ...concept, version: this._version }
    ));
  }

  /**
   * Report the static CodeSystem version when this provider represents the
   * requested system.
   *
   * @param {string} systemUri
   * @returns {string[]}
   */
  getCodeSystemVersions(systemUri) {
    return systemUri === this._systemUri && this._version
        ? [this._version]
        : [];
  }
}
