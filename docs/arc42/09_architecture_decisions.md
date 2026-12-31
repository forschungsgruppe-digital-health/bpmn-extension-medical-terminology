# 9. Architecture Decisions

_Documents important decisions and links to their authoritative rationale._

Formal decisions are maintained in the repository's [`docs/adr/`](../adr/)
directory. This chapter is the arc42 decision index; it does not replace the
ADRs.

## Accepted ADRs

| ADR | Decision | Scope |
|---|---|---|
| [ADR-0001](../adr/0001-versioning-and-release-please.md) | Keep one release SemVer across extension artifacts while leaving the `mt:` namespace URI stable | Release automation, descriptor compatibility, generated XSD |
| [ADR-0002](../adr/0002-bundled-terminology-defaults.md) | Bundle default FHIR terminology packages as runtime dependencies and expose their providers without mandatory consumer discovery setup | Default service configuration and package-backed CodeSystems |
| [ADR-0003](../adr/0003-bound-automatic-package-discovery.md) | Limit automatic package discovery to the bundled HL7, IHE XDS, and KDL resources | Vite discovery, runtime package registries, and bundle size |
| [ADR-0004](../adr/0004-namespace-authority-and-versioning.md) | Use resolvable, versioned GitHub Pages namespaces for the extension family | XML authority, format compatibility, generated namespace documentation |
| [ADR-0006](../adr/0006-findings-through-bpm-plus-diagnostics.md) | Report every problem of the extension as a finding of `bpm-plus-diagnostics` | Properties-panel errors, runtime dependency, minimum host versions |
| [ADR-0007](../adr/0007-defaults-without-licensed-content-or-server.md) | Ship no default server, SNOMED CT edition or Snowstorm branch, and leave third-party code systems out of the bundle and of default discovery | Default configuration, bundled HL7 preset, package discovery |

[ADR-0005](../adr/0005-finding-contract-and-diagnostics-aggregator.md), a
diagnostics module inside this package, is superseded by ADR-0006.

## Decision log

The following decisions are evidenced by the current code and configuration;
their rationale is summarized in [chapter 4](04_solution_strategy.md).

| ID | Decision | Evidence |
|---|---|---|
| D1 | Persist terminology annotations in standard BPMN `extensionElements` under `mt:` | `AGENTS.md`; `extension/src/moddle/medical-terminology.json` |
| D2 | Keep the namespace URI `https://forschungsgruppe-digital-health.github.io/bpmn-extension-medical-terminology/ns/terminology/v1` stable across ordinary package releases | `medical-terminology.json`; ADR-0001; ADR-0004 |
| D3 | Publish one raw-ESM package, with the demo and lint plugin as supporting workspaces | root and `extension/package.json`; `release-please-config.json` |
| D4 | Separate provider contracts from protocol-specific adapters | `extension/src/core/`, `src/providers/`, `src/adapters/` |
| D5 | Aggregate providers behind `TerminologyRegistry` | `extension/src/core/TerminologyRegistry.js` |
| D6 | Treat FHIR `CodeSystem` JSON resources as package-backed terminology data | `src/services/CodeSystemProviderFactory.js`; `src/services/PackageProviderDiscovery.js` |
| D7 | Provide SNOMED, FHIR, static, fallback, and package-backed provider paths | `src/providers/`; `src/config/terminology-config.js` |
| D8 | Run deterministic lint, roundtrip, schema, package, and test gates | root `package.json`; `tools/`; `.githooks/`; `.github/workflows/` |
| D9 | Release and publish the way of bpmn-extension-template: squash merges, one workflow that tags, packs once and publishes every release to npmjs.com (staged) and GitHub Packages from jobs without repository code | `.github/workflows/release-please.yml`; `docs/releasing.md`; `docs/publishing.md` |

## Recording future decisions

New significant decisions should be added as numbered files under
[`docs/adr/`](../adr/) using [`TEMPLATE.md`](../adr/TEMPLATE.md), then linked
from this chapter when accepted. A change that renames or removes a descriptor
type or property requires maintainer sign-off and the conformance/moddle review
workflow.

---

[← Architecture index](../ARCHITECTURE.md) · [Previous](08_crosscutting_concepts.md) · [Next →](10_quality_requirements.md)
