---
title: Configuration options
description: Configure terminology servers, authentication, offline mode, provider overrides, fallbacks, dynamic loading, and programmatic use.
---

Review [Default configuration](/configuration/defaults/) first to see which provider IDs,
code systems, value sets, and offline packages are active out of the box. No terminology server
is preconfigured: without `serverConfig.fhirBaseUrl` the extension contacts no server and offers
only the bundled code systems. The built-in FHIR providers pin no release: they use the
server's current release and store the version the server reports with each coding.

Configuration is split across three layers:

| Layer | Configured via | Page |
| --- | --- | --- |
| **Terminology services & providers** (servers, auth, offline mode, overrides, fallbacks) | `createDefaultTerminologyModule(options)` | **This page** |
| **Properties panel & UI** (supported BPMN element types, initial `MT` badge visibility, hiding the panel, error events, [search throttling](/configuration/terminology-server/#search-throttling)) | `createTerminologyPropertiesPanelModule(options)` | [Properties panel](/properties-panel/#options) |
| **Build-time & runtime FHIR packages** (Vite plugin, CLI, custom CodeSystem bundles) | `terminologyVitePlugin()` / `fdh-terminology-discover` / `packageDiscovery` | [Terminology packages](/configuration/discovery/) |

:::caution
The package is raw ESM intended for bundler-based applications. Install the public release
candidate from npm with `@rc`; the installed version can be older than the one described here. See
[Installation & compatibility](/compatibility/#installation) before installing it.
:::

## Options at a glance

| Option on `createDefaultTerminologyModule()` | Purpose | Section |
| --- | --- | --- |
| `serverConfig` | Override `fhirBaseUrl`, `snomedBaseUrl`, or `snowstormBaseUrl` | [Terminology servers](#terminology-servers) |
| `fetchFn` | Route the requests of all configured providers and the loader through your backend, attach cookies/tokens, or use mTLS | [Which requests use `fetchFn`](#which-requests-use-fetchfn) |
| `snomedConfig` | Set the SNOMED CT `edition` (or an explicit `valueSetUri`; one is required for FHIR) and `editionVersion`; add `expandParameters` (default `activeOnly: 'true'`); set `auth`, `headers`, `requestTimeoutMs`, `maxResults`, and a `version` label; switch to Snowstorm and set its `branch` (required), `language`, `languageStrategy`, `defaultEcl` (Snowstorm only) | [SNOMED CT, Snowstorm & language](#snomed-ct-snowstorm-and-result-language) |
| `enableSnomed`, `enableFhirDefaults`, `enablePackageDefaults` | Turn whole provider groups on or off (offline-only or server-only) | [Offline-only and server-only setups](#offline-only-and-server-only-setups) |
| `disabledProviderIds` | Disable specific built-in providers by ID | [Enable, disable, or override providers](#enable-disable-or-override-providers) |
| `fhirProviderOverrides` | Override parameters, URLs, auth, headers, timeouts, or the `codePattern` result filter for built-in FHIR providers | [Enable, disable, or override providers](#enable-disable-or-override-providers) |
| `additionalFhirProviders` | Register extra FHIR CodeSystems | [Enable, disable, or override providers](#enable-disable-or-override-providers) |
| `packageProviderOptions` | Override labels or metadata of bundled presets (`kdl`, `ihe-xds-*`, `hl7-*`) | [Bundled package presets & fallbacks](#bundled-package-presets-and-fallbacks) |
| `additionalPackageProviders` | Register extra package providers or offline-with-FHIR fallback providers | [Bundled package presets & fallbacks](#bundled-package-presets-and-fallbacks) |
| `loaderConfig` | Configure or disable on-demand FHIR loading for unknown CodeSystems | [Dynamic provider loader](#dynamic-provider-loader) |
| `packageAutoDiscovery`, `packageDiscovery` | Discover or supply installed FHIR terminology packages | [Terminology packages](/configuration/discovery/) |

## Default setup

`createDefaultTerminologyModule()` registers the bundled package-backed providers as a bpmn-js
module. The network providers (SNOMED CT, LOINC, ICD-10-GM, OPS, ATC) stay disabled until you
configure a terminology server, and the browser console says so once:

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

The properties-panel module renders the UI; the terminology module supplies the registry,
providers, `MT` badges, and generated-comment support. Register both.

## Terminology servers

:::tip
For a step-by-step setup with a worked example, the demo and troubleshooting, see
[Connecting a terminology server](/configuration/terminology-server/).
:::

### Use your own FHIR terminology server

```js
import {
  createDefaultTerminologyModule
} from '@forschungsgruppe-digital-health/bpmn-extension-medical-terminology';

const TerminologyModule = createDefaultTerminologyModule({
  serverConfig: {
    fhirBaseUrl: 'https://terminology.example.org/fhir'
  },
  snomedConfig: {
    // Module id of the SNOMED CT edition your licence covers.
    edition: '11000274103' // German National Edition
  }
});
```

`serverConfig.fhirBaseUrl` enables the built-in FHIR providers, the FHIR-backed SNOMED
provider, and the dynamic loader. Use only a server you are licensed to use; the host is
responsible for authentication, licensing, availability, and CORS. The package does not ship
a proxy.

SNOMED CT over FHIR also needs `snomedConfig.edition`, the module id of the edition, for
example `'11000274103'` (German National Edition) or `'900000000000207008'` (International
Edition). Pass it as a string: a number is rejected, because module ids above 2^53 lose digits.
Without it, or an explicit `snomedConfig.valueSetUri`, the SNOMED provider stays
disabled, so the server cannot silently answer from an edition you did not choose. The edition
determines the value set (`http://snomed.info/sct/11000274103?fhir_vs`) and the `$lookup`
version. Without `editionVersion`, the server answers from its latest release of that edition,
and each selected concept stores the release the server reports, for example
`http://snomed.info/sct/11000274103/version/20260815`. Add `editionVersion: 'YYYYMMDD'` (for
example `'20260815'`) to pin one release, or set `snomedConfig.valueSetUri` yourself for a
narrower implicit value set. An implicit value set such as
`http://snomed.info/sct/11000274103?fhir_vs=isa/404684003` names the edition, and lookups use
it (or `edition`, if you set both; the console warns once when the two differ). An implicit value
set without a module id, such as `http://snomed.info/sct?fhir_vs=isa/404684003`, always expands
the server's default edition, and the console asks for the module id. Any other value set names no
edition, and the console warns once: which edition searches use, and which version is stored with
each coding, then depends on the value set's definition (`compose.include.version`) or, if it pins
none, on the server's default edition. Make sure the value set pins the edition your licence
covers. Lookups are scoped to an edition only if you also set `edition` or
`lookupParameters.version`; neither changes searches or the stored version.

Searches with SNOMED CT over FHIR send `activeOnly=true`, so inactive concepts are not offered.
`snomedConfig.expandParameters` is merged over that default; `{ activeOnly: 'false' }` includes
inactive concepts again.

### Separate server for SNOMED CT

If SNOMED CT runs on a different endpoint than your other FHIR code systems, configure
`snomedBaseUrl` (for FHIR or Snowstorm) or `snowstormBaseUrl` (for Snowstorm transport):

```js
const TerminologyModule = createDefaultTerminologyModule({
  serverConfig: {
    fhirBaseUrl: 'https://fhir.example.org/fhir',
    snomedBaseUrl: 'https://snomed.example.org/fhir'
  },
  snomedConfig: { edition: '11000274103' }
});
```

### Route requests through your backend (`fetchFn`)

A backend you operate can serve the terminology server on your application's own origin, for
example to keep credentials server-side or to reach a server that does not allow your origin
through CORS. A relative `fhirBaseUrl` is resolved against the current page, as `fetch`
resolves it. Same-origin requests need no CORS configuration and send the session cookies by
default. Add a `fetchFn` when every request needs more, such as cookies for a backend on
another origin:

```js
const TerminologyModule = createDefaultTerminologyModule({
  serverConfig: {
    // Resolved against the current page, e.g. https://app.example.org/api/terminology
    fhirBaseUrl: '/api/terminology'
  },
  fetchFn: (url, init) => fetch(url, {
    ...init,
    // Needed only for cookies on another origin; same-origin requests send them anyway.
    credentials: 'include'
  })
});
```

The package does not ship such a route; you operate it.

#### Which requests use `fetchFn`

The global `fetchFn` sends the requests of everything this configuration builds, unless the
part brings its own `fetchFn`, which then takes precedence:

| Requests of | Own `fetchFn` |
| --- | --- |
| SNOMED CT, over FHIR or Snowstorm | `snomedConfig.fetchFn` |
| Built-in FHIR providers (LOINC, ICD-10-GM, OPS, ATC) | `fetchFn` in their `fhirProviderOverrides` entry |
| Configurations in `additionalFhirProviders` and `fhirProviders` | `fetchFn` in the configuration |
| FHIR fallback of a configuration in `additionalPackageProviders` or `packageProviders` | `fallbackFhirConfig.fetchFn` |
| [Dynamic provider loader](#dynamic-provider-loader) and the providers it loads | `loaderConfig.fetchFn` |

Ready-made provider instances, such as `new FhirProvider(…)`, the result of
`createPackageFallbackProvider(…)`, or your own `TerminologyProvider`, are registered unchanged
and do not use it. Pass `fetchFn` when you create them.

:::caution[A token reaches every configured server]
A `fetchFn` that adds a token or `credentials: 'include'` to every request also does so for
providers whose `baseUrl` points to another server. That server then receives the token, and
with `credentials: 'include'` the browser rejects cross-origin responses that allow any origin
(`Access-Control-Allow-Origin: *`). Check the origin in your `fetchFn`, as in the
[mTLS example](/configuration/mtls/#option-2-certificate-in-the-browser), or give that provider a
plain one: `fetchFn: (url, init) => fetch(url, init)`.

A provider's own `Bearer` or `Basic` `auth` reaches your `fetchFn` as the `Authorization` header in
`init.headers`. A wrapper that sets `Authorization` after `...init.headers` replaces it. Set it
before, as in the [token example](/configuration/terminology-server/#authentication), to keep the
provider's own.
:::

For servers requiring client certificates, see
[mTLS-secured terminology servers](/configuration/mtls/).

## Authentication, headers, timeouts, and result limits

There is no global token setting. The recommended browser setup is a host-owned `fetchFn`
that calls your same-origin backend so credentials stay server-side. Do not put long-lived
secrets into client-side configuration.

For servers that accept a browser-visible credential, both `snomedConfig` and individual FHIR
providers (`fhirProviderOverrides` / `additionalFhirProviders`) support per-provider `auth`
(`Bearer` or `Basic`), custom `headers`, `requestTimeoutMs` (default `15000` ms), and
`maxResults` (default `15`):

```js
const TerminologyModule = createDefaultTerminologyModule({
  serverConfig: { fhirBaseUrl: 'https://terminology.example.org/fhir' },
  snomedConfig: {
    edition: '11000274103',
    auth: { type: 'Bearer', token: sessionToken },
    headers: { 'X-Client-App': 'clinical-modeler' },
    requestTimeoutMs: 10000,
    maxResults: 20
  },
  fhirProviderOverrides: [
    {
      id: 'loinc',
      auth: { type: 'Basic', credentials: btoa('user:password') },
      headers: { 'X-Client-App': 'clinical-modeler' },
      requestTimeoutMs: 10000
    }
  ]
});
```

`maxResults` is the number of results a provider requests when a search passes no `limit`, as in
`terminologyRegistry.search(term, providerId)`. The properties panel always requests 15 results
per search, so `maxResults` does not change what the panel shows.

Snowstorm transport additionally supports `ApiKey` authentication (see below). Use the global
`fetchFn` when authentication must apply across all configured providers or when tokens need to be
refreshed; see [which requests use it](#which-requests-use-fetchfn).

An `Authorization` header or any custom header, such as `X-Client-App` above, makes the browser
send a CORS preflight before each cross-origin request. The server must allow every such header
in its preflight response; some public servers allow only `Authorization`. See
[Authentication](/configuration/terminology-server/#authentication).

## SNOMED CT, Snowstorm, and result language

### Snowstorm instead of FHIR for SNOMED CT

There is no public Snowstorm default; supply `snomedConfig.baseUrl` (or
`serverConfig.snowstormBaseUrl` / `serverConfig.snomedBaseUrl`) and `snomedConfig.branch`, the
branch of the edition your licence covers. There is no default branch: without one, SNOMED CT
stays disabled and the console warns once, because Snowstorm's `MAIN` branch holds the
International Edition. Set `branch: 'MAIN'` explicitly only if your licence covers it.

```js
const TerminologyModule = createDefaultTerminologyModule({
  snomedConfig: {
    transport: 'snowstorm',
    baseUrl: 'https://snowstorm.example.org/snowstorm/snomed-ct',
    branch: 'MAIN/SNOMEDCT-DE',
    language: 'de',
    languageStrategy: 'header',
    defaultEcl: '< 404684003',
    maxResults: 15,
    auth: {
      type: 'ApiKey',
      headerName: 'X-Api-Key',
      apiKey: sessionApiKey
    }
  }
});
```

Leave `snomedConfig.version` unset for Snowstorm. It is only a version label for the outdated
check: the panel marks codings stored with any other version as "Version unavailable".
Snowstorm stores each concept's own module and effective time
(`http://snomed.info/sct/<moduleId>/version/<effectiveTime>`), so a fixed label would flag
nearly every coding.

### Result language

`snomedConfig.language` and `snomedConfig.languageStrategy` apply only to
`transport: 'snowstorm'`: `languageStrategy: 'header'` sends `Accept-Language`, while `'param'`
sends the server-specific `language` query parameter.

Built-in `FhirProvider` instances, including the SNOMED CT provider with `transport: 'fhir'`,
use the package default and ignore `snomedConfig.language` and `languageStrategy`: they send
`displayLanguage=de` with every search (`$expand`) and lookup (`$lookup`). If an application
needs a different FHIR language policy, configure `FhirTerminologyAdapter` directly, provide a
host-owned `fetchFn`, or use a [custom provider](/extending/).

A search from your own code can ask for another language. `language` in the search options applies
to that search only and wins over every configured language, with FHIR and with Snowstorm:

```js
await terminologyRegistry.search('pneumonia', 'snomed-ct', { language: 'en' });
```

Only the primary language is sent, so `en-GB` becomes `en`. The properties panel passes no
`language`, and lookups have no such option. Bundled and discovered packages have one display
per code and ignore it.

The server ultimately decides whether a translated display is available. The display of an
accepted code is stored in the diagram in the language it was found in.

## Offline-only and server-only setups

### Offline-only (bundled packages only)

The bundled HL7 terminology, IHE XDS, and KDL providers need no network access. Without a
configured server this is already the default. Setting the flags explicitly keeps the setup
offline even if a server is configured elsewhere, and silences the console notice about
disabled network providers:

```js
const TerminologyModule = createDefaultTerminologyModule({
  enableSnomed: false,
  enableFhirDefaults: false,
  enablePackageDefaults: true,
  loaderConfig: false
});
```

For additional installed FHIR packages, see [Terminology packages](/configuration/discovery/).

### Server-only (bundled packages switched off)

Switch off the bundled offline presets and automatic package discovery if your application should
query only your configured terminology server:

```js
const TerminologyModule = createDefaultTerminologyModule({
  serverConfig: {
    fhirBaseUrl: 'https://terminology.example.org/fhir'
  },
  enablePackageDefaults: false,
  packageAutoDiscovery: false
});
```

:::caution[The bundled data still ships]
`enablePackageDefaults: false` and `disabledProviderIds` take effect at runtime. The package imports
the HL7, IHE XDS and KDL JSON statically, so your application bundle still contains all of it.
:::

### Keep IHE XDS and KDL out of the bundle

To build an application without the content of the IHE XDS and KDL code systems, replace the three
JSON files the package imports with an empty code system. Create the replacement next to your build
configuration:

```json title="empty-code-system.json"
{ "resourceType": "CodeSystem" }
```

```js title="vite.config.js"
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

const emptyCodeSystem = fileURLToPath(new URL('./empty-code-system.json', import.meta.url));

export default defineConfig({
  resolve: {
    alias: {
      'dvmd.kdl.r4/CodeSystem-kdl-2026-0-0.json': emptyCodeSystem,
      'dvmd.kdl.r4/codesystem-kdl.xml.json': emptyCodeSystem, // 1.0.0-rc.1 and 1.0.0-rc.2
      'de.ihe-d.terminology/CodeSystem-IHEXDSclassCode.json': emptyCodeSystem,
      'de.ihe-d.terminology/CodeSystem-IHEXDStypeCode.json': emptyCodeSystem
    }
  }
});
```

The KDL file has two keys because `1.0.0-rc.1` and `1.0.0-rc.2` import an older KDL release under
another file name. An alias that matches nothing has no effect.

With webpack, use the same keys with a trailing `$` in `resolve.alias`. With esbuild, use the same
keys in `alias` and `'./empty-code-system.json'` as the value. With Rollup, pass the same keys as
`entries` to `@rollup/plugin-alias`.

The application then starts without the providers `ihe-xds-class`, `ihe-xds-type` and `kdl`. The
console reports for each file that the package "has no CodeSystem resources with embedded
concepts". With `enablePackageDefaults: false` these messages do not appear.

Check the result after every build configuration change and every upgrade of this package. The file
names belong to the pinned dependency versions; if one changes, its alias stops matching without an
error. These searches must find nothing in your build output (here `dist`):

```bash
grep -rl "AM050106" dist                             # a KDL code
grep -rl "Videodaten mit und ohne Tonspuren" dist    # an IHE XDS class definition
```

What stays in place:

- The names, versions and descriptions of both packages remain in the bundle, because the package
  also imports their `package.json`.
- The HL7 terminology remains in the bundle. It is the largest part of it
  ([Known limitations](/properties-panel/#known-limitations)).
- npm still installs both packages into `node_modules`.
- `terminologyVitePlugin()` and `fdh-terminology-discover` with automatic discovery add the IHE XDS
  and KDL files again. Select your packages explicitly instead; see
  [Terminology packages](/configuration/discovery/).

## Enable, disable, or override providers

### Disable individual defaults by ID

Use any provider ID from [Default configuration](/configuration/defaults/):

```js
const TerminologyModule = createDefaultTerminologyModule({
  disabledProviderIds: [ 'atc', 'ops', 'hl7-terminology-r4-package' ]
});
```

### Override built-in FHIR providers

The built-in FHIR providers send no version parameter, so the server answers from its current
release. Override expand and lookup parameters, display names, the value set, or even the
server URL per provider. To pin a release, use `valueSetVersion`:

```js
const TerminologyModule = createDefaultTerminologyModule({
  serverConfig: { fhirBaseUrl: 'https://terminology.example.org/fhir' },
  fhirProviderOverrides: [
    {
      id: 'icd-10-gm',
      expandParameters: { valueSetVersion: '2026' },
      lookupParameters: { version: '2026' }
    },
    {
      id: 'ops',
      displayName: 'OPS 2026',
      expandParameters: { valueSetVersion: '2026' }
    },
    {
      id: 'loinc',
      baseUrl: 'https://loinc-server.example.org/fhir'
    }
  ]
});
```

`codePattern` (a `RegExp` or a string) shows only search results whose code matches it. The
built-in `loinc` provider uses `'^\\d{1,7}-\\d$'`, so the LOINC Parts, Answers, groups and answer
lists that `http://loinc.org/vs` also contains are hidden. The filter runs on each page the
server returns: a page may show fewer results, while `offset` and `total` stay the server's. The
search result then reports in `filteredOut` how many items of the page were hidden; the properties
panel leaves the server's total out of its summary and, if every item of the first page was
hidden and the server reports more matches than that page held, asks for more search words
instead of reporting no matches.
`{ id: 'loinc', codePattern: null }` shows every code again. Lookups are not filtered.

A pinned release must exist on the server. Once the server drops it, searches with that
provider fail with HTTP 404. Do not pin with `system-version`: value sets that fix the code system
version themselves, such as the BfArM value sets, ignore it, and the server silently answers
from its current release. See [Pin a release](/configuration/terminology-server/#pin-a-release).

The built-in `atc` provider is the German ATC-GM published by BfArM. Versions before `0.12.0`,
including `1.0.0-rc.1` and `1.0.0-rc.2`, used the WHO ATC;
[Upgrading](/upgrading/#0120-and-100-rc3) describes the change and how to keep searching WHO ATC.

### Add another FHIR CodeSystem explicitly

```js
const TerminologyModule = createDefaultTerminologyModule({
  additionalFhirProviders: [
    {
      id: 'local-codes',
      displayName: 'Local codes',
      systemUri: 'https://example.org/CodeSystem/local',
      valueSetUri: 'https://example.org/ValueSet/local',
      baseUrl: 'https://terminology.example.org/fhir'
    }
  ]
});
```

Additional providers do not inherit `serverConfig.fhirBaseUrl`; set their `baseUrl`
explicitly. They do use the global `fetchFn` unless they set their own; see
[which requests use `fetchFn`](#which-requests-use-fetchfn). For a non-FHIR source, implement a
[custom provider](/extending/).

## Bundled package presets and fallbacks

### Customise bundled package presets (`packageProviderOptions`)

Adjust labels or metadata for any built-in preset ID (`hl7-terminology-r4-package`,
`ihe-xds-class`, `ihe-xds-type`, `kdl`):

```js
const TerminologyModule = createDefaultTerminologyModule({
  packageProviderOptions: {
    kdl: {
      displayName: 'KDL (Hospital Document Types)',
      componentLabel: 'KDL'
    }
  }
});
```

### Offline snapshot with live FHIR fallback (`additionalPackageProviders`)

Use `createPackageFallbackProvider()` to search a local FHIR `CodeSystem` snapshot first and
fall back to a live FHIR server when a concept is missing locally:

```js
import localCodeSystem from './codesystem-local.json' with { type: 'json' };
import {
  createDefaultTerminologyModule,
  createPackageFallbackProvider
} from '@forschungsgruppe-digital-health/bpmn-extension-medical-terminology';

const localWithFallback = createPackageFallbackProvider({
  id: 'local-hybrid',
  displayName: 'Local catalogue',
  systemUri: 'https://example.org/CodeSystem/local',
  codeSystem: localCodeSystem,
  fallbackFhirConfig: {
    baseUrl: 'https://terminology.example.org/fhir',
    systemUri: 'https://example.org/CodeSystem/local'
  }
});

const TerminologyModule = createDefaultTerminologyModule({
  additionalPackageProviders: [ localWithFallback ]
});
```

`createPackageFallbackProvider()` returns a ready-made provider, which does not use the global
`fetchFn`; set `fallbackFhirConfig.fetchFn` if the live server needs one.

Because a search may reach the FHIR server, such a provider reports `remoteSearch: true`, and the
properties panel throttles its searches as it does for server providers, the local snapshot
included; see [Search throttling](/configuration/terminology-server/#search-throttling).

## Dynamic provider loader

With a FHIR base URL configured (`serverConfig.fhirBaseUrl` or `loaderConfig.fhirBaseUrl`), the
terminology module includes a lazy `terminologyProviderLoader` that can load a FHIR `CodeSystem`
no provider covers from that server. Without one, which is the default, there is no loader:
check that `terminologyProviderLoader` is present before you use it. Nothing in the package calls
the loader by itself. Your application calls `ensureProvider(systemUri)` or `preload(systemUris)`,
for example with the code systems of a diagram it has just opened.

The loader of the default configuration does not load SNOMED CT (`http://snomed.info/sct`): a
provider loaded that way would name no edition. `ensureProvider` returns the `snomed-ct` provider when
`snomedConfig.edition` (or a Snowstorm `branch`) is configured, and rejects otherwise. A
`loaderConfig.loadProvider` of your own replaces this rule along with the default loading.

Disable dynamic loading completely (recommended when you only want explicitly configured
sources):

```js
const TerminologyModule = createDefaultTerminologyModule({
  loaderConfig: false
});
```

Or point the loader at a dedicated FHIR endpoint, custom `fetchFn` (default: the global
`fetchFn`), or custom loader function:

```js
const TerminologyModule = createDefaultTerminologyModule({
  loaderConfig: {
    fhirBaseUrl: 'https://loader.example.org/fhir',
    fetchFn: customFetch
  }
});
```

## Programmatic use without bpmn-js

Node.js cannot load the main entry directly (`ERR_UNSUPPORTED_DIR_IMPORT`). Bundle your script
first:

```bash
npx esbuild query.mjs --bundle --platform=node --format=esm --outfile=dist/query.mjs
node dist/query.mjs
```

For a server build with Vite, set `ssr: { noExternal: true }`. The descriptor alone needs no
bundler: import `@forschungsgruppe-digital-health/bpmn-extension-medical-terminology/moddle` with
`{ type: 'json' }`.

### Query terminology services directly

`createDefaultTerminologyServices()` returns the registry and optional loader without wrapping
them as a bpmn-js module:

```js
import {
  createDefaultTerminologyServices
} from '@forschungsgruppe-digital-health/bpmn-extension-medical-terminology';

const { terminologyRegistry, terminologyProviderLoader } =
  createDefaultTerminologyServices({
    serverConfig: { fhirBaseUrl: 'https://terminology.example.org/fhir' },
    // Required for SNOMED CT: the edition your licence covers.
    snomedConfig: { edition: '11000274103' }
  });

const { concepts } = await terminologyRegistry.search('pneumonia', 'snomed-ct');
const details = await terminologyRegistry.lookup('233604007', 'snomed-ct');

// Optionally preload additional FHIR CodeSystems on demand:
await terminologyProviderLoader?.preload([
  'https://example.org/CodeSystem/local'
]);
```

`terminologyRegistry.validate(code, providerId)` returns `{ valid, message }`. A code is not valid
when the provider does not find it or reports it as inactive; `message` says which. Not every server
or code system reports a status: such a code counts as valid, and `active` in its `lookup` result is
`undefined`. With Snowstorm, a SNOMED CT code that is not digits only is not found, without a request.

### Read and write `mt:` annotations programmatically

Use the exported annotation helpers to inspect or modify a BPMN business object without the
properties panel. When `id` is omitted, `addAnnotation()` mints a diagram-unique `mt-ann-<n>`
identifier from the owning moddle tree (when `$parent` links are present); pass `existingIds`
explicitly when working on detached elements that belong to the same diagram. It removes the
characters that XML forbids from `text` and `display`, as
[the properties panel does](/schema/#mtannotation):

```js
import {
  getAnnotations,
  getUsedIds,
  addAnnotation,
  removeAnnotation
} from '@forschungsgruppe-digital-health/bpmn-extension-medical-terminology';

const existing = getAnnotations(taskBusinessObject);

addAnnotation(taskBusinessObject, moddle, {
  text: 'Primary staging imaging',
  existingIds: getUsedIds(otherTaskBusinessObject),
  codings: [
    {
      system: 'http://snomed.info/sct',
      code: '169069000',
      display: 'Computed tomography of chest'
    }
  ]
});

// Remove the first annotation if needed:
removeAnnotation(taskBusinessObject, 0);
```

For every option, helper, and return type, use the generated [API reference](/api/).
