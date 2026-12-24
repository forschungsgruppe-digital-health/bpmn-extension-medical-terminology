// The file set of the conformance checks (tools/bpmn-files.mjs) and what each
// check does with it: it reads the files and directories it is given, and it
// fails instead of passing when a path does not exist or nothing is left to
// check. The discovery rule itself is tested in diagrams.test.js.
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { resolveBpmnFiles } from '../../../tools/bpmn-files.mjs';

const repoRoot = fileURLToPath(new URL('../../../', import.meta.url));
const validFixture = join(repoRoot, 'examples/valid/minimal-valid.bpmn');
const invalidFixture = join(repoRoot, 'examples/invalid/missing-id.bpmn');
const hasXmllint = spawnSync('xmllint', ['--version']).status === 0;
const hasBash = spawnSync('bash', ['--version']).status === 0;

let scratch;
const write = (file, text = '') => {
  mkdirSync(dirname(join(scratch, file)), { recursive: true });
  writeFileSync(join(scratch, file), text);
};

beforeAll(() => {
  scratch = mkdtempSync(join(tmpdir(), 'terminology-bpmn-files-'));
  mkdirSync(join(scratch, 'empty'));
  mkdirSync(join(scratch, 'diagrams/sub dir'), { recursive: true });
  copyFileSync(validFixture, join(scratch, 'diagrams/sub dir/ORDER.BPMN'));
});

afterAll(() => {
  rmSync(scratch, { recursive: true, force: true });
});

describe('resolveBpmnFiles', () => {
  it('covers the valid examples of this repository by default', () => {
    const files = resolveBpmnFiles([], { cwd: repoRoot });
    expect(files).toContain('examples/valid/minimal-valid.bpmn');
    expect(files.filter(file => file.startsWith('examples/invalid/'))).toEqual([]);
  });

  it('leaves build output and dependencies out of the default set', () => {
    for (const file of ['a.bpmn', 'node_modules/b.bpmn', 'x/dist/c.bpmn']) write(`project/docs/${file}`);
    write('project/examples/valid/d.bpmn');
    expect(resolveBpmnFiles([], { cwd: join(scratch, 'project') }))
      .toEqual(['docs/a.bpmn', 'examples/valid/d.bpmn']);
  });

  it('fails when the default set is empty or one of its directories is missing', () => {
    write('no-diagrams/docs/notes.md');
    write('no-diagrams/examples/valid/README.md');
    expect(() => resolveBpmnFiles([], { cwd: join(scratch, 'no-diagrams') })).toThrow(/no diagram/);
    write('no-docs/examples/valid/a.bpmn');
    expect(() => resolveBpmnFiles([], { cwd: join(scratch, 'no-docs') })).toThrow(/docs\/ does not exist/);
  });
});

// Without xmllint the XSD cases below are skipped. That is fine on a machine that
// does not have it, but in CI it would hide a broken check.
it.runIf(process.env.CI)('finds xmllint in CI, so that no XSD case is skipped', () => {
  expect(hasXmllint).toBe(true);
});

describe.each([
  { name: 'lint-bpmn.mjs', command: [process.execPath, 'tools/lint-bpmn.mjs'], available: true },
  { name: 'moddle-roundtrip.mjs', command: [process.execPath, 'tools/moddle-roundtrip.mjs'], available: true },
  { name: 'validate-xsd-ext.mjs', command: [process.execPath, 'tools/validate-xsd-ext.mjs'], available: hasXmllint },
  { name: 'validate-xsd.sh', command: ['bash', 'tools/validate-xsd.sh'], available: hasBash && hasXmllint }
])('$name', ({ command: [program, ...args], available }) => {
  const run = (...paths) => {
    const { status, stdout, stderr } = spawnSync(program, [...args, ...paths], { cwd: repoRoot, encoding: 'utf8' });
    return { status, output: stdout + stderr };
  };

  it('fails on a path that does not exist, also next to one that does', () => {
    const { status, output } = run(validFixture, join(scratch, 'missing.bpmn'));
    expect(output).toContain('missing.bpmn does not exist');
    expect(status).toBe(1);
  });

  it('fails on a directory without a diagram', () => {
    const { status, output } = run(join(scratch, 'empty'));
    expect(output).toContain('no diagram (*.bpmn) under');
    expect(status).toBe(1);
  });

  it.runIf(available)('checks every diagram under a given directory, in any letter case', () => {
    const { status, output } = run(join(scratch, 'diagrams'));
    expect(output).toContain('1 file(s)');
    expect(status).toBe(0);
  });
});

it.runIf(hasXmllint)('validate-xsd-ext.mjs reports a given file that violates the schema', () => {
  write('unknown-attribute.bpmn', `<?xml version="1.0" encoding="UTF-8"?>
<bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL" targetNamespace="http://example.com/bpmn">
  <bpmn:process id="Process_1" unexpected="1" />
</bpmn:definitions>
`);
  const { status, stderr } = spawnSync(process.execPath, ['tools/validate-xsd-ext.mjs', join(scratch, 'unknown-attribute.bpmn')], {
    cwd: repoRoot,
    encoding: 'utf8'
  });
  expect(stderr).toContain('FAIL');
  expect(status).toBe(1);
});

it('lint-bpmn.mjs reports a given file that violates a rule', () => {
  const { status, stdout } = spawnSync(process.execPath, ['tools/lint-bpmn.mjs', invalidFixture], { cwd: repoRoot, encoding: 'utf8' });
  expect(stdout).toContain('missing-id.bpmn');
  expect(status).not.toBe(0);
});
