# 6. Runtime View

_Describes important runtime interactions in the host bpmn-js application and
in the conformance tools._

The package has no server or long-running process. Runtime execution occurs
inside a consumer's bpmn-js modeler, while the repository tools execute as
short-lived Node.js processes.

## Scenario 1 — Load an annotated diagram

The host registers the descriptor and imports BPMN XML:

```js
const modeler = new BpmnModeler({
  container: '#canvas',
  propertiesPanel: { parent: '#properties' },
  additionalModules: [
    BpmnPropertiesPanelModule,
    BpmnPropertiesProviderModule,
    createTerminologyPropertiesPanelModule(),
    createDefaultTerminologyModule()
  ],
  moddleExtensions: {
    mt: TerminologyModdleDescriptor
  }
});

await modeler.importXML(annotatedBpmn);
```

`bpmn-moddle` materializes `mt:Annotations`, `mt:Annotation`, and
`mt:Coding` values inside `bpmn:extensionElements`. Without the descriptor,
the host cannot provide typed terminology objects; the conformance roundtrip
tool reports parse warnings for unknown content.

## Scenario 2 — Select and edit an element

```mermaid
sequenceDiagram
    actor User
    participant Panel as Properties panel
    participant Provider as TerminologyPropertiesProvider
    participant Entry as Annotation entry
    participant Helper as AnnotationHelper
    participant ModelingHelper as AnnotationModeling
    participant Modeling as bpmn-js modeling
    participant BO as businessObject

    User->>Panel: select supported BPMN element
    Panel->>Provider: getGroups(element)
    Provider->>Provider: check configured targetTypes
    Provider-->>Panel: Medical terminology group
    Panel->>Entry: render current values
    Entry->>Helper: getAnnotations(BO)
    Helper-->>Entry: mt: values
    User->>Entry: add, edit, or remove annotation
    Entry->>ModelingHelper: saveAnnotation/deleteAnnotation
    ModelingHelper->>BO: create or update containers and child objects
    ModelingHelper->>Modeling: updateModdleProperties(...)
    Modeling-->>Panel: command-stack change and re-render
```

`AnnotationModeling` creates `bpmn:ExtensionElements` and `mt:Annotations`
lazily, and removes them again with the last annotation when nothing else is
in them. Created objects receive `$parent` links. bpmn-js therefore owns
undo/redo and serialization rather than the entry component mutating XML
directly.

## Scenario 3 — Render badges and generated comments

The terminology services module includes the diagram module. Badges are
rendered for annotated BPMN elements without adding badge data to XML. When a
user enables **Show terminology as BPMN comments**, the comment visibility
service creates linked `bpmn:TextAnnotation` and `bpmn:Association` elements.
The annotation carries `mt:GeneratedComment` so the service can recognize it;
comment text is regenerated from the ordered `mt:` annotation data when it
changes. Space inserted for comments is recorded for the session and removed
again when the switch is turned off. The preview has no line-count limit and is
capped at 350 diagram units wide. The complete clinical data remains in `mt:`.

## Scenario 4 — Serialize and check a roundtrip

The demo uses `modeler.saveXML({ format: true })` for its XML preview and
download and passes the result through `addTerminologyNotices`
(`demo/src/terminology-notices.js`). That step inserts one XML comment with
the notices of the code systems the diagram uses; the comment carries no
clinical semantics, and bpmn-js drops it on the next import. The conformance
tool serializes without a modeler and works on the raw serialization, without
that comment:

1. Discover `.bpmn` files under `examples/valid/` and `docs/`.
2. Parse each file with `mt` registered.
3. Serialize to XML A.
4. Parse A and serialize again to XML B.
5. Require A and B to be identical.
6. Compare `<mt:...>` element counts to detect dropped extension elements.
7. Report parse warnings; `--strict` promotes warnings to failures.

The command is `npm run check:roundtrip`, and it is part of
`npm run check:conformance` and `npm run validate`.

## Scenario 5 — Search terminology

Integrator code calls the registry:

```js
const result = await terminologyRegistry.search('pneumonia', 'snomed-ct');
const concept = await terminologyRegistry.lookup('169069000', 'snomed-ct');
```

The registry delegates to the selected provider. The default SNOMED provider
is a `FhirProvider` for the server in `serverConfig.fhirBaseUrl` and the edition
in `snomedConfig.edition` (or an explicit `snomedConfig.valueSetUri`), and uses
FHIR `$expand`/`$lookup`; without a server and one of the two, no SNOMED
provider is registered. Neither is preset, because the content needs a licence
([ADR-0007](../adr/0007-defaults-without-licensed-content-or-server.md)). When an integrator explicitly selects Snowstorm transport,
the default factory instead registers a `SnomedCtProvider`. `StaticProvider`
searches in-memory concepts. Package providers are built from FHIR
`CodeSystem` resources and preserve each resource's canonical URL in returned
concepts.

For a provider that queries a server (`sourceType: 'api'` or
`remoteSearch: true`), the properties panel sends a search only from
`serverSearchMinLength` characters on (default 3) and `serverSearchDebounceMs`
after the last keystroke (default 300 ms), and aborts the running request on
each keystroke. Local providers search at once.

## Scenario 6 — Discover package-backed CodeSystems

The bundled HL7 preset imports its generated CodeSystem module directly and
does not depend on Vite APIs. The Vite plugin remains an optional build-time
path for additional consumer-selected packages: it finds selected
`CodeSystem` JSON resources, filters them by exact canonical `CodeSystem.url`,
and exposes a virtual module and optional global. The default service factory
groups discovered resources by package, creates one provider per package, and
combines those providers with the built-in defaults. Explicit
`include`/`exclude` settings fail fast when a configured canonical URL does not
exist.

## Scenario 7 — Public demo: optional live search and SNOMED CT unlock

By default the public demo contacts no terminology server. A build can name
tx.fhir.de as opt-in server and offer SNOMED CT on top;
[Demo release gates](../../CONTRIBUTING.md#demo-release-gates) names the
switches and the sign-offs they need. A local server from `demo/.env.local`
takes precedence, and then nothing is offered.

```mermaid
sequenceDiagram
    actor Visitor
    participant Live as setupLiveSearch
    participant Snomed as setupSnomedUnlock
    participant Registry as TerminologyRegistry
    participant Entry as Annotation entry
    participant Throttle as createThrottledFetch
    participant TX as tx.fhir.de

    Visitor->>Live: Switch on live search (consent dialog)
    Live->>Registry: register LOINC, ICD-10-GM, OPS, ATC
    Registry-->>Entry: provider:registered, re-render
    Live->>Live: store consent in sessionStorage (bound to host)
    Visitor->>Entry: type a search term
    Entry->>Registry: search(term, providerId)
    Registry->>Throttle: ValueSet/$expand request
    Throttle->>Throttle: check cache, wait about 300 ms, check consent
    Throttle->>TX: ValueSet/$expand (last term only)
    TX-->>Entry: expansion
    Visitor->>Snomed: Unlock SNOMED CT (three statements ticked)
    Snomed->>Registry: register snomed-ct
    Visitor->>Live: Turn off live search
    Live->>Registry: unregister the four providers
    Live->>Live: clear consent in sessionStorage
    Live->>Snomed: notify(false)
    Snomed->>Registry: unregister snomed-ct
    Snomed->>Snomed: clear declaration in sessionStorage
```

- Nothing is sent before the visitor confirms the consent dialog
  (`demo/src/live-search.js`); accepting the licence notice does not switch the
  search on. Consent and self-declaration are kept in `sessionStorage`, bound
  to the host, and end with the browser tab.
- Requests go through `createThrottledFetch` (`demo/src/live-search.js`): it
  answers from its cache, waits about 300 ms and checks the consent again. The
  panel aborts the previous search on each keystroke, so only the last term is
  sent.
- SNOMED CT (`demo/src/snomed-unlock.js`) is offered only while the live search
  is on, only for the German National Edition, and only after three ticked
  statements. The declaration is not verified.
- Turning the live search off unregisters all providers it added, SNOMED CT
  included, and clears what was stored.

## Error and edge behavior

- Provider registration rejects duplicate provider IDs.
- Registry lookup of an unknown provider reports the available IDs.
- Adapter failures are propagated to the caller; production retry,
  authentication, and availability policy belong to the host application.
- A failed search in the panel becomes a finding at the search field. If the
  server itself failed, a finding for the application is added. An outage is
  withdrawn when the server answers again, a configuration problem when the
  same terminology works again.
- A missing package CodeSystem can cause a preset to be skipped or discovery
  to report a configuration error.
- The demo catches import/bootstrap failures and logs them; it does not define
  a production error UI.

---

[← Architecture index](../ARCHITECTURE.md) · [Previous](05_building_block_view.md) · [Next →](07_deployment_view.md)
