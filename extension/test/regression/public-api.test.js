import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import {
  describeDeclaredExports,
  describeModdleDescriptor,
  describeRuntimeExports
} from '../helpers/public-api-surface.js';

/**
 * Contract test of the published API: every subpath of the package.json
 * `exports` map, its runtime exports and its type declarations.
 *
 * A diff in __snapshots__/public-api.txt is an API change. Additions are a
 * `feat:`; a removed or renamed export or member is a breaking change and
 * needs a `!` commit and human sign-off. After that decision, update it with
 * `npx vitest run test/regression/public-api.test.js -u` in `extension/`.
 */

// These two peer dependencies use extensionless imports that only a bundler
// resolves (see package-consumer.integration.test.js).
vi.mock('bpmn-js-properties-panel', () => ({ useService: () => undefined }));
vi.mock('@bpmn-io/properties-panel/preact/hooks', () => import('preact/hooks'));

const PACKAGE_DIR = resolve(import.meta.dirname, '../..');
const pkg = JSON.parse(readFileSync(resolve(PACKAGE_DIR, 'package.json'), 'utf8'));

async function describeTarget(specifier, target) {
  const filePath = resolve(PACKAGE_DIR, target);
  expect(existsSync(filePath), `${specifier} points to the missing file ${target}`).toBe(true);

  if (target.endsWith('.d.ts')) return describeDeclaredExports(filePath);
  if (target.endsWith('.json')) return describeModdleDescriptor(JSON.parse(readFileSync(filePath, 'utf8')));
  if (target.endsWith('.css')) return ['stylesheet'];

  // Import through the exports map, as a consumer does.
  return describeRuntimeExports(await import(/* @vite-ignore */ specifier));
}

async function describePackage() {
  const describedBy = new Map();
  const sections = [
    `bin: ${Object.keys(pkg.bin).join(', ')}`,
    `main: ${pkg.main}`,
    `types: ${pkg.types}`
  ];

  for (const [subpath, entry] of Object.entries(pkg.exports)) {
    const specifier = pkg.name + subpath.slice(1);
    const conditions = typeof entry === 'string' ? { default: entry } : entry;

    for (const [condition, target] of Object.entries(conditions)) {
      const lines = describedBy.has(target)
        ? [`same as "${describedBy.get(target)}"`]
        : await describeTarget(specifier, target);
      if (!describedBy.has(target)) describedBy.set(target, `${subpath} [${condition}]`);
      sections.push(`\n## ${subpath} [${condition}] -> ${target}\n${lines.join('\n')}`);
    }
  }

  return `${sections.join('\n')}\n`;
}

// The first import loads the whole package with its bundled code systems.
describe('public API surface', { timeout: 30_000 }, () => {
  it('matches the reviewed snapshot for every subpath of the exports map', async () => {
    await expect(await describePackage()).toMatchFileSnapshot('./__snapshots__/public-api.txt');
  });

  it('declares a type for every runtime export of the main entry and the Vite plugin', async () => {
    for (const subpath of ['.', './vite']) {
      const { types, default: target } = pkg.exports[subpath];
      const declared = describeDeclaredExports(resolve(PACKAGE_DIR, types))
        .map(line => line.split(' ')[1])
        .concat('default');
      const runtime = Object.keys(await import(/* @vite-ignore */ pkg.name + subpath.slice(1)));

      expect(runtime.filter(name => !declared.includes(name)), `${target} without a declaration`).toEqual([]);
    }
  });

  it('declares no value that the main entry does not export', async () => {
    const runtime = Object.keys(await import(/* @vite-ignore */ pkg.name));
    const declaredValues = describeDeclaredExports(resolve(PACKAGE_DIR, pkg.types))
      .filter(line => /^(class|const|function) /.test(line))
      .map(line => line.split(' ')[1]);

    expect(declaredValues.filter(name => !runtime.includes(name))).toEqual([]);
  });
});
