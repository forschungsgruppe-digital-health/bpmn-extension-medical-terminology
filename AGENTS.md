# AGENTS.md — BPMN Extension Medical Terminology

This repository publishes one raw-ESM bpmn-js extension:
`@forschungsgruppe-digital-health/bpmn-extension-medical-terminology`. Its source and tests live in
`extension/`; the private integration demo lives in `demo/`.

## Quality gate

Run `npm run verify` before release work. It combines:

- `npm run check:packages` — publish conventions for `extension/package.json`
- `npm run check:versions` — coupled release metadata and lockfile versions
- `npm run generate:hl7:check` — generated bundled terminology data is current
- `npm run check:conformance` — BPMN linting, terminology moddle roundtrip,
  informational BPMN-core XSD validation, and the demo build gates
  (`check:demo-gates`: no workflow or committed env file sets a demo
  terminology variable outside the release gate in `CONTRIBUTING.md`)
- `npm run test:coverage` — Vitest suite with the coverage floors of
  `extension/vitest.config.js` (`npm test` runs it without coverage)

Install dependencies with `npm install --legacy-peer-deps`.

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

Changes land through pull requests into `dev`; releases are promoted with a
separate `dev` to `main` pull request.

`CONTRIBUTING.md` has the rules for `.github/workflows/` (*GitHub workflows*) and
for taking over changes of the template (*Changes of the template*). Never edit
`.template.json` by hand.
