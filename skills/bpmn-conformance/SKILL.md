---
name: bpmn-conformance
description: Validate a .bpmn file or a clinical extension change for BPMN 2.0 conformance before commit/PR. Use when editing files under examples/ or docs/, the moddle descriptors (extension/src/moddle/*.json), or any .bpmn. Runs bpmnlint (structure and configured terminology rules), the moddle roundtrip (extension data), and XSD core validation, then explains the results.
---

# BPMN conformance

The decision is made by deterministic CLI tools, not by you. Your job is to **run
them, read their reports, and explain failures** — never to hand-wave a pass.

## Run

From the repo root:

```bash
npm run check:conformance      # bpmnlint + moddle roundtrip + XSD core (the gate), plus demo build gates
```

Or individually:

```bash
npm run lint:bpmn              # BPMN 2.0 plus configured terminology rules
npm run check:roundtrip        # lossless/stable serialization of mt: data
node tools/moddle-roundtrip.mjs --strict   # promote roundtrip warnings to failures
npm run check:xsd              # BPMN-core XSD validation (informational)
bash tools/validate-xsd.sh --strict        # fail on a schema-invalid core
```

Scope to specific files or directories by appending paths, e.g.
`node tools/moddle-roundtrip.mjs path/to/file.bpmn`. The same works for
`tools/lint-bpmn.mjs`, `tools/validate-xsd-ext.mjs` and `tools/validate-xsd.sh`.
A directory stands for all `.bpmn` files below it, except names that start with a
dot and linked directories. A path that does not exist or holds no diagram fails
the check.

## Division of labour (do not conflate these)

| Layer | Tool | Checks | Blocking? |
|---|---|---|---|
| Structure and extension rules | `bpmnlint` | disconnected nodes, start/end events, implicit splits, dangling refs, and configured `mt:` rules | **yes** |
| Extension data | moddle roundtrip | `mt:` content survives parse+serialize, stable output | **yes** on instability; warnings non-fatal (use `--strict`) |
| Standard core | XSD (`xmllint`) | BPMN core matches OMG BPMN20.xsd | **no** (informational) |

## Interpreting results

- **bpmnlint error** → a real structural defect. Fix the diagram.
- **bpmnlint error `… cannot be read`** → terminology data in a namespace that the
  extension does not read, such as data of the releases 0.1.0 to 0.1.9. The properties
  panel does not show it. The roundtrip and the XSD checks can still pass, because they
  know only the current namespace. Report the element and its namespace. No migration is
  documented; do not invent one.
- **roundtrip not stable (`stable=false`)** → serialization is not idempotent — a
  real bug; investigate the moddle model or the file. Always blocking.
- **roundtrip `cannot be written back`** → the extension can load the diagram but not
  save it, usually because the file binds a prefix such as `mt` to another namespace. The
  message names the declaration. Always blocking.
- **roundtrip warning `unparsable content <mt:…>`** → the file uses an extension
  element the moddle model does **not** define (e.g. `mt:target`). That content
  is silently dropped on save (data loss). Decide: extend the moddle descriptor, or
  remove the stale content. Non-fatal by default; `--strict` makes it block.
- **roundtrip warning `unknown attribute <…>`** → the attribute is kept on save,
  but the moddle model does not define it. Non-fatal by default; `--strict`
  makes it block.
- Both warnings mean a typo, or a diagram from a newer version of the format
  ([Changing the format later](../../docs-site/src/content/docs/schema.md#changing-the-format-later)).
  `npm run lint:bpmn` reports both as errors (`Import warning: …`).
- **XSD `fails to validate`** → a BPMN-core issue (e.g. a `dataInputAssociation`
  missing its `targetRef`). Informational because the standard XSD cannot see
  extension content (it passes via `processContents="lax"`). A green XSD does **not**
  mean the extensions are valid — that is the roundtrip's verdict.

Never claim "XSD green ⇒ extensions valid". State which layers passed.
