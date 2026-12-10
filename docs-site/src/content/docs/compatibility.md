---
title: Installation & compatibility
description: Supported package, runtime, bpmn-js, and framework-independent XML usage.
---

## At a glance

| Area | Current support |
| --- | --- |
| Package format | Raw ESM |
| Application build | Vite, Rollup, webpack, esbuild, or comparable bundler |
| Node for repository development | Node.js 24 or later |
| bpmn-js | `>=15` |
| bpmn-js-properties-panel | `>=5` |
| @bpmn-io/properties-panel | `>=3` |
| Other BPMN frameworks | XML format usable if unknown extension elements are preserved |
| Package manager | npm (Yarn 4 cannot resolve Simplifier tarball URLs) |
| Registry | GitHub Packages for stable releases; npm staging for release candidates |

## Installation

### Release candidates (npm)

Release candidates are staged publicly on npm for evaluation. Check the
[version matrix](/version-matrix/) for available release-candidate versions, then install with
npm:

```bash
npm install @forschungsgruppe-digital-health/bpmn-extension-medical-terminology@rc
```

### Stable releases (GitHub Packages)

Stable releases are published under the GitHub organisation scope. Configure the scope in the
consumer's `.npmrc` and authenticate with a GitHub token that has `read:packages`:

```ini
@forschungsgruppe-digital-health:registry=https://npm.pkg.github.com
//npm.pkg.github.com/:_authToken=${GITHUB_TOKEN}
```

```bash
npm install @forschungsgruppe-digital-health/bpmn-extension-medical-terminology
```

Do not commit a token to the repository.

:::note[Package manager and Simplifier dependencies]
Use **npm** to install this package. Yarn 4 cannot resolve the package's Simplifier-hosted FHIR
terminology dependencies (`https://packages.simplifier.net/...`). With npm, no extra registry
configuration is required for those dependencies, though corporate or hospital firewalls must
allow outbound access to `packages.simplifier.net` during install (or mirror the tarballs).
:::

## JavaScript and bpmn-js

The library ships source ESM instead of a compiled browser bundle. Its public barrel also
loads the properties-panel integration, whose dependency resolution requires a bundler.
Use it from an application build rather than importing the barrel directly in a plain Node
process.

The host owns `bpmn-js` and the properties-panel packages through peer dependencies. Keep
their installed versions inside the declared ranges shown above. The exact versions tested
by this repository are listed in the [version matrix](/version-matrix/); this is one tested
combination, not proof for every version in the peer ranges. Import the normal host styles in
addition to `properties-panel.css` from this package.

Always register the XML descriptor:

```js
moddleExtensions: {
  mt: TerminologyModdleDescriptor
}
```

Without it, bpmn-js cannot create typed terminology objects and may report or discard
unrecognized `mt:` content during serialization.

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

See [Support](/support/) for reporting compatibility problems.
