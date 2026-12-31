// Guard for the updates of the bpmn.io packages (docs/continuous-integration.md#dependabot).
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

const manifest = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8'));

it('names every peer of the package under devDependencies as well', () => {
  // Dependabot runs `npm install <package> --workspace=extension`. npm ignores peers
  // here (`legacy-peer-deps` in .npmrc), finds no entry for the package and stops with
  // "Cannot read properties of undefined (reading 'spec')".
  const onlyPeers = Object.keys(manifest.peerDependencies).filter(name => !manifest.devDependencies?.[name]);
  expect(onlyPeers, 'Dependabot cannot update a package that extension/package.json names only under ' +
    '"peerDependencies", because legacy-peer-deps makes npm ignore peers. Name it under "devDependencies" as well')
    .toEqual([]);
});
