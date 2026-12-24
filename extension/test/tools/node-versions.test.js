// Guard for the Node.js versions, after bpmn-extension-template
// (tools/test/node-versions.test.mjs), run by Vitest here.
//
// `devEngines.runtime` in the root package.json lists the Node.js majors to
// work with: npm stops on any other. CI must test exactly these, or the list
// would promise a version that no check runs on. This test fails when the
// places that name a Node.js version drift apart:
//
// - `devEngines.runtime` lists one caret range per major (`^24.0.0`), with
//   `onFail: error`;
// - `engines.node` is the open floor of that list (`>=24`);
// - the `node-version` matrix in validate.yml holds exactly these majors;
// - every other actions/setup-node step names one of them;
// - the dev container image is javascript-node:<one of them>.
//
// The workflows are read line by line, offline, without a YAML parser.
// See "Node.js versions" in CONTRIBUTING.md.
//
// Run: npx --workspace extension vitest run test/tools/node-versions.test.js
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'vitest';

const root = fileURLToPath(new URL('../../../', import.meta.url));
const read = (file) => readFileSync(join(root, file), 'utf8');

const WORKFLOWS = '.github/workflows';
const MATRIX_WORKFLOW = `${WORKFLOWS}/validate.yml`;
const MATRIX_VALUE = '${{ matrix.node-version }}';

// The majors of a `devEngines` list ("^22.12.0 || ^24.0.0" -> [22, 24]), or
// null for any other form: an open range such as ">=24" would allow a Node.js
// that no check runs on.
function enginesMajors(range) {
  const parts = String(range ?? '').split('||').map((p) => /^\s*\^(\d+)(?:\.\d+){0,2}\s*$/.exec(p)?.[1]);
  return parts.every(Boolean) ? parts.map(Number) : null;
}

const unquote = (value) => value.replace(/^(['"])(.*)\1$/, '$2');

// Every `node-version:` value in a workflow's text, as { line, value }.
function nodeVersions(text) {
  const found = [];
  text.split(/\r?\n/).forEach((line, i) => {
    const m = /^\s*(?:-\s+)?node-version\s*:\s*(.*?)\s*(?:#.*)?$/.exec(line);
    if (m) found.push({ line: i + 1, value: unquote(m[1]) });
  });
  return found;
}

// The number of actions/setup-node steps in a workflow's text.
const setupNodeCount = (text) => [...text.matchAll(/^\s*(?:-\s+)?uses\s*:\s*['"]?actions\/setup-node@/gm)].length;

// The majors in a one-line `node-version: [22, 24]` matrix, or null if a
// value is not a bare major.
function matrixMajors(value) {
  const list = /^\[([^\]]*)\]$/.exec(value)?.[1];
  if (list === undefined) return null;
  const values = list.split(',').map((v) => unquote(v.trim())).filter(Boolean);
  return values.length > 0 && values.every((v) => /^\d+$/.test(v)) ? values.map(Number) : null;
}

// The Node major of a devcontainers javascript-node (or typescript-node)
// image ("mcr.microsoft.com/devcontainers/javascript-node:24-bookworm" -> 24).
function imageMajor(image) {
  const m = /^mcr\.microsoft\.com\/devcontainers\/(?:java|type)script-node:(\d+)(?:-[\w.-]+)?$/.exec(image ?? '');
  return m ? Number(m[1]) : null;
}

const manifest = JSON.parse(read('package.json'));
const runtime = manifest.devEngines?.runtime;
const supported = enginesMajors(runtime?.version);
const workflows = readdirSync(join(root, WORKFLOWS))
  .filter((f) => /\.ya?ml$/.test(f))
  .sort()
  .map((f) => `${WORKFLOWS}/${f}`);

test('package.json devEngines lists the Node.js majors to work with', () => {
  assert.ok(supported, 'devEngines.runtime.version in package.json must list one caret range per major, e.g. "^24.0.0"');
  assert.deepEqual([runtime.name, runtime.onFail], ['node', 'error'], 'devEngines.runtime must be { name: "node", onFail: "error" }: npm then stops on another Node.js');
});

test('package.json engines.node is the open floor of devEngines', () => {
  const floor = /^>=(\d+(?:\.\d+){0,2})$/.exec(manifest.engines?.node ?? '')?.[1];
  assert.ok(floor, 'engines.node must read ">=<version>", e.g. ">=24"');
  const lowest = runtime.version.split('||')[0].trim().slice(1);
  assert.ok(`${lowest}.`.startsWith(`${floor}.`), `engines.node (>=${floor}) and the first range of devEngines (^${lowest}) must start at the same version`);
});

test('the matrix in validate.yml tests exactly the majors of devEngines', () => {
  const matrices = nodeVersions(read(MATRIX_WORKFLOW)).filter(({ value }) => value.startsWith('['));
  assert.equal(matrices.length, 1, `${MATRIX_WORKFLOW}: expected one matrix line \`node-version: [24]\``);
  const majors = matrixMajors(matrices[0].value);
  assert.ok(majors, `${MATRIX_WORKFLOW}:${matrices[0].line}: write the matrix on one line with bare majors, \`node-version: [24]\``);
  assert.deepEqual([...majors].sort(), [...supported].sort(), `${MATRIX_WORKFLOW}: the matrix and devEngines in package.json must name the same majors`);
});

test('every setup-node step uses a major of devEngines', () => {
  const problems = [];
  let steps = 0;
  let named = 0;
  for (const file of workflows) {
    const text = read(file);
    steps += setupNodeCount(text);
    for (const { line, value } of nodeVersions(text)) {
      if (file === MATRIX_WORKFLOW && (value === MATRIX_VALUE || value.startsWith('['))) {
        if (value === MATRIX_VALUE) named++;
        continue;
      }
      named++;
      if (!/^\d+$/.test(value) || !supported.includes(Number(value))) {
        problems.push(`${file}:${line}: node-version: ${value}`);
      }
    }
  }
  assert.ok(steps > 0, `no actions/setup-node step found under ${WORKFLOWS}/; is the pattern in this test still right?`);
  assert.equal(named, steps, 'every actions/setup-node step must set `node-version`, on a line of its own');
  assert.deepEqual(problems, [], `use a bare major of devEngines (${supported.join(', ')})`);
});

test('the dev container image uses a major of devEngines', () => {
  const image = /^\s*"image"\s*:\s*"([^"]*)"/m.exec(read('.devcontainer/devcontainer.json'))?.[1];
  const major = imageMajor(image);
  assert.ok(major, `.devcontainer/devcontainer.json: expected "image": "mcr.microsoft.com/devcontainers/javascript-node:<major>", found ${image ?? 'no image'}`);
  assert.ok(supported.includes(major), `.devcontainer/devcontainer.json: the image's Node major (${major}) is not in devEngines (${supported.join(', ')})`);
});

test('the readers accept the documented forms and reject others', () => {
  assert.deepEqual(enginesMajors('^22.12.0 || ^24.0.0'), [22, 24]);
  assert.deepEqual(enginesMajors('^24'), [24]);
  assert.equal(enginesMajors('>=24'), null);
  assert.equal(enginesMajors('^22.12 || >=24'), null);
  assert.equal(enginesMajors(undefined), null);

  assert.deepEqual(matrixMajors('[24]'), [24]);
  assert.deepEqual(matrixMajors("[22, '24']"), [22, 24]);
  assert.equal(matrixMajors("['24.x']"), null);
  assert.equal(matrixMajors('[]'), null);
  assert.equal(matrixMajors('24'), null);

  assert.deepEqual(nodeVersions("      node-version: '24' # LTS\n  - node-version: ${{ matrix.node-version }}\n"), [
    { line: 1, value: '24' },
    { line: 2, value: '${{ matrix.node-version }}' },
  ]);

  assert.equal(imageMajor('mcr.microsoft.com/devcontainers/javascript-node:24'), 24);
  assert.equal(imageMajor('mcr.microsoft.com/devcontainers/typescript-node:26-trixie'), 26);
  assert.equal(imageMajor('mcr.microsoft.com/devcontainers/javascript-node:latest'), null);
  assert.equal(imageMajor(undefined), null);
});
