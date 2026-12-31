# Continuous integration

What runs on GitHub, the rules for changing it, and what to do when a dependency,
an action or Node.js needs an update. The comments in each workflow file explain
its details.

| Workflow | Runs on | Does |
|----------|---------|------|
| `validate.yml` | every pull request, every push to `main` or `dev` | The checks of `npm run validate` in two jobs, `build-and-test` on Node 22 and 24 and `BPMN conformance & conventions` on Node 24, the tests once more on the [lowest bpmn.io versions](#lowest-peer-versions) (`tests (lowest bpmn.io versions)`), the audit of the shipped dependencies, and the [publish check](publishing.md#2-run-the-publish-check) once publishing is on. Its job `validate` passes only if all of it passed, and is the only check the ruleset on `main` requires. |
| `browser-test.yml` | every pull request, every push to `dev` | Tests the built demo [in a real browser](../CONTRIBUTING.md#browser-test). Not required: `validate` does not depend on it. |
| `pr-title.yml` | every pull request | Checks the [form of the title](../CONTRIBUTING.md#pull-requests). |
| `release-please.yml` | every push to `main` | Runs the same checks, then updates the release pull request or, after its merge, makes the [release](releasing.md). |
| `pages.yml` | every push to `main`, or by hand | Publishes the documentation site, the API reference and the demo. |
| `docs-preview.yml` | pull requests that change the site, the demo or the source | Builds the same site as an artifact. |
| `template-status.yml` | every Monday, or by hand | Keeps one issue about [later template changes](../CONTRIBUTING.md#changes-of-the-template). |

## How a release is published

`release-please.yml` keeps the code of the repository away from the right to
publish:

1. `verify` runs all checks on the commit.
2. `release-please` creates the tag and the GitHub Release. `release-pr` updates
   the next release pull request.
3. `pack` packs the package once. It cannot write anything, and it fails if the
   tag of the release does not fit the version it packs.
4. `attest` signs this file.
5. `publish-npm` and `publish-github-packages` check that they have the file of
   `pack`, and upload it. They run no code of the repository.

## Rules for workflows

- **Permissions:** `contents: read` at the top of each file. Give more only to the
  job that needs it, and say why in a comment.
- **Checkout:** always with `persist-credentials: false`.
- **Actions:** pinned to a full commit SHA, [see below](#pinned-actions).
- **Secrets:** `RELEASE_PLEASE_TOKEN` goes only to the jobs `release-please` and
  `release-pr`, `NPM_TOKEN` only to `publish-npm`, and none to `validate.yml`.
- **Names:** only `validate.yml` may have a job called `validate`. Keep its
  `if: always()`, because GitHub counts a skipped job as passed. Never start the
  name of a variable, secret or environment variable of your own with `GITHUB_`:
  GitHub reserves the prefix and refuses such a variable or secret.
- **Demo variables:** see
  [Demo release gates](../CONTRIBUTING.md#demo-release-gates).

`npm run validate` fails on a workflow that breaks the rule for permissions,
checkouts, pinned actions or names (`extension/test/tools/`, `tools/test/`).

## What a copy may change

This repository is a copy of
[bpmn-extension-template](https://github.com/forschungsgruppe-digital-health/bpmn-extension-template).
It shares the release process of the template, not every file.

**Its own:**

- **The gate jobs** in `validate.yml`.
- **The package path:** the one package in `release-please-config.json` is the
  workspace `extension`, below a private root. The paths in its `extra-files`
  start there, and one with a leading `/` at the root. Only a pull request into
  `main` that changes a file in `extension/`
  [leads to a release](releasing.md#a-release-without-a-change-in-the-package).
- **The tag:** `terminology-v1.2.3`.
- **`"prerelease": true`,** see [Release candidates](releasing.md#release-candidates).
- **The audit,** see [npm audit](#npm-audit).
- `pages.yml`, `docs-preview.yml` and `dependabot.yml`.

**As in the template:**

- `release-please.yml`, `pr-title.yml` and the tools they run. No other workflow
  publishes a package. Fix a problem in the template first, then
  [take the change over](../CONTRIBUTING.md#changes-of-the-template).
- Exactly one package in `release-please-config.json`. The lint plugin is private
  and gets its version with it, through `extra-files`.
- `validate.yml` runs on every pull request, on a push to `main` or `dev` and
  when `release-please.yml` calls it. Its job `validate` needs every other job
  and fails unless all of them succeeded; none of them has `continue-on-error`.
  One of them runs `npm audit` with `--audit-level=high`, and one the publish
  check, in the step of the template: its `if:`, `env:` and `run:`.
- The [rules for workflows](#rules-for-workflows), the two variables and the two
  environments of [Publishing](publishing.md).

`npm run test:tools` and `npm run template:status` report when a file no longer
does what a release relies on.

## Updates

### Dependabot

Every week Dependabot opens pull requests against `dev`, for the root, for
`docs-site/` and for the actions. Review them like any other. Two kinds need
more:

- **The FHIR packages** (`hl7.*`, `dvmd.kdl.r4`, `de.ihe-d.terminology`) are
  left out: they come from Simplifier, and a new version changes the bundled
  data. Raise them by hand, then run `npm run generate:hl7`.
- **A security update** opens against `main`. Change its base branch to `dev`.

`extension/package.json` names its peers under `devDependencies` too: npm ignores
peers here (`legacy-peer-deps` in `.npmrc`), so Dependabot could not update a package
that is only a peer. Raise a major there and in `demo/package.json` together; otherwise
npm installs two copies. The peer ranges are a promise to the users: change them by
hand.

If `pr-title` rejects a title, write `chore(deps): …`.

### Lowest peer versions

The job `tests (lowest bpmn.io versions)` installs the lowest version of every
range in `peerDependencies` of `extension/package.json`, and the lowest
diagram-js that this bpmn-js allows, and runs `npm test --workspace=extension`
with them. It fails if `extension/` would load any other version. A changed
range is tested without a change to the job. If it fails, fix the code or raise
the range; a higher range is a breaking change for users on the old version.

Locally, with a clean working tree:

```sh
node tools/peer-matrix.mjs install   # changes node_modules only
npm test --workspace=extension
npm ci --legacy-peer-deps            # back to the locked versions
```

### npm audit

CI fails on a known vulnerability rated high or critical in a dependency the
package ships (`npm audit --omit=dev`). It can fail without any change here, and
it also stops a release. One finding is left out: npm reports the FHIR package
`hl7.fhir.r4.core` as malicious, because a package of that name on npmjs.com
is. This repository installs the one from Simplifier, and
`tools/check-audit.mjs`, which decides the step, checks that the lockfile still
says so.

Run `npm audit --omit=dev` to see what it is, then take the first of these that
works:

1. Merge the open Dependabot pull request.
2. Run `npm update <package>`, or raise the range in `package.json`; use npm 11
   (see [Lockfile](../CONTRIBUTING.md#lockfile)).
3. Add an `overrides` entry to the root `package.json`, if another package holds
   the old version.

If there is no fixed version, open an issue before you change the step in
`validate.yml`.

### Pinned actions

A tag like `v7` can be moved to other code, a commit SHA cannot. Write the
release in a comment behind it, and change every use of an action together:

```yaml
- uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1
```

To look up the SHA of a release:

```bash
gh api repos/actions/checkout/git/ref/tags/v7.0.1 --jq '.object.type + " " + .object.sha'
```

If the type is `tag`, look up its commit:

```bash
gh api repos/actions/checkout/git/tags/<sha from above> --jq '.object.sha'
```

### Node.js versions

The root `package.json` has two limits:

- **`devEngines`** lists the versions to work on this repository with,
  `^22.13.0 || ^24.0.0`. npm stops on any other. CI tests exactly these, and
  `npm run test:tools` fails if the two lists differ.
- **`engines.node`** is the oldest version, `>=22.13`. `.npmrc` makes it binding
  here. The published package names no Node.js version.

Both start at 22.13 because jsdom 29, which the tests use, supports no older
Node.js 22. The documentation site needs 22.23.4 or later: Astro stops on an older
version.

A run of `pages.yml` by hand takes Node.js from the `.nvmrc` of the commit named
in `build_ref`. A commit from before the file existed (up to
`terminology-v1.0.0-rc.3`) has none and fails at the Node.js setup: build such a
commit from a branch that adds the file.

`.nvmrc` holds the version this repository runs on (24). To work on a new version,
add it to `devEngines` and to the versions in `validate.yml`. To run the
repository on it, also change `.nvmrc` and the image in
`.devcontainer/devcontainer.json`.

Support for Node 22 ends on 2027-04-30. Then remove it from `validate.yml` and
`devEngines`, set `engines.node` to `>=24`, raise `@types/node` and correct the
documentation, in one pull request.
