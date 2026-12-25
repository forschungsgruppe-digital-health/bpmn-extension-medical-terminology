# 8. Crosscutting Concepts

_Explains technical concepts and patterns that apply across multiple building
blocks._

## BPMN extension data model

```mermaid
classDiagram
    class "BPMN element" as BPMN
    class "bpmn:TextAnnotation" as TextAnn
    class "mt:Annotations" as Annotations {
        +values: Annotation[0..*]
    }
    class "mt:GeneratedComment" as GenComment
    class "mt:Annotation" as Annotation {
        +id: string
        +text?: string
        +codings: Coding[0..*]
    }
    class "mt:Coding" as Coding {
        +system: string
        +version?: string
        +code: string
        +display?: string
    }
    BPMN "1" --> "0..1" Annotations : extensionElements
    TextAnn "1" --> "0..1" GenComment : extensionElements
    Annotations "1" --> "*" Annotation
    Annotation "1" --> "*" Coding
```

The descriptor is the source of truth for the serialized shape. The public
namespace is `mt:` → `https://forschungsgruppe-digital-health.github.io/bpmn-extension-medical-terminology/ns/terminology/v1`. The helper
and properties panel operate on moddle business objects, not on raw XML.

## Provider extension model

There are three normal ways to add a terminology system:

### FHIR-hosted CodeSystem

```js
registry.register(new FhirProvider({
  id: 'local-procedures',
  displayName: 'Local procedures',
  systemUri: 'https://example.org/CodeSystem/local-procedures',
  valueSetUri: 'https://example.org/ValueSet/local-procedures',
  baseUrl: 'https://fhir.example.test'
}));
```

The `id` must not clash with a built-in provider such as `atc`; the registry
rejects a second provider with the same id. Without a version parameter the
server expands its current release; the provider stores the release reported
in the expansion's `used-codesystem` parameter with each concept. A value set
may hold several code systems: each concept keeps the code system the server
reports and never gets the release of another one. Version pins
(`expandParameters`, `lookupParameters`) are opt-in per provider.

### Static or package-backed CodeSystem

```js
registry.register(createStaticProviderFromCodeSystem(codeSystem, {
  id: 'my-codes',
  displayName: 'My codes',
  systemUri: codeSystem.url
}));
```

### Custom API

Implement `TerminologyProvider`, or compose an adapter and provider that
converts the external API into `Concept` and `SearchResult` values. The
registry does not need to change.

## Package discovery

The Vite plugin and `PackageProviderDiscovery` use package names and exact
canonical `CodeSystem.url` values. A package can expose multiple CodeSystems;
the service factory creates an aggregate provider while preserving each
CodeSystem URL in selected codings. `exclude` takes precedence over `include`.
The default extension also bundles package-backed presets for common HL7,
IHE XDS, and KDL terminology resources. HL7's resource list is generated into
one JSON resource and loaded with a standard ESM import; Vite-only discovery is
reserved for additional packages.

## Separation of concerns and design principles

| Principle | Implementation |
|---|---|
| Single responsibility | Providers query concepts, adapters transport requests, the registry manages providers, helpers edit moddle objects, and the properties panel renders entries |
| Open/closed | New providers and package resources are registered/configured without modifying the registry |
| Liskov substitution | SNOMED, FHIR, static, fallback, and package providers share the provider contract |
| Dependency inversion | UI code depends on the registry and bpmn-js services, not on one remote server |
| Separation of persistence and lookup | `mt:` XML stores annotations; provider/adapters resolve terminology separately |
| Stable public data contract | Descriptor types, properties, namespace URI, and package exports are reviewed as compatibility surfaces |

## Namespace and preservation rule

Clinical semantics must be represented by `mt:` values under
`bpmn:extensionElements`; they are not stored in BPMN-DI. The extension may add
standard BPMN comments from those values and adjust diagram bounds to avoid
overlaps, without changing BPMN process semantics. The descriptor defines only
`Element` subclasses (`Annotations`, `GeneratedComment`, `Annotation`, `Coding`)
under `bpmn:extensionElements`, without adding foreign attributes to BPMN types.
This is the central interoperability rule.

## Conformance and maintenance

The quality gate is one toolchain with multiple entry points:

```text
terminal / VS Code / git hooks / CI
        │
        ├── npm run check:packages
        ├── npm run versions
        ├── npm run test:tools
        ├── npm run generate:hl7:check
        ├── npm run check:conformance
        │   ├── lint:bpmn, check:roundtrip
        │   ├── xsd:gen:check, xsd:ext, check:xsd
        │   ├── docs:defaults:check, docs:namespace:check, check:namespace
        │   └── check:demo-gates
        └── npm run test:coverage
```

Vitest tests cover the extension package. `npm run test:browser`
tests the built demo in a real browser with Playwright; it is not part of the
gate. JavaScript remains raw ESM and uses JSDoc aliases for FHIR R4
structures and internal concepts.

## Clinical-data handling

Fixtures and examples use synthetic content only. Integrators must apply their
own data-protection, terminology licensing, authentication, and logging
controls when connecting to real systems.

---

[← Architecture index](../ARCHITECTURE.md) · [Previous](07_deployment_view.md) · [Next →](09_architecture_decisions.md)
