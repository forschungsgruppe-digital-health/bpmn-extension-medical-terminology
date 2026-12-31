---
title: Contributing
description: How to get the repository running, what each quality gate proves, and how changes are reviewed, merged and released.
---

This page is the working guide for changing the repository: how to get it running, which checks
have to pass, and how a change travels from a branch to a published release. It expands the
repository's [`CONTRIBUTING.md`](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/blob/main/CONTRIBUTING.md),
which stays the short canonical version.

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
systems. It also offers no live search: `VITE_OPT_IN_FHIR_BASE_URL` gives visitors an optional,
consent-based live search on `tx.fhir.de`. The Pages workflow takes it from the repository
variable `DEMO_OPT_IN_FHIR_BASE_URL` (or defaults to `https://tx.fhir.de/fhir` when
`ALLOW_GH_PAGES_SCT_PREVIEW` is `'true'`; unset or empty means no live search), and passes
`VITE_OPT_IN_SNOMED_EDITION=11000274103` only when the repository variable
`ALLOW_GH_PAGES_SCT_PREVIEW` is `'true'` (unset or any other value falls back to disabled); the
`docs-preview` workflow uses the same variables. To try the consent-based live search locally, set
only this variable in `demo/.env.local`. To connect a server from the start instead, copy
`demo/.env.example` to `demo/.env.local` and set `VITE_FHIR_BASE_URL`, for example to
`https://tx.fhir.de/fhir` (development and non-commercial research only). Set the SNOMED CT
variables (`VITE_SNOMED_EDITION`, `VITE_SNOWSTORM_*`, or `VITE_OPT_IN_SNOMED_EDITION` for the
self-declaration unlock on top of the live search, which accepts only `11000274103`) only with a
licence for the edition. Restart
`npm run dev` afterwards. The server must allow the demo's browser origin through CORS; the demo
does not configure a Vite proxy and the package does not ship one. See
[Try it in the demo](/configuration/terminology-server/#try-it-in-the-demo).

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
| `docs/` | The narrative documentation: the arc42 architecture set, the bpmn.io extension primer, the decision records, and the user stories. |
| `docs-site/` | This documentation site. Deliberately **not** an npm workspace, so its dependency tree stays out of every other install. |

The workspace list is `extension`, `demo`, and `extension/lint/bpmnlint-plugin-terminology`.
The published package has **no build step**: it ships the source as ESM, so what you read in
`extension/src/` is exactly what a consumer executes.

## Tests

```bash
npm test
```

This runs the test script of every workspace that defines one, which today means Vitest over the
`extension/` suite covering adapters, providers, the registry, the configuration
assembly, the services, the properties-panel entries, the Vite plugin, the CLI and the lint rules.

The tests are the most reliable statement of what the code actually does, and they are the
fastest way to understand an unfamiliar corner of it. Two conventions matter:

- **Every new function gets a unit test**, and behaviour that crosses a layer boundary gets a
  test that exercises the crossing rather than mocking it away.
- **Before refactoring existing behaviour, pin it first.** Write tests that capture what the code
  does today, including anything that looks wrong, and do not "fix" the observed behaviour inside
  those tests. Correct it afterwards, in a separate change, where the diff shows what changed.

Run a single file while you work:

```bash
npx vitest run extension/test/core/TerminologyRegistry.test.js
```

### Test coverage

```bash
npm run test:coverage   # then open extension/coverage/index.html
```

This runs the same suite with Istanbul coverage and fails when a floor in
`extension/vitest.config.js` is missed. `npm run verify`, the pre-push hook and continuous
integration use it. A pull request shows the table in the summary of the `validate` run; the HTML
reports are attached there as the artifacts `coverage-report-node-22` and
`coverage-report-node-24`.

- **What counts:** every JavaScript file under `extension/src/`, also one that no test loads.
  The demo, `tools/` and the private bpmnlint plugin are not shipped and do not count, although
  they have tests.
- **What is not measured:** code that a test starts in a child process. The CLI in `src/cli/`
  therefore shows 0 %, although its tests run it.
- **Floors** are about one point below the measured value, stricter for `src/core/` and the
  annotation services. Add tests rather than lower a floor. After a clear improvement, raise it by
  hand.
- **A covered line is not a tested line.** Assert the behaviour; do not write a test only to
  execute code.
- `@vitest/coverage-istanbul` must have exactly the version of `vitest`. Update both together.

### Mutation test

A mutation test changes the source in many small ways and runs the tests against each change, a
*mutant*. A mutant that no test notices *survives*: the line may be covered, but nothing asserts
what it does. Run it by hand before each larger release. It is not a dependency, not a script and
not part of continuous integration, because it takes too long and its result needs a reader.

It covers the modules that decide which clinical data is read, sent and written: both server
adapters, the terminology configuration, `src/core/`, the annotation services and the
configuration of the panel. Use a fresh clone, so that nothing of it gets into your working copy:

```bash
git clone https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology.git mutation-test
cd mutation-test
npm ci --ignore-scripts
npm install --no-save --ignore-scripts @stryker-mutator/core@10.2.0 @stryker-mutator/vitest-runner@10.2.0
```

Add two files at its root. `vitest.stryker.config.js` leaves out the tests of the demo, because one
of them fails in the copy that [Stryker](https://stryker-mutator.io/) tests in, and the tests of the
tools, the packages, the examples and the whole panel, to save time:

```js
import { configDefaults, defineConfig } from 'vitest/config';
import base from './extension/vitest.config.js';

// One run without the two projects of the package.
const { projects, ...test } = base.test;

export default defineConfig({
  test: {
    ...test,
    include: ['extension/test/**/*.test.js'],
    exclude: [...configDefaults.exclude, 'extension/test/{cli,demo,examples,integration,panel,tools,vite}/**']
  }
});
```

`stryker.config.json` names the modules. The ignored folders hold symbolic links that Stryker cannot
copy:

```json
{
  "testRunner": "vitest",
  "vitest": { "configFile": "vitest.stryker.config.js" },
  "mutate": [
    "extension/src/adapters/*.js",
    "extension/src/config/terminology-config.js",
    "extension/src/core/*.js",
    "extension/src/properties-panel/config.js",
    "extension/src/services/Annotation*.js"
  ],
  "ignorePatterns": [".agents", ".claude"],
  "reporters": ["clear-text", "html"]
}
```

Then run it and open `reports/mutation/mutation.html`:

```bash
npx stryker run
```

How to read the result:

- **Survived** and **no coverage** are the two groups to look at. Start with code that decides about
  a code, a code system, a version or a kind of error; a wrong result there reaches the diagram.
- **Not every survivor is a gap.** Some mutants change only the wording of a message or behave
  exactly like the original. Do not write a test only to remove such a mutant.
- **A real gap** gets a test of the behaviour. If that test shows a defect, open an issue for it.
- **The score is for comparison, not a target.** In December 2026 it was 82 % for 2126 mutants
  (adapters 85 %, `src/core/` 85 %, terminology configuration 78 %, annotation services 80 %, panel
  configuration 82 %), in 12 minutes on a laptop. A module well below that deserves a look.

### Browser test

```bash
npx playwright install chromium   # once, and after an update of Playwright
npm run test:browser
```

The interface tests of the Vitest suite run in jsdom, which computes no layout and moves no cursor
in a text field. This command builds the demo and tests it with Playwright in Chromium (`e2e/`):
it opens a diagram, searches a code and accepts it with the keyboard, shows the comments, and
checks the exported XML. It searches the bundled code systems, never a live server: a request to any
other host is blocked and fails the test.

It is not part of `npm run validate`. In continuous integration it is the workflow `browser-test`,
which is not required for a merge.

### Regression tests

`extension/test/regression/` holds tests that compare with reviewed files or with generated input:

| Test | Protects | On an intended change |
|---|---|---|
| `public-api.test.js` | Exports of every `exports` subpath, declared types and moddle types | An added export or declared type only needs the updated file. Removing or renaming something is a breaking change and needs sign-off. So does a new moddle type or a new child element in one: see [Changing the format later](/schema/#changing-the-format-later). |
| `annotation-xml.golden.test.js` | Exported BPMN XML after adding, editing and removing an annotation | Diagrams saved by users change. Explain why in the pull request. |
| `*.property.test.js` | Round trip and URL building for arbitrary text, with fast-check | Fix the code or narrow the property with a reason. |

Update the reviewed files from the `extension/` directory and check the diff before you commit it:

```bash
npx vitest run test/regression -u
```

The property tests use a fixed seed, so they cannot fail at random. Try other input with
`FC_SEED=42 FC_RUNS=5000 npx vitest run test/regression`.

## Quality gates

The repository has one command that runs everything:

```bash
npm run verify
```

It is the required local gate and covers package conventions, coupled release versions, the
generated terminology drift guard, the conformance suite, and the tests. Running it before
pushing means a green push is a green pipeline, because the hooks, the editor tasks and
continuous integration all call the *same* npm scripts.

### What each gate proves

| Command | Blocking? | What it actually checks |
|---|---|---|
| `npm run check:packages` | yes | Packaging conventions of the published package, read from its manifest and from the files `npm pack --dry-run` reports: an accepted name, a declared `license` and a `LICENSE` file in the tarball, entry points and `exports` targets that are in the tarball, imports that resolve, and the bpmn.io UI stack as peer dependencies. The private lint plugin is not checked. |
| `npm run versions` | yes | That package, lockfile, moddle descriptor, generated XSD, and release metadata agree on the version in `.release-please-manifest.json`. It compares the files that `release-please-config.json` lists; a test (`extension/test/tools/release-setup.test.js`) keeps that list complete. |
| `npm run test:tools` | yes | The release workflow, the gate and the release tools, tested without a release: among others, that no job that can publish runs code of the repository. |
| `npm run generate:hl7:check` | yes | That the checked-in HL7 code-system resource still matches what the generator produces from the installed `hl7.terminology.r4` package. It is a drift guard: if the dependency moved and the generated file did not, this fails. Regenerate with `npm run generate:hl7`. |
| `npm run lint:bpmn` | yes | Runs bpmnlint over the repository's `.bpmn` files with `.bpmnlintrc` — the recommended and correctness rule sets plus the repository's own terminology plugin. This is BPMN *structure*: disconnected nodes, missing start and end events, implicit splits, dangling references. |
| `npm run check:roundtrip` | yes | Parses each fixture with the `mt:` moddle extension registered, serialises it, re-parses and re-serialises, and asserts the two serialisations are identical. It also compares extension-element counts to detect content silently dropped on parse. This is where *extension* correctness is actually established, because the standard BPMN schema cannot check it. Add `--strict` to turn moddle parse warnings into failures. |
| `npm run xsd:gen:check` | yes | That `schema/medical-terminology.xsd` is exactly what `tools/moddle-to-xsd.mjs` generates from the moddle descriptor right now. The descriptor is the single source of truth; the schema is derived. See the [schema](/schema/) page. |
| `npm run xsd:ext` | yes | Validates each example against BPMN core **and** the extension's own schema in one pass, by generating a small driver schema that imports both. This works because the BPMN schema admits foreign content through a lax wildcard — a validator only checks it if it already holds a schema for that namespace. |
| `npm run check:xsd` | informational | Validates the BPMN *core* of each file against the official OMG schema. Informational by design: a green result says nothing about the extension content, which the lax wildcard lets through unchecked. Pass `--strict` to make an invalid core fail. |
| `npm run docs:defaults:check` | yes | That the generated [default configuration](/configuration/defaults/) page still matches the configuration the code assembles. The values it documents — which terminology server is contacted, which code systems and value sets the built-in providers use — are module-private constants, so the page is generated from the assembled configuration itself and this check fails when the two drift. Regenerate with `npm run docs:defaults`. |
| `npm run docs:namespace:check` | yes | That the generated namespace reference still matches the moddle descriptor and XSD. |
| `npm run check:namespace` | yes | That descriptor, XSD, examples, documentation, and package metadata consistently use the versioned `mt:` namespace URI. |
| `npm run check:demo-gates` | yes | That no GitHub workflow, local action (`.github/actions/`), npm script of a committed `package.json` or committed env file sets a demo terminology variable that a shared build may not set: `VITE_FHIR_BASE_URL`, `VITE_SNOMED_*`, `VITE_SNOWSTORM_*` and `VITE_OPT_IN_SNOMED_EDITION_VERSION` with any value, `VITE_OPT_IN_FHIR_BASE_URL` with anything other than `${{ vars.DEMO_OPT_IN_FHIR_BASE_URL }}` (or with the gated `ALLOW_GH_PAGES_SCT_PREVIEW == 'true'` `tx.fhir.de` fallback), and `VITE_OPT_IN_SNOMED_EDITION` with anything but `${{ vars.ALLOW_GH_PAGES_SCT_PREVIEW == 'true' && '11000274103' || '' }}`. It backs the release gate in `CONTRIBUTING.md`, section "Demo release gates", as a tripwire: it recognises the usual assignment forms (YAML keys, `NAME=…`, `export`, writes to `$GITHUB_ENV`, `core.exportVariable`), not other step shells, script files a workflow runs or files copied to `demo/.env*`, which need the same sign-off in review. The `docs-preview` workflow also runs it as its own step before it builds; a pull request that also edits `docs-preview.yml` can drop that step, so only the failing PR validation and review catch it. |
| `npm run test:coverage` | yes | The Vitest suite, and that the coverage of `extension/src/` stays above the floors in `extension/vitest.config.js`. `npm test` runs the suite without coverage. |

`npm run check:conformance` runs the BPMN lint, moddle round-trip, generated-XSD,
combined extension-XSD, informational BPMN-core XSD, generated-defaults, namespace, and demo
build-gate checks.
`npm run validate` adds package conventions, release-version consistency, the tests of the
release tools, generated terminology data, and the tests. `npm run verify` is the same command.

:::caution[No JavaScript linter yet]
The repository has no ESLint configuration. Match the style of the file you are editing; there is
no automated arbiter to appeal to.
:::

### Git hooks

Both hooks live in `.githooks/` and are enabled by the install.

- **pre-commit** is conditional. It runs the conformance checks only when a `.bpmn` file or the
  moddle descriptor is staged, and the package-convention check only when a `package.json` is
  staged. If node cannot be found it prints a notice and lets the commit through rather than
  blocking you.
- **pre-push** runs the full `npm run verify`. It first clears the repository variables that git
  passes to hooks (`git rev-parse --local-env-vars`). From a linked worktree these include an
  absolute `GIT_DIR`, and tests that create throwaway repositories would otherwise change your
  checkout.

Bypass either once with `git commit --no-verify` or `git push --no-verify`. Use it for a
work-in-progress push to your own branch, not to get a red change past review.

The same scripts are available as VS Code tasks (**Terminal → Run Task…**), including a strict
round-trip variant, so you can run an individual gate without memorising the script names.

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
  release tags. After publishing (for a release candidate: after its npm stage is approved), fetch
  all tags and run
  `node tools/generate-version-matrix.mjs --refresh` with `curl` and `gh` authenticated with
  `read:packages`; commit both the snapshot and the matrix. The refresh includes only public
  packages and stable or release-candidate versions. Normal builds use the snapshot without
  registry credentials. Run `npm run docs:versions:check` to check for drift.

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
  `node tools/check-api-docs.mjs --update` and commit the baseline in the same change.

Both run in the `docs-preview` workflow, which fires on a pull request that touches the site,
the docs, the extension source or the documentation tooling. It builds the whole published tree
and attaches it as a downloadable artifact rather than deploying it, because GitHub Pages serves
one site per repository and its environment accepts deployments from the default branch only. On
`main`, the `deploy-site` workflow builds the same tree — this site at the root, the interactive
demo under `/demo/` — and publishes it to GitHub Pages.

## Commits, branches and reviews

**Commit messages follow Conventional Commits.** This is not decoration: release-please derives
the next version and the changelog from the commit history, so `feat:` and `fix:` decide what the
next release is, and a `feat!:` or a `BREAKING CHANGE:` footer is how a breaking change announces
itself. Use the type that matches the change — `feat`, `fix`, `docs`, `refactor`, `test`, `chore`,
`ci`, `build`, `perf` — with an optional scope, and write the subject as an instruction:
`fix(terminology): harden provider discovery`.

**Changes land through pull requests into `dev`.** A release is promoted with a separate pull
request from `dev` to `main`. Do not push directly to `main`.

Continuous integration (`.github/workflows/validate.yml`) runs on pushes and pull requests against
both branches, in two jobs: one installs, lints the BPMN fixtures, asserts that the *invalid*
fixtures still fail, runs the tests and builds the workspaces, on Node.js 22 and on 24; the other
runs the full conformance and package-convention gates plus an audit of production dependencies that
fails on any high or critical advisory. A last job, `validate`, passes only if both of them did.

A pull request that is easy to merge tends to look like this:

- **One logical change.** Split a refactor away from the behaviour change it enables; they are
  much easier to review — and to revert — apart.
- **Green locally before it is pushed.** `npm run verify` passes on your machine.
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

## How a release is cut

Pull requests are squash-merged, so the title of a pull request is the Conventional Commit that
counts. Releases are automated by `.github/workflows/release-please.yml`:

1. **A maintainer brings `dev` into `main`** with one pull request whose description lists every
   change (`npm run release:changes`), and records the squash commit on `dev` with
   `npm run release:sync`.
2. **release-please** runs on every push to `main`, after all checks of `validate.yml` have passed
   on the pushed commit. It maintains a release pull request that bumps the version and writes the
   changelog.
3. **Merging that pull request** creates the git tag and the GitHub Release. Tags carry the
   component name — for example `terminology-v0.11.0`.
4. **The same run packs the package once and publishes that file**: it is staged on npm, where a
   maintainer approves it with 2FA, and published to GitHub Packages. The jobs that publish run no
   code of the repository.
5. **`npm run release:sync` brings the release back to `dev`.** Then fetch all tags and refresh
   the published-version snapshot (`docs-site/published-versions.json` and
   `docs-site/src/content/docs/version-matrix.md`). A version appears in the snapshot only after a
   maintainer has approved its npm stage, so refresh once more after the approval:

   ```bash
   git fetch --tags
   node tools/generate-version-matrix.mjs --refresh   # requires gh (read:packages) and curl
   npm run docs:versions
   npm run docs:versions:check
   ```

   Commit the updated snapshot and matrix via a normal pull request into `dev`.

The steps, release candidates and what to do when a run fails are in
[Releasing](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/blob/main/docs/releasing.md);
the registries and their setup in
[Publishing](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/blob/main/docs/publishing.md).

One version number spans the coupled release artefacts — the package, the bpmnlint plugin, the
moddle descriptor, the generated XSD, `codemeta.json`, `CITATION.cff`, the release-please
manifest, and `package-lock.json` — kept in lockstep through release-please's `extra-files`
configuration and verified by `npm run versions`, so a reader of any one of them can tell
which release it came from. The namespace URI is
explicitly **not** part of that: it is the data-format contract and is changed only by hand, as a
deliberate breaking change. The reasoning is recorded in
[ADR-0001](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/blob/main/docs/adr/0001-versioning-and-release-please.md).

:::note[Where the package is published today]
From `1.0.0-rc.4` on, every release goes to npm and to GitHub Packages, where the package is private.
Of the versions before it, npm has only `1.0.0-rc.1` and `1.0.0-rc.2`.
See [Compatibility](/compatibility/#installation) and the [version matrix](/version-matrix/)
for currently available versions and installation instructions.
:::

## Also worth reading

- [Extending the extension](/extending/) — the concepts behind providers and adapters, and the
  bpmn.io mechanisms this package sits on.
- [Architecture overview](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/blob/main/docs/ARCHITECTURE.md)
  — the component boundaries and recorded architecture decisions.
- [API reference](/api/) — every exported symbol, generated from the source.
