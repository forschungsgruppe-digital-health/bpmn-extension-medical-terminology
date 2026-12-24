import { TerminologyProvider } from '../core/TerminologyProvider.js';

function getResultItems(result) {
  const items = result?.concepts || result?.items || [];
  return Array.isArray(items) ? items : [];
}

/** Server that answered, if the result or the provider names it. */
function getAnsweringServer(provider, result) {
  return result?.answeredByServer ?? (provider?.sourceType === 'api' ? provider.sourceLabel : undefined);
}

function withAnsweringServer(result, server) {
  return result && server !== undefined ? { ...result, answeredByServer: server } : result;
}

function hasRemoteSearch(provider) {
  return provider?.sourceType === 'api' || provider?.remoteSearch === true;
}

/**
 * Composite terminology provider that queries a primary provider (such as an
 * offline package snapshot) first and falls back to a secondary provider (such
 * as a live FHIR server) when no match is returned or the primary fails.
 *
 * @category Providers
 */
export class FallbackProvider extends TerminologyProvider {

  /**
   * @param {Object} config
   * @param {string} config.id
   * @param {string} [config.displayName]
   * @param {string} [config.systemUri]
   * @param {TerminologyProvider} config.primaryProvider
   * @param {TerminologyProvider} config.fallbackProvider
   */
  constructor(config) {
    super();

    const { id, displayName, systemUri, primaryProvider, fallbackProvider } = config;

    if (!primaryProvider || !fallbackProvider) {
      throw new Error('FallbackProvider requires both primaryProvider and fallbackProvider.');
    }

    const resolvedSystemUri = systemUri || primaryProvider.systemUri || fallbackProvider.systemUri;

    if (
      primaryProvider.systemUri &&
      fallbackProvider.systemUri &&
      primaryProvider.systemUri !== fallbackProvider.systemUri
    ) {
      throw new Error('FallbackProvider requires both providers to use the same systemUri.');
    }

    /** @internal */
    this._id = id;
    /** @internal */
    this._displayName = displayName || primaryProvider.displayName || fallbackProvider.displayName;
    /** @internal */
    this._systemUri = resolvedSystemUri;
    /** @internal */
    this._primaryProvider = primaryProvider;
    /** @internal */
    this._fallbackProvider = fallbackProvider;
  }

  get id() { return this._id; }
  get displayName() { return this._displayName; }
  get systemUri() { return this._systemUri; }
  /**
   * Version advertised by the primary provider, falling back to the secondary provider.
   * @returns {string | undefined}
   */
  get version() { return this._primaryProvider.version || this._fallbackProvider.version; }
  /**
   * Whether a search may reach a terminology server: `true` when the primary
   * or the fallback provider reports `sourceType: 'api'` or `remoteSearch`.
   * The properties panel then throttles searches with this provider as with
   * a server provider, although `sourceType` stays unset.
   * @type {boolean}
   */
  get remoteSearch() {
    return hasRemoteSearch(this._primaryProvider) || hasRemoteSearch(this._fallbackProvider);
  }
  /** Union of the operations supported by the primary and fallback providers. */
  get capabilities() {
    return {
      search: Boolean(this._primaryProvider.capabilities?.search || this._fallbackProvider.capabilities?.search),
      lookup: Boolean(this._primaryProvider.capabilities?.lookup || this._fallbackProvider.capabilities?.lookup),
      hierarchy: Boolean(this._primaryProvider.capabilities?.hierarchy || this._fallbackProvider.capabilities?.hierarchy),
      validate: Boolean(this._primaryProvider.capabilities?.validate || this._fallbackProvider.capabilities?.validate)
    };
  }

  /**
   * Search the primary provider first, falling back to the secondary provider
   * when no concepts match or the primary throws a non-aborted error. The
   * result names the server that answered in `answeredByServer`; `false` means
   * that a local primary provider answered.
   *
   * @param {string} term
   * @param {import('../core/types.js').SearchOptions} [options]
   * @returns {Promise<import('../core/types.js').SearchResult>}
   */
  async search(term, options) {
    let primaryResult = null;

    try {
      primaryResult = await this._primaryProvider.search(term, options);
      if (getResultItems(primaryResult).length > 0) {
        return withAnsweringServer(
          primaryResult,
          hasRemoteSearch(this._primaryProvider)
            ? getAnsweringServer(this._primaryProvider, primaryResult)
            : false
        );
      }
    } catch (error) {
      // A search the caller cancelled is no provider failure: pass the
      // cancellation on, without a warning and without a fallback search.
      if (error?.kind === 'aborted' || options?.signal?.aborted) {
        throw error;
      }

      this._warnFallback('search', error);
      primaryResult = null;
    }

    const fallbackResult = await this._fallbackProvider.search(term, options);
    const fallbackItems = getResultItems(fallbackResult);
    const server = getAnsweringServer(this._fallbackProvider, fallbackResult);

    // A fallback page whose items were all hidden (`filteredOut`) still says
    // more than an empty primary result.
    if (fallbackItems.length > 0 || primaryResult === null || fallbackResult?.filteredOut > 0) {
      return withAnsweringServer(fallbackResult, server);
    }

    return withAnsweringServer(primaryResult, server);
  }

  /**
   * Look up a code in the primary provider, falling back to the secondary provider.
   *
   * @param {string} code
   * @returns {Promise<import('../core/types.js').Concept | null>}
   */
  async lookup(code) {
    try {
      const primaryConcept = await this._primaryProvider.lookup(code);
      if (primaryConcept) {
        return primaryConcept;
      }
    } catch (error) {
      this._warnFallback('lookup', error);
    }

    return this._fallbackProvider.lookup(code);
  }

  /**
   * Validate a code against the primary provider, falling back to the secondary provider.
   *
   * As for `lookup`, a code the primary provider knows is decided there: the
   * fallback cannot turn a code reported as inactive into a valid one.
   *
   * @param {string} code
   * @returns {Promise<{ valid: boolean, message?: string }>}
   */
  async validate(code) {
    try {
      const primaryResult = await this._primaryProvider.validate(code);
      if (primaryResult.valid || await this._primaryProvider.lookup(code)) {
        return primaryResult;
      }
    } catch (error) {
      this._warnFallback('validation', error);
    }

    return this._fallbackProvider.validate(code);
  }

  /**
   * Retrieve hierarchy parents and children from the primary or fallback provider.
   *
   * @param {string} code
   * @returns {Promise<{ parents: import('../core/types.js').Concept[], children: import('../core/types.js').Concept[] }>}
   */
  async getHierarchy(code) {
    try {
      const primaryHierarchy = await this._primaryProvider.getHierarchy(code);
      if ((primaryHierarchy.parents?.length || 0) > 0 || (primaryHierarchy.children?.length || 0) > 0) {
        return primaryHierarchy;
      }
    } catch (error) {
      this._warnFallback('hierarchy lookup', error);
    }

    return this._fallbackProvider.getHierarchy(code);
  }

  /** @internal */
  _warnFallback(operation, error) {
    console.warn(
      `[terminology] Primary provider "${this._primaryProvider.id}" failed during ${operation}; using fallback provider "${this._fallbackProvider.id}".`,
      error
    );
  }
}
