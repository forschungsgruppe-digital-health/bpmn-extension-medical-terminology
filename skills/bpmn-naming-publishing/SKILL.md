---
name: bpmn-naming-publishing
description: Check the terminology package against npm/bpmn.io packaging conventions and the publish check before a release or when editing extension/package.json. Verifies name, entry points, files in the tarball, peer dependencies, versions and what stops a release from reaching npmjs.com or GitHub Packages.
---

# Naming & publishing conventions

The deterministic checks decide; you explain and propose the diff.

## Run

```bash
npm run check:packages        # node tools/check-package-conventions.mjs
npm run versions              # node tools/check-versions.mjs
npm run publish:check -- --npm stage --github-packages true --repository forschungsgruppe-digital-health/bpmn-extension-medical-terminology --private false
```

`npm run publish:check` without options reads the repository variables as CI
passes them; locally it reports that publishing is off.

## What they enforce

- **`check:packages`:** the packaging rules of bpmn.io for `extension/`, read
  from the manifest and from the files `npm pack --dry-run` reports: an
  accepted name, a `license` and a `LICENSE` file in the tarball, entry points
  and `exports` targets that are in the tarball, imports that resolve, the
  bpmn.io UI stack as `peerDependencies`. The private lint plugin is named and
  not checked.
- **`versions`:** every file that `release-please-config.json` lists under
  `extra-files` agrees with `.release-please-manifest.json`, and the descriptor
  and the lint plugin are listed. That the list keeps all nine places
  (`CITATION.cff`, `codemeta.json` and the XSD included) is checked by
  `extension/test/tools/release-setup.test.js`.
- **`publish:check`:** everything in the repository that would stop a release:
  an unknown value of `NPM_PUBLISH` or `GITHUB_PACKAGES_PUBLISH`, a version
  without a usable dist-tag, a `repository.url` other than this repository, a
  name outside the owner's scope, `"private": true`, a lifecycle script npm
  would run when packing, and any `publishConfig` other than
  `"access": "public"`.
- **`npm test`** (`extension/test/tools/release-setup.test.js`): `LICENSE` is
  identical to the repository `LICENSE`, `THIRD_PARTY_NOTICES.md` is in the
  tarball, and no test file is.

## When proposing fixes

- Keep the name
  `@forschungsgruppe-digital-health/bpmn-extension-medical-terminology`, the
  `exports` map (`"."`, `"./moddle"`, `"./properties-panel"`, `"./diagram"`,
  `"./vite"` and the others listed there) and the declared peer ranges; removing
  an entry of `exports` is a breaking change.
- Never add `publishConfig.registry`, a `prepare`/`prepack` script or a build
  step: the release packs the files as committed, with `--ignore-scripts`.
- Never edit a version to make `versions` pass; report which file differs.
- Never publish by hand, and never set a publish variable, secret or
  environment without an explicit request. `docs/publishing.md` has the setup,
  `docs/releasing.md` the release.

Present a concrete `package.json` diff, then re-run the three commands to
confirm zero errors before opening the PR.
