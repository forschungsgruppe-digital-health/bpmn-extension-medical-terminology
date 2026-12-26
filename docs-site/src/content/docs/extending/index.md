---
title: Custom providers
description: Add a custom terminology provider or reuse the built-in FHIR and Snowstorm transports.
---

Extend the package when the built-in FHIR, SNOMED CT, static, or package-backed
providers do not cover your terminology source. You normally add a provider; changing
the BPMN XML model is not required.

## Choose the smallest extension point

| Need | Use |
| --- | --- |
| Add concepts already available as FHIR CodeSystem JSON | Package discovery or `StaticProvider` |
| Add a FHIR terminology server | `FhirProvider` configuration |
| Add native Snowstorm access | `SnomedCtProvider` configuration |
| Add another API, database, or local catalogue | Custom `TerminologyProvider` |
| Change the serialized `mt:` format | Moddle descriptor change; requires maintainer review |

Start with [Configuration](/configuration/) and
[Terminology packages](/configuration/discovery/) before writing code.

## Provider contract

A provider represents a searchable terminology source. It supplies:

- a unique `id`, a `displayName`, and a canonical `systemUri`;
- `capabilities` describing the supported operations;
- `search(term, options)` and `lookup(code)`;
- optionally custom `validate(code)` and `getHierarchy(code)` implementations;
- `sourceType: 'api'` if it queries a terminology server or another remote API, or
  `remoteSearch: true` if it only falls back to one. The properties panel throttles only
  providers that report one of them (by default from three characters on and 300 ms after the
  last keystroke; see [Search throttling](/configuration/terminology-server/#search-throttling));
  without either,
  every keystroke reaches the server. Local providers, such as `StaticProvider` below,
  report neither and search at once.

Returned concepts use this shape:

```js
{
  code: 'HC-001',
  display: 'Synthetic imaging review',
  system: 'https://example.org/CodeSystem/house-catalogue',
  version: '2026.1',
  active: true
}
```

## Minimal custom provider

For a small, in-memory catalogue, use the built-in `StaticProvider` and pass it to
`createDefaultTerminologyModule()` via `providers`. It handles case-insensitive search on both
`code` and `display`, lookup, and registration alongside the default providers:

```js
import {
  StaticProvider,
  createDefaultTerminologyModule
} from '@forschungsgruppe-digital-health/bpmn-extension-medical-terminology';

const houseCatalogue = new StaticProvider(
  'house-catalogue',
  'House catalogue',
  'https://example.org/CodeSystem/house-catalogue',
  [
    { code: 'HC-001', display: 'Synthetic imaging review' },
    { code: 'HC-002', display: 'Synthetic follow-up consultation' }
  ],
  '2026.1' // optional version
);

export const HouseTerminologyModule = createDefaultTerminologyModule({
  providers: [ houseCatalogue ]
});
```

When your terminology lives behind a custom HTTP API, database, or search index that
`StaticProvider`, `FhirProvider`, and `SnomedCtProvider` do not cover, subclass
[`TerminologyProvider`](/api/classes/terminologyprovider/) and implement `id`, `displayName`,
`systemUri`, `capabilities`, `search(term, options)`, and `lookup(code)`. Respect `options.limit`
and `options.offset`, request displays in `options.language` when it is set, forward
`options.signal` to cancellable requests, set `sourceType: 'api'` if `search()` calls a remote
server (so the properties panel throttles keystrokes), and set `system` on every returned concept when one provider aggregates multiple code systems.

## Report server problems

If a search fails, the properties panel shows this at the search field. It also reports a
[finding](/properties-panel/#findings) about the server, but only if the error of `search()` says which
server failed and how. `FhirProvider` and `SnomedCtProvider` do that. In a provider of your own, add
the fields to the error:

```js
throw Object.assign(new Error('Search failed.'), {
  kind: 'server',
  host: 'terminology.example.org',
  status: 503
});
```

| `kind` | Use it when the server |
| --- | --- |
| `network` | cannot be reached |
| `timeout` | does not answer in time |
| `server` | answers with an HTTP error; `status` is required, and a finding follows from 500 on |
| `authorization` | denies access |
| `redirect` | redirects the request |
| `data` | returns data that the provider cannot read |

The panel withdraws the finding when a later search works. For that, the provider names the server
too:

- Report `sourceType: 'api'`, and as `sourceLabel` the same text as `host` in the errors. With another
  text, a search that works does not end a warning that another terminology caused. In a
  `FallbackProvider` it does not even end the warning of the same terminology.
- If the provider has more than one source, set `answeredByServer` in the search result: the `host`
  of the server that answered, or `false` if no server was asked.

## Reuse a transport adapter

An adapter handles HTTP and response mapping; a provider supplies identity, capabilities,
and registry integration.

| Adapter | Protocol | Use it for |
| --- | --- | --- |
| `FhirTerminologyAdapter` | FHIR R4 `$expand` and `$lookup` | Any compatible FHIR terminology server |
| `SnowstormAdapter` | Snowstorm concept API | ECL and SNOMED CT hierarchy navigation |

Both support custom headers, authentication options, `fetchFn`, cancellation, and
classified request errors. They cannot bypass browser CORS; route through a backend you
operate when the server does not allow the browser origin.

Prefer the ready-made `FhirProvider` or `SnomedCtProvider` unless the source needs custom
behaviour. Full constructor options and return types are in the
[API reference](/api/).

## Test the integration

At minimum, verify:

- empty and successful search results;
- lookup of present and absent codes;
- correct `system`, `version`, `code`, and `display` values;
- network, authorization, invalid-response, timeout, and cancellation behaviour;
- registration alongside the default providers;
- XML round-trip after a returned concept is selected.

A change to `extension/src/moddle/medical-terminology.json` changes the serialized data
contract. Renaming or removing a type or property is breaking and requires explicit
maintainer approval.
