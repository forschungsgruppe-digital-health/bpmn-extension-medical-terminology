# 4. Solution Strategy

_Summarizes the fundamental design decisions and strategies that shape the
extension and its evolution._

## Design decisions

**One publishable extension package.** The repository keeps the published
terminology implementation in `extension/`, with the bpmn-js demo and the
terminology lint plugin as private/supporting workspaces. This keeps the
consumer-facing API focused on one package:
`@forschungsgruppe-digital-health/bpmn-extension-medical-terminology`.

**A stable, dedicated XML namespace.** The descriptor uses the `mt:` prefix
and URI `https://forschungsgruppe-digital-health.github.io/bpmn-extension-medical-terminology/ns/terminology/v1`. The namespace is a format
contract, not a release counter. Ordinary package releases must not silently
change it because existing diagrams depend on the URI.
The URI resolves to a Starlight page generated from the descriptor; the JSON
descriptor and generated XSD are published beside it. ADR-0004 records the
authority, extension-family convention and format-major rules.

**BPMN `extensionElements` as the persistence mechanism.** Terminology data is
stored in standard BPMN `extensionElements`. This preserves BPMN core structure
and gives tools that understand the descriptor typed objects a safe place to
edit.

**Provider and adapter separation.** `TerminologyProvider` exposes the
application-facing contract. `SnomedCtProvider` and `FhirProvider` implement
that contract and delegate transport details to `SnowstormAdapter` and
`FhirTerminologyAdapter`. `StaticProvider` and `FallbackProvider` cover local
and package-backed data. New terminology systems can be added without changing
the registry.

**Registry as a facade.** `TerminologyRegistry` manages provider identity and
registration events, and delegates search, lookup and validation to a provider.
A hierarchy is read from the provider itself,
`registry.getProvider(id).getHierarchy(code)`, if its `capabilities.hierarchy`
is `true`. The properties panel and integrator code depend on this abstraction
rather than on one server implementation.

**FHIR CodeSystem resources as terminology data.** Bundled or discovered FHIR
packages contribute `CodeSystem` JSON resources. The extension converts their
concepts into static providers, preserves each concrete `CodeSystem.url` in
returned codings, and can optionally fall back to a live FHIR terminology
server. This is a terminology-provider mechanism, not a second BPMN data model.

**Raw ESM publishing.** The package publishes `src/` directly, with JSON and
subpath exports declared in `extension/package.json`. There is no library
transpile or bundle step; the demo is the buildable application.

**Deterministic conformance.** The verdict lives in the tools: BPMN linting,
moddle roundtrip, generated-schema drift, extension schema checks, core-XSD
validation, and package conventions are wired to npm scripts and CI. This
avoids different architectural decisions being made by different agents or
environments.

**Conventional Commits and Release Please.** Release Please maintains the
release PR and updates the package, lint plugin, descriptor version, XSD,
`CITATION.cff`, `codemeta.json`, and coupled root `package-lock.json` entries.
The same workflow then packs the package once and publishes that file to
the registries that are turned on ([Publishing](../publishing.md)). The rationale for versioning is recorded in
[ADR-0001](../adr/0001-versioning-and-release-please.md); bundled defaults are
recorded in [ADR-0002](../adr/0002-bundled-terminology-defaults.md), and the
namespace contract in
[ADR-0004](../adr/0004-namespace-authority-and-versioning.md).

These strategies are summarized in [chapter 9](09_architecture_decisions.md)
and in the repository [ADR directory](../adr/).

---

[← Architecture index](../ARCHITECTURE.md) · [Previous](03_context_and_scope.md) · [Next →](05_building_block_view.md)
