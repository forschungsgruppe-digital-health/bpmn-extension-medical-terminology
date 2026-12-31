---
title: Installation & compatibility
description: Supported package, runtime, bpmn-js, and framework-independent XML usage.
---

## At a glance

| Area | Current support |
| --- | --- |
| Package format | Raw ESM |
| Application build | Vite, esbuild, Rollup (with plugins), or webpack 5 (needs [one extra rule](#bundlers)) |
| Node for repository development | Node.js 22 (22.13 or later) or 24 |
| Node for the installation in a host | Node.js 22.12 or later with `engine-strict`, otherwise a warning on older versions ([reason](/properties-panel/#findings)) |
| bpmn-js | `>=18.9.1` |
| bpmn-js-properties-panel | `>=5.45.0` |
| @bpmn-io/properties-panel | `>=3.35.1` |
| Other BPMN frameworks | XML format usable if unknown extension elements are preserved |
| Package manager | npm (recommended); Yarn 4 works with URL-encoded Simplifier `resolutions` (see below) |
| Registry | npm for public release candidates (`@rc`); GitHub Packages for the stable `0.x` versions except `0.11.0` (private, access required) |

## Installation

Install the public release candidate from npm. No token or registry configuration is needed:

```bash
npm install @forschungsgruppe-digital-health/bpmn-extension-medical-terminology@rc
```

Keep the `@rc` tag. No stable version is published on npm, and without a tag npm installs
`0.0.0-stage`, an empty placeholder without any code.

npm then reports five critical findings ("Malicious code"). They are a name collision, not an
attack: see [Audit message after the installation](#audit-message-after-the-installation).

:::caution[Check which version you installed]
This site describes the current state of the `main` branch. The `rc` tag moves only after a
maintainer has approved a candidate on npm, so `@rc` can install an older one. Compare the output
of this command with the [version matrix](/version-matrix/):

```bash
npm ls @forschungsgruppe-digital-health/bpmn-extension-medical-terminology
```

The version numbers do not follow the release order: `1.0.0-rc.1` and `1.0.0-rc.2` are older than
`0.12.0`. [Upgrading](/upgrading/) lists what each version lacks or does differently.
:::

With npm 7+, the peer dependencies (`bpmn-js`, `bpmn-js-properties-panel`, and
`@bpmn-io/properties-panel`) are installed automatically alongside the package unless you pass
`--legacy-peer-deps` or [pin different versions](#older-versions-of-bpmn-js) in your host
application. The dependency `@forschungsgruppe-digital-health/bpm-plus-diagnostics` has the same
scope, so npm loads it from the same registry as this package; see
[Findings](/properties-panel/#findings). For a complete working Vite setup, see the repository's demo
application in
[`demo/src/app.js`](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/blob/main/demo/src/app.js)
and
[`demo/src/terminology-config.js`](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/blob/main/demo/src/terminology-config.js).

### Audit message after the installation

After the installation npm reports five critical findings, all caused by `hl7.fhir.r4.core` ("Malicious code",
[GHSA-qg8x-2hq5-hwf3](https://github.com/advisories/GHSA-qg8x-2hq5-hwf3)). This is a name
collision: the advisory is about another package with this name on npmjs.com, and this package
loads its FHIR data from `packages.simplifier.net`. Do not run `npm audit fix --force`. To check
your project, run:

```bash
grep '"resolved".*hl7.fhir.r4.core' package-lock.json
```

The address must be `https://packages.simplifier.net/hl7.fhir.r4.core/4.0.1`.

For a project with an audit step, copy
[`tools/check-audit.mjs`](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/blob/main/tools/check-audit.mjs)
from the repository. It needs only Node.js, reads the report and the `package-lock.json` of the
current directory, and leaves out this one finding only while the lockfile shows the address above.
Any other finding rated high or critical still fails:

```bash
npm audit --omit=dev --audit-level=high --json > audit.json || true
node check-audit.mjs audit.json
```

[Known audit finding](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/blob/main/SECURITY.md#known-audit-finding-hl7fhirr4core-ghsa-qg8x-2hq5-hwf3)
in `SECURITY.md` explains the background.

### Older versions of bpmn-js

If the version ranges in the host's `package.json` do not reach the [minimum](#at-a-glance), npm
stops with `ERESOLVE`. If they do, npm can raise the installed versions without a message. Either
way, raise the three packages yourself first, check the application, then install the extension:

```bash
npm install "bpmn-js@^18.9.1" "bpmn-js-properties-panel@^5.45.0" "@bpmn-io/properties-panel@^3.35.1"
```

Do not get around the error with `--legacy-peer-deps`: npm then installs the extension beside
versions it does not support.

### Tagged versions that are not on npm

A release tag without a row in the [version matrix](/version-matrix/) can be packed from its source.
The package has no build step:

```bash
git clone --depth 1 --branch terminology-v1.0.0-rc.3 https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology.git
npm pack ./bpmn-extension-medical-terminology/extension
npm install ./forschungsgruppe-digital-health-bpmn-extension-medical-terminology-1.0.0-rc.3.tgz
```

### Stable releases from GitHub Packages

The stable `0.x` versions, and copies of the release candidates, are on GitHub Packages. `0.11.0` is
the exception: it is on neither registry and can only be [packed from its
source](#tagged-versions-that-are-not-on-npm). Versions before `0.1.3` have the former package name
`@forschungsgruppe-digital-health/terminology`.

The package is private there: you need a GitHub account with read access to it and a personal access
token with `read:packages`. Without a token npm stops with `E401`. If you have no access, use the npm
command above. With access, add this to your `.npmrc`:

```ini
@forschungsgruppe-digital-health:registry=https://npm.pkg.github.com
//npm.pkg.github.com/:_authToken=${GITHUB_TOKEN}
```

```bash
npm install @forschungsgruppe-digital-health/bpmn-extension-medical-terminology
```

The first line sends every install of this scope to GitHub Packages, `@rc` included. Remove it to
install from npm again.

From `1.0.0-rc.5` on, the package depends on `@forschungsgruppe-digital-health/bpm-plus-diagnostics`, which
npm then loads from GitHub Packages too. It is private there as well, so you need read access to both
packages. Without it, remove the first line and install both from npm.

### Package managers

:::note[Package manager and Simplifier dependencies]
Use **npm** where possible. With npm, no extra registry configuration is required for the
package's Simplifier-hosted FHIR terminology dependencies (`https://packages.simplifier.net/...`),
though corporate or hospital firewalls must allow outbound access to `packages.simplifier.net`
during install (or mirror the tarballs).

**Yarn 4 (Berry):** Yarn's `HttpResolver` rejects extensionless Simplifier URLs whose version
contains dots (such as `/3.0.1`). If your host application uses Yarn 4, add URL-encoded
`resolutions` (`%2E` instead of `.` in the version segment) in your project's `package.json`:

```json
{
  "resolutions": {
    "de.ihe-d.terminology": "https://packages.simplifier.net/de.ihe-d.terminology/3%2E0%2E1",
    "dvmd.kdl.r4": "https://packages.simplifier.net/dvmd.kdl.r4/2026%2E0%2E0",
    "hl7.fhir.r4.core": "https://packages.simplifier.net/hl7.fhir.r4.core/4%2E0%2E1",
    "hl7.terminology.r4": "https://packages.simplifier.net/hl7.terminology.r4/7%2E5%2E0"
  }
}
```
:::

## Bundlers

The library ships source ESM, so the application's bundler resolves its imports.

| Bundler | Extra configuration for this package |
| --- | --- |
| Vite | None |
| esbuild | None |
| Rollup | `@rollup/plugin-node-resolve` with `browser: true`, `@rollup/plugin-commonjs` and `@rollup/plugin-json` |
| webpack 5 | The `fullySpecified` rule below |

All of them also need their usual handling for the CSS files you import. For webpack that is
`style-loader` and `css-loader`, for example.

### webpack 5

Without an extra rule the build stops with several errors like this one:

```text
Module not found: Error: Can't resolve '@bpmn-io/properties-panel/preact/hooks'
BREAKING CHANGE: The request '@bpmn-io/properties-panel/preact/hooks' failed to resolve only
because it was resolved as fully specified
```

This package declares `"type": "module"`. webpack 5 therefore requires complete file names in its
imports, but `@bpmn-io/properties-panel` exposes its Preact hooks only as a directory. Relax the
check for this package in `webpack.config.js`:

```js title="webpack.config.js"
module.exports = {
  module: {
    rules: [
      {
        test: /\.js$/,
        include: /node_modules[\\/]@forschungsgruppe-digital-health[\\/]bpmn-extension-medical-terminology[\\/]/,
        resolve: { fullySpecified: false }
      },
      {
        test: /\.css$/,
        use: [ 'style-loader', 'css-loader' ]
      }
    ]
  }
};
```

If your application's own `package.json` also sets `"type": "module"`, webpack applies the same
check to your code. Write `bpmn-js/lib/Modeler.js` instead of `bpmn-js/lib/Modeler` there.

## JavaScript and bpmn-js

The library ships source ESM instead of a compiled browser bundle. Its public barrel also
loads the properties-panel integration, whose dependency resolution requires a bundler.
Use it from an application build rather than importing the barrel directly in a plain Node
process.

The host owns `bpmn-js` and the properties-panel packages through peer dependencies. Keep
their installed versions inside the declared ranges shown above. The exact versions tested
by this repository are listed in the [version matrix](/version-matrix/); this is one tested
combination, not proof for every version in the peer ranges. Continuous integration also runs the
tests with the lowest version of each range. Import the normal host styles in
addition to `properties-panel.css` from this package.

Always register the XML descriptor:

```js
moddleExtensions: {
  mt: TerminologyModdleDescriptor
}
```

Without it, bpmn-js cannot create typed terminology objects and may report or discard
unrecognized `mt:` content during serialization.

## Subpath exports and TypeScript

In addition to the main runtime barrel, the package exposes focused subpath entry points in
`package.json`:

| Subpath | Purpose |
| --- | --- |
| `@forschungsgruppe-digital-health/bpmn-extension-medical-terminology` | Main runtime barrel (composition roots, providers, adapters, annotation helpers, moddle descriptor, properties-panel & badge modules) |
| `@forschungsgruppe-digital-health/bpmn-extension-medical-terminology/vite` | `terminologyVitePlugin(options)` for build-time FHIR package discovery in Vite |
| `@forschungsgruppe-digital-health/bpmn-extension-medical-terminology/moddle` | Raw JSON moddle descriptor (`medical-terminology.json`) |
| `@forschungsgruppe-digital-health/bpmn-extension-medical-terminology/properties-panel` | Properties-panel module only |
| `@forschungsgruppe-digital-health/bpmn-extension-medical-terminology/diagram` | Diagram `MT` badge and generated-comment module only |
| `@forschungsgruppe-digital-health/bpmn-extension-medical-terminology/properties-panel.css` | Scoped stylesheet for the properties panel |
| `@forschungsgruppe-digital-health/bpmn-extension-medical-terminology/types` | Standalone TypeScript declarations for the main entry point |
| `@forschungsgruppe-digital-health/bpmn-extension-medical-terminology/vite/types` | Standalone TypeScript declarations for the Vite plugin |

TypeScript declarations ship inside the package: both the main entry point and `/vite` expose
their `.d.ts` files via `package.json` `exports`, so TypeScript picks them up automatically when
`moduleResolution` is set to `"bundler"`, `"node16"`, or `"nodenext"`. No separate `@types/*`
package is needed.

## Other BPMN tools

The serialized format is ordinary BPMN `extensionElements` in its own namespace. A tool
does not need the properties-panel code or terminology providers to exchange it. It does
need to preserve unknown extension content on save.

Compatibility therefore has two separate levels:

- **Full bpmn-js integration:** visual editing, search, provider configuration, and typed
  moddle objects.
- **XML interoperability:** direct reading and writing of `mt:` elements in Camunda or a
  custom framework.

Before adoption, open an annotated test file in the target tool, save it, and compare the
`mt:` elements. BPMN conformance alone does not guarantee that an editor preserves foreign
extensions. See [XML schema](/schema/) for the framework-independent contract.

## Coexisting with other extensions

Multiple moddle extensions can share one BPMN file if every extension uses a distinct
namespace URI and registration key:

```js
const modeler = new BpmnModeler({
  moddleExtensions: {
    mt: TerminologyModdleDescriptor,
    custom: CustomDescriptor
  }
});
```

Do not register two descriptors with the same namespace URI. The conventional `mt` key
should also be used consistently across the application and fixtures.

The terminology stylesheet is scoped below `.medical-terminology`, but the host remains
responsible for loading the base bpmn-js and properties-panel styles.

## Current limitations

- Only the latest published extension version receives security fixes; there is no
  long-term-support branch.
- The barrel import is designed for bundlers, not plain Node ESM.
- The repository's bpmnlint plugin is used internally and is not a separately published
  consumer package.
- Foreign BPMN editors may discard extension content they do not understand.
- bpmn-js itself drops elements of another extension from `bpmn:extensionElements` when an element
  is copied and pasted, unless the package of that extension is loaded. On a change of the element
  type (wrench menu) this package keeps them. Opening and saving loses nothing.
- A minimal application with the default configuration has about 9.2 MB of JavaScript (1.6 MB
  with gzip), mostly the bundled HL7 code systems
  ([Known limitations](/properties-panel/#known-limitations)).

See [Support](/support/) for reporting compatibility problems.
