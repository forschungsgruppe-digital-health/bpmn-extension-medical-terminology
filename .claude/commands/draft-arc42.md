---
description: Generate or refresh the current repository's 12-section arc42 documentation
allowed-tools: Task, Read, Grep, Glob, Write, Bash
---

# Draft arc42: $ARGUMENTS

Generate or refresh the one-file-per-section arc42 documentation under
`docs/arc42/`, indexed by `docs/ARCHITECTURE.md`.

1. Read `AGENTS.md`, `docs/ARCHITECTURE.md`, all existing
   `docs/arc42/NN_*.md`, the accepted ADRs in `docs/adr/`, and the current
   package/source evidence before drafting.
2. Use only current evidence from `extension/`, `demo/`, `docs-site/`, `tools/`,
   `extension/src/moddle/medical-terminology.json`, `schema/`, `examples/`, manifests,
   hooks, and workflows.
3. Reflect the current architecture: one published package
   `@forschungsgruppe-digital-health/bpmn-extension-medical-terminology`, private `demo/`, `mt:`
   namespace `https://forschungsgruppe-digital-health.github.io/bpmn-extension-medical-terminology/ns/terminology/v1`, terminology providers
   and FHIR CodeSystem package discovery.
4. Do not introduce removed legacy package, namespace, UI, or example concepts.
   FHIR terminology servers and FHIR `CodeSystem` resources are current and
   should remain documented.
5. Preserve useful existing rationale. Mark anything not derivable as:

   `> ⚠️ HUMAN INPUT REQUIRED — not derivable from current repository evidence.`

6. Keep chapter 9 linked to all accepted ADRs in `docs/adr/`
   (`0001`–`0004` and any newer accepted ADRs).
7. Verify every chapter link and run the smallest applicable documentation
   checks. Do not modify source code, package manifests, fixtures, or tools.

The repository is a raw-ESM library distribution, not a deployed service:
describe GitHub Packages (and npm RC staging via `npm-stage.yml`), GitHub Pages
for `docs-site/` and `/demo/`, and optional external
terminology servers, but do not invent Docker, Kubernetes, databases, or
application servers. Clinical examples must be synthetic only.
