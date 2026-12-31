/**
 * Central registry and facade for all terminology providers.
 *
 * @example
 * const registry = new TerminologyRegistry();
 * // `branch` is the branch of the SNOMED CT edition your licence covers.
 * registry.register(new SnomedCtProvider({
 *   baseUrl: 'https://snowstorm.example.com',
 *   branch: 'MAIN/SNOMEDCT-DE'
 * }));
 *
 * const results = await registry.search('pneumonia', 'snomed-ct');
 * const concept = await registry.lookup('169069000', 'snomed-ct');
 *
 * @category Extensibility
 */
export class TerminologyRegistry {

  constructor() {
    /** @type {Map<string, import('./TerminologyProvider.js').TerminologyProvider>} */
    /** @internal */
    this._providers = new Map();
    /** @type {Map<string, Set<Function>>} */
    /** @internal */
    this._listeners = new Map();
  }

  /**
   * Register a terminology provider and emit `provider:registered`.
   * @param {import('./TerminologyProvider.js').TerminologyProvider} provider
   * @throws {Error} When a provider with the same `id` is already registered.
   */
  register(provider) {
    if (this._providers.has(provider.id)) {
      throw new Error(`Provider "${provider.id}" is already registered`);
    }
    this._providers.set(provider.id, provider);
    this._emit('provider:registered', { id: provider.id, displayName: provider.displayName });
  }

  /**
   * Unregister a provider by ID.
   * @param {string} id
   */
  unregister(id) {
    this._providers.delete(id);
    this._emit('provider:unregistered', { id });
  }

  /**
   * Get a specific provider.
   * @param {string} id
   * @returns {import('./TerminologyProvider.js').TerminologyProvider}
   * @throws {Error} When no provider is registered under `id`. `search`,
   *   `lookup` and `validate` reject with the same error.
   */
  getProvider(id) {
    const provider = this._providers.get(id);
    if (!provider) {
      const available = [...this._providers.keys()].join(', ');
      throw new Error(`No provider registered for "${id}". Available: ${available}`);
    }
    return provider;
  }

  /**
   * Find a provider instance by its CodeSystem URI.
   * @param {string} systemUri
   * @returns {import('./TerminologyProvider.js').TerminologyProvider | null}
   */
  findProviderBySystem(systemUri) {
    if (!systemUri) return null;

    for (const provider of this._providers.values()) {
      if (provider.systemUri === systemUri) {
        return provider;
      }
    }

    return null;
  }

  /**
   * List locally known versions for a CodeSystem URI.
   *
   * Providers may expose several CodeSystems, so a package collection can
   * report versions independently of its aggregate provider URI.
   *
   * @param {string} systemUri
   * @returns {string[]}
   */
  getCodeSystemVersions(systemUri) {
    if (!systemUri) {
      return [];
    }

    const versions = new Set();

    for (const provider of this._providers.values()) {
      if (typeof provider.getCodeSystemVersions === 'function') {
        for (const version of provider.getCodeSystemVersions(systemUri)) {
          if (typeof version === 'string' && version.trim()) {
            versions.add(version);
          }
        }
        continue;
      }

      if (
        provider.systemUri === systemUri
        && typeof provider.version === 'string'
        && provider.version.trim()
      ) {
        versions.add(provider.version);
      }
    }

    return [...versions];
  }

  /**
   * Determine whether a persisted CodeSystem version is no longer available
   * from any locally registered provider for the same system URI.
   *
   * @param {string} systemUri
   * @param {string} version
   * @returns {boolean}
   */
  isCodeSystemVersionOutdated(systemUri, version) {
    if (!systemUri || !version) {
      return false;
    }

    const availableVersions = this.getCodeSystemVersions(systemUri);

    return availableVersions.length > 0 && !availableVersions.includes(version);
  }

  /**
   * List all registered providers with metadata.
   * @returns {Array<{ id: string, displayName: string, systemUri: string, version?: string, packageKey?: string, packageName?: string, packageVersion?: string, sourceType?: string, sourceLabel?: string, sourceName?: string, remoteSearch?: boolean, capabilities: object }>}
   */
  listProviders() {
    return [...this._providers.values()].map(p => ({
      id: p.id,
      displayName: p.displayName,
      systemUri: p.systemUri,
      version: p.version,
      packageKey: p.packageKey,
      packageName: p.packageName,
      packageVersion: p.packageVersion,
      sourceType: p.sourceType,
      sourceLabel: p.sourceLabel,
      sourceName: p.sourceName,
      remoteSearch: p.remoteSearch,
      capabilities: p.capabilities
    }));
  }

  /**
   * Search within a specific terminology system.
   * @param {string} term
   * @param {string} providerId
   * @param {import('./types.js').SearchOptions} [options]
   * @returns {Promise<import('./types.js').SearchResult>}
   */
  async search(term, providerId, options) {
    return this.getProvider(providerId).search(term, options);
  }

  /**
   * Look up a single concept.
   * @param {string} code
   * @param {string} providerId
   * @returns {Promise<import('./types.js').Concept | null>}
   */
  async lookup(code, providerId) {
    return this.getProvider(providerId).lookup(code);
  }

  /**
   * Validate a code.
   * @param {string} code
   * @param {string} providerId
   * @returns {Promise<{ valid: boolean, message?: string }>}
   */
  async validate(code, providerId) {
    return this.getProvider(providerId).validate(code);
  }

  /**
   * Subscribe to registry events.
   *
   * - `provider:registered` passes `{ id, displayName }` of the new provider.
   * - `provider:unregistered` passes `{ id }`.
   *
   * @param {string} event - 'provider:registered' | 'provider:unregistered'
   * @param {Function} listener - Called with the data of the event.
   */
  on(event, listener) {
    if (!this._listeners.has(event)) {
      this._listeners.set(event, new Set());
    }
    this._listeners.get(event).add(listener);
  }

  /**
   * Remove a previously registered registry-event listener.
   *
   * Calling this for an unknown event or listener is a no-op.
   * @param {string} event - Event name passed to {@link on}.
   * @param {Function} listener - The same function previously passed to {@link on}.
   */
  off(event, listener) {
    this._listeners.get(event)?.delete(listener);
  }

  /** @private */
  _emit(event, data) {
    this._listeners.get(event)?.forEach(fn => fn(data));
  }
}
