---
title: Annotate a diagram
description: Step by step for modellers, add medical terms to the elements of a BPMN diagram, without programming.
---

This page is for people who model processes. It needs no programming. The steps work in the
[public demo](/demo/) and in every modeler that contains this package.

The labels below are the English ones. A modeler that is set to German, such as the demo in a
German browser, shows the labels given in brackets.

:::caution
An annotation describes a step of a process, not a person. Never enter patient data.
:::

## Add an annotation

1. Open the [demo](/demo/), read the notice and choose **Accept** (*Akzeptieren*). Pick an example
   at the top, or draw your own diagram.
2. Click an element, for example a task.
3. On the right, open **Medical terminology** (*Medizinische Terminologie*) and choose
   **+ Add annotation** (*+ Annotation hinzufügen*).
4. Describe the step in **Free text** (*Freitext*). Leave **ID** empty; it is filled in for you.
5. To add a coded term, choose a catalogue under **Terminology** (*Terminologie*) and type a word
   or a code into **Search** (*Suche*). Click a result, or choose it with the arrow keys and press
   Enter. It appears under **Selected codings** (*Ausgewählte Kodierungen*). You can add several,
   also from different catalogues.
6. Choose **Save annotation** (*Annotation speichern*).

An annotation needs free text, a coded term, or both. The element then carries a round `MT` badge.

![The annotation form with a free text, the catalogue hl7.terminology.r4, the search term "followup" and one result](../../assets/annotate-form.png)

## Change, remove, undo

- **Edit** (*Bearbeiten*) opens a saved annotation again. Finish with **Save changes**
  (*Änderungen speichern*), or leave it as it was with **Cancel** (*Abbrechen*).
- **×** (*Entfernen*) removes the annotation.
- Ctrl+Z, on a Mac Cmd+Z, takes back the last step, also a removed annotation.

## Show the terms in the diagram

Two switches at the top of the group apply to the whole diagram:

- **Show MT badges** (*MT-Badges anzeigen*) shows or hides the round badges.
- **Show terminology as BPMN comments** (*Terminologie als BPMN-Kommentare anzeigen*) writes the
  free text and the codes beside each annotated element.

![A task with an MT badge and, beside it, a comment that shows the free text and the code](../../assets/annotate-diagram.png)

:::tip[Switch the comments off before you save]
Comments become part of the file, and the diagram is widened where they need room. If you save
with visible comments, this room stays when the file is opened again. Your annotations are kept
either way.
:::

## Save

In the demo, **↓ XML** downloads the diagram with its annotations as a `.bpmn` file. In another
modeler, save as usual.

## Which catalogue for what

| Catalogue | Use it for | Available without a server |
| --- | --- | --- |
| KDL | Kinds of clinical documents | Yes |
| IHE XDS | Classes and types of documents that are exchanged | Yes |
| HL7 | Codes of the HL7 standards, such as kinds of encounters or states | Yes |
| SNOMED CT | Clinical terms of every kind, such as findings and procedures | No |
| LOINC | Laboratory tests and other observations | No |
| ICD-10-GM | Diagnoses | No |
| OPS | Operations and procedures | No |
| ATC | Drugs, by active substance | No |

The list shows the first three under the names of their packages, for example
`hl7.terminology.r4`. "No" means that the catalogue appears only if the operator of your modeler
has connected a terminology server and holds the licence. The public demo offers these catalogues
only if its banner has the button **Live search…** (*Live-Suche…*).

## What the messages mean

| You see | It means | What to do |
| --- | --- | --- |
| ⚠ beside a saved code, **Version unavailable** (*Version nicht verfügbar*) | The code was saved from a release of the catalogue that this modeler does not have. The annotation is kept unchanged. | Nothing. If it matters, ask the operator which release is installed. |
| **… could not be reached** (*… ist nicht erreichbar*) | The terminology server did not answer. Nothing was saved or changed. | Check your network and try again later. Free text can be saved without the server. |
| **Enter at least 3 characters to search …** (*Mindestens 3 Zeichen eingeben, um in … zu suchen.*) | Catalogues on a server are searched only from three characters on. | Type more. |

Integrators find the technical details on [Properties panel](/properties-panel/).
