# @forschungsgruppe-digital-health/bpmn-extension-medical-terminology

Medical terminology for bpmn-js.

> **Not for production use.** This package is actively developed research software
> and is intended for synthetic data only; never send real patient data to this
> project. See the
> [security policy](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/blob/main/SECURITY.md).

The package exports the `mt:` moddle descriptor, a bpmn-js properties-panel
module, terminology providers, default service factories, and a Vite
package-discovery plugin. See the
[repository README](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology#readme)
for setup and integration examples.

Package discovery is bundler-neutral. For non-Vite applications, the bundled
`fdh-terminology-discover` CLI can generate a plain ESM package registry, which
is then passed through `packageDiscovery`. The CLI is optional: applications
can also import CodeSystem JSON directly and provide a `packages` object. See
the [package discovery guide](https://forschungsgruppe-digital-health.github.io/bpmn-extension-medical-terminology/configuration/discovery/)
for the CLI, Vite filtering, and manual-import examples.

Install the latest public release candidate with npm:

```bash
npm install @forschungsgruppe-digital-health/bpmn-extension-medical-terminology@rc
```

npm then reports critical audit findings for `hl7.fhir.r4.core`; they come from a
name collision, see
[Audit message after the installation](https://forschungsgruppe-digital-health.github.io/bpmn-extension-medical-terminology/compatibility/#audit-message-after-the-installation).

Keep the `@rc` tag until a stable version is on npm: without it, npm installs an
empty placeholder version.
The stable `0.x` versions are only on GitHub Packages and need an account with
access to the package; `0.11.0` is on neither registry. See the installation
guide linked below.

For integration testing, follow the
[developer integration test](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/blob/main/docs/DEVELOPER-TEST.md)
and the
[process-designer UI test](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/blob/main/docs/DESIGNER-TEST.md).
For peer dependencies, runtime support, and published versions, see the
[compatibility and installation guide](https://forschungsgruppe-digital-health.github.io/bpmn-extension-medical-terminology/compatibility/#installation).

npm is recommended. With npm, the package resolves its FHIR terminology
dependencies directly from Simplifier without extra registry configuration.
Yarn 4 (Berry) requires URL-encoded `resolutions` for those Simplifier URLs;
see the
[compatibility and installation guide](https://forschungsgruppe-digital-health.github.io/bpmn-extension-medical-terminology/compatibility/#installation).

Medical terminology data is stored only in `bpmn:extensionElements` under the
`mt:` namespace.

## Terminology licences

No terminology server is preconfigured. Without configuration the package
offers only its bundled code systems (HL7 Terminology, IHE XDS, KDL) and
contacts no server. SNOMED CT, LOINC, ICD-10-GM, OPS, and ATC become available
once you set `serverConfig.fhirBaseUrl` to a terminology server you are
licensed to use, and, for SNOMED CT, `snomedConfig.edition` to the edition your
licence covers (for example `11000274103`, German National Edition):

```js
createDefaultTerminologyModule({
  serverConfig: { fhirBaseUrl: 'https://terminology.example.org/fhir' },
  snomedConfig: { edition: '11000274103' }
});
```

The built-in FHIR providers pin no release: the server answers from its current
release, and each coding stores the version the server reports. The `atc`
provider uses the German ATC-GM (`http://fhir.de/CodeSystem/bfarm/atc`). For a
worked example against a FHIR terminology server, SNOMED CT, authentication and
troubleshooting, see
[Connecting a terminology server](https://forschungsgruppe-digital-health.github.io/bpmn-extension-medical-terminology/configuration/terminology-server/).

To keep the load on a server low, the properties panel sends a search to a
terminology server only from three characters on and 300 ms after the last
keystroke (`serverSearchMinLength`, `serverSearchDebounceMs` of
`createTerminologyPropertiesPanelModule`); bundled code systems search at once.
SNOMED CT over FHIR searches active concepts only (`activeOnly=true`, overridable
through `snomedConfig.expandParameters`), and the Snowstorm transport needs an
explicit `snomedConfig.branch`. The default LOINC provider shows only LOINC term
codes (`codePattern`); set `fhirProviderOverrides: [{ id: 'loinc', codePattern: null }]`
to show Parts and Answers again.

The MIT License covers only this package's code. You need your own licences for
the terminologies you use (SNOMED CT: Affiliate Licence, in Germany via
BfArM/MLDS; LOINC: <https://loinc.org/license>; ICD-10-GM and OPS: the BfArM
terms; ATC-GM: the WIdO and BfArM terms) and must show the publishers' notices
in your application. A public terminology server has its own terms of use as
well. See [Terminology content](#terminology-content).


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


## License

MIT © Technische Universität Dresden, Forschungsgruppe Digital Health.
See the [repository LICENSE](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/blob/main/LICENSE).

### bpmn.io watermark

This extension targets [bpmn.io](https://bpmn.io). bpmn-js is a peer dependency and
is not distributed with this package. bpmn-js is published under MIT terms with one
additional condition: the code that renders the bpmn.io watermark must not be removed
or altered, and the watermark must stay fully visible and unobstructed in any website
or application that uses it. See <https://bpmn.io/license/>.

### Terminology content

The package ships none of the SNOMED CT, LOINC, ICD-10-GM, OPS or ATC code
systems; its bundled HL7 Terminology only uses a few of their identifiers and
display names. When a modeller selects a concept, the extension stores its code
system URI, version, code and display text in the BPMN file. Files your
application saves contain no terminology notices unless your application adds
them.

The bundled presets import the KDL code system (`dvmd.kdl.r4`), which DVMD e.V.
makes available under GPL-3.0-or-later. The GPL covers only the KDL content; a
bundler copies it into your application together with the presets. If you ship a
bundle that contains it, include the GPL text, the DVMD copyright and
no-warranty notice, and a pointer to the source.

[`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md), which ships with this
package, lists every bundled source with its terms and quotes the notices to
show (SNOMED CT, LOINC, ICD-10-GM, OPS, ATC-GM, KDL). See also
[Licensing and terminology rights](https://forschungsgruppe-digital-health.github.io/bpmn-extension-medical-terminology/licensing/).
