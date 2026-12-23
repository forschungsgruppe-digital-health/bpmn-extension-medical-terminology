// Guard for the layout of the release workflows. A mistake there shows only in a
// release run, after the release has been tagged, so this checks offline what
// docs/NPM-STAGING.md promises:
//   - Release Please runs only after every check of validate.yml has passed, and
//     the job `validate` there waits for all of them;
//   - a job that can publish (id-token: write or packages: write) checks out
//     nothing, installs nothing and runs nothing of the repository, and it
//     compares the archive with the digest of the job that packed it;
//   - the workflow files that npm trusts keep their names.
//
// The workflows are read line by line, without a YAML parser: jobs are the keys
// indented by two spaces under `jobs:`, their fields by four.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const workflowsDir = fileURLToPath(new URL('../../../.github/workflows/', import.meta.url));

/** The jobs of a workflow by name: their YAML without comments, needs and permissions. */
function readJobs(file) {
  const lines = readFileSync(join(workflowsDir, file), 'utf8').split('\n').filter(line => !/^\s*#/.test(line));
  const jobs = {};
  let current;
  for (const line of lines.slice(lines.indexOf('jobs:') + 1)) {
    const name = /^ {2}([\w-]+):\s*$/.exec(line)?.[1];
    if (name) current = jobs[name] = [];
    else current?.push(line);
  }
  return Object.fromEntries(Object.entries(jobs).map(([name, body]) => {
    const text = body.join('\n');
    const permissions = /^ {4}permissions:\n((?: {6}.*\n?)+)/m.exec(text)?.[1] ?? '';
    const needs = /^ {4}needs:\s*(.*)$/m.exec(text)?.[1] ?? '';
    return [name, {
      text,
      needs: needs.match(/[\w-]+/g) ?? [],
      write: [...permissions.matchAll(/^ {6}([\w-]+): write/gm)].map(match => match[1]),
      actions: [...text.matchAll(/^\s+(?:- )?uses:\s*([^@\s]+)/gm)].map(match => match[1])
    }];
  }));
}

const files = readdirSync(workflowsDir).filter(file => /\.ya?ml$/.test(file));
const canPublish = ({ write }) => write.includes('id-token') || write.includes('packages');
const publishers = files.flatMap(file => Object.entries(readJobs(file))
  .filter(([, job]) => canPublish(job))
  .map(([name, job]) => ({ name: `${file}: ${name}`, job })));

describe('release workflows', () => {
  it('runs Release Please only after the whole validation', () => {
    const release = readJobs('release-please.yml');
    expect(release.verify.actions).toEqual(['./.github/workflows/validate.yml']);
    expect(release['release-please'].needs).toEqual(['verify']);
    expect(release['npm-stage'].needs).toEqual(['release-please']);
    expect(release['npm-stage'].actions).toEqual(['./.github/workflows/npm-stage.yml']);

    const { validate, ...checks } = readJobs('validate.yml');
    expect(validate.needs.sort()).toEqual(Object.keys(checks).sort());
    expect(validate.text).toMatch(/^ {4}if: \$\{\{ always\(\) \}\}$/m);
  });

  it('finds the jobs that can publish', () => {
    expect(publishers.map(({ name }) => name).sort()).toEqual([
      'npm-stage.yml: publish-github-packages',
      'npm-stage.yml: stage',
      'pages.yml: deploy',
      'publish.yml: publish',
      'release-please.yml: npm-stage'
    ]);
  });

  it.each(publishers)('$name runs no code of the repository', ({ job }) => {
    const allowed = [
      'actions/setup-node', 'actions/download-artifact', 'actions/deploy-pages', './.github/workflows/npm-stage.yml'
    ];
    expect(job.actions.filter(action => !allowed.includes(action))).toEqual([]);
    expect(job.text).not.toMatch(/\b(?:npm (?:ci|i|install|run|test|exec|pack)|npx|node [\w./-]+\.m?js|git)\b/);
  });

  it.each([
    ['npm-stage.yml', 'stage'],
    ['npm-stage.yml', 'publish-github-packages'],
    ['publish.yml', 'publish']
  ])('%s: %s publishes only the archive of the job that packed it', (file, name) => {
    const { pack, [name]: job } = readJobs(file);
    expect(pack.write).toEqual([]);
    expect(pack.actions.at(-1)).toBe('actions/upload-artifact');
    expect(job.needs).toContain('pack');
    const check = job.text.indexOf('sha256sum --check --strict');
    const publish = job.text.search(/npm (?:stage )?publish "\$PACKAGE_ARCHIVE"/);
    expect(check).toBeGreaterThan(-1);
    expect(publish).toBeGreaterThan(check);
    expect(job.text.match(/npm (?:stage )?publish\b/g)).toHaveLength(1);
  });
});
