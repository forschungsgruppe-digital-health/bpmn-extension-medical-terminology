---
title: XML schema and framework-independent use
description: The compact XML contract for terminology annotations and how to use it outside bpmn-js.
---

The properties panel is specific to bpmn-js. The serialized format is not: any BPMN or
XML tool can read and write the `mt:` elements described here.

The authoritative generated contract is the [namespace v1 reference](/ns/terminology/v1/).
It publishes both the moddle descriptor and XSD. This page explains how to use that
contract.

## Namespace

```xml
<bpmn:definitions
  xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL"
  xmlns:mt="https://forschungsgruppe-digital-health.github.io/bpmn-extension-medical-terminology/ns/terminology/v1"
  targetNamespace="https://example.org/process">
```

`mt` is the conventional prefix. The namespace URI, not the prefix spelling, identifies
the format. `/v1` is the major version of the XML contract and is independent of the npm
package version.

## Content model

Terminology data is stored below a BPMN element's `bpmn:extensionElements`:

```text
mt:annotations
└── mt:annotation (0..n)
    └── mt:coding (0..n)
```

Generated BPMN text annotations carry an empty `<mt:generatedComment>` element (moddle type
`mt:GeneratedComment`) in their own `bpmn:extensionElements`. It identifies the comment as
derived content so the extension can refresh it from the authoritative `mt:annotations`; the
marker itself does not contain clinical data. See
[generated comments](/properties-panel/#diagram-badges-and-generated-comments).

### `mt:annotations`

Container for all terminology annotations on one BPMN element. It has no attributes. When the
last annotation is deleted, the container is removed too, and `bpmn:extensionElements` when
nothing else is in it.

### `mt:annotation`

| Attribute | Required | Meaning |
| --- | --- | --- |
| `id` | Required by the repository lint rule | Non-empty identifier (`[A-Za-z0-9._-]+`), unique across the diagram (checked by the lint rule and properties panel; typed as `xsd:string` in XSD) |
| `text` | No | Human-readable statement or explanation |

An annotation may contain any number of `mt:coding` children. It must contain free text,
at least one coding, or both when created through the properties panel.

The characters that XML forbids, such as most control characters, cannot occur in
`text` or in the `display` of a coding. The properties panel and `addAnnotation()` remove
them on writing, because one of them makes the whole file unreadable for other tools. They
also turn a tab into a space and a carriage return into a line break: a tab or carriage
return that is not escaped reads as a space. Diagrams that already contain such characters
are not changed when they are loaded or saved, only when the annotation is edited.

### `mt:coding`

| Attribute | Required | Meaning |
| --- | --- | --- |
| `system` | Expected | Canonical code-system URI |
| `code` | Expected | Code within that system |
| `version` | No | Code-system version, in the system's own format |
| `display` | No | Human-readable display captured when selected |

The stored values intentionally follow the shape of a FHIR `Coding`, but the BPMN file
does not contain or require a FHIR resource. In the interactive properties panel, a
given `system` + `code` combination can only be assigned once per BPMN element (it may be
reused across different elements in the same diagram); the XML schema itself does not
constrain duplicate codings.

## Example

The example shows only the process part. It has no diagram data, so a modeler cannot draw it.
For a file you can open, use
[`lung-cancer-staging-annotated.bpmn`](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/blob/main/examples/valid/lung-cancer-staging-annotated.bpmn).
It contains individual codes from SNOMED CT, LOINC, OPS, ATC-GM, KDL and IHE XDS; see
[Licensing](/licensing/).

```xml
<?xml version="1.0" encoding="UTF-8"?>
<bpmn:definitions
  xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL"
  xmlns:mt="https://forschungsgruppe-digital-health.github.io/bpmn-extension-medical-terminology/ns/terminology/v1"
  id="Definitions_1"
  targetNamespace="https://example.org/bpmn">
  <bpmn:process id="Process_1" isExecutable="false">
    <bpmn:startEvent id="StartEvent_1" />
    <bpmn:task id="Task_CT" name="CT chest">
      <bpmn:extensionElements>
        <mt:annotations>
          <mt:annotation id="mt-ann-1" text="Diagnostic imaging procedure">
            <mt:coding
              system="http://snomed.info/sct"
              code="169069000"
              display="Computed tomography of chest" />
          </mt:annotation>
        </mt:annotations>
      </bpmn:extensionElements>
    </bpmn:task>
    <bpmn:endEvent id="EndEvent_1" />
    <bpmn:sequenceFlow id="Flow_1" sourceRef="StartEvent_1" targetRef="Task_CT" />
    <bpmn:sequenceFlow id="Flow_2" sourceRef="Task_CT" targetRef="EndEvent_1" />
  </bpmn:process>
</bpmn:definitions>
```

The extension model also defines `<mt:generatedComment>` (moddle type `mt:GeneratedComment`)
for generated BPMN comments. The annotation data itself allows `mt:annotations` wherever BPMN
allows extension elements. The bpmn-js properties panel intentionally supports a smaller list;
see [Supported BPMN elements](/properties-panel/#supported-bpmn-elements).

## Using the format with another framework

Camunda, another modeler, or a custom parser does not need the JavaScript package to
exchange the XML. It needs to:

1. preserve unknown elements under `bpmn:extensionElements` when loading and saving;
2. match the namespace URI, not only the `mt` prefix;
3. read or emit the three elements and attributes above;
4. preserve BPMN core and BPMN-DI unchanged.

Test the tool's round-trip behaviour with a synthetic annotated file such as
[`lung-cancer-staging-annotated.bpmn`](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/blob/main/examples/valid/lung-cancer-staging-annotated.bpmn)
before adopting it. Some BPMN editors discard extension content they do not understand.

JavaScript applications based on bpmn-moddle can register the descriptor directly:

```js
import { BpmnModdle } from 'bpmn-moddle';
import terminologyDescriptor
  from '@forschungsgruppe-digital-health/bpmn-extension-medical-terminology/moddle'
  with { type: 'json' };

const moddle = new BpmnModdle({
  mt: terminologyDescriptor
});
```

## Changing the format later

Files from different versions of the package meet. An older installation opens a
diagram from a newer one, and the other way round. Some changes of the descriptor
then lose data or change what a stored file means. This cannot be repaired later,
because the older versions are already in use.

Measured with the `mt:` descriptor and bpmn-moddle 10. First, an **older
installation** loads and saves a diagram from a newer version:

| The newer version added | Warning on load | After saving |
| --- | --- | --- |
| an attribute on `mt:annotation` or `mt:coding` | `unknown attribute` | kept |
| a child element in `mt:annotations`, `mt:annotation` or `mt:coding` | `unparsable content` | gone |
| another `mt:` element directly in `bpmn:extensionElements` | `unparsable content` | gone |
| an element in a new namespace of its own, directly in `bpmn:extensionElements` | none | kept, with its children |
| the same element inside `mt:annotation` | `unparsable content` | gone |

`npm run lint:bpmn` of the older version reports each of these warnings as an
error. Only the fourth row passes its checks.

Then a **newer installation** loads a diagram from an older version:

| The newer version | Effect |
| --- | --- |
| renamed an attribute, such as `text` of `mt:annotation`, or removed it | Warning `unknown attribute`. The new attribute is empty. The old `text` stays in the file, but nothing reads it. |
| renamed or removed a type, such as `mt:coding` | Warning `unparsable content`. The element is gone after saving. |
| gave an attribute a default, such as `version` of `mt:coding` | No warning. Every coding without the attribute now has this value. |

The descriptor has no defaults today. A default also hits values that someone set
on purpose: moddle does not write a value that equals the default, so the
attribute is missing after saving.

The rules that follow from this:

- **Safe for consumers based on bpmn-moddle:** add an optional attribute without
  a default. Older installations warn and keep it. Consumers that validate with
  an older XSD must update it first.
- **Not safe:** add a child element to a type, add a type, rename or remove a
  type or property, or add or change a default. Older installations drop the
  element, or stored files change their meaning.
- **Need more structure later?** Put it in a new element with its own namespace
  and its own descriptor, next to `mt:annotations` in `bpmn:extensionElements`.
  Do not nest it in an `mt:` element.

If none of this fits, break the format on purpose: a new namespace such as `/v2`.
[ADR-0004](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/blob/main/docs/adr/0004-namespace-authority-and-versioning.md)
has the rules for that.

A file may bind the prefix `mt` to another namespace, such as a later `/v2` or
the format of another tool. The modeler opens it with an import warning. It
neither shows nor edits this data, and writes it back unchanged on save. An
annotation added in the meantime is stored next to it under a prefix such as
`mt_1`. This holds only if `xmlns:mt` is declared on `bpmn:definitions`:
declared on an inner element, the foreign binding still makes saving fail with
`no namespace uri given for prefix <ns0>`. If the file also declares `ns0`
itself after `xmlns:mt`, the warning says that the data cannot be kept; do not
save such a file in the modeler.

## Validation

The generated XSD is available from the
[namespace reference](/ns/terminology/v1/). It validates the terminology element and
attribute structure. BPMN core validation and extension validation remain separate because
the official BPMN schema accepts foreign extension elements with lax processing.

The repository combines four checks:

| Check | Purpose |
| --- | --- |
| BPMN lint | BPMN structure and configured terminology rules |
| Moddle round-trip | `mt:` data survives parse and serialization |
| BPMN core XSD | Informational validation of standard BPMN content |
| Terminology XSD | Structure of `mt:` elements and attributes |

Run the repository gate with:

```bash
npm run check:conformance
```

For the machine-readable files and exact cardinalities, use the generated
[namespace v1 reference](/ns/terminology/v1/).
