import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  symlinkSync,
  writeFileSync
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';

const REPO_ROOT = resolve(import.meta.dirname, '../../..');
const ROOT_NODE_MODULES = join(REPO_ROOT, 'node_modules');
// The Vite of the demo workspace, wherever npm installed it: in
// demo/node_modules, or hoisted to the root when the root has the same version.
const VITE_BIN = join(
  dirname(createRequire(join(REPO_ROOT, 'demo/package.json')).resolve('vite/package.json')),
  'bin/vite.js'
);
const PACKAGE_NAME = '@forschungsgruppe-digital-health/bpmn-extension-medical-terminology';
const DIAGNOSTICS_NAME = '@forschungsgruppe-digital-health/bpm-plus-diagnostics';

const tempDirs = [];

function createTempDir(prefix) {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

function symlinkPeerAndRuntimeDeps(consumerNodeModules) {
  mkdirSync(consumerNodeModules, { recursive: true });

  for (const entry of readdirSync(ROOT_NODE_MODULES)) {
    if (entry === '.bin' || entry === '.package-lock.json' || entry === '@forschungsgruppe-digital-health') {
      continue;
    }

    symlinkSync(
      join(ROOT_NODE_MODULES, entry),
      join(consumerNodeModules, entry),
      'dir'
    );
  }

  // The extension's own scope is left out above; its dependency is not.
  mkdirSync(join(consumerNodeModules, '@forschungsgruppe-digital-health'));
  symlinkSync(
    join(ROOT_NODE_MODULES, DIAGNOSTICS_NAME),
    join(consumerNodeModules, DIAGNOSTICS_NAME),
    'dir'
  );
}

function packAndExtractExtension(targetDir) {
  const npmCacheDir = join(targetDir, 'npm-cache');
  mkdirSync(npmCacheDir, { recursive: true });

  const packOutput = execFileSync(
    'npm',
    [ 'pack', '--workspace=extension', '--ignore-scripts', '--pack-destination', targetDir, '--json' ],
    {
      cwd: REPO_ROOT,
      encoding: 'utf8',
      env: { ...process.env, npm_config_cache: npmCacheDir }
    }
  );
  const packInfo = JSON.parse(packOutput)[0];
  const tarballPath = join(targetDir, packInfo.filename);
  const extractDir = join(targetDir, 'unpacked');
  mkdirSync(extractDir, { recursive: true });
  execFileSync('tar', [ '-xzf', tarballPath, '-C', extractDir ]);

  return {
    packInfo,
    packageDir: join(extractDir, 'package')
  };
}

function collectExportTargets(exportsField) {
  const targets = [];

  for (const value of Object.values(exportsField || {})) {
    if (typeof value === 'string') {
      targets.push(value);
    } else if (value && typeof value === 'object') {
      targets.push(...collectExportTargets(value));
    }
  }

  return targets;
}

function runViteBuild(consumerDir, configFileName) {
  execFileSync(
    process.execPath,
    [ VITE_BIN, 'build', '--config', join(consumerDir, configFileName), '--logLevel', 'silent' ],
    { cwd: consumerDir, encoding: 'utf8', timeout: 25000 }
  );
}

afterEach(() => {
  while (tempDirs.length) {
    rmSync(tempDirs.pop(), { recursive: true, force: true });
  }
});

describe('packaged extension consumer integration (npm pack + Vite host build)', () => {
  it('packs all declared exports cleanly and builds a Vite host app with properties panel, CSS, and terminologyVitePlugin', async () => {
    const workDir = createTempDir('fdh-terminology-consumer-');
    const { packInfo, packageDir } = packAndExtractExtension(workDir);
    const packedPkg = JSON.parse(readFileSync(join(packageDir, 'package.json'), 'utf8'));

    // 1. Verify tarball contents match package.json exports and omit test files.
    expect(packedPkg.name).toBe(PACKAGE_NAME);
    const packedFilePaths = packInfo.files.map(file => file.path);
    expect(packedFilePaths.filter(path => /^(test|coverage|vitest\.)/.test(path))).toEqual([]);

    for (const target of collectExportTargets(packedPkg.exports)) {
      expect(existsSync(join(packageDir, target))).toBe(true);
    }
    for (const binTarget of Object.values(packedPkg.bin || {})) {
      expect(existsSync(join(packageDir, binTarget))).toBe(true);
    }

    // 2. Install the unpacked tarball into an isolated Vite consumer app.
    const consumerDir = join(workDir, 'consumer');
    const consumerNodeModules = join(consumerDir, 'node_modules');
    const installedPkgDir = join(consumerNodeModules, PACKAGE_NAME);

    symlinkPeerAndRuntimeDeps(consumerNodeModules);
    mkdirSync(dirname(installedPkgDir), { recursive: true });
    renameSync(packageDir, installedPkgDir);

    writeFileSync(
      join(consumerDir, 'package.json'),
      JSON.stringify({
        name: 'synthetic-host-consumer',
        private: true,
        type: 'module',
        dependencies: {
          [PACKAGE_NAME]: packedPkg.version,
          'bpmn-js': '^18.0.0',
          'bpmn-js-properties-panel': '^5.0.0',
          '@bpmn-io/properties-panel': '^3.0.0'
        }
      }, null, 2)
    );

    writeFileSync(
      join(consumerDir, 'index.html'),
      `<!doctype html>
<html lang="en">
  <head><meta charset="utf-8" /><title>Host Consumer</title></head>
  <body>
    <div id="canvas"></div>
    <div id="properties"></div>
    <script type="module" src="/src/main.js"></script>
  </body>
</html>
`
    );

    mkdirSync(join(consumerDir, 'src'), { recursive: true });
    writeFileSync(
      join(consumerDir, 'src/main.js'),
      `import BpmnModeler from 'bpmn-js/lib/Modeler';
import {
  BpmnPropertiesPanelModule,
  BpmnPropertiesProviderModule
} from 'bpmn-js-properties-panel';
import {
  TerminologyModdleDescriptor,
  TerminologyPropertiesPanelModule,
  createTerminologyPropertiesPanelModule,
  createDefaultTerminologyModule,
  TERMINOLOGY_ERROR_EVENT
} from '${PACKAGE_NAME}';
import '${PACKAGE_NAME}/properties-panel.css';
import packages, { packageMetadata } from 'virtual:fdh-terminology-packages';

export function createDefaultHostModeler() {
  return new BpmnModeler({
    container: '#canvas',
    propertiesPanel: { parent: '#properties' },
    additionalModules: [
      BpmnPropertiesPanelModule,
      BpmnPropertiesProviderModule,
      TerminologyPropertiesPanelModule,
      createDefaultTerminologyModule()
    ],
    moddleExtensions: { mt: TerminologyModdleDescriptor }
  });
}

export function createHostModeler() {
  return new BpmnModeler({
    container: '#canvas',
    propertiesPanel: { parent: '#properties' },
    additionalModules: [
      BpmnPropertiesPanelModule,
      BpmnPropertiesProviderModule,
      createTerminologyPropertiesPanelModule({ showBadges: true }),
      createDefaultTerminologyModule({
        packageAutoDiscovery: false,
        packageDiscovery: { enabled: true, packages, metadata: packageMetadata }
      })
    ],
    moddleExtensions: { mt: TerminologyModdleDescriptor }
  });
}

console.log(TERMINOLOGY_ERROR_EVENT, Boolean(createDefaultHostModeler), Boolean(createHostModeler));
`
    );

    // 3. Verify default discovery from the packed /vite entry excludes hl7.fhir.r4.core.
    const { terminologyVitePlugin } = await import(join(installedPkgDir, 'src/vite/plugin.js'));
    const defaultPlugin = terminologyVitePlugin();
    defaultPlugin.configResolved({ root: consumerDir });
    const defaultVirtualCode = defaultPlugin.load(defaultPlugin.resolveId('virtual:fdh-terminology-packages'));
    expect(defaultVirtualCode.includes('"hl7.terminology.r4": [')).toBe(true);
    expect(defaultVirtualCode.includes('CodeSystem-kdl-2026-0-0.json')).toBe(true);
    expect(defaultVirtualCode.includes('hl7.fhir.r4.core')).toBe(false);

    // 4. Run a full Vite production build against the packed tarball, CSS subpath,
    //    real bpmn-js-properties-panel, and explicit CodeSystem discovery.
    writeFileSync(
      join(consumerDir, 'vite.config.mjs'),
      `import { terminologyVitePlugin } from '${PACKAGE_NAME}/vite';
export default {
  plugins: [
    terminologyVitePlugin({
      packages: {
        'de.ihe-d.terminology': {
          include: [ 'http://ihe-d.de/CodeSystems/AerztlicheFachrichtungen' ]
        }
      }
    })
  ],
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    minify: false,
    sourcemap: false,
    reportCompressedSize: false
  }
};
`
    );
    runViteBuild(consumerDir, 'vite.config.mjs');

    const distAssetsDir = join(consumerDir, 'dist/assets');
    const distAssets = readdirSync(distAssetsDir);
    const bundledJs = distAssets
      .filter(file => file.endsWith('.js'))
      .map(file => readFileSync(join(distAssetsDir, file), 'utf8'))
      .join('\n');
    const bundledCss = distAssets
      .filter(file => file.endsWith('.css'))
      .map(file => readFileSync(join(distAssetsDir, file), 'utf8'))
      .join('\n');

    // Use boolean .includes() checks so a failure never prints a multi-megabyte bundle diff.
    expect(bundledCss.includes('.medical-terminology')).toBe(true);
    expect(bundledJs.includes('__FDH_TERMINOLOGY_PACKAGES__')).toBe(true);
    expect(bundledJs.includes('http://dvmd.de/fhir/CodeSystem/kdl')).toBe(true);
    expect(bundledJs.includes('http://ihe-d.de/CodeSystems/AerztlicheFachrichtungen')).toBe(true);
    expect(bundledJs.includes('FHIR R4 package : Core')).toBe(false);
    expect(bundledJs.includes('bpmPlusDiagnosticsPanelAdapter')).toBe(true);
  }, 30000);
});
