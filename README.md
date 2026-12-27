# BPMN Extension Medical Terminology

[![CI](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/actions/workflows/validate.yml/badge.svg)](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/actions/workflows/validate.yml)
[![License](https://img.shields.io/badge/License-MIT-blue.svg)](https://opensource.org/licenses/MIT)
[![Node.js](https://img.shields.io/badge/Node.js-22%20%7C%2024-339933?logo=node.js&logoColor=white)](https://nodejs.org/)

`@forschungsgruppe-digital-health/bpmn-extension-medical-terminology` adds machine-readable medical
terminology to BPMN process models. It provides a `mt:`
moddle extension for XML serialization, a bpmn-js properties-panel provider,
terminology services, and a Vite plugin for discovering terminology packages.

All annotations are stored as standard BPMN 2.0 `extensionElements`, so BPMN
tools that do not understand the extension preserve the model unchanged.

> **Not for production use — synthetic data only:** This extension is actively developed
> research software. Do not commit or submit real patient data to this repository;
> all examples and tests use synthetic clinical data. See [SECURITY.md](SECURITY.md)
> and [Licensing](https://forschungsgruppe-digital-health.github.io/bpmn-extension-medical-terminology/licensing/).

> **Documentation:** <https://forschungsgruppe-digital-health.github.io/bpmn-extension-medical-terminology/>
> — guides, the generated API reference, the XML schema and the compatibility matrix.
>
> **Live demo:** <https://forschungsgruppe-digital-health.github.io/bpmn-extension-medical-terminology/demo/>
> — a bpmn-js modeler with the terminology properties-panel group enabled.

## Funding

This work is part of **MiHUB – Medical Informatics Hub**, a Digital Progress Hub
(Digitaler FortschrittsHub Gesundheit) of the German Medical Informatics
Initiative (MII).

MiHUB is funded by the German Federal Ministry of Research, Technology and Space
(Bundesministerium für Forschung, Technologie und Raumfahrt, BMFTR) under grant
number **01ZZ2506A** (01/2026 – 12/2029). The responsibility for the content of
this publication lies with the authors.

- Project: <https://mihubx.de/mihub/>
- Funding record: [Förderkatalog des Bundes, FKZ 01ZZ2506A](https://foerderportal.bund.de/foekat/jsp/SucheAction.do?actionMode=view&fkz=01ZZ2506A)
- Funder: BMFTR ([ROR 04pz7b180](https://ror.org/04pz7b180))

<details>
<summary>Förderhinweis (deutsch)</summary>

Das diesem Repository zugrunde liegende Vorhaben wurde mit Mitteln des
Bundesministeriums für Forschung, Technologie und Raumfahrt (BMFTR) unter dem
Förderkennzeichen 01ZZ2506A gefördert. Die Verantwortung für den Inhalt dieser
Veröffentlichung liegt bei den Autor:innen.

</details>

## Table of Contents

- [Funding](#funding)
- [Motivation](#motivation)
- [Features](#features)
- [Package](#package)
- [Quick Start](#quick-start)
- [Configuration & Discovery](#configuration--discovery)
- [Generated XML](#generated-xml)
- [Demo](#demo)
- [Documentation](#documentation)
- [Contributing](#contributing)
- [Citation](#citation)
- [License](#license)

## Motivation

BPMN 2.0 is widely used for modelling clinical pathways, but its elements do
not carry machine-readable clinical terminology semantics. A task labelled
“CT-Thorax” has no link to a SNOMED CT procedure code or an IHE XDS document
type. This limits reliable clinical process automation and interoperability.

This extension adds terminology annotations for systems such as SNOMED CT,
LOINC, ICD-10-GM, OPS, IHE XDS, KDL, and other FHIR-hosted code systems.
Terminology annotations are optional and remain isolated in the `mt:`
namespace under BPMN `extensionElements`.

## Features

- Multi-code annotations on BPMN Tasks, DataObjects, Events, Gateways, and
  SequenceFlows.
- Provider architecture for SNOMED CT via a FHIR terminology server or a
  Snowstorm endpoint that you configure and license, package-backed HL7
  resources, IHE XDS, and KDL. No terminology server is preconfigured.
- Stable annotation IDs and optional coded entries.
- Offline static providers for small terminology systems.
- Interactive bpmn-js properties-panel integration.
- Form problems and failing terminology servers reported as findings of
  [`bpm-plus-diagnostics`](https://github.com/forschungsgruppe-digital-health/bpm-plus-diagnostics)
  (release candidate, experimental).
- Terminology registry with search, lookup, and validation operations.
- Package-backed terminology providers with automatic or explicit discovery.
- Vite resource filtering by exact canonical `CodeSystem.url`.
- Raw ESM package with no library build step.

## Package

| Package | Location | Description |
|---|---|---|
| `@forschungsgruppe-digital-health/bpmn-extension-medical-terminology` | [`extension/`](extension/) | Terminology annotations, providers, moddle extension, properties panel, and Vite discovery |
| Demo | [`demo/`](demo/) | Private bpmn-js integration example |

Install the public release candidate from npm; no token is needed:

```bash
npm install @forschungsgruppe-digital-health/bpmn-extension-medical-terminology@rc
```

Keep the `@rc` tag until a stable version is on npm: without it, npm installs an
empty placeholder version.
The stable `0.x` versions are only on GitHub Packages, where the package is
private and needs an account with access; `0.11.0` is on neither registry.

See [Compatibility & installation](https://forschungsgruppe-digital-health.github.io/bpmn-extension-medical-terminology/compatibility/#installation)
for GitHub Packages, bundler requirements, Yarn 4 caveats, and how to check the
installed version.

## Quick Start

### Prerequisites

- Node.js 22 (22.13 or later) or 24 for development
- An application using bpmn-js 18.9.1 or later
- `bpmn-js-properties-panel` 5.45.0 or later and `@bpmn-io/properties-panel`
  3.35.1 or later when using the properties panel

### Integrate into a bpmn-js modeler

```js
import BpmnModeler from 'bpmn-js/lib/Modeler';
import {
  BpmnPropertiesPanelModule,
  BpmnPropertiesProviderModule
} from 'bpmn-js-properties-panel';
import {
  TerminologyModdleDescriptor,
  TerminologyPropertiesPanelModule,
  createDefaultTerminologyModule
} from '@forschungsgruppe-digital-health/bpmn-extension-medical-terminology';
import '@forschungsgruppe-digital-health/bpmn-extension-medical-terminology/properties-panel.css';

const modeler = new BpmnModeler({
  container: '#canvas',
  propertiesPanel: { parent: '#properties' },
  additionalModules: [
    BpmnPropertiesPanelModule,
    BpmnPropertiesProviderModule,
    TerminologyPropertiesPanelModule,
    createDefaultTerminologyModule()
  ],
  moddleExtensions: {
    mt: TerminologyModdleDescriptor
  }
});
```

The package CSS contains only the structural styles for the terminology
entries. Import the official bpmn-js and properties-panel styles in the host
application as usual; the terminology styles inherit its fonts, colors, and
CSS variables.

The terminology services module also provides round `MT` badges and terminology
comments; no separate diagram module is needed. Badges are shown from the
start, comments only after the user or the host application switches them on.
The module renders SVG alongside the standard bpmn-js shapes and connections:
an annotated shape carries its badge at the top-right corner, an annotated
connection such as a `SequenceFlow` next to the middle of its longest segment. The
**Show MT badges** switch toggles `MT` badges globally (`showBadges: true` by
default; pass `showBadges: false` to
`createTerminologyPropertiesPanelModule` to start with badges hidden).
Independently, the **Show terminology as BPMN comments** switch creates
standard `bpmn:TextAnnotation` and `bpmn:Association` elements for annotated
shapes and connections (even when `MT` badges are turned off). Generated comments contain a plain-text rendering of the connected
element's `mt:` data in `<bpmn:text>`, so editors without this extension can
display them as ordinary BPMN comments. All annotations are rendered, with
wrapping as needed and no line limit; comment width remains capped at 350
diagram units. The full data remains in `mt:`. An `mt:GeneratedComment`
marker lets the extension identify comments it owns and refresh them when
terminology data changes. With comments enabled, they are part of BPMN XML and
SVG exports.
Turning the comment switch off removes the generated comments and gives back the
space that was inserted for them; turning it on again recreates them from the
current `mt:` data. See
[Diagram badges and generated comments](https://forschungsgruppe-digital-health.github.io/bpmn-extension-medical-terminology/properties-panel/#diagram-badges-and-generated-comments)
for the initial state, control from code, and limits. The Medical terminology properties
group is available for all selected elements; only configured target types show
the annotation editor in addition to the global switches.

To add, exclude, or replace annotatable element types, BPMN types or types of
the host such as `custom:ClinicalNode`, pass `includeTypes`,
`excludeTypes`, or `targetTypes` to `createTerminologyPropertiesPanelModule`. See
the [Properties panel guide](https://forschungsgruppe-digital-health.github.io/bpmn-extension-medical-terminology/properties-panel/)
for all panel options and behavior.

The properties panel throttles searches with providers that query a
terminology server (`sourceType: 'api'`, or `remoteSearch: true` such as an
offline package with FHIR fallback): it sends a search only from three
characters on and 300 ms after the last keystroke. Bundled and other local
providers search at once from one character. Change the values with the
`serverSearchMinLength` and `serverSearchDebounceMs` options of
`createTerminologyPropertiesPanelModule`; see
[Search throttling](https://forschungsgruppe-digital-health.github.io/bpmn-extension-medical-terminology/configuration/terminology-server/#search-throttling).

## Configuration & Discovery

Full integration guides and code-generated reference tables live on the documentation site:

- **[Configuration overview](https://forschungsgruppe-digital-health.github.io/bpmn-extension-medical-terminology/configuration/):**
  composition roots (`createDefaultTerminologyModule`, `createDefaultTerminologyServices`), provider overrides, mTLS/auth, offline/server-only modes, and language options.
- **[Properties panel](https://forschungsgruppe-digital-health.github.io/bpmn-extension-medical-terminology/properties-panel/):**
  panel options (`createTerminologyPropertiesPanelModule`), supported element types, `MT` badges, generated comments, findings, and error events (`TERMINOLOGY_ERROR_EVENT`).
- **[Connecting a terminology server](https://forschungsgruppe-digital-health.github.io/bpmn-extension-medical-terminology/configuration/terminology-server/):**
  worked FHIR & Snowstorm examples, SNOMED CT editions, CORS/proxy routing, and troubleshooting.
- **[Bundled defaults](https://forschungsgruppe-digital-health.github.io/bpmn-extension-medical-terminology/configuration/defaults/):**
  exact out-of-the-box providers, code systems, and server settings generated directly from source.
- **[Package discovery (Vite, CLI & manual imports)](https://forschungsgruppe-digital-health.github.io/bpmn-extension-medical-terminology/configuration/discovery/):**
  `terminologyVitePlugin`, the bundler-neutral `fdh-terminology-discover` CLI, and exact `CodeSystem.url` filtering.
- **[Extending](https://forschungsgruppe-digital-health.github.io/bpmn-extension-medical-terminology/extending/):**
  writing custom `TerminologyProvider` and `FhirTerminologyAdapter` implementations.
- **[API reference](https://forschungsgruppe-digital-health.github.io/bpmn-extension-medical-terminology/api/):**
  every public export generated from source.

## Generated XML

Terminology annotations are persisted as standard BPMN 2.0 extension elements:

```xml
<bpmn2:dataObject id="DataObj_Befund" name="CT-Befundbericht"
                  xmlns:mt="https://forschungsgruppe-digital-health.github.io/bpmn-extension-medical-terminology/ns/terminology/v1">
  <bpmn2:extensionElements>
    <mt:annotations>
      <mt:annotation id="mt-ann-1"
                       text="CT-Befund Thorax mit KM">
        <mt:coding system="http://snomed.info/sct"
                     code="169069000"
                     display="CT of chest (procedure)"/>
      </mt:annotation>
    </mt:annotations>
  </bpmn2:extensionElements>
</bpmn2:dataObject>
```

Clinical data belongs only in `mt:` elements under
`bpmn:extensionElements`; it must not change BPMN process semantics or be
stored in BPMN-DI. While generated comments are switched on, the extension adds
standard BPMN comments and may adjust diagram bounds and waypoints to keep them
from overlapping existing content.

## Demo

The interactive demo is deployed to GitHub Pages on pushes to `main`:

[bpmn-extension-medical-terminology demo](https://forschungsgruppe-digital-health.github.io/bpmn-extension-medical-terminology/demo/)

Run it locally:

```bash
git clone https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology.git
cd bpmn-extension-medical-terminology
npm ci --legacy-peer-deps
npm run dev
```

The package itself is independent of the host application's deployment
architecture: an integrator can use a direct CORS-enabled terminology service,
its own backend proxy, or only local package-backed providers. It does not
ship a proxy or require one.

By default the public demo contacts no terminology server and searches only the
bundled code systems (with optional consent-gated live search against `tx.fhir.de`
when the repository variable `DEMO_OPT_IN_FHIR_BASE_URL` or
`ALLOW_GH_PAGES_SCT_PREVIEW=true` is configured). To try
the demo locally against a terminology server you are licensed to use, copy
`demo/.env.example` to `demo/.env.local`, set `VITE_FHIR_BASE_URL`, and restart
`npm run dev`. See
[Connecting a terminology server — Try it in the demo](https://forschungsgruppe-digital-health.github.io/bpmn-extension-medical-terminology/configuration/terminology-server/#try-it-in-the-demo)
for all demo environment variables, SNOMED CT options, and release gates.

## Documentation

The documentation site at <https://forschungsgruppe-digital-health.github.io/bpmn-extension-medical-terminology/> is the place to start. It carries the guides,
the API reference generated from the source, the XML schema reference and the compatibility
matrix, and it is rebuilt from this repository on every push to `main`. Build it locally with
`npm run docs:install` followed by `npm run docs:dev`; this needs Node.js 24, or 22 from 22.23.4 on.
On Node.js 22 install with `npm ci --prefix docs-site` instead, because npm 10 rewrites the lockfile.

| Page | Audience | Content |
|---|---|---|
| [Decision and quick start](https://forschungsgruppe-digital-health.github.io/bpmn-extension-medical-terminology/) | Anyone evaluating the extension | The problem it solves, fit, and integration paths |
| [Configuration](https://forschungsgruppe-digital-health.github.io/bpmn-extension-medical-terminology/configuration/) | Integrators | Composition roots, providers, servers, authentication, language |
| [Connecting a terminology server](https://forschungsgruppe-digital-health.github.io/bpmn-extension-medical-terminology/configuration/terminology-server/) | Integrators | Worked example against a FHIR server, SNOMED CT, authentication, the demo, troubleshooting |
| [Properties panel](https://forschungsgruppe-digital-health.github.io/bpmn-extension-medical-terminology/properties-panel/) | Integrators and modellers | The user-facing surface, its wiring contract and its current limits |
| [Namespace v1](https://forschungsgruppe-digital-health.github.io/bpmn-extension-medical-terminology/ns/terminology/v1/) | XML/tooling integrators | Generated namespace contract, moddle descriptor and XSD |
| [XML schema](https://forschungsgruppe-digital-health.github.io/bpmn-extension-medical-terminology/schema/) | Tooling integrators | Namespace, content model, serialisation, forward compatibility |
| [Compatibility](https://forschungsgruppe-digital-health.github.io/bpmn-extension-medical-terminology/compatibility/) | Integrators | Supported versions, the bundler-only model, coexistence with other extensions |
| [Extending](https://forschungsgruppe-digital-health.github.io/bpmn-extension-medical-terminology/extending/) | Contributors | Writing a provider or a transport adapter |
| [API reference](https://forschungsgruppe-digital-health.github.io/bpmn-extension-medical-terminology/api/) | Developers | Every export, generated from the source |

The repository documents below remain the source for what they cover.
Release maintainers: [releasing](docs/releasing.md),
[publishing](docs/publishing.md),
[process-designer UI test](docs/DESIGNER-TEST.md), and
[developer integration test](docs/DEVELOPER-TEST.md).

| Document | Audience | Content |
|---|---|---|
| [README.md](README.md) | Users and integrators | Features, setup, usage, and discovery |
| [Extending bpmn.io](docs/EXTENDING.md) | Developers and contributors | BPMN 2.0, bpmn.io, moddle, properties panel, linting, and validation primer |
| [Terminology extension user story](docs/user-stories/terminology-extension-mvp.md) | Maintainers and stakeholders | Historical scope snapshot (2026-08-27) and planned follow-up; not current behavior documentation |
| [Architecture](docs/ARCHITECTURE.md) | Contributors and integrators | Complete arc42 architecture documentation |
| [Architecture decisions](docs/adr/) | Maintainers and contributors | Accepted ADRs and ADR template |
| [Schema](schema/README.md) | XML/tooling integrators | Generated terminology XSD and usage |
| [Valid BPMN examples](examples/valid/README.md) | Contributors and users | Synthetic conformance fixtures |
| [CONTRIBUTING.md](CONTRIBUTING.md) | Contributors | Development, testing and pull requests |
| [Releasing](docs/releasing.md), [Publishing](docs/publishing.md), [Continuous integration](docs/continuous-integration.md) | Maintainers | Releases, registries and workflows |
| [SECURITY.md](SECURITY.md) | Maintainers and security reporters | Vulnerability reporting and data-handling rules |
| [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md) | All contributors | Community standards and reporting |
| [CHANGELOG.md](CHANGELOG.md) | Maintainers and release reviewers | Repository-level release history |
| [AGENTS.md](AGENTS.md) | Automation and agents | Repository rules and quality gates |

## Contributing

```bash
git clone https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology.git
cd bpmn-extension-medical-terminology
npm ci --legacy-peer-deps
npm test
npm run validate
```

`npm run validate` runs package-convention checks, BPMN conformance checks, and
the extension test suite. See [CONTRIBUTING.md](CONTRIBUTING.md) for the full
contributor and publishing guide.

## Citation

If you use this software, please cite it using the metadata in
[CITATION.cff](CITATION.cff).
Broader machine-readable software metadata is available in
[codemeta.json](codemeta.json).

## License

MIT © Technische Universität Dresden, Forschungsgruppe Digital Health.
See [LICENSE](LICENSE).

### bpmn.io watermark

This extension targets [bpmn.io](https://bpmn.io). bpmn-js is a peer dependency and
is not distributed with this package. bpmn-js is published under MIT terms with one
additional condition: the code that renders the bpmn.io watermark must not be removed
or altered, and the watermark must stay fully visible and unobstructed in any website
or application that uses it. This applies to the playground in `demo/` and to any
application built on this extension. See <https://bpmn.io/license/>.

### Terminology content

The package ships no SNOMED CT, LOINC, ICD-10-GM, OPS or ATC code system — no display
names, descriptions or hierarchies from them, apart from the identifiers and the five
LOINC display names below — and preconfigures no terminology server
for them. Its bundled HL7 Terminology uses a few of their identifiers in HL7's own
concepts: 13 HL7 code systems use the SNOMED CT concept 900000000000013009 (Synonym)
308 times as `designation.use`, and `v3-ActCode` contains five LOINC codes with the
display names given in HL7's code system. When a modeller selects a concept, the extension stores its code system URI, code, version and
display text in the BPMN file.

Using those terminologies in an application requires your own licences and the
publishers' notices: an Affiliate Licence for SNOMED CT (in Germany via BfArM/MLDS),
the LOINC licence, the BfArM terms of use for ICD-10-GM and OPS, and the WIdO
and BfArM terms for ATC-GM (the WHO Collaborating Centre's terms if you
configure WHO ATC instead). Public terminology servers have their own terms of
use as well.

**SNOMED CT®** (the notice that clause 8.3.1 of the SNOMED CT Affiliate License
prescribes):

> This software includes SNOMED Clinical Terms® (SNOMED CT®) which is used by
> permission of the International Health Terminology Standards Development Organisation
> (IHTSDO). All rights reserved. SNOMED CT®, was originally created by The College of
> American Pathologists. "SNOMED" and "SNOMED CT" are registered trademarks of the
> IHTSDO.

The IHTSDO trades as SNOMED International. As BfArM permits, "This material" may read
"This software", "This application" or "This document", and the German version may be
used instead. Any use of SNOMED CT requires an Affiliate Licence (in Germany via
BfArM/MLDS).

**LOINC®:**

> This material contains content from LOINC (<http://loinc.org>). LOINC is copyright ©
> Regenstrief Institute, Inc. and the Logical Observation Identifiers Names and Codes
> (LOINC) Committee and is available at no cost under the license at
> <http://loinc.org/license>. LOINC® is a registered United States trademark of
> Regenstrief Institute, Inc.

**ICD-10-GM and OPS:** published by BfArM on behalf of the German Federal Ministry of
Health (BMG); ICD-10-GM builds on the WHO's ICD-10 and the Australian ICD-10-AM. Show
the source statements that the annex to BfArM's download conditions prescribes; they
are quoted in `THIRD_PARTY_NOTICES.md` and on the licensing page.

**ATC-GM:** WIdO is the author of the ATC-GM, and BfArM publishes it officially. Show
the mandatory WIdO/BfArM statement quoted in `THIRD_PARTY_NOTICES.md` and on the
licensing page.

The example diagrams in `examples/` and the demo contain a few such codes for
illustration; the SNOMED CT codes refer to the German National Edition, release
`http://snomed.info/sct/11000274103/version/20260815`. The `.bpmn` files carry the
SNOMED CT, LOINC, OPS, ATC-GM and KDL notices as XML comments, which bpmn-js drops when
it imports a diagram. The demo adds the notices back to its XML view and download.
Diagrams saved by your own application contain no notices unless your application adds
them.

The package does bundle HL7 Terminology (CC0-1.0, without the third-party code systems
SNODENT, ADA tooth codes, the NUCC taxonomy and the W3C colour codes; a few bundled code
systems excerpt DICOM, ISO 21089, ASTM E1762 or IHE content and keep their copyright
statements, and the bundled CMS Place of Service Codes come from another publisher
without a copyright statement). It imports the IHE Deutschland XDS value sets, whose package declares no
licence, and the KDL, which DVMD e.V. makes available under GPL-3.0-or-later (the
package manifest declares none). The GPL covers only the KDL content; this package's
own code is MIT-licensed. A bundler copies the KDL into your application together with
the bundled presets. If you ship a bundle that contains it, include the GPL text, the
DVMD copyright and no-warranty notice, and a pointer to the source.
[`extension/THIRD_PARTY_NOTICES.md`](extension/THIRD_PARTY_NOTICES.md) lists every
source with its terms and the notices to show, and it ships inside the npm package. See
also [Licensing and terminology rights](https://forschungsgruppe-digital-health.github.io/bpmn-extension-medical-terminology/licensing/).
