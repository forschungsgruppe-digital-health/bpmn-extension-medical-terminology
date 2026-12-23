import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  collectPackageCodeSystemsFromGlob,
  collectPackageCodeSystemsFromModules,
  discoverPackageProviders
} from '../../src/services/PackageProviderDiscovery.js';

const codeSystem = (name, extra = {}) => ({
  resourceType: 'CodeSystem',
  id: name,
  url: `https://example.invalid/CodeSystem/${name}`,
  title: `Synthetic ${name}`,
  concept: [{ code: 'SYN', display: 'Synthetic concept' }],
  ...extra
});
const COLORS = codeSystem('colors');
const SHAPES = codeSystem('shapes');

afterEach(() => vi.restoreAllMocks());

describe('collectPackageCodeSystemsFromModules()', () => {
  it('assigns modules to the requested packages, including scoped and nested ones', () => {
    expect(collectPackageCodeSystemsFromModules({
      '/node_modules/example.colors/CodeSystem-colors.json': COLORS,
      'node_modules/@example/shapes/CodeSystem-shapes.json': SHAPES,
      '/node_modules/host/node_modules/example.colors/CodeSystem-more.json': codeSystem('more'),
      '/node_modules/not-requested/CodeSystem-x.json': codeSystem('x'),
      '/src/local/CodeSystem-y.json': codeSystem('y')
    }, ['example.colors', '@example/shapes', 'example.missing'])).toEqual({
      'example.colors': [COLORS, codeSystem('more')],
      '@example/shapes': [SHAPES],
      'example.missing': []
    });
  });

  it('keeps the first of two resources with the same canonical and skips resources without identity', () => {
    const duplicate = { ...COLORS, title: 'Duplicate' };

    expect(collectPackageCodeSystemsFromModules({
      '/node_modules/example.colors/CodeSystem-a.json': COLORS,
      '/node_modules/example.colors/CodeSystem-b.json': duplicate,
      '/node_modules/example.colors/CodeSystem-c.json': { resourceType: 'CodeSystem' }
    }, ['example.colors'])).toEqual({ 'example.colors': [COLORS] });
  });

  it('separates two installed versions of one package', () => {
    const next = codeSystem('colors', { version: '2.0.0' });

    expect(collectPackageCodeSystemsFromModules({
      '/node_modules/.pnpm/example.colors@1.0.0/node_modules/example.colors/CodeSystem-colors.json': COLORS,
      '/node_modules/.pnpm/example.colors@2.0.0/node_modules/example.colors/CodeSystem-colors.json': next
    }, ['example.colors@1.0.0', 'example.colors@2.0.0'])).toEqual({
      'example.colors@1.0.0': [COLORS],
      'example.colors@2.0.0': [next]
    });
  });
});

describe('collectPackageCodeSystemsFromGlob()', () => {
  it('returns nothing without a glob function', () => {
    expect(collectPackageCodeSystemsFromGlob(undefined)).toEqual({});
  });

  it('groups the eagerly imported files of all patterns by package', () => {
    const globFn = vi.fn(pattern => pattern.includes('@*')
      ? { '/node_modules/@example/shapes/CodeSystem-shapes.json': SHAPES }
      : {
        '/node_modules/example.colors/CodeSystem-colors.json': COLORS,
        '/vendor/CodeSystem-outside.json': codeSystem('outside')
      });

    expect(collectPackageCodeSystemsFromGlob(globFn)).toEqual({
      'example.colors': [COLORS],
      '@example/shapes': [SHAPES]
    });
    expect(globFn).toHaveBeenCalledWith('/node_modules/*/CodeSystem-*.json', { eager: true, import: 'default' });
  });

  it('queries only configured patterns and uses the package key of the metadata', () => {
    const globFn = vi.fn(() => ({ '/node_modules/example.colors/CodeSystem-colors.json': COLORS }));

    expect(collectPackageCodeSystemsFromGlob(globFn, {
      patterns: ['/custom/*.json'],
      metadata: { 'example.colors@1.0.0': { packageName: 'example.colors', version: '1.0.0' } }
    })).toEqual({ 'example.colors@1.0.0': [COLORS] });
    expect(globFn).toHaveBeenCalledTimes(1);
  });
});

describe('discoverPackageProviders()', () => {
  const packages = { 'example.colors': [COLORS], 'example.shapes': [SHAPES], '@other/colors': [codeSystem('other')] };
  const discoveredPackages = config => discoverPackageProviders(packages, config).map(provider => provider.packageName);

  it.each([
    ['everything by default', {}, ['example.colors', 'example.shapes', '@other/colors']],
    ['an exact name', { include: ['example.colors'] }, ['example.colors']],
    ['a wildcard, with the dot taken literally', { include: ['example.*'] }, ['example.colors', 'example.shapes']],
    ['a wildcard only for the whole name', { include: ['other/*', '*.color'] }, []],
    ['a wildcard in the scope', { include: ['@*/colors'] }, ['@other/colors']],
    ['exclude before include', { include: ['*'], exclude: ['example.*'] }, ['@other/colors']],
    ['nothing from an empty whitelist', { mode: 'whitelist', include: [] }, []],
    ['everything from an empty automatic include', { include: [] }, ['example.colors', 'example.shapes', '@other/colors']]
  ])('includes %s', (_label, config, expected) => {
    expect(discoveredPackages(config)).toEqual(expected);
  });

  it('leaves out excluded canonicals and warns when a package has nothing to search', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});

    expect(discoveredPackages({ include: ['example.*'], excludeSystemUris: [COLORS.url] })).toEqual(['example.shapes']);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('Package "example.colors" has no CodeSystem resources'));
  });

  it('applies a versioned package exclusion only to that version', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const exclusion = version => ({
      include: ['example.colors'],
      metadata: { 'example.colors': { version: '2.0.0' } },
      excludePackageCodeSystems: [{ packageName: 'example.colors', systemUri: COLORS.url, version }]
    });

    expect(discoveredPackages(exclusion('2.0.0'))).toEqual([]);
    expect(discoveredPackages(exclusion('1.0.0'))).toEqual(['example.colors']);
    expect(discoveredPackages(exclusion(undefined))).toEqual([]);
  });

  it('merges a package that is installed directly and transitively and says so', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const providers = discoverPackageProviders({
      'example.colors': [COLORS],
      'example.colors@1.0.0': [COLORS, SHAPES]
    }, {
      metadata: {
        'example.colors': { version: '1.0.0', directDependency: true, deduplicated: true },
        'example.colors@1.0.0': { packageName: 'example.colors', version: '1.0.0', transitiveDependency: true }
      }
    });

    expect(providers).toHaveLength(1);
    expect((await providers[0].search('synthetic')).concepts.map(concept => concept.system)).toEqual([COLORS.url, SHAPES.url]);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('installed directly and transitively'));
  });

  it('rejects component labels for an unknown package or code system', () => {
    expect(() => discoverPackageProviders(packages, { componentLabels: { missing: {} } }))
      .toThrow('Component labels reference unknown package "missing".');
    expect(() => discoverPackageProviders(packages, { componentLabels: { 'example.colors': { 'urn:x': 'X' } } }))
      .toThrow('unknown CodeSystem "urn:x" in package "example.colors"');
  });

  it('shows a component label in the provider name', () => {
    const [provider] = discoverPackageProviders(
      { 'example.colors': [COLORS] },
      { componentLabels: { 'example.colors': { [COLORS.url]: 'Colours' } } }
    );

    expect(provider.displayName).toBe('example.colors — Colours');
  });
});
