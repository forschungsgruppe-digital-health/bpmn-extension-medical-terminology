#!/usr/bin/env node
/**
 * Single source of truth for *which* `.bpmn` files the conformance checks cover.
 *
 * Used by:
 *   - tools/lint-bpmn.mjs        (import)
 *   - tools/moddle-roundtrip.mjs (import)
 *   - tools/validate-xsd-ext.mjs (import)
 *   - tools/validate-xsd.sh      (CLI: `node tools/bpmn-files.mjs`)
 *
 * Behaviour:
 *   - With path arguments -> use those. A file stands for itself, a directory for
 *     every diagram under it. This lets git hooks pass the staged files only.
 *   - With no arguments   -> discover every `.bpmn` under the ROOTS below,
 *     excluding build output and dependencies.
 *   - A path that does not exist and a set without any diagram are errors: a check
 *     that read nothing must not pass.
 *
 * The discovery rule itself (any depth, ".bpmn" in any letter case, no hidden
 * files) is in tools/lib/diagrams.mjs.
 *
 * CLI usage:
 *   node tools/bpmn-files.mjs                # print discovered files, one per line
 *   node tools/bpmn-files.mjs a.bpmn dir/    # print the given file and those in dir/
 */
import { realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { DiagramsError, findDiagrams, resolveDiagrams } from './lib/diagrams.mjs';

/** Directories scanned for `.bpmn` files when no explicit paths are given. */
// Only current terminology fixtures are part of the default conformance set.
const ROOTS = ['examples/valid', 'docs'];

/** Directory names whose files are left out of the default set (build output, deps). */
const EXCLUDE_DIRS = new Set(['node_modules', 'dist', 'coverage']);

/**
 * @param {string[]} paths files or directories, relative to `cwd`; none -> discover all
 * @param {{ cwd?: string }} [options]
 * @returns {string[]} the diagrams to check, never empty
 * @throws {DiagramsError} if a path or root does not exist, a given directory holds no
 *   diagram, or there is nothing to check at all
 */
export function resolveBpmnFiles(paths = [], { cwd = process.cwd() } = {}) {
  if (paths.length) return resolveDiagrams(paths, { cwd });
  const found = ROOTS.flatMap((root) => findDiagrams(root, { cwd }))
    .filter((file) => !file.split('/').some((part) => EXCLUDE_DIRS.has(part)))
    .sort();
  if (!found.length) throw new DiagramsError(`no diagram (*.bpmn) under ${ROOTS.join('/ or ')}/.`);
  return found;
}

/**
 * `resolveBpmnFiles` for a command line tool: prints the problem and exits 1
 * instead of throwing.
 * @param {string} tool name shown in front of the message
 * @param {string[]} paths
 * @returns {string[]}
 */
export function bpmnFilesOrExit(tool, paths) {
  try {
    return resolveBpmnFiles(paths);
  } catch (err) {
    if (!(err instanceof DiagramsError)) throw err;
    for (const line of err.message.split('\n')) console.error(`${tool}: ${line}`);
    process.exit(1);
  }
}

function isMain() {
  try {
    return Boolean(process.argv[1]) && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url));
  } catch {
    return false;
  }
}

if (isMain()) {
  // Tolerate a consumer closing the pipe early (e.g. `| head`).
  process.stdout.on('error', (e) => {
    if (e && e.code === 'EPIPE') process.exit(0);
  });
  process.stdout.write(bpmnFilesOrExit('bpmn-files', process.argv.slice(2)).join('\n') + '\n');
}
