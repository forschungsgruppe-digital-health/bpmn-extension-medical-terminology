# Contributing

## Setup

```bash
git clone https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology.git
cd bpmn-extension-medical-terminology
npm install --legacy-peer-deps
```

Use Node.js 24. It is the version CI tests, and `devEngines` in `package.json`
names it: `npm install` and `npm ci` stop on any other major version.

## Layout

| Path | Purpose |
|---|---|
| `extension/` | Published `@forschungsgruppe-digital-health/bpmn-extension-medical-terminology` package |
| `demo/` | Private bpmn-js integration demo |
| `examples/valid/` | Synthetic BPMN fixtures |
| `examples/invalid/` | Negative BPMN fixtures |
| `tools/` | Conformance and publishing checks |

## Commands

```bash
npm test
npm run test:coverage
npm run build --workspace=demo
npm run check:conformance
npm run check:packages
npm run generate:hl7:check
npm run verify
npm run dev
```

`npm run verify` is the required local quality gate. BPMN-core XSD validation
is informational because the standard schema does not validate foreign
extension content; moddle roundtrip stability and BPMN linting are blocking.
`npm run check:conformance` also runs `npm run check:demo-gates`, which fails
when a GitHub workflow or a committed env file sets a demo terminology variable
that shared demo builds may not set (see [Demo release gates](#demo-release-gates)).
When the `hl7.terminology.r4` dependency changes, regenerate the checked-in
HL7 CodeSystem resource with `npm run generate:hl7`.

### Test coverage and regression tests

`npm run test:coverage` runs the tests, writes `extension/coverage/index.html`
and fails below the floors in `extension/vitest.config.js`. `npm run verify` and
CI use it. The number covers the shipped code in `extension/src/`; never lower a
floor to merge a change, add the missing test instead.

`extension/test/regression/` compares the public API and exported BPMN XML with
committed files. A difference there is a change for users: review it, and update
the files with `npx vitest run test/regression -u` in `extension/` only when it
is intended. See the
[contributing guide](docs-site/src/content/docs/contributing.md#test-coverage).

### Demo release gates

Applies to the public demo (`pages.yml`) and PR preview artifacts (`docs-preview.yml`):

- Before setting repository variable `DEMO_OPT_IN_FHIR_BASE_URL`: obtain written confirmation from HL7 Deutschland e.V. and review of `#live-search-overlay`, banner, and licence notice by the TU Dresden data protection officer, and record date and storage location of both sign-offs.
- Before setting repository variable `ALLOW_GH_PAGES_SCT_PREVIEW=true` (which passes `https://tx.fhir.de/fhir` as `VITE_OPT_IN_FHIR_BASE_URL` when `DEMO_OPT_IN_FHIR_BASE_URL` is unset and `11000274103` as `VITE_OPT_IN_SNOMED_EDITION` to the Pages and preview builds, falling back to disabled otherwise): ensure BfArM confirmation for licence self-declaration and documentation in the MLDS declaration (as well as the `tx.fhir.de` live-search sign-offs above) are in place.

## GitHub workflows

- Every workflow has `permissions: contents: read` at the top. A job that needs
  more lists its own scopes.
- Every `actions/checkout` step sets `persist-credentials: false`; no step pushes
  with git.
- Every action is pinned to a full commit SHA, with its release in a comment (see
  below).

`npm test` fails on a workflow that starts with other permissions or none, on a
checkout without that setting and on an action that is not pinned.

### Node.js versions

`devEngines` in the root `package.json` lists the Node.js majors to work with,
one caret range each (`^24.0.0`), with `onFail: error`. The `node-version` matrix
in `validate.yml` tests exactly these majors, every other `actions/setup-node`
step and the dev container image use one of them, and `engines.node` is their
open floor (`>=24`). Change them together: `npm test` fails when they differ
(`extension/test/tools/node-versions.test.js`).

### Pinned actions

```yaml
uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1
```

A tag such as `@v7` can be moved to other code later; a commit SHA cannot.
Dependabot proposes updates of the SHA and the comment together. To add or change
an action by hand, look up the commit of the full release tag, and update every
reference of that action:

```bash
gh api repos/actions/checkout/commits/v7.0.1 --jq .sha
```

## Changes of the template

The repository started from
[bpmn-extension-template](https://github.com/forschungsgruppe-digital-health/bpmn-extension-template)
and has moved on since. `.template.json` names the template commit up to which its
changes have been looked at.

- `npm run template:status` lists what the template has changed since then and
  changes nothing here. The workflow `template-status` runs it once a week and
  keeps one issue about it. Close the issue if nothing in it is wanted: it stays
  closed until the template changes again.
- `npm run template:update` merges those changes on a new branch without
  committing them. Review every file: this repository solves several things in its
  own way. Then run `npm install` and `npm run verify`, and open a pull request
  into `dev`. For a few changes it is easier to take them over by hand and to run
  `npm run template:update -- --record`, which only updates `.template.json`.

The template describes both commands in its `docs/using-the-template.md`
(*Getting later template changes*). `tools/template-*.mjs` and `tools/lib/` are
unchanged copies from the template, so fix problems there first. `npm test` covers
their main cases (`extension/test/tools/`); the template has the full tests.

## Terminology extension rules

Clinical data belongs only in `mt:` elements under
`bpmn:extensionElements`. Do not change BPMN core structures or BPMN-DI data
for clinical semantics. Examples and tests must use clearly synthetic data.

Moddle descriptor changes live in `extension/src/moddle/medical-terminology.json`.
Renaming or removing a moddle type or property is a breaking change and needs
human approval. So does a new type, a new child element in a type, and a new or
changed default: older installations drop such data on save, or stored files
change their meaning. Only a new optional attribute without a default is safe.
[Changing the format later](docs-site/src/content/docs/schema.md#changing-the-format-later)
shows what was measured.

Default annotatable BPMN element types for both the package and the demo live in
`extension/src/config/annotation-config.json` (consumers override them at runtime via
`includeTypes`, `excludeTypes`, or `targetTypes` on `createTerminologyPropertiesPanelModule`).

## Publishing

The published package is `@forschungsgruppe-digital-health/bpmn-extension-medical-terminology`.
Release candidates (`-rc.N`) are staged on npm, become public there under the
`rc` tag once a maintainer approves them, and are mirrored to GitHub Packages.
Stable releases go only to GitHub Packages (`https://npm.pkg.github.com`), where
the package is private. Check the prospective archive before release:

```bash
cd extension
npm pack --dry-run
```

Changes land through pull requests into `dev`. Promote a release through a
separate `dev` to `main` pull request; release-please manages versions and
tags. Do not push directly to `main`. See also [npm staging setup](docs/NPM-STAGING.md),
[developer integration test](docs/DEVELOPER-TEST.md), and
[process-designer UI test](docs/DESIGNER-TEST.md).

### Version consistency and release handoff

`extension/package.json` is the version reference for each checkout. Release
Please updates the coupled artifacts listed in
[ADR-0001](docs/adr/0001-versioning-and-release-please.md), including citation
metadata and both extension/lint-plugin entries in the root lockfile. Run
`npm run check:versions` to compare them; it is also part of `npm run verify`,
the pre-push hook, PR validation, and the publish gate. The publish gate additionally
checks that the release tag equals `terminology-v<package version>`.
Manual publish retries run from the `main` workflow, require an existing release
tag as input, and check out that tag rather than publishing the current `main`
working tree. The same tag/version gate applies to automatic and manual runs.

On every push to `main`, `release-please.yml` first runs all checks of
`validate.yml` on the pushed commit (job `verify`). Only if they pass does
Release Please update the release PR or, after its merge, create the tag and the
GitHub Release. If `verify` fails, that run creates neither. After a temporary
failure, re-run the failed jobs; otherwise fix the cause through `dev`. Release
Please then tags the merge commit of the release PR, not the commit with the fix.
Publishing checks out that tag and runs `npm run verify` on it. If that fails too,
the release is not published: release the fix as the next version.

The jobs that publish (`npm-stage.yml`, `publish.yml`) check out nothing and run
no code of the repository. They publish the archive that the job `pack` has
verified and packed (see [npm staging automation](docs/NPM-STAGING.md)). A test in
`extension/test/tools/` keeps this layout.

After every release:

1. Check the release tag and successful publish workflow on `main`.
2. Open a pull request with **base `dev`, head `main`** to bring the release
   manifest, package versions, lockfile, schema and changelog back to development.
3. Wait for validation and merge using a **merge commit**, preserving the shared
   ancestry. Do not squash or rebase the release handoff.
4. Update the local `dev` checkout and run `npm run check:versions` before starting
   the next release cycle. Do not manually invent the next package version.

If a correction accompanies the handoff, create a branch from `dev`, merge
`origin/main` into it, add the correction and open its PR into `dev`; preserve
that merge history as well. Existing release tags are immutable. Corrections to
already released metadata take effect in the next release.

The namespace URI, medical CodeSystem versions, dependency versions, the CFF
schema version, historical changelog entries and synthetic test versions do not
track the extension's package version. The private demo has its own version.
