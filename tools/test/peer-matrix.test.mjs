// The lowest supported bpmn.io versions (tools/peer-matrix.mjs), which the job
// `lowest-peers` of validate.yml installs before it runs the tests.
//
// The cases build scratch trees: what is installed here does not matter.
//
// Run: npm run test:tools
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { COMPANIONS, PACKAGE_DIR, ROOT, checkInstalled, copiesOf, floorsOf, lowestOf, manifestFrom } from '../peer-matrix.mjs';

const PEERS = { '@bpmn-io/properties-panel': '>=3.35.1', 'bpmn-js': '>=18.9.1' };

// A repository with the workspace extension/ and the given packages, as
// `path below the root` -> version (or a whole manifest).
function tree(packages, peerDependencies = PEERS) {
  const root = mkdtempSync(join(tmpdir(), 'peer-matrix-'));
  const write = (file, json) => {
    mkdirSync(dirname(join(root, file)), { recursive: true });
    writeFileSync(join(root, file), JSON.stringify(json));
  };
  write('package.json', { workspaces: [PACKAGE_DIR, 'demo'] });
  write(`${PACKAGE_DIR}/package.json`, { peerDependencies });
  write('demo/package.json', {});
  for (const [path, manifest] of Object.entries(packages)) {
    write(`${path}/package.json`, typeof manifest === 'string' ? { version: manifest } : manifest);
  }
  return root;
}

const BPMN_JS = { version: '18.9.1', dependencies: { 'diagram-js': '^15.4.0' } };
const LOWEST = {
  'node_modules/@bpmn-io/properties-panel': '3.35.1',
  'node_modules/bpmn-js': BPMN_JS,
  'node_modules/diagram-js': '15.4.0'
};

function mismatchesOf(packages, peerDependencies) {
  const root = tree(packages, peerDependencies);
  try {
    return checkInstalled(root).mismatches;
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

test('the floors are the lowest versions of the peer ranges', () => {
  assert.deepEqual(floorsOf({ peerDependencies: PEERS }), { '@bpmn-io/properties-panel': '3.35.1', 'bpmn-js': '18.9.1' });
  // A changed range changes what is installed and checked.
  assert.deepEqual(floorsOf({ peerDependencies: { 'bpmn-js': '>=14.0.0' } }), { 'bpmn-js': '14.0.0' });
});

test('a range without a floor is an error, not a guess', () => {
  for (const range of ['^18.9.1', '>=18', '>=18.9.1 <19', '*', '18.x', '>=18.9.1 || >=19.0.0', '>18.9.1']) {
    assert.throws(() => floorsOf({ peerDependencies: { 'bpmn-js': range } }), /peer "bpmn-js": the range ".*" is not of the form/, range);
  }
  assert.throws(() => floorsOf({}), /no peerDependencies/);
  assert.throws(() => floorsOf({ peerDependencies: {} }), /no peerDependencies/);
});

test('the lowest version of a dependency range', () => {
  for (const range of ['^15.4.0', '~15.4.0', '>=15.4.0', '15.4.0', ' ^15.4.0 ']) assert.equal(lowestOf('diagram-js', range), '15.4.0', range);
  for (const range of [undefined, '', '*', '^15', '^15.4.0 || ^16.0.0', 'latest']) {
    assert.throws(() => lowestOf('diagram-js', range), /"diagram-js": no lowest version in the range/, String(range));
  }
});

test('the peers of this repository have floors, and their companions a peer', () => {
  const floors = floorsOf(JSON.parse(readFileSync(join(ROOT, PACKAGE_DIR, 'package.json'), 'utf8')));
  assert.deepEqual(Object.keys(floors).sort(), ['@bpmn-io/properties-panel', 'bpmn-js', 'bpmn-js-properties-panel']);
  for (const peer of Object.values(COMPANIONS)) assert.ok(peer in floors, peer);
});

test('the lowest versions at the root pass, and the report names what is loaded', () => {
  const root = tree(LOWEST);
  try {
    assert.deepEqual(checkInstalled(root), {
      expected: { '@bpmn-io/properties-panel': '3.35.1', 'bpmn-js': '18.9.1', 'diagram-js': '15.4.0' },
      loaded: {
        '@bpmn-io/properties-panel': join('node_modules', '@bpmn-io', 'properties-panel'),
        'bpmn-js': join('node_modules', 'bpmn-js'),
        'diagram-js': join('node_modules', 'diagram-js')
      },
      mismatches: []
    });
    assert.equal(manifestFrom('bpmn-js', join(root, PACKAGE_DIR)), join(root, 'node_modules', 'bpmn-js', 'package.json'));
    assert.equal(manifestFrom('dmn-js', join(root, PACKAGE_DIR)), null);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('the locked, newer versions fail', () => {
  const gaps = mismatchesOf({
    'node_modules/@bpmn-io/properties-panel': '3.61.0',
    'node_modules/bpmn-js': { version: '18.33.1', dependencies: { 'diagram-js': '^15.30.0' } },
    'node_modules/diagram-js': '15.30.1'
  });
  assert.deepEqual(gaps, [
    '@bpmn-io/properties-panel: extension/ loads 3.61.0, expected 3.35.1',
    'bpmn-js: extension/ loads 18.33.1, expected 18.9.1',
    'diagram-js: extension/ loads 15.30.1, expected 15.30.0, the lowest version bpmn-js@18.33.1 allows'
  ]);
});

test('a newer copy that npm installed for the workspace fails, although the root holds the lowest', () => {
  // What `npm install --no-save bpmn-js@18.9.1` at the root alone leads to.
  const gaps = mismatchesOf({ ...LOWEST, [`${PACKAGE_DIR}/node_modules/bpmn-js`]: { version: '18.33.1', dependencies: { 'diagram-js': '^15.4.0' } } });
  assert.deepEqual(gaps, ['bpmn-js: extension/ loads 18.33.1, expected 18.9.1']);
});

test('a second copy fails wherever it lies', () => {
  for (const path of ['demo/node_modules/bpmn-js', 'node_modules/bpmn-js-properties-panel/node_modules/bpmn-js', 'node_modules/bpmn-js/node_modules/diagram-js']) {
    const gaps = mismatchesOf({ ...LOWEST, [path]: '18.33.1' });
    assert.equal(gaps.length, 1, JSON.stringify(gaps));
    assert.match(gaps[0], /^(bpmn-js|diagram-js): a second copy, 18\.33\.1, in /, path);
    assert.ok(gaps[0].endsWith(join(...path.split('/'))), gaps[0]);
  }
  // The same version twice is one version.
  assert.deepEqual(mismatchesOf({ ...LOWEST, 'demo/node_modules/bpmn-js': '18.9.1' }), []);
});

test('a missing peer, a newer companion and a peer without the companion fail', () => {
  const { 'node_modules/diagram-js': _, ...withoutCompanion } = LOWEST;
  assert.deepEqual(mismatchesOf(withoutCompanion), ['diagram-js: extension/ loads nothing, expected 15.4.0, the lowest version bpmn-js@18.9.1 allows']);
  assert.deepEqual(mismatchesOf({ ...LOWEST, 'node_modules/diagram-js': '15.31.0' }),
    ['diagram-js: extension/ loads 15.31.0, expected 15.4.0, the lowest version bpmn-js@18.9.1 allows']);
  assert.deepEqual(mismatchesOf({ ...LOWEST, 'node_modules/bpmn-js': '18.9.1' }),
    ['"diagram-js": no lowest version in the range "undefined" of bpmn-js@18.9.1']);
  const { 'node_modules/bpmn-js': __, ...withoutPeer } = LOWEST;
  assert.deepEqual(mismatchesOf(withoutPeer), ['bpmn-js: extension/ loads nothing, expected 18.9.1']);
  assert.deepEqual(mismatchesOf({ 'node_modules/@bpmn-io/properties-panel': '3.35.1' }, { '@bpmn-io/properties-panel': '>=3.35.1' }),
    ['diagram-js: its peer "bpmn-js" is no peer dependency of extension/package.json']);
});

test('copies are found in scopes and below other packages, not behind hidden directories', () => {
  const root = tree({ ...LOWEST, 'node_modules/.cache/node_modules/bpmn-js': '1.0.0', 'node_modules/a/node_modules/@bpmn-io/properties-panel': '3.0.0' });
  try {
    assert.deepEqual(copiesOf(['bpmn-js', '@bpmn-io/properties-panel'], root).map(({ path, version }) => `${path}@${version}`).sort(), [
      `${join('node_modules', '@bpmn-io', 'properties-panel')}@3.35.1`,
      `${join('node_modules', 'a', 'node_modules', '@bpmn-io', 'properties-panel')}@3.0.0`,
      `${join('node_modules', 'bpmn-js')}@18.9.1`
    ]);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
