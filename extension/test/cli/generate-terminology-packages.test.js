import { existsSync, mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { pathToFileURL } from 'node:url';
import { spawnSync } from 'node:child_process';
import { afterEach, describe, expect, it } from 'vitest';

const cliPath = resolve(
  dirname(new URL(import.meta.url).pathname),
  '../../src/cli/generate-terminology-packages.js'
);

function writeJson(path, value) {
  writeFileSync(path, JSON.stringify(value, null, 2), 'utf-8');
}

function createPackage(root, packageName, packageJson, files) {
  const packageDir = join(root, 'node_modules', ...packageName.split('/'));
  mkdirSync(packageDir, { recursive: true });
  writeJson(join(packageDir, 'package.json'), { name: packageName, ...packageJson });

  for (const [relativePath, content] of Object.entries(files)) {
    const targetPath = join(packageDir, relativePath);
    mkdirSync(dirname(targetPath), { recursive: true });
    writeFileSync(targetPath, content, 'utf-8');
  }
}

describe('fdh-terminology-discover', () => {
  const temporaryRoots = [];

  afterEach(() => {
    temporaryRoots.splice(0).forEach(root => {
      rmSync(root, { recursive: true, force: true });
    });
  });

  it('generates a plain ESM registry without a bundler', async () => {
    const root = mkdtempSync(join('/tmp', 'fdh-terminology-cli-'));
    temporaryRoots.push(root);
    writeJson(join(root, 'package.json'), {
      name: 'consumer-app',
      dependencies: {
        'example.terminology': '1.2.3'
      }
    });
    createPackage(root, 'example.terminology', {
      title: 'Example Terminology',
      version: '1.2.3',
      exports: './index.js'
    }, {
      'index.js': 'export default {};\n',
      'CodeSystem-example.json': JSON.stringify({
        resourceType: 'CodeSystem',
        id: 'example',
        url: 'https://example.org/CodeSystem/example',
        concept: [{ code: 'E1', display: 'Example concept' }]
      })
    });

    const output = join(root, 'generated', 'terminology-packages.js');
    const result = spawnSync(process.execPath, [
      cliPath,
      '--root',
      root,
      '--out',
      output,
      '--package',
      'example.terminology'
    ], {
      encoding: 'utf-8'
    });

    expect(result.status).toBe(0);
    expect(result.stderr).toBe('');

    const registry = await import(`${pathToFileURL(output).href}?test=${Date.now()}`);

    expect(registry.default['example.terminology'][0]).toMatchObject({
      resourceType: 'CodeSystem',
      url: 'https://example.org/CodeSystem/example'
    });
    expect(registry.packageMetadata['example.terminology']).toEqual({
      packageName: 'example.terminology',
      title: 'Example Terminology',
      version: '1.2.3'
    });
  });

  // The CLI runs in a child process, so these tests do not raise the coverage
  // number of src/cli/, which stays at 0 %.
  function runCli(...args) {
    return spawnSync(process.execPath, [cliPath, ...args], { encoding: 'utf-8' });
  }

  function createTwoSystemProject() {
    const root = mkdtempSync(join(tmpdir(), 'fdh-terminology-cli-'));
    temporaryRoots.push(root);
    writeJson(join(root, 'package.json'), { name: 'consumer-app', dependencies: { 'example.terminology': '1.0.0' } });
    createPackage(root, 'example.terminology', { version: '1.0.0' }, Object.fromEntries(
      ['a', 'b'].map(id => [`CodeSystem-${id}.json`, JSON.stringify({
        resourceType: 'CodeSystem', id, url: `https://example.invalid/CodeSystem/${id}`
      })])
    ));
    return { root, out: join(root, 'generated.js') };
  }

  it.each([
    ['include', 'https://example.invalid/CodeSystem/a'],
    ['exclude', 'https://example.invalid/CodeSystem/b']
  ])('writes only the code systems selected with --%s', async (option, url) => {
    const { root, out } = createTwoSystemProject();
    const result = runCli('--root', root, '--out', out, `--${option}`, `example.terminology=${url}`);

    expect(result.stderr).toBe('');
    expect(result.stdout).toContain('Generated 1 CodeSystem(s) from 1 package(s)');
    const { default: packages } = await import(pathToFileURL(out).href);
    expect(packages['example.terminology'].map(codeSystem => codeSystem.id)).toEqual(['a']);
  });

  it('writes an empty registry when automatic discovery is off and nothing is selected', async () => {
    const { root, out } = createTwoSystemProject();

    expect(runCli('--root', root, '--out', out, '--no-auto-discover').status).toBe(0);
    expect((await import(pathToFileURL(out).href)).default).toEqual({});
  });

  it('prints the usage for --help', () => {
    const result = runCli('--help');

    expect(result.status).toBe(0);
    expect(result.stdout).toContain('fdh-terminology-discover --out <file> [options]');
  });

  it.each([
    ['a missing --out', [], 'The --out option is required.'],
    ['an unknown option', ['--out', 'x.js', '--unknown'], 'Unknown option "--unknown".'],
    ['an option without its value', ['--out', '--root'], 'Missing value for --out.'],
    ['a filter without a URL', ['--out', 'x.js', '--include', 'example.terminology='], 'Expected --include in the form <package>=<CodeSystem.url>.'],
    ['a filter that matches nothing', ['--exclude', 'example.terminology=urn:missing'], 'Resource selector "urn:missing" not found']
  ])('fails with a message and writes no file for %s', (_label, args, message) => {
    const { root, out } = createTwoSystemProject();
    const target = args.includes('--exclude') ? ['--out', out] : [];
    const result = spawnSync(process.execPath, [cliPath, ...target, ...args], { cwd: root, encoding: 'utf-8' });

    expect(result.status).toBe(1);
    expect(result.stderr).toContain(`[fdh-terminology] ${message}`);
    expect(existsSync(out) || existsSync(join(root, 'x.js'))).toBe(false);
  });
});
