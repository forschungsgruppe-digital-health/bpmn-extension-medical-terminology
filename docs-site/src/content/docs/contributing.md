---
title: Contributing
description: How to get the repository running, how it is laid out, how the documentation is built, and how changes are reviewed and merged.
---

This page is the working guide for changing the repository: how to get it running, how it is laid
out, how the documentation is built and what a good pull request looks like. It expands the
repository's [`CONTRIBUTING.md`](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/blob/main/CONTRIBUTING.md),
which stays the short canonical version. The tests and checks are described in
[Testing and checks](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/blob/main/docs/testing.md),
a release in [Releasing](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/blob/main/docs/releasing.md).

Before you start, two rules apply to every change without exception:

:::danger[Non-negotiable]
- **Only obviously synthetic clinical data** may appear anywhere — in the repository, in a test
  fixture, in an issue, or in a pull request. Never commit or transmit real patient data or
  realistic clinical identifiers.
- **Clinical semantics live only in `mt:` elements** under `bpmn:extensionElements`. BPMN core
  and BPMN-DI structures are never changed to carry clinical meaning.
:::

## Getting the repository running

### Prerequisites

- **Node.js 22 (22.13 or later) or 24.** `devEngines` in the root `package.json` lists these two,
  and CI tests both: npm stops on any other version. The [version matrix](/version-matrix/) records
  the Node majors used by CI.
- **`xmllint`** (from `libxml2-utils` on Debian and Ubuntu) for the XSD validation steps. Without
  it, `npm run check:xsd` and `npm run xsd:ext` cannot run.
- A checkout of the repository. Some of the tooling only does its job inside a git working tree.

```bash title="Clone and install"
git clone https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology.git
cd bpmn-extension-medical-terminology
npm ci --legacy-peer-deps
```

`npm ci` installs exactly the versions in `package-lock.json`. Change a dependency with npm 11, which
comes with Node.js 24. On Node.js 22 write `npx npm@11 install <package>@<range>`: npm 10, which comes
with it, rewrites the lockfile.

The repository's `.npmrc` sets `legacy-peer-deps` as well, so a plain `npm ci` in the root gives the
same result. Every workflow in continuous integration uses the flag too. It is a precaution, not a
requirement: today the dependencies also resolve with `--legacy-peer-deps=false`, to the same
versions.

Installing also runs the root `prepare` script, which points git at the repository's committed
hooks by setting `core.hooksPath` to `.githooks`. It is written so it can never fail an install:
if this is not a git checkout, or git is unavailable, it prints a notice and exits successfully.
You can re-run it at any time with `npm run hooks:install`.

:::tip[Devcontainer]
The repository ships a `.devcontainer` definition that installs `xmllint` and the workspace
dependencies on create, and starts the demo modeler on port 5173 on attach. Its image uses
Node 24, the version in `.nvmrc`.
:::

### Run the demo modeler

```bash
npm run dev
```

This starts the Vite dev server for the `demo/` workspace — a bpmn-js modeler with the extension
and its properties panel already wired up. It is the fastest way to see the effect of a change,
and it is the reference for how a host application integrates the package; the
[decision and quick-start page](/) explains the supported integration paths.

Without configuration the demo contacts no terminology server and offers only the bundled code
systems. To connect a server on your machine, see
[Try it in the demo](/configuration/terminology-server/#try-it-in-the-demo). What the public demo
and the preview builds may turn on, and which sign-offs that needs, is in
[Demo release gates](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/blob/main/CONTRIBUTING.md#demo-release-gates).

## Workspace layout

The repository is an npm workspace root. The root package is private and is never published.

| Path | What it is |
|---|---|
| `extension/` | The published package. Raw ESM source under `extension/src/`, tests under `extension/test/`, and the bpmnlint plugin under `extension/lint/`. |
| `demo/` | The private bpmn-js integration demo. Never published; it is the worked integration example. |
| `examples/valid/` | Synthetic BPMN fixtures that must pass every conformance check. |
| `examples/invalid/` | Negative fixtures that must **fail** linting. Continuous integration fails if they start passing. |
| `schema/` | The generated `medical-terminology.xsd` and its README. Generated from the moddle descriptor — never hand-edited. |
| `tools/` | Deterministic conformance, packaging and documentation checks — plain Node scripts, plus one shell script for the XSD core validation. |
| `e2e/` | The browser test against the built demo. |
| `docs/` | The narrative documentation: the arc42 architecture set, the bpmn.io extension primer and the decision records. |
| `docs-site/` | This documentation site. Deliberately **not** an npm workspace, so its dependency tree stays out of every other install. |

The workspace list is `extension`, `demo`, and `extension/lint/bpmnlint-plugin-terminology`.
The published package has **no build step**: it ships the source as ESM, so what you read in
`extension/src/` is exactly what a consumer executes.

## Tests and checks

```bash
npm test            # the Vitest suite
npm run validate    # the full gate: run it before you push
```

Continuous integration and the pre-push hook run the same gate.
[Testing and checks](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/blob/main/docs/testing.md)
lists every step of it and says how to read the coverage report, how to update the regression
files, and how to run the mutation test and the browser test, which are not part of the gate.

## The documentation site

The pages you are reading live in `docs-site/src/content/docs/` as Markdown with YAML
frontmatter. `docs-site/` has its own `package.json` and its own dependency tree, kept out of the
workspace set on purpose: it is a documentation artefact, not part of the published package.

```bash title="Build and preview the site locally"
npm run docs:install   # one-off: install the site's own dependencies
npm run docs:dev       # refresh the TypeDoc output, then serve with live reload
npm run docs:build     # refresh the TypeDoc output, then build the static site
npm run docs:preview   # serve the built output
```

The site needs Node.js 24, or 22 from 22.23.4 on: Astro stops on an older version. On Node.js 22
install its dependencies with `npm ci --prefix docs-site`, because npm 10 would rewrite
`docs-site/package-lock.json`.

Several parts of the site are generated rather than written by hand:

- **`src/content/docs/api/`** is produced by the `starlight-typedoc` plugin while the site builds,
  from the JSDoc in `extension/src/`. It is git-ignored. To change what appears on the
  [API reference](/api/), change the JSDoc on the symbol, not the generated page. (`npm run
  docs:api` runs TypeDoc separately, into `docs-site/.typedoc-out/`; that copy feeds the coverage
  gate below and the script that derives the API sidebar from the `@category` tags.)
- **`public/ns/terminology/v1/`** is staged from the descriptor and generated XSD during a
  documentation build. Edit the moddle descriptor rather than these staged files.
- **`src/content/docs/configuration/defaults.md`** is written by
  `tools/generate-config-defaults.mjs` from the assembled default configuration. Unlike the other
  two it *is* committed, and `npm run docs:defaults:check` — part of `npm run check:conformance` —
  fails the build when the page and the code disagree.
- **`src/content/docs/version-matrix.md`** is generated from the published-version snapshot and
  release tags. Normal builds use the snapshot without registry credentials, and
  `npm run docs:versions:check` checks for drift. A maintainer refreshes the snapshot after each
  release: see
  [Refresh the version matrix](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/blob/main/docs/releasing.md#refresh-the-version-matrix).

Two further gates protect the generated reference:

- `npm run docs:types` runs the TypeScript checker over the JavaScript source and fails on a
  short allowlist of error codes — the ones that make the published reference *wrong* rather than
  merely incomplete. An unresolvable module specifier renders every type from it as `any`, and a
  JSDoc tag naming a parameter that does not exist publishes prose against the wrong symbol. The
  full strict sweep reports a great deal more; the gate deliberately ignores work nobody has
  scheduled. Add `--all` to see everything while still gating on the allowlist.
- `npm run docs:gate` regenerates the reference and compares its documentation coverage against
  the committed baseline in `tools/api-docs-baseline.json`. Coverage may improve freely; it may
  not regress. After an improvement, record the new floor with
  `node tools/check-api-docs.mjs --update` and commit the baseline in the same change. The figure
  counts exports and their members, not parameters: an option that is missing in the JSDoc does
  not lower it.

Both run in the `docs-preview` workflow, which fires on a pull request that touches the site,
the docs, the extension source or the documentation tooling. It builds the whole published tree
and attaches it as a downloadable artifact rather than deploying it, because GitHub Pages serves
one site per repository and its environment accepts deployments from the default branch only. On
`main`, the `deploy-site` workflow builds the same tree — this site at the root, the interactive
demo under `/demo/` — and publishes it to GitHub Pages.

## Commits, branches and reviews

**Pull-request titles follow Conventional Commits.** Pull requests are squash-merged, so the title
of a pull request becomes the commit that release-please reads: `feat:` and `fix:` decide what the
next release is, and a `!` after the type marks a breaking change. Use the type that matches the
change — `feat`, `fix`, `docs`, `refactor`, `test`, `chore`,
`ci`, `build`, `perf` — with an optional scope, and write the subject as an instruction:
`fix(terminology): harden provider discovery`.

**Changes land through pull requests into `dev`.** A release is promoted with a separate pull
request from `dev` to `main`. Do not push directly to `main`.

Continuous integration (`.github/workflows/validate.yml`) runs on pushes and pull requests against
both branches, in three jobs: one installs, lints the BPMN fixtures, asserts that the *invalid*
fixtures still fail, runs the tests and builds the workspaces, on Node.js 22 and on 24; the second
runs the full conformance and package-convention gates plus an audit of production dependencies that
fails on any high or critical advisory; the third runs the tests once more with the lowest supported
bpmn.io versions. A last job, `validate`, passes only if all of them did.

A pull request that is easy to merge tends to look like this:

- **One logical change.** Split a refactor away from the behaviour change it enables; they are
  much easier to review — and to revert — apart.
- **Green locally before it is pushed.** `npm run validate` passes on your machine.
- **Tests that would have failed before the change.** For a fix, a test that reproduces the bug.
  For a feature, tests for the ordinary path and for the failure paths.
- **Documentation updated in the same pull request.** If the change alters behaviour a reader
  relies on — a configuration option, a default, a provider contract — the page that describes it
  changes with it. A change that makes the documentation wrong is not finished.
- **A description that says why.** What problem this solves, what was considered and rejected, and
  anything a reviewer should look at sceptically.

Some changes need more than a review:

- **Renaming or removing a moddle type or property** in `extension/src/moddle/medical-terminology.json` is a
  breaking change to the data format and needs explicit human sign-off. Changing the descriptor's
  namespace `uri` is a deliberate breaking change that needs its own decision record. The current
  authority and versioning rules are fixed by
  [ADR-0004](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/blob/main/docs/adr/0004-namespace-authority-and-versioning.md).
- **Adding a moddle type or a child element to a type, or adding or changing a default** needs explicit human sign-off too.
  Older installations drop such data on save, or stored files change their meaning. Only a new
  optional attribute without a default is safe: see
  [Changing the format later](/schema/#changing-the-format-later).
- **A non-trivial architectural decision** gets a record in `docs/adr/`, using the template in
  that directory. Existing records cover versioning and release automation, the bundled
  terminology defaults, the bounds on automatic package discovery, and namespace authority and
  versioning.

## Releases

Releases are automated by release-please and made by a maintainer:
[Releasing](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/blob/main/docs/releasing.md)
has the steps, and
[Publishing](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/blob/main/docs/publishing.md)
the registries and their setup. The package, the lint plugin, the moddle descriptor, the generated
XSD and the citation files carry one version, which `npm run versions` checks. The namespace URI is
not part of it: it is the data-format contract and changes only by hand
([ADR-0001](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/blob/main/docs/adr/0001-versioning-and-release-please.md)).
[Compatibility](/compatibility/#installation) and the [version matrix](/version-matrix/) say where
the package is published and how to install it.

## Also worth reading

- [Extending the extension](/extending/) — the concepts behind providers and adapters, and the
  bpmn.io mechanisms this package sits on.
- [Architecture overview](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/blob/main/docs/ARCHITECTURE.md)
  — the component boundaries and recorded architecture decisions.
- [API reference](/api/) — every exported symbol, generated from the source.
