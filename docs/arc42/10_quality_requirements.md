# 10. Quality Requirements

_Defines the quality properties that are enforced or explicitly supported by
the current repository._

## 10.1 Quality goals and evidence

| ID | Goal | Evidence | Blocking behavior |
|---|---|---|---|
| Q1 | BPMN structural and terminology conformance | `npm run lint:bpmn`, `.bpmnlintrc`, `tools/lint-bpmn.mjs` | Fails on lint errors |
| Q2 | Lossless, stable `mt:` serialization | `tools/moddle-roundtrip.mjs` | Fails on non-idempotence or dropped extension elements |
| Q3 | Generated schema consistency | `npm run xsd:gen:check` | Fails when generated XSD differs |
| Q4 | Extension-schema validity | `npm run xsd:ext` | Fails on extension schema errors |
| Q5 | BPMN core XSD compatibility | `npm run check:xsd` | Informational by default; strict mode is available |
| Q6 | Publishable package conventions | `npm run check:packages` | Fails on invalid name, ESM, license, or entry point |
| Q7 | Regression correctness | `npm run test:coverage` / Vitest | Fails on test failures and below the coverage floors |
| Q8 | Reproducible installation and release checks | lockfile, `npm ci --legacy-peer-deps`, workflows, hooks | CI and local gates use the same scripts |

`npm run validate` runs all of them;
[Testing and checks](../testing.md#the-full-gate) lists every step.

The standard BPMN XSD accepts arbitrary content in `extensionElements`, so a
successful core-XSD result does not validate `mt:` semantics. Moddle
roundtrip and the generated extension XSD provide that extension-specific
coverage.

## Quality tree

```mermaid
graph TD
    Q[Terminology extension quality]
    Q --> C[Compatibility]
    Q --> R[Reliability]
    Q --> M[Maintainability]
    Q --> D[Distribution]
    C --> Q1[Q1 BPMN and terminology conformance]
    C --> Q2[Q2 lossless mt: roundtrip]
    R --> Q3[Q3 generated schema consistency]
    R --> Q4[Q4 extension schema validity]
    M --> Q6[Q6 package conventions]
    M --> Q7[Q7 Vitest regression suite]
    D --> Q8[Q8 reproducible install/release]
```

This tree records relationships visible in the tooling, not stakeholder
weights.

## 10.2 Quality scenarios

### Q1 — Invalid BPMN structure

When a contributor runs `npm run lint:bpmn` or the validation workflow scans a
fixture, bpmnlint checks the discovered BPMN files and returns a non-zero exit
for structural or configured terminology errors.

### Q2 — Unstable or lossy serialization

When a `.bpmn` file containing `mt:` elements is round-tripped, the tool
requires serialization A to equal serialization B and requires the number of
`mt:` elements not to decrease. Instability or loss is blocking; parse
warnings are non-fatal unless `--strict` is used.

### Q3 — Descriptor or generated-schema drift

When the moddle descriptor changes, `xsd:gen:check` compares the generated
schema with the committed `schema/medical-terminology.xsd`. Drift fails the
conformance command.

### Q6 — Package convention regression

When `extension/package.json` or release artifacts are changed,
`check:packages` verifies the accepted package name, ESM mode, license, entry
point, and recommended publishing metadata.

### Q7 — Test regression

When a pull request or push is validated, the workflow runs the extension
Vitest suite on Node 22 and 24 and builds the demo after the tests pass. See the
[version matrix](../../docs-site/src/content/docs/version-matrix.md) for the
current tested toolchain.

## 10.3 Targets requiring human input

The repository does not set quantitative targets for:

- terminology request latency, throughput, retries, or maximum model size;
- availability and authentication requirements for external terminology servers;
- properties-panel accessibility, localization, or usability levels;
- a mutation score (coverage floors are set in `extension/vitest.config.js`);
- third-party BPMN-tool preservation behavior;
- stakeholder weighting between compatibility, feature scope, and maintenance.

---

[← Architecture index](../ARCHITECTURE.md) · [Previous](09_architecture_decisions.md) · [Next →](11_risks_and_technical_debt.md)
