# ADR-0007: Defaults contain no content or server that needs a licence

- **Status:** accepted
- **Date:** 2026-12-31
- **Deciders:** maintainers

## Context

The package works without configuration
([ADR-0002](0002-bundled-terminology-defaults.md)). Everyone who installs it
gets its defaults, whatever licences they hold.

- SNOMED CT, LOINC, ICD-10-GM, OPS and ATC are licensed content. A terminology
  server that serves them may be used only by those who hold the rights. The
  Snowstorm branch `MAIN` holds the International Edition of SNOMED CT, which an
  integrator may not be licensed for
  (`extension/src/config/terminology-config.js`).
- `hl7.terminology.r4` is CC0-1.0 for HL7's own content, but it carries a few
  code systems that belong to third parties: SNODENT and the tooth codes of the
  American Dental Association, the NUCC provider taxonomy and the W3C colour
  codes (`extension/src/providers/presets/hl7-exclusions.js`). The package may
  not redistribute them.

## Decision

We will ship no default that needs a licence the integrator may not have.

1. No terminology server is preset: `serverConfig.fhirBaseUrl` is empty. Without
   a server, no provider for SNOMED CT, LOINC, ICD-10-GM, OPS or ATC is
   registered.
2. No SNOMED CT edition and no Snowstorm branch is preset. The FHIR transport
   without `snomedConfig.edition` (or an explicit `valueSetUri`) and the
   Snowstorm transport without `branch` stay disabled.
3. The third-party code systems of `hl7.terminology.r4` stay out of the bundled
   preset, of default build-time discovery and of the default runtime registry.
   A code system is left out if its URL is listed in `hl7-exclusions.js` or its
   `CodeSystem.copyright` carries HL7's marker for third-party content.
4. A package that an integrator selects explicitly is not filtered. The
   integrator gets every selected code system and needs the rights for it.

## Consequences

- An installation without configuration searches only bundled content that may
  be redistributed. Server-backed terminologies need a decision of the
  integrator.
- A default server, edition or branch, or the removal of the exclusion, would
  change what every installation distributes or queries. Such a change needs a
  new ADR that supersedes this one.
- The exclusion list must be checked when `hl7.terminology.r4` is updated;
  `npm run generate:hl7:check` fails if the bundled data no longer matches it.
- What applications have to observe is described for integrators on the
  documentation pages *Licensing* and *Defaults*; this ADR records only why the
  defaults are as they are.

## Alternatives considered

- **Preset a public terminology server.** Search would work at once, but every
  installation would send search terms to a third party and query content that
  its operator may not be licensed for.
- **Preset the International Edition or the branch `MAIN`.** Not every
  integrator holds a licence for that edition.
- **Bundle `hl7.terminology.r4` unfiltered.** The package would redistribute
  content of third parties without their permission.
- **Dated notes in ADR-0002 and ADR-0003 only.** The decision on servers and
  editions fits neither of them.
