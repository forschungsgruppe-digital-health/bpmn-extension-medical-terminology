---
title: Upgrading
description: What each version changed for a host application, and what to do when you update.
---

The other pages describe the current state only. This page lists, newest version first, what
changed for a host application. It covers every version up to `1.0.0-rc.5`;
[`CHANGELOG.md`](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/blob/main/extension/CHANGELOG.md)
lists all changes.

## Find your place in the list

```bash
npm ls @forschungsgruppe-digital-health/bpmn-extension-medical-terminology
```

The version numbers do not follow the release order:

| Released | Version |
| --- | --- |
| 5 October 2026 | `1.0.0-rc.1` |
| 28 October 2026 | `0.10.0`, then `1.0.0-rc.2` with the same code |
| 25 November 2026 | `0.11.0` |
| 10 December 2026 | `0.12.0`, then `1.0.0-rc.3` with the same code |
| 24 December 2026 | `1.0.0-rc.4` |
| 26 December 2026 | `1.0.0-rc.5` |

**`1.0.0-rc.1` and `1.0.0-rc.2` are therefore older than `0.11.0` and `0.12.0`.** When you update,
read every section above your version. The [version matrix](/version-matrix/) shows which
versions npm offers.

## 1.0.0-rc.5

Needs action:

- The package reports its problems as [findings](/properties-panel/#findings) and depends on
  `@forschungsgruppe-digital-health/bpm-plus-diagnostics`. The minimum versions are now `bpmn-js`
  18.9.1, `bpmn-js-properties-panel` 5.45.0 and `@bpmn-io/properties-panel` 3.35.1; before, versions
  15, 5 and 3 were enough. [Raise them first](/compatibility/#older-versions-of-bpmn-js).
- The panel adapter of that library takes over `propertiesPanel.setErrors` and
  `propertiesPanel.setDiagnostics` of every sender in the editor. A host that sends such messages
  itself reads [What changes for the host](/properties-panel/#findings).
- With the scope sent to [GitHub Packages](/compatibility/#stable-releases-from-github-packages),
  npm loads the new dependency from there too, so you need read access to both packages.

New, without action:

- [Translating the whole interface](/properties-panel/#translating-the-interface). Before, form
  labels, buttons and hints were always English.
- The `MT` [badge on sequence flows](/properties-panel/#diagram-badges-and-generated-comments) and
  other connections.
- [Custom element types](/properties-panel/#custom-element-types) matched by the type of the diagram
  element, and type names with a dot, an underscore or a hyphen after the prefix.
- Free text and display texts lose [characters that XML forbids](/schema/#mtannotation), and the
  empty [`mt:annotations`](/schema/#mtannotations) element is removed with the last annotation.
- The `language` option of a [single search](/configuration/#result-language) works with the
  bundled providers. Before, it was ignored.
- While the result list is not shown, `Enter` and `Tab` add no result
  ([Search behaviour](/properties-panel/#search-behaviour)).

## 1.0.0-rc.4

Fixes, and one new default: parallel, inclusive, event-based and complex gateways can be annotated.
Remove them with `excludeTypes` if your application does not want that. A shared `fetchFn` now
reaches every configured provider, and each FHIR search result keeps its own code system and
release.

## 0.12.0 and 1.0.0-rc.3

Both have the same code. Coming from `1.0.0-rc.1`, `1.0.0-rc.2`, `0.10.0` or `0.11.0`:

- **No terminology server is preconfigured.** The older versions send every search to the public
  server `https://r4.ontoserver.csiro.au/fhir` unless you configure another one. Now set
  `serverConfig.fhirBaseUrl` to a server you are licensed to use
  ([Connecting a terminology server](/configuration/terminology-server/)).
- **SNOMED CT needs an edition or a branch.** Over FHIR, set `snomedConfig.edition` (a string).
  With `transport: 'snowstorm'`, set `snomedConfig.branch`, for example `'MAIN/SNOMEDCT-DE'`; the
  older versions defaulted to `'MAIN'`, which holds the International Edition. Without these
  settings SNOMED CT stays disabled, and the lazy provider loader does not load it either.
- **ATC is ATC-GM.** The built-in `atc` provider uses the German ATC-GM published by BfArM
  (`http://fhir.de/CodeSystem/bfarm/atc`, value set `http://fhir.de/ValueSet/bfarm/atc`) instead
  of the WHO ATC (`http://www.whocc.no/atc`). New codings carry the ATC-GM system URI. Codings
  already stored with the WHO system remain valid data. To keep searching WHO ATC, override the
  provider with `systemUri: 'http://www.whocc.no/atc'` and a `valueSetUri` your server can expand
  ([Override built-in FHIR providers](/configuration/#override-built-in-fhir-providers));
  tx.fhir.de, for example, cannot expand it. For WHO ATC the terms of the WHO Collaborating Centre
  for Drug Statistics Methodology apply, for ATC-GM those of WIdO and BfArM
  ([Licensing](/licensing/)).
- **No release is pinned.** The older versions pin ICD-10-GM 2020, OPS 2021 and ATC 2025.0.0. Now
  the server answers from its current release; see
  [Pin a release](/configuration/terminology-server/#pin-a-release).
- **LOINC shows term codes only.** The new option `codePattern` hides LOINC Parts and Answers;
  `fhirProviderOverrides: [{ id: 'loinc', codePattern: null }]` shows every code again.
- **Server searches are throttled.** The new options `serverSearchMinLength` (3) and
  `serverSearchDebounceMs` (300) replace a search on every keystroke from the first character;
  `1` and `0` restore that ([Search throttling](/configuration/terminology-server/#search-throttling)).
- **The HL7 bundle is smaller, the KDL newer.** The older versions bundle SNODENT (166 concepts)
  and two code systems with ADA tooth codes (100 concepts), which are owned by third parties: if
  you ship such a version, you need their owners' licences. Later versions leave them out. The
  KDL is release 2026.0.0 instead of 2025.0.1.

## 0.11.0

This version is on neither registry
([packed from its source](/compatibility/#tagged-versions-that-are-not-on-npm)).

- Sequence flows can be annotated by default. Remove them with `excludeTypes: ['bpmn:SequenceFlow']`
  if your application does not want that.
- New: the switch **Show MT badges** and the option `showBadges`.

## 0.10.0 and 1.0.0-rc.2

Both have the same code. New: [generated comments](/properties-panel/#generated-comments) with
their switch, and the options `includeTypes` and `excludeTypes`.

## 1.0.0-rc.1

The first public version. Versions before `0.1.3` have the former package name
`@forschungsgruppe-digital-health/terminology`: replace it in `package.json` and in every import.
