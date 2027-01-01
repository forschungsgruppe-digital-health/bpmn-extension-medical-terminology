# Contributing

Set up, change something, open a pull request into `dev`. The checks tell you
what is wrong.

- The tests and every step of the gate: [Testing and checks](docs/testing.md)
- Making a release: [Releasing](docs/releasing.md)
- The registries and their setup: [Publishing](docs/publishing.md)
- The workflows and their rules: [Continuous integration](docs/continuous-integration.md)
- A vulnerability or a leaked secret: never write about it in public, follow
  [`SECURITY.md`](SECURITY.md)

## Setup

```bash
git clone https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology.git
cd bpmn-extension-medical-terminology
npm ci --legacy-peer-deps
```

Use Node.js 24 (`.nvmrc`) or 22 (22.13 or later). CI tests these two, and
`devEngines` in `package.json` lists them: npm stops on any other version. To change
a dependency, see [Lockfile](#lockfile).

## Layout

| Path | Purpose |
|---|---|
| `extension/` | Published `@forschungsgruppe-digital-health/bpmn-extension-medical-terminology` package |
| `demo/` | Private bpmn-js integration demo |
| `examples/valid/` | Synthetic BPMN fixtures |
| `examples/invalid/` | Negative BPMN fixtures |
| `tools/` | Conformance and publishing checks |
| `e2e/` | Browser test against the built demo |

## Commands

```bash
npm test
npm run test:coverage
npm run test:browser
npm run build --workspace=demo
npm run check:conformance
npm run check:packages
npm run generate:hl7:check
npm run validate
npm run dev
```

`npm run validate` is the required local quality gate, the checks CI runs.
[Testing and checks](docs/testing.md) lists its steps and says how to run and
read the tests. When the `hl7.terminology.r4` dependency changes, regenerate the
checked-in HL7 CodeSystem resource with `npm run generate:hl7`.

### Test coverage and regression tests

`npm run test:coverage` fails below the floors in `extension/vitest.config.js`;
never lower a floor to merge a change, add the missing test instead. A
difference in `extension/test/regression/` is a change for users. See
[Test coverage](docs/testing.md#test-coverage),
[Regression tests](docs/testing.md#regression-tests) and, before each larger
release, the [Mutation test](docs/testing.md#mutation-test).

### Browser test

`npm run test:browser` tests the built demo in a real browser. It is not part
of `npm run validate`, and its workflow `browser-test` is not required for a
merge: see [Browser test](docs/testing.md#browser-test).

### Demo release gates

Applies to the public demo (`pages.yml`) and PR preview artifacts (`docs-preview.yml`):

- Before setting repository variable `DEMO_OPT_IN_FHIR_BASE_URL`: obtain written confirmation from HL7 Deutschland e.V. and review of `#live-search-overlay`, banner, and licence notice by the TU Dresden data protection officer, and record date and storage location of both sign-offs.
- Before setting repository variable `ALLOW_GH_PAGES_SCT_PREVIEW=true` (which passes `https://tx.fhir.de/fhir` as `VITE_OPT_IN_FHIR_BASE_URL` when `DEMO_OPT_IN_FHIR_BASE_URL` is unset and `11000274103` as `VITE_OPT_IN_SNOMED_EDITION` to the Pages and preview builds, falling back to disabled otherwise): ensure BfArM confirmation for licence self-declaration and documentation in the MLDS declaration (as well as the `tx.fhir.de` live-search sign-offs above) are in place.

## Pull requests

1. Branch from `dev`, and open the pull request against `dev`.
2. Run `npm run validate` before you push.
3. Give the pull request a title of the form
   `<type>[(scope)][!]: <description>`, for example
   `fix(panel): keep the selected code system`.

Pull requests are squash-merged: each becomes one commit with this title, and
the title decides which version is released:

| Type | Below `1.0.0` | From `1.0.0` on |
|------|---------------|-----------------|
| `fix`, `perf` | patch | patch |
| `feat` | minor | minor |
| any type with `!`, for a breaking change | minor | major |
| `docs`, `chore`, `refactor`, `test`, `ci`, `build`, `style`, `revert` | no release | no release |

Until `1.0.0` is released, the maintainers name each version themselves
([Release candidates](docs/releasing.md#release-candidates)); the type still
decides whether and where a change appears in the changelog.

The check `pr-title` tests the form, not whether the type is right. If it fails,
edit the title, and the check runs again. It rejects the title `Revert "…"` that
GitHub suggests: write `revert: …`.

Write the commits on your branch as you like, with one exception: a paragraph
that starts with `BREAKING CHANGE:` makes the whole pull request breaking.

If you merge: keep the title GitHub fills in, and never merge while `pr-title`
has failed or has not run. Only a maintainer brings `dev` into `main`, as
[Releasing](docs/releasing.md#bringing-dev-into-main) says.

Never edit a release version or `extension/CHANGELOG.md`: Release Please writes
them. Only [When a release run fails](docs/releasing.md#when-a-release-run-fails)
names repairs by hand. The root `CHANGELOG.md` is written by hand.

### Lockfile

Change dependencies with `npm install <package>@<range>` or
`npm update <package>`, and commit `package.json` and `package-lock.json`
together. Use npm 11, which comes with Node.js 24: npm 10 drops the `libc` fields
from the lockfile. On Node.js 22 write `npx npm@11 install …`.

Never edit `package-lock.json` by hand. In a merge conflict, take the one of the
target branch, let npm add your changes, and commit the result:

```bash
git checkout origin/dev -- package-lock.json
npm install
```

## GitHub workflows

[Continuous integration](docs/continuous-integration.md) lists the workflows,
their [rules](docs/continuous-integration.md#rules-for-workflows), how to
[pin an action](docs/continuous-integration.md#pinned-actions) and how to change
the [Node.js version](docs/continuous-integration.md#nodejs-versions).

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
  own way. Then run `npm install` with npm 11 (see [Lockfile](#lockfile)) and
  `npm run validate`, and open a pull request into `dev`. For a few changes
  it is easier to take them over by hand and to run
  `npm run template:update -- --record`, which only updates `.template.json`.

The template describes both commands in its `docs/using-the-template.md`
(*Getting later template changes*). These are unchanged copies from the
template, so fix problems there first: `release-please.yml`, `pr-title.yml`,
`template-status.yml`, `tools/lib/`, `tools/test/` (except `peer-matrix.test.mjs`,
which belongs to this repository) and in `tools/` the scripts
`template-*.mjs`, `release-*.mjs`, `check-publish.mjs`, `check-versions.mjs` and
`check-package-conventions.mjs`. `npm run test:tools` runs the template's tests
of the release tools and workflows. `npm test` covers the main cases of the other
tools and what is specific to this repository (`extension/test/tools/`).

Because they are unchanged, some messages of these tools name pages and scripts
of the template that this repository does not have: `docs/using-the-template.md`,
`docs/validation.md`, `docs/packaging.md`, `npm run version:reset` and
`npm run package:smoke`. Read the pages in the
[template's `docs/`](https://github.com/forschungsgruppe-digital-health/bpmn-extension-template/tree/main/docs);
the two scripts do not apply here.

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

## Releases

The published package is
`@forschungsgruppe-digital-health/bpmn-extension-medical-terminology`, in
`extension/`. [Releasing](docs/releasing.md) says how a maintainer makes a
release, and [Publishing](docs/publishing.md) where it goes. See also the
[developer integration test](docs/DEVELOPER-TEST.md) and the
[process-designer UI test](docs/DESIGNER-TEST.md) for a candidate.

One version spans the package, the lint plugin, the descriptor, the XSD,
`CITATION.cff`, `codemeta.json` and two entries of the root lockfile
([ADR-0001](docs/adr/0001-versioning-and-release-please.md)). Release Please
sets all of them, and `npm run versions` fails if one differs. The namespace
URI, the versions of the code systems and of the dependencies, the CFF schema
version and the private demo have versions of their own.

To look at what a release would publish:

```bash
node tools/check-publish.mjs --npm stage --github-packages true --pack "$(mktemp -d)"
```
