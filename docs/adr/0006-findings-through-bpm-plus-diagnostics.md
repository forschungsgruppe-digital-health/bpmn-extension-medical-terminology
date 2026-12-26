# ADR-0006: Report problems as findings of bpm-plus-diagnostics

- **Status:** proposed
- **Date:** 2026-12-23
- **Deciders:** maintainers (pending)
- **Supersedes:** [ADR-0005](0005-finding-contract-and-diagnostics-aggregator.md)

## Context

The extension shows problems of the annotation form and failed terminology
searches in the properties panel. Until now the hook `usePropertiesPanelErrors`
sent them with `propertiesPanel.setErrors`. That event replaces the complete
error map, so the hook read the map back, merged its errors into it and restored
errors of others. `setErrors` is deprecated since `@bpmn-io/properties-panel`
3.56.0 and removes the warnings and hints of other senders there. The canvas and
the host learned nothing about form problems, and nothing told the host that a
search worked again (#131).

[ADR-0005](0005-finding-contract-and-diagnostics-aggregator.md)
proposed a diagnostics module inside this package. That idea became the separate library
`@forschungsgruppe-digital-health/bpm-plus-diagnostics`. It collects findings per
source, is the only sender of the panel map, and offers markers, a findings list
and other displays. It ships no rules. Its README calls it experimental and not
for production use. The version used here is the release candidate `0.1.0-rc.3`.

## Decision

We will report every problem of the extension as a finding and remove the own
error hook without a fallback.

1. The library is a runtime dependency with an exact version while it has release
   candidates only.
2. `createTerminologyPropertiesPanelModule` depends on the panel adapter of the
   library. A host needs no additional module. Displays stay the choice of the
   host.
3. The service `terminologyDiagnostics` is the only place that reports. Form
   problems belong to the element and are withdrawn with the form. A server that
   does not work is a finding of the application. An outage is withdrawn when the
   server answers again, a configuration problem when the same terminology works
   again.
4. The rules themselves stay here: annotation ID, required content, duplicate
   codings, classification of request errors.
5. A field still shows its own message when the host turns the panel display off
   or sends the panel map itself.
6. `TERMINOLOGY_ERROR_EVENT` stays as it is.

## Consequences

- Messages of the host and of other extensions are merged instead of replaced. If
  the host and this extension name the same entry, the library shows the message of
  the host by default (`precedence`).
- A message that a host sends with a panel event belongs to the element selected at
  that moment and is dropped with the next selection. Before, the panel kept it. A
  host sends it again on `selection.changed` or reports it as a finding.
- The panel adapter takes over `propertiesPanel.setErrors` and
  `propertiesPanel.setDiagnostics` of every sender in the editor. A host that must
  stay the only sender sets `mode: 'consumer'`.
- The minimum versions rise to those of the library: `bpmn-js` 18.9.1,
  `bpmn-js-properties-panel` 5.45.0 and `@bpmn-io/properties-panel` 3.35.1. This is
  a breaking change for hosts on older versions.
- The library declares Node.js 22.12 or later, so an installation with
  `engine-strict` fails on older versions.
- A release of this package depends on a library that is a release candidate. A
  stable release should wait for `0.1.0` of the library.
- Both packages share a scope. A host that takes the scope from GitHub Packages
  needs access to both packages there.

## Alternatives considered

- **Optional peer dependency with the old hook as fallback.** The migration guide of
  the library describes it. It keeps two error paths and all code that this decision
  removes.
- **Displays in the demo only (#130).** Leaves the hook and its limits in place for
  every other host.
- **Own module in this package ([ADR-0005](0005-finding-contract-and-diagnostics-aggregator.md)).**
  Would duplicate the library.
- **`bpmnlint` source for the form rules.** Lint rules check the saved model, not an
  open form, and the lint plugin of this repository is not published.
