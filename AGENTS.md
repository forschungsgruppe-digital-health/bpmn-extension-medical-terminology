# AGENTS.md — BPMN Extension Medical Terminology

This repository publishes one raw-ESM bpmn-js extension:
`@forschungsgruppe-digital-health/bpmn-extension-medical-terminology`. Its source and tests live in
`extension/`; the private integration demo lives in `demo/`.

## Quality gate

Run `npm run validate` before you propose a commit or a pull request.
[Testing and checks](docs/testing.md) explains every step. It combines:

- `npm run check:packages` — publish conventions for `extension/package.json`
- `npm run versions` — coupled release metadata and lockfile versions
- `npm run test:tools` — the template's tests of the release tools and workflows
- `npm run generate:hl7:check` — generated bundled terminology data is current
- `npm run check:conformance` — BPMN linting, terminology moddle roundtrip,
  informational BPMN-core XSD validation, and the demo build gates
  (`check:demo-gates`: no workflow or committed env file sets a demo
  terminology variable outside the release gate in `CONTRIBUTING.md`)
- `npm run test:coverage` — Vitest suite with the coverage floors of
  `extension/vitest.config.js` (`npm test` runs it without coverage)

Install dependencies with `npm ci --legacy-peer-deps`. Change them with npm 11, which
comes with Node.js 24 (on Node.js 22: `npx npm@11 install <package>@<range>`): npm 10
rewrites `package-lock.json`.

## Hard rules

- Store clinical semantics only in `mt:` elements under
  `bpmn:extensionElements`. The extension may generate `bpmn:TextAnnotation`
  and `bpmn:Association` artifacts as comments. Generated TextAnnotations
  render all linked `mt:` annotations in `bpmn:text`, wrapping as needed with
  no line limit and a maximum width of 350 diagram units. The complete
  clinical data remains in `mt:`. An `mt:GeneratedComment` marker identifies
  generated comments for regeneration. Refresh them from `mt:` when
  annotations change or the global switch is toggled. Their layout may adjust
  BPMN-DI bounds to avoid collisions; do not alter BPMN process semantics or
  store clinical meaning in BPMN-DI.
- Commit only obviously synthetic clinical data.
- Renaming or removing a terminology moddle type or property is a breaking
  change and requires human sign-off.
- Ask first before you add a moddle type, add a child element to a type, or add
  or change a default in the descriptor. Older installations lose such data on
  save, or stored files change their meaning
  ([Changing the format later](docs-site/src/content/docs/schema.md#changing-the-format-later)).
  Adding an optional attribute without a default needs no question.
- Keep the package ESM-only and preserve the
  `@forschungsgruppe-digital-health/bpmn-extension-medical-terminology` package name.

## Repository layout

- `extension/` — published terminology package
- `demo/` — private bpmn-js example
- `docs-site/` — Astro Starlight documentation site (not an npm workspace)
- `examples/valid/` and `examples/invalid/` — BPMN fixtures
- `tools/` — deterministic conformance and package checks

## Agent skills

Repository skills live in [`skills/`](skills/README.md) (symlinked into `.agents/skills` and `.claude/skills`).

## Pull requests and releases

- Open pull requests against `dev`. They are squash-merged, so the **title** is
  the Conventional Commit that Release Please reads:
  `<type>[(scope)][!]: <description>`
  ([Pull requests](CONTRIBUTING.md#pull-requests)). Fix a failing `pr-title` check
  by editing the title.
- A pull request from `dev` into `main` carries the commit override of
  `npm run -s release:changes` in its description. Right after its merge, and
  again after a release, run `npm run release:sync`. Follow
  [Releasing](docs/releasing.md); never use `git merge -s ours` by hand.
- Never edit what Release Please owns: `.release-please-manifest.json`,
  `extension/CHANGELOG.md` and every version `npm run versions` lists, except
  for the repairs in
  [When a release run fails](docs/releasing.md#when-a-release-run-fails), if you
  are asked for one. Never write `release-as` into `release-please-config.json`.
  If `npm run versions` fails, report which file differs or the version it
  names.
- Never publish by hand or outside `release-please.yml`. Never set the variables
  `NPM_PUBLISH` or `GH_PACKAGES_PUBLISH`, add `NPM_TOKEN`, or create or change
  the environments `npm` and `github-packages` without an explicit request
  ([Publishing](docs/publishing.md)).
- Keep the publish jobs of `release-please.yml` free of repository code, and
  the file itself as the template has it. The rules for `.github/workflows/` are
  in [Continuous integration](docs/continuous-integration.md#rules-for-workflows),
  the way to take over changes of the template in
  [Changes of the template](CONTRIBUTING.md#changes-of-the-template). Never edit
  `.template.json` by hand.
