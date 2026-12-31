import { afterEach, describe, expect, it } from 'vitest';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import {
  compareVersionsDescending,
  nodeVersions,
  publishedVersions,
  renderMatrix
} from '../../../tools/generate-version-matrix.mjs';

const tempDirs = [];

afterEach(() => {
  for (const dir of tempDirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

describe('published version matrix', () => {
  it('includes only releases and release candidates from public registries', () => {
    expect(publishedVersions(
      { versions: { '0.0.0-stage': { stub: true }, '1.0.0-rc.1': {}, '1.0.0-beta.1': {} } },
      [ { name: '1.0.0-rc.1' }, { name: '0.10.0' }, { name: '1.0.0-alpha.1' } ],
      'public'
    )).toEqual({
      '1.0.0-rc.1': [ 'npm', 'GitHub Packages' ],
      '0.10.0': [ 'GitHub Packages' ]
    });
  });

  it('excludes versions of a private GitHub package even when they are published', () => {
    expect(publishedVersions(
      { versions: { '1.0.0-rc.1': {} } },
      [ { name: '1.0.0-rc.1' }, { name: '1.0.0-rc.2' }, { name: '0.10.0' } ],
      'private'
    )).toEqual({ '1.0.0-rc.1': [ 'npm' ] });
  });

  it('rejects unknown visibility instead of assuming the package is public', () => {
    expect(() => publishedVersions({ versions: {} }, [], 'unknown')).toThrow('visibility');
  });

  it('sorts releases and prereleases in descending semver order', () => {
    const versions = [ '0.1.9', '1.0.0-rc.2', '1.0.0', '1.0.0-rc.10', '0.10.0', '1.0.0-rc' ];
    expect(versions.sort(compareVersionsDescending)).toEqual([
      '1.0.0', '1.0.0-rc.10', '1.0.0-rc.2', '1.0.0-rc', '0.10.0', '0.1.9'
    ]);
  });

  it('names every Node.js major that CI tests', () => {
    const gate = versions => [
      `        node-version: ${versions}`,
      '          node-version: ${{ matrix.node-version }}',
      '          node-version: 24'
    ].join('\n');
    expect(nodeVersions(gate('[22, 24]'))).toBe('Node 22, 24');
    expect(nodeVersions(gate("['22.13.0', '24']"))).toBe('Node 22, 24');
    // The releases so far were tested on one version.
    expect(nodeVersions(gate('[24]'))).toBe('Node 24');
    expect(nodeVersions('jobs: {}')).toBe('Not declared');
  });

  it('disables edit links and omits maintainer CLI instructions from consumer markdown', () => {
    const dir = mkdtempSync(join(tmpdir(), 'version-matrix-'));
    tempDirs.push(dir);
    const snapshot = join(dir, 'published-versions.json');
    writeFileSync(snapshot, JSON.stringify({ '1.0.0-rc.2': [ 'npm' ] }));

    const rendered = renderMatrix(snapshot, (_tag, label) => ({
      version: '1.0.0-rc.2',
      source: label,
      namespace: 'mt: https://example.org/ns/v1',
      peers: 'bpmn-js >=15.0.0',
      tested: 'bpmn-js 18.14.0',
      node: 'Node 24'
    }));

    expect(rendered).toContain('editUrl: false');
    expect(rendered).not.toContain('--refresh');
    expect(rendered).toContain('blob/main/docs/releasing.md#refresh-the-version-matrix)');
    expect(rendered).toContain('A newer version can already be on npm.');
    expect(rendered).toContain('bpmn-extension-medical-terminology dist-tags`');
  });
});
