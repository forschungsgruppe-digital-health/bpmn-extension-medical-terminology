import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  discoverTerminologyPackageFiles,
  loadTerminologyPackageRegistry
} from '../../src/build-time/package-discovery.js';

// How build-time discovery finds, filters and reports installed packages, on
// synthetic packages in a temporary project.

const COLORS_URL = 'https://example.invalid/CodeSystem/colors';
const SHAPES_URL = 'https://example.invalid/CodeSystem/shapes';

let root;
let warn;

beforeEach(() => {
  root = realpathSync(mkdtempSync(join(tmpdir(), 'fdh-terminology-resolution-')));
  warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
  write('package.json', { name: 'consumer-app', dependencies: { 'example.terminology': '1.0.0' } });
});

afterEach(() => {
  vi.restoreAllMocks();
  rmSync(root, { recursive: true, force: true });
});

function write(path, content) {
  mkdirSync(dirname(join(root, path)), { recursive: true });
  writeFileSync(join(root, path), typeof content === 'string' ? content : JSON.stringify(content));
}

function installPackage(directory, name, packageJson = {}) {
  write(`${directory}/package.json`, { name, version: '1.0.0', ...packageJson });
  write(`${directory}/CodeSystem-colors.json`, { resourceType: 'CodeSystem', url: COLORS_URL });
  write(`${directory}/CodeSystem-shapes.json`, { resourceType: 'CodeSystem', url: SHAPES_URL });
}

const discover = options => discoverTerminologyPackageFiles({ root, includeTransitiveFrom: [], ...options });
const warnings = () => warn.mock.calls.map(([message]) => message).join('\n');

describe('build-time package resolution', () => {
  it('finds a package whose exports hide package.json and that has no main file', () => {
    installPackage('node_modules/example.terminology', 'example.terminology', { exports: {} });

    expect(discover({ packages: ['example.terminology'] })[0].packageDir)
      .toBe(join(root, 'node_modules/example.terminology'));
  });

  it('finds a package that is hoisted above the project root', () => {
    installPackage('node_modules/example.terminology', 'example.terminology', { exports: {} });
    write('apps/host/package.json', { name: 'host' });

    expect(discover({ root: join(root, 'apps/host'), packages: ['example.terminology'] })[0].packageDir)
      .toBe(join(root, 'node_modules/example.terminology'));
  });

  it('finds a selected package that only a transitive root depends on', () => {
    write('node_modules/bundle/package.json', { name: 'bundle', version: '1.0.0' });
    installPackage('node_modules/bundle/node_modules/example.terminology', 'example.terminology');

    expect(discover({ packages: ['example.terminology'], includeTransitiveFrom: ['missing', 'bundle'] })[0].packageDir)
      .toBe(join(root, 'node_modules/bundle/node_modules/example.terminology'));
  });

  it('warns about a package it cannot resolve and continues with the others', () => {
    installPackage('node_modules/example.terminology', 'example.terminology');

    expect(discover({ packages: ['example.missing', 'example.terminology'] }).map(entry => entry.packageName))
      .toEqual(['example.terminology']);
    expect(warnings()).toContain('Could not resolve package "example.missing" - skipping.');
  });

  it('warns about a package without code systems', () => {
    write('node_modules/example.empty/package.json', { name: 'example.empty', version: '1.0.0' });

    expect(discover({ packages: ['example.empty'] })).toEqual([]);
    expect(warnings()).toContain('No CodeSystem resources found in "example.empty" - skipping.');
  });

  it('falls back to the file names when the FHIR package index is damaged', () => {
    installPackage('node_modules/example.terminology', 'example.terminology');
    write('node_modules/example.terminology/.index.json', '{ not json');

    expect([...discover({ packages: ['example.terminology'] })[0].resourceFiles].sort())
      .toEqual(['CodeSystem-colors.json', 'CodeSystem-shapes.json']);
    expect(warnings()).toContain('Could not read FHIR package index');
  });
});

describe('build-time resource filters', () => {
  beforeEach(() => installPackage('node_modules/example.terminology', 'example.terminology'));

  const filesWith = filter => [...discover({ packages: { 'example.terminology': filter } })[0].resourceFiles].sort();

  it.each([
    ['files', { files: ['CodeSystem-colors.json'] }, ['CodeSystem-colors.json']],
    ['include', { include: [COLORS_URL] }, ['CodeSystem-colors.json']],
    ['exclude', { exclude: [COLORS_URL] }, ['CodeSystem-shapes.json']],
    ['include all with exclude', { include: ['*'], exclude: [SHAPES_URL] }, ['CodeSystem-colors.json']]
  ])('selects resources by %s', (_label, filter, expected) => {
    expect(filesWith(filter)).toEqual(expected);
  });

  it('fails on a filter that names nothing in the package, instead of silently shipping less', () => {
    expect(() => filesWith({ files: ['CodeSystem-missing.json'] })).toThrow('Resource file "CodeSystem-missing.json" not found');
    expect(() => filesWith({ include: ['https://example.invalid/missing'] })).toThrow('Resource selector "https://example.invalid/missing" not found');
    expect(() => filesWith({ exclude: ['https://example.invalid/missing'] })).toThrow('not found in package "example.terminology"');
  });

  it('rejects the ambiguous short form of a filter', () => {
    expect(() => filesWith([COLORS_URL])).toThrow('must use the "include" keyword');
  });
});

describe('automatic discovery of project dependencies', () => {
  const autoDiscover = options => loadTerminologyPackageRegistry({
    root, includeTransitiveFrom: [], allowedPackageNames: null, ...options
  });

  it('loads terminology packages, follows their dependencies and ignores other packages', () => {
    installPackage('node_modules/example.terminology', 'example.terminology', { dependencies: { 'example.nested': '1.0.0' } });
    installPackage('node_modules/example.nested', 'example.nested', { title: ' Nested terminology ' });
    write('package.json', {
      name: 'consumer-app',
      dependencies: { 'example.terminology': '1.0.0', 'not-installed': '1.0.0' },
      devDependencies: { 'plain-library': '1.0.0' }
    });
    write('node_modules/plain-library/package.json', { name: 'plain-library', version: '1.0.0' });

    const { packages, metadata } = autoDiscover();

    expect(Object.keys(packages)).toEqual(['example.terminology', 'example.nested']);
    expect(packages['example.nested'].map(resource => resource.url).sort()).toEqual([COLORS_URL, SHAPES_URL]);
    expect(metadata['example.nested']).toEqual({ packageName: 'example.nested', title: 'Nested terminology', version: '1.0.0' });
  });

  it('honours the exclusion list, the allow list and a disabled discovery', () => {
    installPackage('node_modules/example.terminology', 'example.terminology');

    expect(autoDiscover({ exclude: ['example.terminology'] }).packages).toEqual({});
    expect(autoDiscover({ allowedPackageNames: ['other'] }).packages).toEqual({});
    expect(autoDiscover({ autoDiscover: false }).packages).toEqual({});
  });

  it('marks a package that is both a direct and a transitive dependency', () => {
    installPackage('node_modules/example.terminology', 'example.terminology', { dependencies: { 'example.nested': '1.0.0' } });
    installPackage('node_modules/example.nested', 'example.nested');
    write('package.json', { name: 'consumer-app', dependencies: { 'example.terminology': '1.0.0', 'example.nested': '1.0.0' } });

    expect(autoDiscover().metadata['example.nested'])
      .toMatchObject({ directDependency: true, transitiveDependency: true, deduplicated: true });
  });

  it('survives an unreadable project manifest', () => {
    write('package.json', '{ not json');

    expect(autoDiscover()).toEqual({ packages: {}, metadata: {} });
    expect(warnings()).toContain('Could not read package dependencies');
  });
});
