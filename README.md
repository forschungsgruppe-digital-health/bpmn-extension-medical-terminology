# BPMN Extension Medical Terminology

[![CI](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/actions/workflows/validate.yml/badge.svg)](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/actions/workflows/validate.yml)
[![License](https://img.shields.io/badge/License-MIT-blue.svg)](https://opensource.org/licenses/MIT)
[![Node.js](https://img.shields.io/badge/Node.js-22%20%7C%2024-339933?logo=node.js&logoColor=white)](https://nodejs.org/)

`@forschungsgruppe-digital-health/bpmn-extension-medical-terminology` adds machine-readable medical
terminology to BPMN process models. It provides a `mt:`
moddle extension for XML serialization, a bpmn-js properties-panel provider,
terminology services, and a Vite plugin for discovering terminology packages.

All annotations are stored as standard BPMN 2.0 `extensionElements`. A BPMN tool
keeps them only if it preserves extension elements it does not understand; a tool
that discards unknown extensions loses the annotations on save. Test this with
your tools before adoption
([Other BPMN tools](https://forschungsgruppe-digital-health.github.io/bpmn-extension-medical-terminology/compatibility/#other-bpmn-tools)).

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

- Multi-code annotations on BPMN Tasks, Events, Gateways, SequenceFlows,
  DataObjectReferences and DataStoreReferences.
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

npm then reports critical audit findings for `hl7.fhir.r4.core`; they come from a
name collision, see
[Audit message after the installation](https://forschungsgruppe-digital-health.github.io/bpmn-extension-medical-terminology/compatibility/#audit-message-after-the-installation).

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

The terminology services module also draws round `MT` badges on annotated
elements and can create standard BPMN comments (`bpmn:TextAnnotation`) from the
`mt:` data, so editors without this extension show them too; no separate
diagram module is needed. Two switches in the panel, **Show MT badges** (on from
the start) and **Show terminology as BPMN comments** (off from the start),
control them. The **Medical terminology** group appears for every selected
element; the annotation editor only for the supported element types, which
`includeTypes`, `excludeTypes` and `targetTypes` of
`createTerminologyPropertiesPanelModule` change.

Searches that reach a terminology server start from three characters on and
300 ms after the last keystroke; bundled code systems search at once. The
[Properties panel guide](https://forschungsgruppe-digital-health.github.io/bpmn-extension-medical-terminology/properties-panel/)
describes all options, the badges and comments and their limits,
[Search throttling](https://forschungsgruppe-digital-health.github.io/bpmn-extension-medical-terminology/configuration/terminology-server/#search-throttling)
the two search values.

## Generated XML

Terminology annotations are persisted as standard BPMN 2.0 extension elements:

```xml
<bpmn2:dataObjectReference id="DataObjRef_Befund" name="CT-Befundbericht"
                           dataObjectRef="DataObj_Befund"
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
</bpmn2:dataObjectReference>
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

The public demo searches only the bundled code systems unless a visitor switches
on its optional live search. To try the demo locally against a terminology
server you are licensed to use, copy `demo/.env.example` to `demo/.env.local`,
set `VITE_FHIR_BASE_URL`, and restart `npm run dev`. See
[Try it in the demo](https://forschungsgruppe-digital-health.github.io/bpmn-extension-medical-terminology/configuration/terminology-server/#try-it-in-the-demo)
for the environment variables and SNOMED CT options.

## Documentation

The documentation site at <https://forschungsgruppe-digital-health.github.io/bpmn-extension-medical-terminology/> is the place to start. It carries the guides,
the API reference generated from the source, the XML schema reference and the compatibility
matrix, and it is rebuilt from this repository on every push to `main`. Build it locally with
`npm run docs:install` followed by `npm run docs:dev`; this needs Node.js 24, or 22 from 22.23.4 on.
On Node.js 22 install with `npm ci --prefix docs-site` instead, because npm 10 rewrites the lockfile.

| Page | Audience | Content |
|---|---|---|
| [Decision and quick start](https://forschungsgruppe-digital-health.github.io/bpmn-extension-medical-terminology/) | Anyone evaluating the extension | The problem it solves, fit, and integration paths |
| [Annotate a diagram](https://forschungsgruppe-digital-health.github.io/bpmn-extension-medical-terminology/annotate/) | Modellers | Add, change and remove annotations, without code |
| [Configuration](https://forschungsgruppe-digital-health.github.io/bpmn-extension-medical-terminology/configuration/) | Integrators | Composition roots, providers, servers, authentication, language |
| [Connecting a terminology server](https://forschungsgruppe-digital-health.github.io/bpmn-extension-medical-terminology/configuration/terminology-server/) | Integrators | Worked FHIR and Snowstorm examples, SNOMED CT editions, CORS, the demo, troubleshooting |
| [Bundled defaults](https://forschungsgruppe-digital-health.github.io/bpmn-extension-medical-terminology/configuration/defaults/) | Integrators | Providers, code systems and server settings out of the box, generated from the source |
| [Package discovery](https://forschungsgruppe-digital-health.github.io/bpmn-extension-medical-terminology/configuration/discovery/) | Integrators | `terminologyVitePlugin`, the `fdh-terminology-discover` CLI, manual imports |
| [Properties panel](https://forschungsgruppe-digital-health.github.io/bpmn-extension-medical-terminology/properties-panel/) | Integrators | Panel options, element types, badges, comments, findings, error events |
| [Namespace v1](https://forschungsgruppe-digital-health.github.io/bpmn-extension-medical-terminology/ns/terminology/v1/) | XML/tooling integrators | Generated namespace contract, moddle descriptor and XSD |
| [XML schema](https://forschungsgruppe-digital-health.github.io/bpmn-extension-medical-terminology/schema/) | Tooling integrators | Namespace, content model, serialisation, forward compatibility |
| [Compatibility](https://forschungsgruppe-digital-health.github.io/bpmn-extension-medical-terminology/compatibility/) | Integrators | Installation, supported versions, bundlers, other BPMN tools |
| [Licensing](https://forschungsgruppe-digital-health.github.io/bpmn-extension-medical-terminology/licensing/) | Integrators | Terminology rights, publishers' notices, the demo and privacy |
| [Extending](https://forschungsgruppe-digital-health.github.io/bpmn-extension-medical-terminology/extending/) | Contributors | Writing a provider or a transport adapter |
| [API reference](https://forschungsgruppe-digital-health.github.io/bpmn-extension-medical-terminology/api/) | Developers | Every export, generated from the source |

[Several extensions in one editor](https://github.com/forschungsgruppe-digital-health/bpm-plus-diagnostics/blob/dev/docs/several-extensions.md)
shows a modeler with this extension, FHIR mapping, the Synthea module and `bpm-plus-diagnostics`, and
the versions they need together.

The repository documents below remain the source for what they cover. Two
checklists help to try an integration: the
[process-designer UI test](docs/DESIGNER-TEST.md) (German) and the
[developer integration test](docs/DEVELOPER-TEST.md).

| Document | Audience | Content |
|---|---|---|
| [Extending bpmn.io](docs/EXTENDING.md) | Developers and contributors | BPMN 2.0, bpmn.io, moddle, properties panel, linting, and validation primer |
| [Architecture](docs/ARCHITECTURE.md) | Contributors and integrators | Complete arc42 architecture documentation |
| [Architecture decisions](docs/adr/) | Maintainers and contributors | ADRs and ADR template |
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

The MIT License covers only this package's code. The package ships none of the
SNOMED CT, LOINC, ICD-10-GM, OPS or ATC code systems and preconfigures no
terminology server; its bundled HL7 Terminology only uses a few of their
identifiers and display names. Using those terminologies requires your own licences, and your
application must show the publishers' notices. Public terminology servers have
their own terms of use. Diagrams saved by your application contain no notices
unless your application adds them.

The package bundles HL7 Terminology (CC0-1.0, with exceptions), the IHE
Deutschland XDS value sets and the KDL, which DVMD e.V. makes available under
GPL-3.0-or-later. The GPL covers only the KDL content. If you ship a bundle that
contains it, include the GPL text, the DVMD copyright and no-warranty notice, and
a pointer to the source.

[`extension/THIRD_PARTY_NOTICES.md`](extension/THIRD_PARTY_NOTICES.md), which
ships inside the npm package, lists every source with its terms and the notices
to show. See also
[Licensing and terminology rights](https://forschungsgruppe-digital-health.github.io/bpmn-extension-medical-terminology/licensing/).
