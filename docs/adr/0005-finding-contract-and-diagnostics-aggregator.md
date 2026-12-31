# ADR-0005: Finding contract and diagnostics aggregator

- **Status:** superseded by [ADR-0006](0006-findings-through-bpm-plus-diagnostics.md)
- **Date:** 2026-11-26
- **Deciders:** maintainers

## Context

The extension reports problems from several sources. Field validation,
terminology request failures, and the `annotation-requires-id` bpmnlint rule
exist today. Asynchronous terminology checks, import warnings, and messages
without an element, such as an unreachable server or a rejected mTLS
connection, are planned or already occur.

The relevant upstream facts, checked against the published npm packages:

- `@bpmn-io/properties-panel` 3.56.0 introduced `propertiesPanel.setDiagnostics`
  with the severities `error`, `warning`, and `info` and one optional action per
  diagnostic. `propertiesPanel.setErrors`, `useError`, and `useErrors` are
  deprecated. `setErrors` is translated into error-only diagnostics.
- Both events replace the complete diagnostics map. Several producers therefore
  overwrite each other.
- `bpmn-js-properties-panel` 5.63.0 introduced
  `PropertiesProvider#getEntryId(element, path)` to map a moddle path to a
  properties-panel entry.
- bpmnlint rules run synchronously. Asynchronous checks cannot run inside a rule.
- diagram-js and bpmn-js provide overlays and tooltips but no notification or
  status service.

`usePropertiesPanelErrors` publishes through the deprecated `setErrors`. With
`@bpmn-io/properties-panel` 3.56.0 or later, which the current peer range
`>=3.0.0` admits, this drops warnings and infos published by other producers.
This follows from reading the source and has not been measured in a test.

The README already states that the extension does not prescribe a toast
implementation and leaves application-wide notifications to the host. D3 keeps
one published package.

Background, as of the tag `terminology-v1.0.0-rc.5` (the concept has since been
removed from the repository): [validation UI concept](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/blob/terminology-v1.0.0-rc.5/docs/concepts/validation-ui/README.md)
and [presentation and extension](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/blob/terminology-v1.0.0-rc.5/docs/concepts/validation-ui/presentation-and-extension.md).

## Decision

We will add an internal module `extension/src/diagnostics/` and export it
through the subpath `./diagnostics` of the existing package.

1. **Finding contract.** Every finding carries a stable `key` for
   de-duplication, a `source`, a `severity` (`error`, `warning`, `info`), a
   `scope` (`entry`, `element`, `diagram`, or `application`), a translated
   `message`, an optional technical `detail`, at most one `action`, and an
   optional `checkedAt` timestamp.
2. **Aggregator service.** One diagram-js service collects findings per source.
   `set(source, findings)` replaces the findings of that source only. The service
   fires `diagnostics.changed` with all findings and `diagnostics.notify` for
   findings with scope `application`.
3. **Single panel owner.** The aggregator's panel adapter is the only producer
   of `propertiesPanel.setDiagnostics` in the extension. It recomputes the map on
   `selection.changed` and `diagnostics.changed`. A host that owns
   `setDiagnostics` itself can disable the adapter and consume
   `diagnostics.changed` instead.
4. **Source adapters.** Thin adapters feed bpmnlint results
   (`linting.completed`), import warnings (`import.done`), terminology requests,
   and asynchronous terminology checks into the aggregator.
5. **Host-owned channels.** The extension does not render toasts, banners, or
   notification centers. It exposes `diagnostics.notify` so that a host, or a
   Camunda Modeler client plugin, can map application findings to its own
   channel.
6. **Optional default renderers.** A findings list and canvas markers may ship
   as opt-in renderers. The findings list is the accessible alternative to
   canvas markers.
7. **Boundary.** The module does not import terminology code. Colors use the
   `--bio-*` tokens of `@bpmn-io/theme`.
8. **Peer ranges.** The extension requires `@bpmn-io/properties-panel >=3.56.0`
   and `bpmn-js-properties-panel >=5.63.0`.

The service name is still to be confirmed. It must not collide with `linting`,
which both bpmn-js-bpmnlint and `@camunda/linting` register.

## Consequences

- Producers in the extension no longer overwrite each other or host
  diagnostics. Warnings and infos survive.
- Findings without an element get a defined path to the host.
- Lint findings can open the matching properties-panel entry once rules report
  a `path` and the provider implements `getEntryId`.
- Raising the peer ranges is a breaking change for consumers on older
  properties-panel versions and needs a release note.
- The new subpath enlarges the public API. `check:packages`, the API
  documentation gate, and the TypeDoc baseline need updates.
- `usePropertiesPanelErrors` and `PropertiesPanelErrorEntry` are migrated or
  retired.
- The upstream diagnostics API is recent. The adapters must stay thin so that
  upstream changes touch one place.

Revisit and consider extracting the module into its own package when all of the
following hold:

- a second real consumer exists, for example the companion FHIR-mapping
  extension named in ADR-0004;
- the upstream diagnostics API has remained unchanged across several minor
  releases;
- the contract has worked without breaking changes inside this package.

Extraction would deviate from D3 and requires its own ADR.

## Alternatives considered

- **Keep the status quo** (`setErrors` plus `medicalTerminology.error`). Rejected
  because it keeps the overwrite problem and loses warnings and infos from
  properties-panel 3.56.0 onward.
- **Publish a separate diagnostics package now.** Rejected for now because only
  one consumer exists, the upstream API is young, and it would deviate from D3.
- **Adopt `@camunda/linting/modeler` for wiring.** Rejected because it pulls
  Camunda-specific dependencies, tailors messages to Camunda fields, registers
  the `linting` service, and conflicts with the vendor-neutral direction.
- **Let each producer call `setDiagnostics` directly.** Rejected because the
  event replaces the complete map and producers would overwrite each other.
