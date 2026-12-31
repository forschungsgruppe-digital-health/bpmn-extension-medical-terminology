# 5. Building Block View

_Shows the static decomposition into packages, modules, and key runtime
components._

## Level 1: repository building blocks

```mermaid
graph TB
    EXT["@forschungsgruppe-digital-health/bpmn-extension-medical-terminology<br/>extension/<br/>published raw ESM"]
    DEMO["bpmn-medical-terminology-demo<br/>demo/<br/>private bpmn-js integration"]
    LINT["bpmnlint-plugin-terminology<br/>extension/lint/<br/>workspace plugin"]
    FIX["examples/valid<br/>examples/invalid"]
    TOOLS["tools/<br/>deterministic conformance and package checks"]
    EXT --> DEMO
    EXT --> LINT
    EXT --> FIX
    TOOLS --> FIX
    TOOLS --> EXT
```

## Terminology provider architecture

```mermaid
classDiagram
    class TerminologyProvider {
        <<interface>>
        +id: string
        +displayName: string
        +systemUri: string
        +version?: string
        +capabilities: TerminologyCapabilities
        +search(term, options?) SearchResult
        +lookup(code) Concept
        +validate(code) valid, message?
        +getHierarchy(code) parents, children
    }
    class TerminologyRegistry {
        -providers: Map
        -listeners: Map
        +register(provider)
        +unregister(id)
        +getProvider(id)
        +findProviderBySystem(uri)
        +getCodeSystemVersions(uri)
        +isCodeSystemVersionOutdated(uri, version)
        +listProviders()
        +search(term, providerId, options?)
        +lookup(code, providerId)
        +validate(code, providerId)
        +on(event, listener)
        +off(event, listener)
    }
    class SnomedCtProvider {
        -adapter: SnowstormAdapter
        -branch: string
        +eclQuery(ecl, term?)
    }
    class FhirProvider {
        -adapter: FhirTerminologyAdapter
    }
    class StaticProvider {
        -concepts: Concept[]
        +getAll()
    }
    class FallbackProvider {
        -primaryProvider: TerminologyProvider
        -fallbackProvider: TerminologyProvider
    }
    class SnowstormAdapter {
        +search(params)
        +lookup(code)
        +getParents(code)
        +getChildren(code)
    }
    class FhirTerminologyAdapter {
        +search(params)
        +lookup(code)
    }
    class Concept {
        +code: string
        +display: string
        +system: string
        +version?: string
        +active?: boolean
    }
    TerminologyRegistry "1" --> "*" TerminologyProvider : manages
    TerminologyProvider <|-- SnomedCtProvider
    TerminologyProvider <|-- FhirProvider
    TerminologyProvider <|-- StaticProvider
    TerminologyProvider <|-- FallbackProvider
    SnomedCtProvider --> SnowstormAdapter : uses
    FhirProvider --> FhirTerminologyAdapter : uses
    TerminologyProvider ..> Concept : returns
```

## Level 2: published package

```text
extension/
├── src/index.js                         public ESM exports
├── src/types.d.ts                       public TypeScript declarations
├── src/core/
│   ├── TerminologyProvider.js            provider contract
│   ├── TerminologyRegistry.js            provider facade
│   ├── TerminologyRequestError.js        classified request/data errors
│   ├── types.js                          JSDoc types and constants
│   ├── request-signal.js                 request timeout and cancellation
│   └── fhir-version.js                   active FHIR version metadata
├── src/adapters/
│   ├── SnowstormAdapter.js               SNOMED CT REST transport
│   └── FhirTerminologyAdapter.js         FHIR $expand/$lookup transport
├── src/providers/
│   ├── SnomedCtProvider.js
│   ├── FhirProvider.js
│   ├── StaticProvider.js
│   ├── FallbackProvider.js
│   ├── presets/index.js                  bundled package presets
│   └── presets/hl7-exclusions.js         third-party code systems left out of HL7 Terminology
├── src/services/
│   ├── AnnotationHelper.js               mt: reading, IDs, direct writes without undo
│   ├── AnnotationModeling.js             command-stack mutations
│   ├── XmlText.js                        text without characters XML forbids
│   ├── SystemLabel.js                    names of code systems without a provider
│   ├── Translate.js                      texts through the host's translate service
│   ├── TerminologyServices.js             service/module factories
│   ├── FhirCodeSystemLoader.js            FHIR CodeSystem loading
│   ├── CodeSystemProviderFactory.js       CodeSystem → provider
│   ├── PackageDiscoveryDefaults.js        allowlist and HL7 exclusion defaults
│   ├── PackageProviderDiscovery.js        package grouping/filtering
│   ├── TerminologyProviderLoader.js        lazy FHIR provider loading
│   └── PackageMetadata.js                 provider labels and metadata
├── src/config/
│   ├── terminology-config.js              defaults and overrides
│   ├── terminology-language-config.js     default language of server requests
│   └── annotation-config.json             default annotatable BPMN types
├── src/build-time/package-discovery.js    shared Vite/CLI package discovery
├── src/cli/generate-terminology-packages.js  `fdh-terminology-discover` CLI
├── src/moddle/medical-terminology.json    mt: descriptor
├── src/properties-panel/                  bpmn-js editing provider and entries
├── src/diagram/                            annotation badges, generated comments, foreign extension data
└── src/vite/                              Vite package discovery plugin and types
```

### `mt:` moddle building block

`extension/src/moddle/medical-terminology.json` declares:

- `Annotations`, an `Element` container with many `Annotation` values.
- `Annotation`, an `Element` with `id`, optional `text`, and many `Coding`
  values.
- `Coding`, an `Element` with `system`, optional `version`, `code`, and
  optional `display` attributes.
- `GeneratedComment`, a marker on generated BPMN text annotations so they can be
  identified and refreshed from the authoritative `mt:` annotation data.

The descriptor uses lower-case XML tag aliases. The schema counterpart is
`schema/medical-terminology.xsd`.

### Properties-panel building block

`TerminologyPropertiesProvider` registers at low priority and contributes the
“Medical terminology” group on all selected BPMN elements for the global display
switches (**Show MT badges** and **Show terminology as BPMN comments**), while
exposing `AnnotationListEntry` only on configured target types (by default
tasks, subprocesses, exclusive gateways, events, data references, and sequence
flows from `extension/src/config/annotation-config.json`). `AnnotationListEntry`
supports add, edit, and remove operations through bpmn-js modeling commands.
`AnnotationModeling` creates `bpmn:ExtensionElements` lazily and wires `$parent`
links before bpmn-js commits the change through `modeling.updateModdleProperties`.
`AnnotationHelper` reads the current annotations.

`TerminologyDiagnostics` (service `terminologyDiagnostics`) reports form problems
and failing terminology servers as findings to the service `bpmPlusDiagnostics` of
`@forschungsgruppe-digital-health/bpm-plus-diagnostics`. The module depends on the
panel adapter of that library, which is the only sender of panel errors. See
[ADR-0006](../adr/0006-findings-through-bpm-plus-diagnostics.md).

### Diagram indicators and comments

`TerminologyBadgeRenderer` displays a badge on annotated shapes and connections;
`connection-geometry` finds the longest segment of a connection, where the badge
sits and the association of a generated comment docks. The
`TerminologyCommentVisibility` service exposes a global switch that creates or
removes standard BPMN text annotations and associations. It plans every change
on a copy of the geometry (`diagram-layout`, `comment-placement`), applies it as
a whole or not at all (`comment-changes`), and puts it on the command stack as
one command. The terminology services module depends on this diagram module, so
hosts do not register it separately. Generated comments carry the `mt:GeneratedComment` marker and are
refreshed from the `mt:` source data.

### Services and events

The package registers these services in the modeler. The terminology services
module (`createTerminologyModule`, `createDefaultTerminologyModule`) depends on
the diagram module; the properties-panel module
(`createTerminologyPropertiesPanelModule`) is registered by the host.

| Service | Module | Events and commands |
|---|---|---|
| `terminologyRegistry` | terminology services | own events `provider:registered` and `provider:unregistered` (`on`, `off`), not on the event bus |
| `terminologyProviderLoader` (absent with `loaderConfig: false`) | terminology services | – |
| `terminologyBadgeRenderer` | diagram | fires `terminology.badges.changed` |
| `terminologyCommentVisibility` | diagram | fires `terminology.comments.changed`; command `terminologyComments.update` |
| `terminologyForeignNamespaceGuard` | diagram | listens to `import.parse.complete`; adds an import warning when `mt` is bound to a foreign namespace |
| `terminologyForeignExtensionCopy` | diagram | answers `moddleCopy.canCopyProperty` on a change of the element type; idle during copy and paste |
| `terminologyPropertiesProvider` | properties panel | – |
| `terminologyPropertiesConfig` | properties panel | – |
| `terminologyDiagnostics` | properties panel | writes findings to `bpmPlusDiagnostics` |

`medicalTerminology.error` (`TERMINOLOGY_ERROR_EVENT`) is fired on the event bus
by the search in the panel, by the comment switch of the panel and by
`terminologyCommentVisibility`.

### Providers and defaults

The default configuration can register:

- SNOMED CT through FHIR or Snowstorm transport.
- FHIR terminology providers for LOINC, ICD-10-GM, OPS, and ATC.
- Package-backed providers for HL7 Terminology R4, IHE XDS class/type codes,
  and KDL.
- Additional static, FHIR, package, or fallback providers supplied by the
  consumer.

---

[← Architecture index](../ARCHITECTURE.md) · [Previous](04_solution_strategy.md) · [Next →](06_runtime_view.md)
