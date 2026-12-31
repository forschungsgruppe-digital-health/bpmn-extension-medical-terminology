// Guard for what is this repository's own in the release setup. A mistake there
// shows only in a release run, after the release has been tagged.
//
// release-please.yml and its tools are unchanged copies from
// bpmn-extension-template, and the template's tests of them run unchanged too
// (`npm run test:tools`: the jobs of release-please.yml, the contract of
// validate.yml, the Node.js versions). This file checks what those tests leave
// to a repository (docs/continuous-integration.md#what-a-copy-may-change):
//   - no workflow but release-please.yml publishes a package or holds a right to;
//   - the job `validate`, the only check the ruleset on main requires, needs
//     every other job of validate.yml, these keep the names the documentation
//     gives, and CI runs every part of `npm run validate`;
//   - release-please-config.json releases the one package in extension/ with
//     the tag terminology-v<version>, the bump rule of the template and no pin;
//   - the npm scripts that docs/releasing.md and docs/publishing.md name exist.
//
// The workflows are read line by line, without a YAML parser: jobs are the keys
// indented by two spaces under `jobs:`, their fields by four.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const root = fileURLToPath(new URL('../../../', import.meta.url));
const workflowsDir = join(root, '.github/workflows');
const readJson = file => JSON.parse(readFileSync(join(root, file), 'utf8'));

/** The text of a workflow without its comments. */
const code = file => readFileSync(join(workflowsDir, file), 'utf8')
  .split('\n').filter(line => !/^\s*#/.test(line)).map(line => line.replace(/\s+#.*$/, ''));

/** The jobs of a workflow by key: their YAML, name, needs, write scopes and actions. */
function readJobs(file) {
  const lines = code(file);
  const jobs = {};
  let current;
  for (const line of lines.slice(lines.indexOf('jobs:') + 1)) {
    const key = /^ {2}([\w-]+):\s*$/.exec(line)?.[1];
    if (key) current = jobs[key] = [];
    else current?.push(line);
  }
  return Object.fromEntries(Object.entries(jobs).map(([key, body]) => {
    const text = body.join('\n');
    const permissions = /^ {4}permissions:\n((?: {6}.*\n?)+)/m.exec(text)?.[1] ?? '';
    return [key, {
      text,
      name: /^ {4}name:\s*(.+)$/m.exec(text)?.[1] ?? key,
      needs: (/^ {4}needs:\s*(.*)$/m.exec(text)?.[1] ?? '').match(/[\w-]+/g) ?? [],
      environment: /^ {4}environment:\s*(\S+)$/m.exec(text)?.[1],
      write: [...permissions.matchAll(/^ {6}([\w-]+): write/gm)].map(match => match[1]),
      actions: [...text.matchAll(/^\s+(?:- )?uses:\s*([^@\s]+)/gm)].map(match => match[1])
    }];
  }));
}

const files = readdirSync(workflowsDir).filter(file => /\.ya?ml$/.test(file)).sort();
const RELEASE = 'release-please.yml';

describe('the workflows', () => {
  it('are the ones docs/continuous-integration.md lists', () => {
    expect(files).toEqual([
      'browser-test.yml', 'docs-preview.yml', 'pages.yml', 'pr-title.yml', RELEASE, 'template-status.yml',
      'validate.yml'
    ]);
  });

  it('publish a package only in release-please.yml', () => {
    for (const file of files.filter(name => name !== RELEASE)) {
      expect(code(file).filter(line => /\b(?:npm|pnpm|yarn)\s+(?:stage\s+)?publish\b/.test(line)), file).toEqual([]);
      expect(code(file).join('\n'), file).not.toMatch(/NPM_TOKEN|NODE_AUTH_TOKEN|GH_PACKAGES_TOKEN|registry-url/);
    }
  });

  it('give a token for a registry or for signing only to the jobs known here', () => {
    const holders = files.flatMap(file => Object.entries(readJobs(file))
      .filter(([, job]) => job.write.some(scope => ['id-token', 'packages', 'attestations'].includes(scope)))
      .map(([key]) => `${file}: ${key}`));
    expect(holders).toEqual([
      'pages.yml: deploy',
      `${RELEASE}: attest`,
      `${RELEASE}: publish-npm`,
      `${RELEASE}: publish-github-packages`
    ]);
    // Outside the release workflow: the Pages deployment, which only deploys.
    const { deploy } = readJobs('pages.yml');
    expect(deploy.actions).toEqual(['actions/deploy-pages']);
    expect(deploy.text).not.toMatch(/^\s+(?:- )?run:/m);
  });

  it('release in the jobs of the template, each registry in its own environment', () => {
    const release = readJobs(RELEASE);
    expect(Object.keys(release)).toEqual([
      'verify', 'release-please', 'release-pr', 'pack', 'attest', 'publish-npm', 'publish-github-packages', 'publish-disabled'
    ]);
    expect(release.verify.actions).toEqual(['./.github/workflows/validate.yml']);
    expect(release['release-please'].needs).toEqual(['verify']);
    expect(release.pack.needs).toEqual(['verify', 'release-please']);
    expect(release.pack.write).toEqual([]);
    expect(release['publish-npm']).toMatchObject({ name: 'publish (npmjs.com)', environment: 'npm' });
    expect(release['publish-github-packages']).toMatchObject({ name: 'publish (GitHub Packages)', environment: 'github-packages' });
    expect(release.pack.text).toMatch(/^ {8}run: node tools\/check-publish\.mjs --pack /m);
    expect(release.pack.text).not.toMatch(/^\s+run:.*\bnpm (?:ci|install|run)\b/m);
  });

  it('pack with tools that need no installed dependency', () => {
    // The job `pack` runs no `npm ci`, so no tool may import a package from node_modules.
    const seen = new Set();
    const visit = file => {
      if (seen.has(file)) return;
      seen.add(file);
      const source = readFileSync(join(root, file), 'utf8');
      for (const [, specifier] of source.matchAll(/^\s*(?:import|export)\b[^'"]*?from\s+['"]([^'"]+)['"]/gm)) {
        if (specifier.startsWith('node:')) continue;
        expect(specifier, `${file} imports ${specifier}`).toMatch(/^\.{1,2}\//);
        visit(join(dirname(file), specifier));
      }
    };
    // check-publish.mjs starts the conventions check as a process of its own.
    for (const entry of ['tools/check-publish.mjs', 'tools/check-package-conventions.mjs']) visit(entry);
    expect([...seen].sort()).toContain('tools/lib/versions.mjs');
  });
});

describe('validate.yml', () => {
  const { validate, ...gate } = readJobs('validate.yml');
  const all = code('validate.yml').join('\n');

  it('keeps the documented job names, and `validate` needs every job', () => {
    // "build-and-test (22)" and "build-and-test (24)": the job key with a value of the matrix.
    expect(gate['build-and-test'].name).toBe('build-and-test');
    expect(gate['build-and-test'].text).toMatch(/^ {8}node-version: \[22, 24\]$/m);
    expect(gate.conformance.name).toBe('BPMN conformance & conventions');
    expect(validate.needs.sort()).toEqual(Object.keys(gate).sort());
    expect(validate.text).toMatch(/^ {4}if: \$\{\{ always\(\) \}\}$/m);
  });

  it('runs the tests on the lowest peer versions, after proving that they are installed', () => {
    // tools/peer-matrix.mjs reads the versions from `peerDependencies`; its own cases: tools/test/peer-matrix.test.mjs.
    expect(gate['lowest-peers'].name).toBe('tests (lowest bpmn.io versions)');
    expect(gate['lowest-peers'].text).toMatch(
      /^ {8}run: npm ci --legacy-peer-deps\n(?:\s*#.*\n|\n)* {6}- name: .*\n {8}run: node tools\/peer-matrix\.mjs install\n\n {6}- name: .*\n {8}run: npm test --workspace=extension$/m
    );
    expect(gate['lowest-peers'].text).not.toMatch(/continue-on-error/);
  });

  it('uploads the coverage report of each Node.js version under a name of its own', () => {
    // A second artifact of the same name fails the job.
    expect(gate['build-and-test'].text).toMatch(/^ {10}name: coverage-report-node-\$\{\{ matrix\.node-version \}\}$/m);
  });

  it('runs on every pull request, whatever its base branch', () => {
    const on = all.slice(all.indexOf('\non:\n'), all.indexOf('\npermissions:'));
    expect(on).toMatch(/^ {2}pull_request:\n {2}workflow_call:$/m);
    expect(on).toMatch(/^ {2}push:\n {4}branches: \[dev, main\]$/m);
  });

  it('runs every part of `npm run validate`', () => {
    const { scripts } = readJson('package.json');
    const parts = scripts.validate.split('&&').map(part => part.trim());
    // A fixed list: a part dropped from the script and from the workflow fails here.
    expect(parts).toEqual([
      'npm run check:packages', 'npm run versions', 'npm run test:tools', 'npm run generate:hl7:check',
      'npm run check:conformance', 'npm run test:coverage'
    ]);
    for (const part of parts) {
      expect(all, `validate.yml does not run "${part}"`).toMatch(new RegExp(`^\\s+run: ${part}$`, 'm'));
    }
    expect(scripts.verify).toBe('npm run validate');
  });

  it('audits the shipped dependencies, and tools/check-audit.mjs decides', () => {
    // The script's own cases: check-audit.test.js.
    expect(gate.conformance.text).toMatch(
      /^ {8}run: \|\n {10}npm audit --omit=dev --audit-level=high --json > audit\.json \|\| true\n {10}node tools\/check-audit\.mjs audit\.json$/m
    );
    expect(all.match(/\bnpm audit\b/g)).toHaveLength(1);
  });
});

describe('the release configuration', () => {
  const config = readJson('release-please-config.json');
  const manifest = readJson('.release-please-manifest.json');

  it('releases the one package in extension/ as terminology-v<version>', () => {
    expect(Object.keys(config.packages)).toEqual(['extension']);
    expect(Object.keys(manifest)).toEqual(['extension']);
    expect(config.packages.extension.component).toBe('terminology');
    expect(config).toMatchObject({
      'release-type': 'node', 'include-component-in-tag': true, 'include-v-in-tag': true, prerelease: true,
      'pull-request-title-pattern': 'chore${scope}: release${component} ${version}'
    });
    // Release Please finds the last release by this form of the tag.
    expect(readFileSync(join(root, 'extension/CHANGELOG.md'), 'utf8')).toMatch(/compare\/terminology-v[\w.-]+\.\.\.terminology-v/);
  });

  it('has the bump rule and the changelog sections of the template', () => {
    expect(config).toMatchObject({ 'bump-minor-pre-major': true, 'bump-patch-for-minor-pre-major': false });
    const sections = Object.fromEntries(config['changelog-sections'].map(section => [section.type, !section.hidden]));
    expect(sections).toEqual({ feat: true, fix: true, perf: true, docs: false, refactor: false, chore: false });
  });

  it('pins no version and merges no release pull requests', () => {
    // A version is forced with a Release-As footer (docs/releasing.md#release-candidates).
    const text = JSON.stringify(config);
    for (const key of ['release-as', 'prerelease-type', 'versioning', 'plugins', 'separate-pull-requests', 'draft']) {
      expect(text, key).not.toContain(`"${key}"`);
    }
  });

  it('has the scripts and pages the release guides name', () => {
    const { scripts } = readJson('package.json');
    expect(scripts).toMatchObject({
      versions: 'node tools/check-versions.mjs',
      'publish:check': 'node tools/check-publish.mjs',
      'release:changes': 'node tools/release-changes.mjs',
      'release:sync': 'node tools/release-sync.mjs'
    });
    expect(scripts['test:tools']).toMatch(/^node --test /);
    for (const file of ['.nvmrc', 'docs/releasing.md', 'docs/publishing.md', 'docs/continuous-integration.md']) {
      expect(existsSync(join(root, file)), file).toBe(true);
    }
  });
});
