# 7. Deployment View

_Describes distribution and execution environments. This repository publishes
a library; it does not operate a backend service._

## Distribution topology

```mermaid
graph TD
    REPO["GitHub repository"]
    RELEASE["Release Please<br/>release PR and GitHub Release"]
    PKG["GitHub Packages<br/>npm.pkg.github.com"]
    HOST["Consumer bpmn-js application<br/>browser or Node"]
    DEMO["GitHub Pages<br/>docs-site + /api + /ns + /demo"]
    EXT["External Snowstorm / FHIR terminology server"]
    TX["tx.fhir.de (HL7 Deutschland)"]

    REPO --> RELEASE
    RELEASE --> PKG
    PKG -->|npm install| HOST
    REPO -->|pages.yml: docs-site + demo/dist| DEMO
    HOST -.->|optional HTTPS terminology calls| EXT
    DEMO -.->|optional live search, only after visitor consent| TX
```

## Distributed artifacts

| Artifact | Location/name | Distribution |
|---|---|---|
| Terminology library | `extension/`, `@forschungsgruppe-digital-health/bpmn-extension-medical-terminology` | Published as raw ESM to GitHub Packages (and staged as `@rc` on npm via `npm-stage.yml`) |
| Terminology lint plugin | `extension/lint/bpmnlint-plugin-terminology` | Workspace support for repository linting |
| Documentation site | `docs-site/` | Built with Astro Starlight + TypeDoc `/api/` + `/ns/terminology/v1/` and deployed to GitHub Pages |
| Demo application | `demo/`, `bpmn-medical-terminology-demo` | Private workspace; built to `demo/dist` and deployed under `/demo/` on GitHub Pages |
| BPMN fixtures | `examples/valid/`, `examples/invalid/` | Repository test/conformance inputs |
| Schema | `schema/medical-terminology.xsd` | Repository artifact; generated from the moddle descriptor |

The package exports its source, moddle JSON, properties-panel module and CSS,
Vite plugin, and public type declarations through `extension/package.json`.
The consumer supplies bpmn-js and properties-panel peer dependencies.

## Release and publication

`release-please.yml` runs on pushes to `main`. It first runs all checks of
`validate.yml` on the pushed commit, then maintains the release PR.
`release-please-config.json` tracks the `extension` component and updates the
lint plugin version, descriptor version, XSD, `CITATION.cff`, `codemeta.json`,
and coupled `package-lock.json` entries. The `include-component-in-tag` setting
produces a component-qualified release tag.

`publish.yml` runs on `release: published` for non-RC releases (skipping `-rc.`
tags). Its job `pack` installs with `npm ci --legacy-peer-deps`, verifies the
release and packs the `extension` workspace; its job `publish` authenticates with
the workflow token and publishes that archive to GitHub Packages without running
code of the repository. It does not build the library first and skips an
already-published version on rerun. Release candidates (`-rc.`) are staged to npm
(and mirrored to GitHub Packages) through `npm-stage.yml` with manual approval,
in separate jobs of the same kind.

## Documentation and demo deployment

`pages.yml` runs on pushes to `main`, validates with Node 24, builds the
Astro Starlight site in `docs-site/` (including the TypeDoc `/api/` reference
and `/ns/terminology/v1/` namespace artifacts) plus the private `demo` workspace
under `/demo/`, and deploys the combined static bundle to GitHub Pages. The demo
imports synthetic BPMN samples from `examples/valid/` and uses
the extension's default terminology services. The Pages build reads `VITE_OPT_IN_FHIR_BASE_URL` from the repository
variable `DEMO_OPT_IN_FHIR_BASE_URL` (or falls back to `https://tx.fhir.de/fhir`
when `ALLOW_GH_PAGES_SCT_PREVIEW` is `'true'`) and passes `VITE_OPT_IN_SNOMED_EDITION=11000274103`
only when the repository variable `ALLOW_GH_PAGES_SCT_PREVIEW` is `'true'`
(while unset, empty or not `'true'`, both fall back to `''`, disabled). The `docs-preview.yml` artifact build reads
the same repository variables; `tools/check-demo-gates.mjs` (`npm run check:demo-gates`)
fails PR validation, the Pages build and the preview build when a workflow or a
committed env file sets another demo terminology variable, or sets
those two opt-in variables to anything other than their gated repository-variable expressions. The public
demo
therefore contacts no terminology server by default and offers only the bundled
code systems. If the build names tx.fhir.de, a visitor can switch on a live
search for LOINC, ICD-10-GM, OPS and ATC with separate consent
(`demo/src/live-search.js`); the browser then queries tx.fhir.de directly,
throttled, and the consent lasts for the browser tab. The live search is
offered only for a host whose operator `demo/index.html` names. SNOMED CT is
offered on top of the live search only when `ALLOW_GH_PAGES_SCT_PREVIEW` is `'true'`
(which sets `VITE_OPT_IN_SNOMED_EDITION=11000274103`) and the visitor unlocks it
by licence self-declaration (`demo/src/snomed-unlock.js`). A
terminology server contacted from the start, including SNOMED CT, is configured
only for local previews through the git-ignored `demo/.env.local`; it takes
precedence over the opt-in.

## Execution environments

| Environment | What runs | Operator |
|---|---|---|
| GitHub Actions | validation, conformance, release, publication, demo build | project |
| GitHub Packages | published npm package | project/integrators |
| GitHub Pages | static documentation site (`docs-site/`, `/api/`, `/ns/`) and `/demo/` | project |
| Consumer host | bpmn-js, extension modules, and optional terminology calls | integrator |
| Snowstorm/FHIR server | optional terminology operations | consumer or third party |
| tx.fhir.de | public demo's optional live search, only after visitor consent | HL7 Deutschland e.V. |

There is no Docker, Kubernetes, database, message broker, or application server
in this repository. Hosting, scaling, credentials, and availability targets for
a consuming application require human input.

---

[← Architecture index](../ARCHITECTURE.md) · [Previous](06_runtime_view.md) · [Next →](08_crosscutting_concepts.md)
