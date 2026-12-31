#!/usr/bin/env node
// The lowest supported bpmn.io versions (job `lowest-peers` in validate.yml).
//
// `peerDependencies` in extension/package.json promises a floor for every
// peer (`"bpmn-js": ">=18.9.1"`). The lockfile holds newer versions, so the
// other jobs never run the floor. This tool installs it and proves that it is
// what `extension/` loads:
//
//   node tools/peer-matrix.mjs list      print the floors, one npm spec a line
//   node tools/peer-matrix.mjs install   npm install --no-save the floors, then check
//   node tools/peer-matrix.mjs check     compare node_modules with the floors
//
// The floors are read from `peerDependencies`, so a changed range is tested
// without a change here. With them goes the lowest diagram-js the installed
// bpmn-js allows (`COMPANIONS`): it is no peer, but bpmn-js takes any newer one.
//
// `install` changes node_modules only (`--no-save`), not package.json or the
// lockfile; `npm ci --legacy-peer-deps` brings the locked versions back.
// `check` fails when `extension/` would load another version, and when a
// second copy of a peer lies anywhere in node_modules: `extension` and `demo`
// ask for newer versions in their own dependencies, and npm may install these
// beside the floor, which the tests would then run without notice.
//
// The exit code is the decision: 0 means the floors are installed.
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
/** The published package, relative to the root. Its tests run on the floors. */
export const PACKAGE_DIR = 'extension';
/** Dependency of a peer that is pinned to the lowest version this peer allows. */
export const COMPANIONS = { 'diagram-js': 'bpmn-js' };

const VERSION = String.raw`(\d+\.\d+\.\d+)`;
const FLOOR = new RegExp(`^>=${VERSION}$`);
const LOWEST = new RegExp(`^(?:\\^|~|>=)?${VERSION}$`);

const readJson = (file) => JSON.parse(readFileSync(file, 'utf8'));

/**
 * The lowest version of every peer range.
 *
 * @param {{ peerDependencies?: Record<string, string> }} pkg
 * @return {Record<string, string>} peer name to exact version
 */
export function floorsOf(pkg) {
  const peers = Object.entries(pkg.peerDependencies ?? {});
  if (!peers.length) throw new Error('no peerDependencies to read the lowest versions from');
  return Object.fromEntries(peers.map(([name, range]) => {
    const floor = FLOOR.exec(range)?.[1];
    // Any other form (`^1.2.3 || ^2.0.0`, `*`) has no floor this tool can name.
    if (!floor) throw new Error(`peer "${name}": the range "${range}" is not of the form ">=1.2.3"`);
    return [name, floor];
  }));
}

/**
 * The lowest version a dependency range allows (`^15.4.0` -> `15.4.0`).
 *
 * @param {string} name
 * @param {string | undefined} range
 * @return {string}
 */
export function lowestOf(name, range) {
  const lowest = LOWEST.exec(String(range ?? '').trim())?.[1];
  if (!lowest) throw new Error(`"${name}": no lowest version in the range "${range}"`);
  return lowest;
}

/**
 * The package.json a bare import of `name` from `dir` leads to, found as
 * Node.js finds it: the nearest node_modules on the way up.
 *
 * @param {string} name
 * @param {string} dir
 * @return {string | null}
 */
export function manifestFrom(name, dir) {
  for (let at = resolve(dir); ; at = dirname(at)) {
    const file = join(at, 'node_modules', name, 'package.json');
    if (existsSync(file)) return file;
    if (dirname(at) === at) return null;
  }
}

/**
 * Every copy of the named packages in the node_modules of the root and of the
 * workspaces, at any depth. Symbolic links (the workspaces themselves) are not
 * followed.
 *
 * @param {string[]} names
 * @param {string} root
 * @return {{ name: string, version: string | null, path: string }[]}
 */
export function copiesOf(names, root) {
  const found = [];
  const dirs = (dir) => {
    try {
      return readdirSync(dir, { withFileTypes: true }).filter((entry) => entry.isDirectory()).map((entry) => entry.name);
    } catch {
      return [];
    }
  };
  const visit = (packageDir) => {
    const modules = join(packageDir, 'node_modules');
    for (const entry of dirs(modules)) {
      if (entry.startsWith('.')) continue;
      const packages = entry.startsWith('@') ? dirs(join(modules, entry)).map((scoped) => `${entry}/${scoped}`) : [entry];
      for (const name of packages) {
        const dir = join(modules, name);
        if (names.includes(name)) {
          let version = null;
          try {
            version = readJson(join(dir, 'package.json')).version ?? null;
          } catch {
            // Not a package: reported without a version.
          }
          found.push({ name, version, path: relative(root, dir) });
        }
        visit(dir);
      }
    }
  };
  for (const workspace of ['.', ...(readJson(join(root, 'package.json')).workspaces ?? [])]) visit(join(root, workspace));
  return found;
}

/**
 * Compare what is installed below `root` with the floors.
 *
 * @param {string} [root]
 * @return {{ expected: Record<string, string>, loaded: Record<string, string>, mismatches: string[] }}
 *   `loaded` names the directory each package is loaded from, relative to the root.
 */
export function checkInstalled(root = ROOT) {
  const packageDir = join(root, PACKAGE_DIR);
  const expected = floorsOf(readJson(join(packageDir, 'package.json')));
  const loaded = {};
  const mismatches = [];
  const installed = (name) => {
    const file = manifestFrom(name, packageDir);
    if (!file) return null;
    loaded[name] = relative(root, dirname(file));
    return readJson(file);
  };

  for (const [name, floor] of Object.entries(expected)) {
    const actual = installed(name)?.version;
    if (actual !== floor) mismatches.push(`${name}: ${PACKAGE_DIR}/ loads ${actual ?? 'nothing'}, expected ${floor}`);
  }
  for (const [name, peer] of Object.entries(COMPANIONS)) {
    if (!(peer in expected)) {
      mismatches.push(`${name}: its peer "${peer}" is no peer dependency of ${PACKAGE_DIR}/package.json`);
      continue;
    }
    const manifest = installed(peer);
    if (!manifest) continue; // reported above
    try {
      expected[name] = lowestOf(name, manifest.dependencies?.[name]);
    } catch (error) {
      mismatches.push(`${error.message} of ${peer}@${manifest.version}`);
      continue;
    }
    const actual = installed(name)?.version;
    if (actual !== expected[name]) {
      mismatches.push(`${name}: ${PACKAGE_DIR}/ loads ${actual ?? 'nothing'}, expected ${expected[name]}, the lowest version ${peer}@${manifest.version} allows`);
    }
  }
  for (const { name, version, path } of copiesOf(Object.keys(expected), root)) {
    // The copy that is loaded is reported above.
    if (version !== expected[name] && path !== loaded[name]) mismatches.push(`${name}: a second copy, ${version ?? 'without a version'}, in ${path}`);
  }
  return { expected, loaded, mismatches };
}

const npm = (args, options) => spawnSync('npm', args, { cwd: ROOT, shell: process.platform === 'win32', ...options });

// The floors, and for each companion the lowest version that the floor of its
// peer allows, read from the registry.
function specs() {
  const versions = floorsOf(readJson(join(ROOT, PACKAGE_DIR, 'package.json')));
  for (const [name, peer] of Object.entries(COMPANIONS)) {
    if (!(peer in versions)) throw new Error(`${name}: its peer "${peer}" is no peer dependency of ${PACKAGE_DIR}/package.json`);
    const view = npm(['view', `${peer}@${versions[peer]}`, `dependencies.${name}`, '--json'], { encoding: 'utf8' });
    if (view.status !== 0) throw new Error(`npm view ${peer}@${versions[peer]} failed:\n${view.stderr}`);
    versions[name] = lowestOf(name, JSON.parse(view.stdout || 'null'));
  }
  return Object.entries(versions).map(([name, version]) => `${name}@${version}`);
}

function main([command]) {
  if (!['list', 'install', 'check'].includes(command)) {
    console.error('usage: node tools/peer-matrix.mjs <list|install|check>');
    return 1;
  }
  try {
    if (command !== 'check') {
      const list = specs();
      if (command === 'list') {
        console.log(list.join('\n'));
        return 0;
      }
      // For the root and the workspace: the root holds the one copy that
      // extension/, demo/ and the packages beside them load. --no-save keeps
      // package.json and the lockfile as they are.
      const args = ['install', '--no-save', '--no-audit', '--no-fund', '--legacy-peer-deps',
        `--workspace=${PACKAGE_DIR}`, '--include-workspace-root', ...list];
      console.log(`npm ${args.join(' ')}`);
      if (npm(args, { stdio: 'inherit' }).status !== 0) {
        console.error('npm install failed for the lowest peer versions');
        return 1;
      }
    }
    const { expected, loaded, mismatches } = checkInstalled();
    if (mismatches.length) {
      console.error('The lowest peer versions are not installed:');
      for (const mismatch of mismatches) console.error(` - ${mismatch}`);
      return 1;
    }
    console.log(`${PACKAGE_DIR}/ loads the lowest peer versions, and no other copy is installed:`);
    for (const [name, version] of Object.entries(expected)) console.log(` - ${name}@${version} (${loaded[name]})`);
    return 0;
  } catch (error) {
    console.error(error.message);
    return 1;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  process.exitCode = main(process.argv.slice(2));
}
