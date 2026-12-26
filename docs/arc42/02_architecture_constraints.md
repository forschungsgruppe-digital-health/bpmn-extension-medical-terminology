# 2. Architecture Constraints

_Documents organizational, technical, and data constraints that limit
architectural freedom._

## 2.1 Technical constraints

| Constraint | Evidence | Architectural consequence |
|---|---|---|
| Clinical semantics belong only in BPMN 2.0 `extensionElements` under `mt:`; do not alter BPMN process semantics or store clinical meaning in BPMN-DI (generated comment layout may adjust BPMN-DI bounds to avoid overlaps) | `AGENTS.md`; `extension/src/moddle/medical-terminology.json` | The extension augments standard BPMN elements instead of replacing them or introducing a sidecar format |
| The public namespace is `mt:` → `https://forschungsgruppe-digital-health.github.io/bpmn-extension-medical-terminology/ns/terminology/v1` | `extension/src/moddle/medical-terminology.json`; `schema/medical-terminology.xsd` | The prefix and URI are serialized-data contracts and must remain stable |
| Renaming or removing a moddle type or property is a breaking MAJOR change and requires human sign-off | `AGENTS.md`; `skills/moddle-extension-review/SKILL.md` | Descriptor changes are reviewed as public API changes |
| The package integrates with bpmn-js and the bpmn-js properties panel | `extension/package.json` peer dependencies; `demo/src/app.js` | The published artifact is an extension module, not a standalone editor |
| FHIR terminology is an integration boundary, not a second BPMN mapping model | `FhirProvider`, `FhirTerminologyAdapter`, package discovery services | FHIR resources are queried or loaded as terminology data; BPMN persistence remains `mt:` only |

### Language, runtime, and topology

| Constraint | Value | Evidence |
|---|---|---|
| Module format | Raw ESM JavaScript with JSDoc; no TypeScript source | root and `extension/package.json` use `"type": "module"`; package entry points target `src/` |
| Library build | No library build step; `extension/src/` is published | `extension/package.json`; `tools/check-package-conventions.mjs` |
| Node.js | `>=22.13`; for work on the repository 22 and 24 (`devEngines`) | root `package.json`; `.github/workflows/validate.yml` and `pages.yml` |
| Package manager | npm workspaces; local and CI installation uses `--legacy-peer-deps` | root `package.json`; `AGENTS.md`; workflows |
| Workspaces | `extension`, `demo`, and `extension/lint/bpmnlint-plugin-terminology` | root `package.json` |
| Unit tests | Vitest in the published extension workspace | root scripts and `extension/package.json` |
| BPMN tooling | bpmn-js, bpmn-moddle, bpmnlint, and the repository tools under `tools/` | root `package.json`; `tools/` |

### Host compatibility contract

The published package declares these peer dependencies:

```text
bpmn-js                      >= 18.9.1
bpmn-js-properties-panel     >= 5.45.0
@bpmn-io/properties-panel    >= 3.35.1
```

The host application supplies those dependencies. The extension supplies its
own terminology providers, adapters, properties-panel provider, moddle
descriptor, CSS, and Vite plugin. It reports problems through the runtime
dependency `@forschungsgruppe-digital-health/bpm-plus-diagnostics`, which sets
these minimum versions.

## 2.2 Distribution and process constraints

| Constraint | Evidence |
|---|---|
| The package name is `@forschungsgruppe-digital-health/bpmn-extension-medical-terminology` | `extension/package.json`; enforced by `tools/check-package-conventions.mjs` |
| Publication targets npmjs.com (staged, approved by a maintainer) and GitHub Packages, chosen by the repository variables `NPM_PUBLISH` and `GH_PACKAGES_PUBLISH` | `docs/publishing.md`; `.github/workflows/release-please.yml` |
| Release Please tracks the `extension` workspace and updates the extension, lint plugin, descriptor version, XSD, `CITATION.cff`, `codemeta.json`, and `package-lock.json` | `release-please-config.json`; `.release-please-manifest.json` |
| Only `release-please.yml` publishes: it packs once, and the jobs that publish run no code of the repository | `.github/workflows/release-please.yml`; `tools/test/release-workflow.test.mjs` |
| Changes land through squash-merged pull requests into `dev`; releases are promoted through `main` | `CONTRIBUTING.md`; `docs/releasing.md` |
| Only synthetic clinical data may be committed | `AGENTS.md` |

## 2.3 Quality-gate constraints

The deterministic gate is the authority, not an agent's interpretation:

| Gate | Command | Role |
|---|---|---|
| BPMN and terminology lint | `npm run lint:bpmn` | Blocking structural and terminology rules |
| Moddle roundtrip | `npm run check:roundtrip` | Blocking stability and known-extension loss checks |
| Generated XSD drift | `npm run xsd:gen:check` | Blocking generated-schema consistency |
| Namespace contract drift | `npm run check:namespace` and `npm run docs:namespace:check` | Descriptor, XSD, fixtures, demo and current documentation use one URI |
| Extension XSD checks | `npm run xsd:ext` | Validates the custom schema |
| BPMN core XSD | `npm run check:xsd` | Informational by default because the standard XSD permits foreign extension content |
| Generated defaults drift | `npm run docs:defaults:check` | Blocking check that generated defaults documentation matches code |
| Demo build gates | `npm run check:demo-gates` | Blocking check that workflows, actions, scripts, and committed env files set no gated demo variable |
| Version consistency | `npm run versions` | Blocking check across coupled release artifacts and lockfile |
| Release tools and workflows | `npm run test:tools` | Blocking tests of the release workflow, the gate contract and the release tools |
| Bundled HL7 data drift | `npm run generate:hl7:check` | Blocking check that generated HL7 CodeSystems match `hl7.terminology.r4` |
| Package conventions | `npm run check:packages` | Blocking publishability checks for `extension/` |
| Aggregate verification | `npm run validate` (`npm run verify`) | Package, version, release tools, HL7 data, conformance checks, and Vitest |

The same scripts are used from the terminal, git hooks, VS Code tasks, and
GitHub Actions where applicable.

## 2.4 Data and regulatory constraints

Terminology annotations may contain clinical vocabulary, but repository
fixtures and examples must be obviously synthetic. The repository does not
define a production medical-device, privacy, availability, or authentication
classification; those are deployment-specific human decisions.

---

[← Architecture index](../ARCHITECTURE.md) · [Previous](01_introduction_and_goals.md) · [Next →](03_context_and_scope.md)
