import { TerminologyProvider } from '../core/TerminologyProvider.js';

/** Position of a match in the search results: 0 is the best group, 3 the last. */
function getMatchGroup(code, display, term) {
  // Every concept matches an empty term equally well.
  if (!term || code === term) return 0;
  if (display === term) return 1;
  return code.startsWith(term) || display.startsWith(term) ? 2 : 3;
}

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
   * @param {Array<Omit<import('../core/types.js').Concept, 'system'> & { system?: string }>} concepts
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
   * Attach provider-level `system` and `version` defaults when omitted on a concept.
   *
   * @param {Omit<import('../core/types.js').Concept, 'system'> & { system?: string }} concept
   * @returns {import('../core/types.js').Concept}
   * @internal
   */
  _normalizeConcept(concept) {
    const needsSystem = !concept.system && Boolean(this._systemUri);
    const needsVersion = !concept.version && Boolean(this._version);

    if (!needsSystem && !needsVersion) {
      return /** @type {import('../core/types.js').Concept} */ (concept);
    }

    return {
      ...concept,
      ...(needsSystem ? { system: this._systemUri } : {}),
      ...(needsVersion ? { version: this._version } : {})
    };
  }

  /**
   * Filter the in-memory concepts by case-insensitive display or code match.
   *
   * The best matches come first: the exact code, the exact display, a code or
   * display that starts with the term, then the rest. Within each of these
   * groups the concepts keep their order in memory.
   *
   * @param {string} term
   * @param {import('../core/types.js').SearchOptions} [options]
   * @returns {Promise<import('../core/types.js').SearchResult>}
   */
  async search(term, options = {}) {
    const lower = term.toLowerCase();
    // One pass and no sorting, because a search runs on every key press.
    const groups = [[], [], [], []];
    for (const concept of this._concepts) {
      const display = (concept.display || '').toLowerCase();
      const code = (concept.code || '').toLowerCase();

      if (display.includes(lower) || code.includes(lower)) {
        groups[getMatchGroup(code, display, lower)].push(concept);
      }
    }
    const matches = groups.flat();
    const limit = options.limit ?? 20;
    const offset = options.offset ?? 0;
    return {
      concepts: matches.slice(offset, offset + limit).map(concept => this._normalizeConcept(concept)),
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
    if (!concept) {
      return null;
    }

    return this._normalizeConcept(concept);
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
      message: !concept
        ? `Code ${code} not found in ${this._id}`
        : concept.active === false ? `Code ${code} is inactive in ${this._id}` : undefined
    };
  }

  /**
   * Return every concept held in memory.
   *
   * @returns {import('../core/types.js').Concept[]}
   */
  getAll() {
    return this._concepts.map(concept => this._normalizeConcept(concept));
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
