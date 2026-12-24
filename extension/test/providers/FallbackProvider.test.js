import { describe, expect, it, vi } from 'vitest';
import { FallbackProvider } from '../../src/providers/FallbackProvider.js';
import { StaticProvider } from '../../src/providers/StaticProvider.js';

function createProvider(overrides = {}) {
  return {
    id: 'provider',
    displayName: 'Provider',
    systemUri: 'http://example.com/system',
    capabilities: {
      search: true,
      lookup: true,
      hierarchy: false,
      validate: true
    },
    search: vi.fn(async () => ({ concepts: [], total: 0 })),
    lookup: vi.fn(async () => null),
    validate: vi.fn(async () => ({ valid: false, message: 'missing' })),
    getHierarchy: vi.fn(async () => ({ parents: [], children: [] })),
    ...overrides
  };
}

describe('FallbackProvider', () => {
  it('should return the primary search result when it has hits', async () => {
    const primary = createProvider({
      search: vi.fn(async () => ({ concepts: [{ code: 'A1' }], total: 1 }))
    });
    const fallback = createProvider();

    const provider = new FallbackProvider({
      id: 'dual-track',
      primaryProvider: primary,
      fallbackProvider: fallback
    });

    const result = await provider.search('a1');

    expect(result.concepts).toHaveLength(1);
    expect(fallback.search).not.toHaveBeenCalled();
  });

  it('should fall back to the secondary provider when the primary search is empty', async () => {
    const primary = createProvider();
    const fallback = createProvider({
      search: vi.fn(async () => ({ items: [{ code: 'B2' }], total: 1 }))
    });

    const provider = new FallbackProvider({
      id: 'dual-track',
      primaryProvider: primary,
      fallbackProvider: fallback
    });

    const result = await provider.search('b2');

    expect(result.items).toHaveLength(1);
    expect(fallback.search).toHaveBeenCalled();
  });

  it('should fall back to lookup and validate when the primary provider misses', async () => {
    const primary = createProvider();
    const fallback = createProvider({
      lookup: vi.fn(async () => ({ code: 'X1', display: 'Found' })),
      validate: vi.fn(async () => ({ valid: true }))
    });

    const provider = new FallbackProvider({
      id: 'dual-track',
      primaryProvider: primary,
      fallbackProvider: fallback
    });

    await expect(provider.lookup('X1')).resolves.toEqual({ code: 'X1', display: 'Found' });
    await expect(provider.validate('X1')).resolves.toEqual({ valid: true });
  });

  it.each([
    ['does not know its status', async () => ({ valid: true })],
    ['does not know it', async () => ({ valid: false, message: 'missing' })]
  ])('keeps a code inactive in the primary provider invalid when the fallback %s', async (_label, validate) => {
    const provider = new FallbackProvider({
      id: 'dual-track',
      primaryProvider: new StaticProvider('static', 'Static', 'http://example.com/system', [
        { code: 'OLD', display: 'Synthetic', active: false }
      ]),
      fallbackProvider: createProvider({ validate })
    });

    await expect(provider.validate('OLD'))
      .resolves.toEqual({ valid: false, message: 'Code OLD is inactive in static' });
  });

  it('warns operators when a primary lookup failure triggers the fallback', async () => {
    const primary = createProvider({
      lookup: vi.fn(async () => { throw new Error('primary unavailable'); })
    });
    const fallback = createProvider({
      lookup: vi.fn(async () => ({ code: 'X1', display: 'Found' }))
    });
    const provider = new FallbackProvider({
      id: 'dual-track',
      primaryProvider: primary,
      fallbackProvider: fallback
    });

    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    await expect(provider.lookup('X1')).resolves.toEqual({ code: 'X1', display: 'Found' });
    expect(warn).toHaveBeenCalledWith(
      expect.stringContaining('Primary provider "provider" failed during lookup'),
      expect.any(Error)
    );
    warn.mockRestore();
  });

  it('passes a cancelled primary search on without warning or fallback search', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});

    try {
      const controller = new AbortController();
      const aborted = Object.assign(new Error('Terminology request was cancelled.'), { kind: 'aborted' });
      const primary = createProvider({
        search: vi.fn(async () => {
          controller.abort();
          throw aborted;
        })
      });
      const fallback = createProvider({
        search: vi.fn(async () => ({ concepts: [{ code: 'B2' }], total: 1 }))
      });
      const provider = new FallbackProvider({
        id: 'dual-track',
        primaryProvider: primary,
        fallbackProvider: fallback
      });

      await expect(provider.search('b2', { signal: controller.signal }))
        .rejects.toMatchObject({ kind: 'aborted' });
      expect(fallback.search).not.toHaveBeenCalled();
      expect(warn).not.toHaveBeenCalled();

      // A custom primary may throw the raw AbortError, without `kind`.
      const rawController = new AbortController();
      const rawAbort = new DOMException('The operation was aborted.', 'AbortError');
      primary.search.mockImplementationOnce(async () => {
        rawController.abort();
        throw rawAbort;
      });

      await expect(provider.search('b2', { signal: rawController.signal })).rejects.toBe(rawAbort);
      expect(fallback.search).not.toHaveBeenCalled();
      expect(warn).not.toHaveBeenCalled();
    } finally {
      warn.mockRestore();
    }
  });

  it('still falls back with a warning when the primary search fails', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});

    try {
      const primary = createProvider({
        search: vi.fn(async () => { throw new Error('primary unavailable'); })
      });
      const fallback = createProvider({
        search: vi.fn(async () => ({ concepts: [{ code: 'B2' }], total: 1 }))
      });
      const provider = new FallbackProvider({
        id: 'dual-track',
        primaryProvider: primary,
        fallbackProvider: fallback
      });

      await expect(provider.search('b2', { signal: new AbortController().signal }))
        .resolves.toEqual({ concepts: [{ code: 'B2' }], total: 1 });
      expect(warn).toHaveBeenCalledWith(
        expect.stringContaining('Primary provider "provider" failed during search'),
        expect.any(Error)
      );
    } finally {
      warn.mockRestore();
    }
  });

  it('reports remoteSearch when the primary or the fallback provider queries a server', () => {
    const local = () => createProvider();
    const server = () => createProvider({ sourceType: 'api' });
    const nestedRemote = () => createProvider({ remoteSearch: true });

    const create = (primaryProvider, fallbackProvider) => new FallbackProvider({
      id: 'dual-track',
      primaryProvider,
      fallbackProvider
    });

    expect(create(local(), server()).remoteSearch).toBe(true);
    expect(create(server(), local()).remoteSearch).toBe(true);
    expect(create(local(), nestedRemote()).remoteSearch).toBe(true);
    expect(create(local(), createProvider({ sourceType: 'package' })).remoteSearch).toBe(false);
    // The flag does not turn the provider into an 'api' provider.
    expect(create(local(), server()).sourceType).toBeUndefined();
  });

  it('returns the fallback page when its provider hid every item of it', async () => {
    const primary = createProvider();
    const fallbackResult = { concepts: [], total: 1831, filteredOut: 15 };
    const fallback = createProvider({
      search: vi.fn(async () => fallbackResult)
    });

    const provider = new FallbackProvider({
      id: 'dual-track',
      primaryProvider: primary,
      fallbackProvider: fallback
    });

    await expect(provider.search('synthetic')).resolves.toBe(fallbackResult);
  });

  it('should reject mismatched system URIs', () => {
    const primary = createProvider({ systemUri: 'http://example.com/a' });
    const fallback = createProvider({ systemUri: 'http://example.com/b' });

    expect(() => new FallbackProvider({
      id: 'dual-track',
      primaryProvider: primary,
      fallbackProvider: fallback
    })).toThrow('same systemUri');
  });

  it('offers an operation when either provider supports it', () => {
    const provider = new FallbackProvider({
      id: 'dual-track',
      primaryProvider: createProvider({ capabilities: { search: true, lookup: false, hierarchy: false, validate: false } }),
      fallbackProvider: createProvider({ capabilities: { search: false, lookup: true, hierarchy: true } })
    });

    expect(provider.capabilities).toEqual({ search: true, lookup: true, hierarchy: true, validate: false });
  });

  it('takes the version of the primary provider before the one of the fallback', () => {
    const create = (primaryVersion, fallbackVersion) => new FallbackProvider({
      id: 'dual-track',
      primaryProvider: createProvider({ version: primaryVersion }),
      fallbackProvider: createProvider({ version: fallbackVersion })
    });

    expect(create('1', '2').version).toBe('1');
    expect(create(undefined, '2').version).toBe('2');
  });

  it('needs two providers', () => {
    expect(() => new FallbackProvider({ id: 'x', primaryProvider: createProvider() }))
      .toThrow('requires both primaryProvider and fallbackProvider');
  });

  it.each([
    ['parents', { parents: [{ code: 'P' }], children: [] }],
    ['children', { parents: [], children: [{ code: 'C' }] }]
  ])('uses the primary hierarchy when it has %s', async (_label, hierarchy) => {
    const fallback = createProvider();
    const provider = new FallbackProvider({
      id: 'dual-track',
      primaryProvider: createProvider({ getHierarchy: vi.fn(async () => hierarchy) }),
      fallbackProvider: fallback
    });

    await expect(provider.getHierarchy('X1')).resolves.toBe(hierarchy);
    expect(fallback.getHierarchy).not.toHaveBeenCalled();
  });

  it.each([
    ['is empty', async () => ({ parents: [], children: [] }), 0],
    ['fails', async () => { throw new Error('primary unavailable'); }, 1]
  ])('asks the fallback for the hierarchy when the primary one %s', async (_label, getHierarchy, warnings) => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const hierarchy = { parents: [{ code: 'P' }], children: [] };
    const provider = new FallbackProvider({
      id: 'dual-track',
      primaryProvider: createProvider({ getHierarchy }),
      fallbackProvider: createProvider({ getHierarchy: vi.fn(async () => hierarchy) })
    });

    await expect(provider.getHierarchy('X1')).resolves.toBe(hierarchy);
    expect(warn).toHaveBeenCalledTimes(warnings);
    warn.mockRestore();
  });

  it('validates with the fallback when the primary validation fails', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const provider = new FallbackProvider({
      id: 'dual-track',
      primaryProvider: createProvider({ validate: async () => { throw new Error('primary unavailable'); } }),
      fallbackProvider: createProvider({ validate: async () => ({ valid: true }) })
    });

    await expect(provider.validate('X1')).resolves.toEqual({ valid: true });
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('failed during validation'), expect.any(Error));
    warn.mockRestore();
  });
});
