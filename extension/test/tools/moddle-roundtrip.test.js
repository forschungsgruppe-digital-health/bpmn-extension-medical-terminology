// tools/moddle-roundtrip.mjs on a diagram that bpmn-moddle can read but not
// write: a failure of this file, after which the other files are still checked.
// Which files the check reads is tested in bpmn-files.test.js.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, expect, it } from 'vitest';
import descriptor from '../../src/moddle/medical-terminology.json';

const repoRoot = fileURLToPath(new URL('../../../', import.meta.url));
const valid = readFileSync(join(repoRoot, 'examples/valid/minimal-valid.bpmn'), 'utf8');

let scratch;
beforeAll(() => {
  scratch = mkdtempSync(join(tmpdir(), 'terminology-roundtrip-'));
});
afterAll(() => {
  rmSync(scratch, { recursive: true, force: true });
});

it('reports a diagram that binds the prefix "mt" to another URI, and checks the next one', () => {
  writeFileSync(join(scratch, 'a-other-uri.bpmn'), valid.replace(descriptor.uri, 'https://example.invalid/mt'));
  writeFileSync(join(scratch, 'b-valid.bpmn'), valid);

  const { status, stdout, stderr } = spawnSync(process.execPath, ['tools/moddle-roundtrip.mjs', scratch], {
    cwd: repoRoot,
    encoding: 'utf8'
  });

  expect(stdout).toMatch(/✖ .*a-other-uri\.bpmn\n {4}cannot be written back: /);
  expect(stdout).toContain('xmlns:mt="https://example.invalid/mt" binds the registered prefix mt to another namespace');
  expect(stdout).toMatch(/✓ .*b-valid\.bpmn/);
  expect(stderr).toContain('roundtrip: 1 file(s) failed.');
  expect(status).toBe(1);
});
