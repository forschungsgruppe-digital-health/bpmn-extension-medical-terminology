// Guard for the token rights in .github/workflows/
// (docs/continuous-integration.md#rules-for-workflows): every workflow starts
// with exactly this block, so a job gets more only by listing it.
//
//   permissions:
//     contents: read
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, it } from 'vitest';

const workflowsDir = fileURLToPath(new URL('../../../.github/workflows/', import.meta.url));
const workflows = readdirSync(workflowsDir).filter(file => /\.ya?ml$/.test(file));

it.each(workflows)('%s starts with read-only permissions', file => {
  const yaml = readFileSync(join(workflowsDir, file), 'utf8')
    .split(/\r?\n/)
    .filter(line => !/^\s*(?:#|$)/.test(line))
    .join('\n');
  expect(/^permissions:.*(?:\n .*)*/m.exec(yaml)?.[0]).toBe('permissions:\n  contents: read');
});
