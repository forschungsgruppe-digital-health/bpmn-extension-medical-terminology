---
title: Connecting a terminology server
description: Connect LOINC, ICD-10-GM, OPS, ATC-GM, and SNOMED CT to a FHIR R4 terminology server or Snowstorm, with authentication, throttling, demo setup, and troubleshooting.
---

By default the package contacts no server and offers only its bundled code systems (HL7
Terminology, IHE XDS, KDL). Set `serverConfig.fhirBaseUrl` to enable remote FHIR providers; see
[Configuration options](/configuration/) for every option and
[Default configuration](/configuration/defaults/) for built-in URIs and IDs.

:::caution[Licences first]
Connecting a server does not license its content. Before connecting one, check the operator's terms
of use, hold the required publisher licences (LOINC, ICD-10-GM, OPS, ATC-GM, and an Affiliate
Licence for your SNOMED CT edition), and show the required notices in your application. See
[Licensing & terminology rights](/licensing/).
:::

## Quick setup

Pass `serverConfig.fhirBaseUrl` to enable LOINC, ICD-10-GM, OPS, ATC-GM, and the dynamic loader.
Add `snomedConfig.edition` to also enable SNOMED CT over FHIR:

```js
import {
  createDefaultTerminologyModule
} from '@forschungsgruppe-digital-health/bpmn-extension-medical-terminology';

const terminologyModule = createDefaultTerminologyModule({
  serverConfig: {
    fhirBaseUrl: 'https://terminology.example.org/fhir'
  },
  // Optional: required for SNOMED CT over FHIR (module ID of your licensed edition).
  snomedConfig: {
    edition: '11000274103' // German National Edition
  }
});
```

Any FHIR R4 server that supports `GET ValueSet/$expand` (`filter`, `count`, `offset`),
`GET CodeSystem/$lookup`, and CORS for your origin (or a same-origin proxy route such as
`fhirBaseUrl: '/api/terminology'`) works out of the box.

## Worked example: `tx.fhir.de` (development & research)

HL7 Deutschland e.V. operates a public FHIR R4 Ontoserver at `https://tx.fhir.de/fhir` (exact base
URL — no `/r4` suffix) for FHIR tooling, development, validation, and non-commercial research. Read
its [terms of use](https://tx.fhir.de/de/terms), [licences](https://tx.fhir.de/de/licenses), and
[privacy statement](https://hl7.de/datenschutz/) before use; for production, use a server your
organisation operates or has contracted.

```js
const terminologyModule = createDefaultTerminologyModule({
  serverConfig: { fhirBaseUrl: 'https://tx.fhir.de/fhir' }
});
```

With that setting, searching **OPS** for `Lobektomie` and selecting `5-324` stores the concept and
the server-reported release (`used-codesystem`) in the BPMN XML (never the server URL):

```xml
<mt:coding
  system="http://fhir.de/CodeSystem/bfarm/ops"
  version="2026"
  code="5-324"
  display="Einfache Lobektomie und Bilobektomie der Lunge" />
```

If your own `valueSetUri` names a value set with several code systems, each coding stores the code
system the server reports for that concept, not the provider's `systemUri`. It stores a release only
if the server reports one for that code system; the provider's `version` applies to its own
`systemUri` only.

### Pin a release

Default providers follow the server's current release. To pin a specific release (e.g. a billing
year), use `valueSetVersion` (not `system-version`, which BfArM value sets ignore):

```js
createDefaultTerminologyModule({
  serverConfig: { fhirBaseUrl: 'https://tx.fhir.de/fhir' },
  fhirProviderOverrides: [
    {
      id: 'icd-10-gm',
      expandParameters: { valueSetVersion: '2026' },
      lookupParameters: { version: '2026' }
    }
  ]
});
```

Check available releases first via
`GET {fhirBaseUrl}/CodeSystem?url=http://fhir.de/CodeSystem/bfarm/icd-10-gm&_elements=url,version`.
Once a server drops a pinned release, searches fail with HTTP 404.

### Add SNOMED CT

Enable SNOMED CT only with an Affiliate Licence for the configured edition:

```js
createDefaultTerminologyModule({
  serverConfig: { fhirBaseUrl: 'https://tx.fhir.de/fhir' },
  snomedConfig: {
    edition: '11000274103',    // German National Edition (required unless valueSetUri is set)
    editionVersion: '20260815' // optional: pin one release (YYYYMMDD)
  }
});
```

- Without `edition` (or an explicit `valueSetUri`), SNOMED CT stays disabled so the server cannot
  silently answer from an unlicensed edition.
- Searches send `activeOnly=true` by default; override with
  `snomedConfig.expandParameters: { activeOnly: 'false' }` if needed.
- For **Snowstorm** instead of FHIR, set `transport: 'snowstorm'`, `baseUrl`, and an explicit
  `branch` (required — there is no default branch because `MAIN` is the International Edition):

```js
createDefaultTerminologyModule({
  serverConfig: { fhirBaseUrl: 'https://terminology.example.org/fhir' },
  snomedConfig: {
    transport: 'snowstorm',
    baseUrl: 'https://snowstorm.example.org/snowstorm/snomed-ct',
    branch: 'MAIN/SNOMEDCT-DE',
    language: 'de',
    languageStrategy: 'header',
    defaultEcl: '< 404684003'
  }
});
```

### LOINC search tips

The built-in `loinc` provider filters results with `codePattern: '^\d{1,7}-\d$'` to hide LOINC
Parts (`LP`), Answers (`LA`), and groups (`LG`). For broad one-word queries, add a second search
word (e.g. `glucose serum plasma`), narrow `valueSetUri`, or disable the filter with
`fhirProviderOverrides: [{ id: 'loinc', codePattern: null }]`.

## Authentication

Keep long-lived credentials out of the browser. Route through a same-origin backend
(`fhirBaseUrl: '/api/terminology'`), or supply a host-owned `fetchFn` that attaches a short-lived
token for all configured providers at once:

```js
createDefaultTerminologyModule({
  serverConfig: { fhirBaseUrl: 'https://terminology.example.org/fhir' },
  snomedConfig: { edition: '11000274103' },
  fetchFn: (input, init = {}) => fetch(input, {
    ...init,
    // Before `...init.headers`, so that a provider's own `auth` wins.
    headers: { Authorization: `Bearer ${getAccessToken()}`, ...init.headers }
  })
});
```

This wrapper sends the token for every configured provider without its own `Bearer` or `Basic`
`auth`, also to the servers of `additionalFhirProviders`. If they are not all entitled to it, check
the origin first; see [Which requests use `fetchFn`](/configuration/#which-requests-use-fetchfn).

Adding `Authorization` or custom headers triggers a CORS preflight (`OPTIONS`), so cross-origin
servers must allow those headers in `Access-Control-Allow-Headers` (`tx.fhir.de` rejects custom
headers like `X-Client-App`). For per-provider `auth` (`Bearer`, `Basic`, Snowstorm `ApiKey`) and
client certificates, see
[Configuration options](/configuration/#authentication-headers-timeouts-and-result-limits) and
[mTLS-secured servers](/configuration/mtls/).

## Search throttling

To protect remote servers, the properties panel sends searches for remote providers
(`sourceType: 'api'` or `remoteSearch: true`) only **from 3 characters on** and **300 ms after the
last keystroke** (cancelling in-flight requests while typing). Bundled local providers search
immediately from 1 character. Override both defaults on the panel module:

```js
createTerminologyPropertiesPanelModule({
  serverSearchDebounceMs: 300, // 0 searches on every keystroke
  serverSearchMinLength: 3     // 1 searches from the first character
});
```

Custom providers that query a server should declare `sourceType: 'api'` (or `remoteSearch: true`
for fallbacks) so throttling applies to them too.

## Try it in the demo

The [public demo](https://forschungsgruppe-digital-health.github.io/bpmn-extension-medical-terminology/demo/)
contacts no server by default. Optional consent-gated live search against `tx.fhir.de` is only
enabled when the build sets `VITE_OPT_IN_FHIR_BASE_URL` (details in
[Licensing](/licensing/#optional-live-search)).

To test a server locally in the demo, copy `demo/.env.example` to `demo/.env.local` and restart
`npm run dev`:

```dotenv
# demo/.env.local (git-ignored — never publish a locally built demo/dist)
VITE_FHIR_BASE_URL=https://tx.fhir.de/fhir

# Optional SNOMED CT (only with an Affiliate Licence for this edition):
# VITE_SNOMED_EDITION=11000274103
# VITE_SNOMED_EDITION_VERSION=20260815

# Or Snowstorm (takes precedence over FHIR SNOMED settings above):
# VITE_SNOWSTORM_BASE_URL=https://snowstorm.example.org/snowstorm/snomed-ct
# VITE_SNOWSTORM_BRANCH=MAIN/SNOMEDCT-DE
```

Never put credentials into `VITE_*` variables — Vite inlines them into the client bundle.

## Troubleshooting

The panel displays provider errors inline and fires
[`TERMINOLOGY_ERROR_EVENT`](/properties-panel/#listening-for-search-errors-terminology_error_event)
on the bpmn-js `eventBus`.

| Symptom | Likely cause & fix |
| --- | --- |
| "… could not be reached" + console CORS error | Server blocks your origin or rejects a preflight header. Check CORS with `curl` below, drop custom headers, or use a same-origin proxy route. |
| "… redirected the search request" | URL points to a login page or web UI instead of a redirect-free API endpoint. |
| "… denied access" (HTTP 401 / 403) | Missing/expired credentials or missing account permissions. Configure `fetchFn` or `auth`. |
| "… could not answer this request" (HTTP 4xx except 401, 403, 408 and 429) | Unknown `valueSetUri` or dropped pinned release (`valueSetVersion`). Update or remove the pin. HTTP 422: the server understands the search but does not run it, for example because it matches too many codes. Enter a more specific term. |
| "Version unavailable" on new codings | Provider pins a version other than the one the server returns (e.g. ignored `system-version`). Pin with `valueSetVersion` or remove the override. |
| SNOMED CT missing in panel | Missing `snomedConfig.edition` / `valueSetUri` (FHIR) or `snomedConfig.branch` (Snowstorm). |
| No request sent for 1–2 characters | [Search throttling](#search-throttling) requires 3 characters by default (`serverSearchMinLength`). |
| "… did not respond in time" / invalid data | Slow server (raise `requestTimeoutMs`, default 15 s) or proxy returning HTML instead of FHIR JSON. |

Quick CORS & `$expand` check from the terminal:

```bash
curl -s -o /dev/null -D - -H 'Origin: http://localhost:5173' -H 'Accept: application/fhir+json' \
  'https://tx.fhir.de/fhir/metadata?_summary=true' | grep -i '^access-control-allow-origin'

curl -s -H 'Accept: application/fhir+json' \
  'https://tx.fhir.de/fhir/ValueSet/$expand?url=http://fhir.de/ValueSet/bfarm/ops&filter=Lobektomie&count=3&displayLanguage=de'
```

## Notices for the content shown on this page

- **OPS** (source statement from the annex to BfArM's download conditions as of 1 August 2025,
  verbatim):

  > Herausgegeben vom Bundesinstitut für Arzneimittel und Medizinprodukte (BfArM) im Auftrag
  > des Bundesministeriums für Gesundheit (BMG)
  >
  > Die Erstellung bzw. der Druck erfolgt unter Verwendung der maschinenlesbaren Fassung des
  > Bundesinstituts für Arzneimittel und Medizinprodukte (BfArM).

  The example cites OPS 2026.

- **LOINC®:** This material contains content from LOINC (<http://loinc.org>). LOINC is
  copyright © Regenstrief Institute, Inc. and the Logical Observation Identifiers Names and
  Codes (LOINC) Committee and is available at no cost under the license at
  <http://loinc.org/license>. LOINC® is a registered United States trademark of Regenstrief
  Institute, Inc.
