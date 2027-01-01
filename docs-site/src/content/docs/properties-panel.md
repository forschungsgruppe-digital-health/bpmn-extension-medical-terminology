---
title: Properties panel
description: Integrate and use the Medical terminology group in a bpmn-js modeler.
---

:::tip[Only want to annotate a diagram?]
[Annotate a diagram](/annotate/) explains the panel step by step, without code.
:::

The bpmn-js integration adds a **Medical terminology** group to the properties panel.
Its global display switches (**Show MT badges** and **Show terminology as BPMN comments**)
are available on every selected element, while supported BPMN target elements additionally
expose the annotation editor to add free text, search configured terminology sources, select
one or more codings, and store the result in the BPMN file.

## Integration

The host needs the standard bpmn-js properties panel, the terminology UI, terminology
services, the moddle descriptor, and their styles:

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

import 'bpmn-js/dist/assets/diagram-js.css';
import 'bpmn-js/dist/assets/bpmn-js.css';
import 'bpmn-js/dist/assets/bpmn-font/css/bpmn-embedded.css';
import '@bpmn-io/properties-panel/dist/assets/properties-panel.css';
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

`TerminologyPropertiesPanelModule` renders the group. The terminology module provides
the searchable registry, shows the annotation badges, and provides the switch for
[generated comments](#generated-comments), which is off at first. Registering only the UI still
permits free-text annotations but shows no searchable terminology systems.

See [Configuration](/configuration/) to replace the default providers or work offline.

## Supported BPMN elements

| Category | Elements |
| --- | --- |
| Tasks | Task and its standard specialisations |
| Activities | SubProcess, including derived subprocess types; not CallActivity |
| Gateways | ExclusiveGateway, ParallelGateway, InclusiveGateway, EventBasedGateway, ComplexGateway |
| Data | DataObjectReference, DataStoreReference |
| Events | StartEvent, EndEvent, IntermediateThrowEvent, IntermediateCatchEvent; not BoundaryEvent |
| Flows | SequenceFlow |

Other elements, such as boundary events, call activities, pools, lanes, groups and message flows,
may contain `mt:` data in XML, but the panel shows only the two switches for them by default. Hosts can customise supported element types through
`createTerminologyPropertiesPanelModule()` (see [Options](#options)).

### Custom element types

A host that defines element types of its own, shapes or connections, enables them with the same
options:

```js
const TerminologyPanelModule = createTerminologyPropertiesPanelModule({
  includeTypes: ['custom:ClinicalNode', 'custom:CareLink'],
  excludeTypes: ['custom:InternalNode']
});
```

- A name has the form `prefix:Name`. Each part starts with a letter or an underscore and continues
  with letters, digits, dots, underscores and hyphens, for example `custom:ClinicalNode` or
  `my-ext:Special_Flow`.
- A name matches an element whose business object has exactly this Moddle type, and an element
  whose diagram type (`element.type`) is exactly this name, as an element factory of the host may
  set it.
- Inheritance counts within one namespace: `custom:ClinicalNode` also matches
  `custom:SpecialClinicalNode` if the descriptor of the host derives it from `custom:ClinicalNode`.
  It does not cross namespaces: `bpmn:Task` in the defaults does not enable a custom type that
  derives from `bpmn:Task`; name the custom type.
- The editor needs a place for the data. It appears only for an element whose business object is a
  Moddle element that derives from `bpmn:BaseElement`, because annotations are stored under its
  `bpmn:extensionElements`. A diagram element without a business object gets the group with the
  two switches, but no editor.

Annotated custom shapes and connections get the `MT` badge and generated comments like BPMN
elements ([Diagram badges and generated comments](#diagram-badges-and-generated-comments)).

## Add an annotation

1. Select a supported BPMN element.
2. Open **Medical terminology** and choose **Add annotation**.
3. Optionally enter an ID and free text. An empty ID is generated automatically.
4. Select a terminology source and enter a search term.
5. Accept one or more results.
6. Choose **Save annotation**.

An annotation needs free text, at least one coding, or both. IDs must be unique in the
diagram and may contain letters, digits, dots, underscores, and hyphens. The same
`system` + `code` combination cannot be used twice on the same BPMN element, but it may be
reused on other elements in the diagram.

Saved annotations show their text and codings. The text keeps its line breaks and is cut after
six lines; **Edit** shows all of it. Annotations can be edited in place or removed with
the `×` control. Modeling operations use the bpmn-js command stack, so changes participate
in undo and redo.

## Search behaviour

- Search starts after a terminology source and a query have been entered.
- With a provider that queries a terminology server (`sourceType: 'api'`, or
  `remoteSearch: true` such as an offline package with FHIR fallback), a search is sent only from
  three characters on and 300 ms after the last keystroke; a shorter term shows a hint instead.
  Bundled and other local providers search at once from one character. See
  [Search throttling](/configuration/terminology-server/#search-throttling).
- When a provider's `codePattern` hides codes (the default LOINC provider shows only LOINC term
  codes), the summary leaves out the server's total. If every code on the first page was hidden
  and the server reports more matches than that page held, the panel asks for more search words
  instead of reporting no matches.
- Results show the provider label, display text, and code.
- Bundled and other local providers put the best matches first: the exact code, then the exact name,
  then codes and names that start with the search text, then the other matches. Upper and lower case
  make no difference. The bundled HL7 provider orders the matches of all its code systems together.
  Results of a terminology server keep the order of the server.
- `Enter`, `Tab`, or a click with the main mouse button accepts the active result. `Shift+Tab` adds
  nothing and moves the focus back.
- The arrow keys up and down choose the active result, `Escape` closes the list, and an arrow key up
  or down opens it again. While the list is not shown, `Enter` adds nothing and `Tab` only moves the
  focus on. In the empty search field, `Tab` saves the annotation if it has free text or at least one
  coding; otherwise it moves the focus on.
- While the list is shown, the search field shows the rest of the name of the active result in grey
  if the name starts with the typed text.
- The right arrow takes the name of the active result over into the search field, but only when the
  list is shown and the cursor is at the end of the text; otherwise it only moves the cursor. With
  `Shift`, `Alt`, `Ctrl` or `Cmd` it works as in every text field.
- The search field and the list follow the WAI-ARIA pattern *combobox*, so that screen readers can
  announce the list and the active result.
- The panel requests at most 15 results and has no paging control.
- Network, authentication, server, timeout, and invalid-data failures are displayed in the
  panel without writing incomplete data to the model. See [Findings](#findings).

The result's `system`, `version`, `code`, and `display` values are copied into an
`mt:coding` element. The panel does not derive or rewrite those values later.

## Options

Use `createTerminologyPropertiesPanelModule()` to hide the terminology entry, start with `MT`
badges turned off, adjust which BPMN element types show the annotation editor, or change how
server searches are throttled:

```js
import {
  createTerminologyPropertiesPanelModule
} from '@forschungsgruppe-digital-health/bpmn-extension-medical-terminology';

const TerminologyPanelModule = createTerminologyPropertiesPanelModule({
  showAnnotations: true,
  showBadges: true,
  // Optional: replace the built-in default list completely:
  // targetTypes: ['bpmn:Task', 'bpmn:SequenceFlow'],
  includeTypes: ['bpmn:Participant'],
  excludeTypes: ['bpmn:UserTask'],
  serverSearchDebounceMs: 300,
  serverSearchMinLength: 3
});
```

- `showAnnotations` (`true` by default) shows the list of annotations and its editor. With `false`
  the panel shows neither. The stored data, the badges and the two switches stay. There is no
  read-only list; generated comments show the content in the diagram.
- `showBadges` (`true` by default) sets the initial visibility of diagram `MT` badges (pass
  `showBadges: false` to start with badges hidden; users can still toggle them at runtime via
  **Show MT badges**).
- `targetTypes` replaces the built-in list of supported Moddle types (default BPMN types only match
  BPMN subtypes via inheritance; foreign extension subtypes such as `cp:QualityIndicator` are not
  enabled implicitly).
- `includeTypes` adds qualified Moddle types (for example `bpmn:Participant` or
  `cp:QualityIndicator`) on top of the defaults (or `targetTypes`).
- `excludeTypes` removes qualified Moddle types after applying defaults, `targetTypes`, and
  `includeTypes`.

  The three lists take names of the form `prefix:Name`, for BPMN types and for element types of the
  host ([Custom element types](#custom-element-types)). Any other value throws a `TypeError`.
- `serverSearchDebounceMs` (`300` by default, an integer `>= 0`) is the delay after the last
  keystroke before a search reaches a provider that queries a terminology server; `0` searches
  on every keystroke.
- `serverSearchMinLength` (`3` by default, an integer `>= 1`) is the shortest term sent to such a
  provider. Both apply to providers with `sourceType: 'api'` or `remoteSearch: true`; bundled
  and other local providers search at once from one character.

The default values are exported as
[`DEFAULT_TERMINOLOGY_PROPERTIES_CONFIG`](/api/variables/default_terminology_properties_config/)
and listed on [Default configuration](/configuration/defaults/#properties-panel).

## Findings

The extension reports its problems as findings to
[`@forschungsgruppe-digital-health/bpm-plus-diagnostics`](https://github.com/forschungsgruppe-digital-health/bpm-plus-diagnostics),
which is installed as a dependency. `TerminologyPropertiesPanelModule` brings the service
`bpmPlusDiagnostics` and the panel adapter along, so a host registers nothing else.

| Problem | Finding | Withdrawn |
| --- | --- | --- |
| Invalid or duplicate annotation ID, missing content, duplicate coding, failed search | `error` at the element, shown at the field and at the group | when it is solved or the form closes |
| Terminology server not reachable, no answer in time, HTTP 500 or above | `warning` for the application, one per server | when this server answers again, or with **Dismiss** |
| Terminology server denies access, redirects, or returns invalid data | `error` for the application, one per server and kind of problem | when a search with the same terminology works again, or with **Dismiss** |

A server finding also goes away when the providers that had the problem are unregistered. Concepts
that an offline package with server fallback finds locally leave the finding as it is. A custom
provider needs [a few fields](/extending/#report-server-problems) for server findings. The source
name of all findings is `medical-terminology`.

A finding for the application belongs to no element, so by default neither the panel nor a marker
shows it. The findings list and the banner of the library show it, with the **Dismiss** button, if
the host adds one of them. Without them the user only sees the failed search at the search field. A
host can also read all findings itself:

```js
modeler.get('eventBus').on('bpmPlusDiagnostics.changed', ({ findings }) => {
  console.log(findings.map(({ source, severity, message }) => ({ source, severity, message })));
});
```

Diagrams that share one findings store (`bpmPlusDiagnostics: { store }`) need different element IDs.
Otherwise a form problem of one diagram also shows in the panel of the other.

Markers in the diagram, a findings list and a banner are optional parts of the library. To use them,
install the library in the host too, in exactly the version that this package depends on. The first
command shows this version:

```bash
npm ls @forschungsgruppe-digital-health/bpm-plus-diagnostics
npm install --save-exact @forschungsgruppe-digital-health/bpm-plus-diagnostics@<version>
```

Without a version npm can install `0.0.0-stage`, an empty placeholder. With another version npm
installs two copies. Then follow the
[integration guide](https://github.com/forschungsgruppe-digital-health/bpm-plus-diagnostics/blob/main/docs/integration-guide.md)
of the library. The demo shows the markers and the list in
[`demo/src/diagnostics.js`](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/blob/main/demo/src/diagnostics.js).

:::caution[What changes for the host]
- The minimum versions of `bpmn-js`, `bpmn-js-properties-panel` and `@bpmn-io/properties-panel` are
  higher. With older versions npm stops with `ERESOLVE` or raises them without a message.
  [Raise them first](/compatibility/#older-versions-of-bpmn-js).
- The panel adapter takes over `propertiesPanel.setErrors` and `propertiesPanel.setDiagnostics` of
  every sender in the editor and sends one merged map. If the host and this extension name the same
  entry, the panel shows the message of the host.
- A message that the host sends with these events belongs to the element that is selected at that
  moment. It is dropped when another element is selected. Without the adapter the panel kept it until
  the next event. Send it again on `selection.changed`, or report it to `bpmPlusDiagnostics` as a
  finding of an own source, which stays.
- A host that must stay the only sender sets
  `bpmPlusDiagnostics: { propertiesPanel: { mode: 'consumer' } }` in the modeler options. The
  fields of the annotation form still show their own messages.
- Remove an own module that turns `TERMINOLOGY_ERROR_EVENT` into findings. It would report the
  same failure a second time.
- The library declares Node.js 22.12 or later. npm warns on older versions, and an installation with
  `engine-strict` fails there. In the browser this has no effect.
- The library is a release candidate and calls itself experimental.
:::

### Listening for search errors (`TERMINOLOGY_ERROR_EVENT`)

When a provider search fails, the extension also fires `TERMINOLOGY_ERROR_EVENT` on the bpmn-js
`eventBus` with the original error, for example for a log. No event follows when a later search
works; use the findings for that.

```js
import {
  TERMINOLOGY_ERROR_EVENT
} from '@forschungsgruppe-digital-health/bpmn-extension-medical-terminology';

modeler.get('eventBus').on(TERMINOLOGY_ERROR_EVENT, ({ element, error, operation, providerId }) => {
  console.error('Terminology error', {
    elementId: element?.id,
    operation,
    providerId,
    message: error?.message
  });
});
```

The same event reports two problems with [generated comments](#generated-comments). `operation`
names what failed. Only `search` has a `providerId`:

| `operation` | Meaning |
| --- | --- |
| `search` | A search with a terminology provider failed. `providerId` names the provider. |
| `toggleComments` | The panel switch could not be changed. The diagram and the switch stay as they were. |
| `refreshComments` | Comments could not be updated after a change. The change itself is kept; the comments are outdated until the next successful update. |

## Diagram badges and generated comments

The terminology services module renders an `MT` badge on annotated BPMN shapes (such as tasks,
events, gateways, and data objects), on annotated connections (such as `SequenceFlow`), and on
generated BPMN comment shapes by default (`showBadges: true`). The badge is a visual indicator, not
stored terminology data: it is part of the SVG export and never of the BPMN XML. It can be toggled
globally with the **Show MT badges** switch (or initialized with `showBadges: false` in
`createTerminologyPropertiesPanelModule`).

On a shape the badge sits at the top-right corner. On a connection it sits on the longest straight
segment, 14 diagram units to the right of the middle of that segment (further along a vertical
segment). On a short segment it moves as far as needed to keep clear of the arrowhead (22 units),
the start of the connection and a bend (16 units each), and the marker of a conditional or default
flow (28 units). If the segment is too short for that, the badge takes the middle of the remaining
range. The label of a connection gets no badge of its own.

The badge does not replace a renderer. It is added after the other renderers have drawn the
element, at priority 2000, above the bpmn-js renderer (1000) and above a custom renderer of the
host at the usual priority of 1500. Custom shapes and connections of the host therefore get the
badge on top of their own drawing. A diagram element without a business object is drawn as before
and gets no badge and no comment.

### Generated comments

The properties panel's **Show terminology as BPMN comments** switch operates independently and
creates linked standard BPMN text annotations and associations for annotated shapes and
connections (including `SequenceFlow`) even when `MT` badges are turned off. The comment of a
connection is linked to the middle of its longest segment, next to the connection's `MT` badge.

Generated comments carry an empty `<mt:generatedComment>` element (moddle type
`mt:GeneratedComment`) and are refreshed from the complete `mt:` data when annotations change
or the switch is toggled.

Comment lines follow annotation creation order, with each annotation's free text before its
codings. The comments wrap at 350 diagram units and render all lines; the full clinical data
remains in the `mt:` extension elements. See the [XML schema](/schema/) for the stored format.

#### Initial state and persistence

The switch is off when a diagram without generated comments is opened. There is no configuration
option for it, because switching it on changes the diagram: comments are ordinary BPMN elements
and part of the exported XML and SVG. The state itself is not stored. On import, the switch is on
if the diagram contains generated comments, and off otherwise.

#### Control from code

```js
const comments = modeler.get('terminologyCommentVisibility');

comments.isVisible(); // false
comments.setVisible(true);

modeler.get('eventBus').on('terminology.comments.changed', ({ visible }) => {
  console.log('Generated comments:', visible);
});
```

This needs a bpmn-js modeler; in a viewer, `setVisible()` throws an error. If generating or
removing comments fails, `setVisible()` throws as well, and the diagram and the switch stay as
they were. Call it after `importXML()`, because every import sets the switch anew.

The comment switch and the badge switch (`showBadges`) do not depend on each other.

#### Placement and undo

- Comments are placed close to their element, inside the pool if the element is part of a process.
  Comments of pools and lanes are placed beside the pool.
- Where there is no room, the extension inserts horizontal space across the diagram. If that does
  not help either, for example because a comment is higher than its pool, the comment takes the
  position where it covers the least.
- Switching on and switching off are one undo step each. A comment that is updated because an
  annotation changed is part of the undo step of that change.
- Generated comments are always written from the `mt:` data. Text you type into one, and
  associations you draw to one, are lost when the comment is updated or switched off. Edit the
  annotation instead.
- On the command stack, all of this is the command `terminologyComments.update`. Listeners for
  `shape.create` or `connection.create` commands do not see generated comments.

#### What switching off restores

Switching off removes the generated comments and the space inserted for them. Without other edits,
the diagram is exactly as it was before switching on. Your own edits are kept:

- Elements that you moved, resized, added, or deleted stay that way. They move only together with
  their surroundings, when the inserted space is removed.
- Where an element you added or changed would run into its neighbours, only as much space is
  removed as fits. The diagram can stay wider in this case.
- If you extended a pool past space that was inserted for a longer pool, its new edge moves back by
  the width of that space, but never behind its old position.
- Bends of a connection you changed move closer together if they cross the removed space.
- Text annotations that were not generated by the extension are never removed.
- Comments that another extension generated do not keep inserted space open. While they stay
  visible, they can then cover other elements; switch them off and on again to place them anew.
  Such a comment is recognised by a `generatedComment` element in the namespace of its extension.

The inserted space is known only as long as the diagram is open. If you save a diagram with
visible comments and open it again, switching off removes the comments, but not the space. To keep
the original layout, switch comments off before you save.

## Translating the interface

Every text of the terminology group goes through the bpmn-js service
`translate(template, replacements)`: labels, placeholders, buttons, tooltips, status hints,
validation and search errors, [findings](#findings) about terminology servers, and the `aria-label`
of the `MT` badge. The English text is the key.
Values that change are `{placeholders}`, which the service fills from `replacements`. The extension
keeps no language setting of its own.

Without a translation the interface is English. A host translates it by replacing the `translate`
service, as in the
[bpmn-js i18n example](https://github.com/bpmn-io/bpmn-js-examples/tree/main/i18n). This example
translates a few texts into German:

```js
const german = {
  'Medical terminology': 'Medizinische Terminologie',
  '+ Add annotation': '+ Annotation hinzufügen',
  'Save annotation': 'Annotation speichern',
  'Enter at least {minLength} characters to search {providerName}.':
    'Mindestens {minLength} Zeichen eingeben, um in {providerName} zu suchen.'
};

function translate(template, replacements = {}) {
  return (german[template] || template).replace(/{([^}]+)}/g, (placeholder, key) =>
    key in replacements ? replacements[key] : placeholder
  );
}

const modeler = new BpmnModeler({
  container: '#canvas',
  additionalModules: [
    // ... the modules from "Integration" above
    { translate: [ 'value', translate ] }
  ]
});
```

A key that the host does not translate stays English: the function above returns the key itself,
and if a `translate` service returns no text for a key (`undefined`, or an empty string), the
extension shows the English text with its placeholders filled. Other texts of the interface are not
affected.

Not translated through this service:

- Names and display texts from the terminologies: provider names, code system names, and the
  displays of codes. The language of search results is a server setting
  ([Result language](/configuration/#result-language)).
- The text of [generated comments](#generated-comments), which is built from the `mt:` data.
- Messages for developers in the browser console and in thrown errors.

Two things to know about [findings](#findings):

- The markers and the findings list of `bpm-plus-diagnostics` ask the same service for
  [texts of their own](https://github.com/forschungsgruppe-digital-health/bpm-plus-diagnostics/blob/main/docs/i18n.md),
  which are not in the table below. Some of their keys, such as `Message` and `Error`, are also keys
  of the properties panel of bpmn-js, where they name parts of BPMN. The demo keeps the two apart
  (`demo/src/diagnostics.js`).
- A failed search and a finding about a server keep the language they were reported in, also after
  the host has switched to another one.

### Translation keys

The table lists every key with a German translation that can be copied into the dictionary of the
example above. The demo shows the terminology group in German with this table
(`demo/src/panel-i18n.js`), and the findings list and the markers with a second one
(`demo/src/diagnostics-i18n.js`); the texts of bpmn-js itself stay English there.

| Key | German |
| --- | --- |
| `Medical terminology` | Medizinische Terminologie |
| `Show MT badges` | MT-Badges anzeigen |
| `Show terminology as BPMN comments` | Terminologie als BPMN-Kommentare anzeigen |
| `{count} terminology annotation(s)` | {count} Terminologie-Annotation(en) |
| `No annotations yet.` | Noch keine Annotationen. |
| `+ Add annotation` | + Annotation hinzufügen |
| `Edit` | Bearbeiten |
| `Edit annotation` | Annotation bearbeiten |
| `Edit annotation {id}` | Annotation {id} bearbeiten |
| `Remove` | Entfernen |
| `Remove annotation` | Annotation entfernen |
| `Remove annotation {id}` | Annotation {id} entfernen |
| `ID` | ID |
| `Free text` | Freitext |
| `Description in natural language...` | Beschreibung in natürlicher Sprache ... |
| `Coding (optional)` | Kodierung (optional) |
| `Terminology` | Terminologie |
| `– select –` | – auswählen – |
| `Terminology servers (API)` | Terminologieserver (API) |
| `Installed terminology packages` | Installierte Terminologiepakete |
| `No terminology systems are available right now.` | Derzeit sind keine Terminologiesysteme verfügbar. |
| `Selected codings` | Ausgewählte Kodierungen |
| `Remove coding` | Kodierung entfernen |
| `Remove coding {code}` | Kodierung {code} entfernen |
| `Version unavailable` | Version nicht verfügbar |
| `Version unavailable: "{system} {version}" is not installed.` | Version nicht verfügbar: „{system} {version}“ ist nicht installiert. |
| `Search` | Suche |
| `Search (searching...)` | Suche (läuft ...) |
| `Enter term` | Suchbegriff eingeben |
| `Showing {count} results` | {count} Ergebnisse angezeigt |
| `Showing {count} of {total} results` | {count} von {total} Ergebnissen angezeigt |
| `Showing results {from}-{to} of {total}` | Ergebnisse {from}–{to} von {total} angezeigt |
| `No matching terminology concepts found.` | Keine passenden Konzepte gefunden. |
| `Enter at least {minLength} characters to search {providerName}.` | Mindestens {minLength} Zeichen eingeben, um in {providerName} zu suchen. |
| `The server found matches, but {providerName} hides every code on the first page of results. Add more words to narrow the search.` | Der Server hat Treffer gefunden, aber {providerName} blendet alle Codes der ersten Ergebnisseite aus. Weitere Wörter eingeben, um die Suche einzugrenzen. |
| `Select search results to add codings to this annotation.` | Suchergebnisse auswählen, um dieser Annotation Kodierungen hinzuzufügen. |
| `Press Tab or Enter to add an annotation (multiple entries allowed).` | Tab oder Enter drücken, um eine Annotation hinzuzufügen (mehrere Einträge möglich). |
| `To submit, press Tab in the empty search field.` | Zum Speichern im leeren Suchfeld Tab drücken. |
| `Save annotation` | Annotation speichern |
| `Save changes` | Änderungen speichern |
| `Cancel` | Abbrechen |
| `ID may only contain letters, numbers, dots, underscores, and hyphens.` | Die ID darf nur Buchstaben, Ziffern, Punkte, Unterstriche und Bindestriche enthalten. |
| `ID must be unique across the diagram.` | Die ID muss im gesamten Diagramm eindeutig sein. |
| `Please provide free text or at least one coding before saving.` | Vor dem Speichern bitte Freitext oder mindestens eine Kodierung angeben. |
| `Please select a coding from the search results or provide free text before saving.` | Vor dem Speichern bitte eine Kodierung aus den Suchergebnissen auswählen oder Freitext angeben. |
| `A terminology code with the same system and code is already used on this element.` | An diesem Element wird bereits ein Code mit demselben System und Code verwendet. |
| `This annotation no longer exists. Cancel and reopen the form.` | Diese Annotation existiert nicht mehr. Abbrechen und das Formular erneut öffnen. |
| `Please select a terminology first.` | Bitte zuerst eine Terminologie auswählen. |
| `No terminology registry configured (demo without live provider).` | Keine Terminologie-Registry konfiguriert (Demo ohne Live-Provider). |
| `The selected terminology` | Die ausgewählte Terminologie |
| `{providerName} denied access. Check the server credentials and permissions.` | {providerName} hat den Zugriff verweigert. Zugangsdaten und Berechtigungen des Servers prüfen. |
| `{providerName} could not answer this request (HTTP {status}). The configured value set or version may not exist on this server.` | {providerName} konnte diese Anfrage nicht beantworten (HTTP {status}). Das konfigurierte Value Set oder die Version ist auf diesem Server möglicherweise nicht vorhanden. |
| `{providerName} is currently unavailable (HTTP {status}). Please try again later.` | {providerName} ist derzeit nicht verfügbar (HTTP {status}). Bitte später erneut versuchen. |
| `{providerName} returned invalid terminology data. Check the server compatibility and try again.` | {providerName} hat ungültige Terminologiedaten geliefert. Kompatibilität des Servers prüfen und erneut versuchen. |
| `{providerName} redirected the search request. Use a redirect-free endpoint or a host-owned same-origin endpoint.` | {providerName} hat die Suchanfrage umgeleitet. Einen Endpunkt ohne Umleitung oder einen eigenen Endpunkt mit gleichem Ursprung verwenden. |
| `{providerName} did not respond in time. Please try again.` | {providerName} hat nicht rechtzeitig geantwortet. Bitte erneut versuchen. |
| `{providerName} could not be reached. Check your network connection and server URL.` | {providerName} ist nicht erreichbar. Netzwerkverbindung und Server-URL prüfen. |
| `Terminology server {host} could not be reached. Check your network connection and the server URL.` | Terminologieserver {host} ist nicht erreichbar. Netzwerkverbindung und Server-URL prüfen. |
| `Terminology server {host} did not respond in time. Try again later.` | Terminologieserver {host} hat nicht rechtzeitig geantwortet. Später erneut versuchen. |
| `Terminology server {host} is currently unavailable. Try again later.` | Terminologieserver {host} ist derzeit nicht verfügbar. Später erneut versuchen. |
| `Terminology server {host} denied access. Check the server credentials and permissions.` | Terminologieserver {host} hat den Zugriff verweigert. Zugangsdaten und Berechtigungen des Servers prüfen. |
| `Terminology server {host} redirected the request. Configure a redirect-free endpoint.` | Terminologieserver {host} hat die Anfrage umgeleitet. Einen Endpunkt ohne Umleitung konfigurieren. |
| `Terminology server {host} returned invalid terminology data. Check the server compatibility.` | Terminologieserver {host} hat ungültige Terminologiedaten geliefert. Kompatibilität des Servers prüfen. |
| `Dismiss` | Ausblenden |

## Known limitations

- The list requests at most 15 search results and has no paging control.
- By default there is no editor for boundary events, call activities, pools, lanes, groups and
  message flows. Add them with [`includeTypes`](#options), for example
  `['bpmn:BoundaryEvent', 'bpmn:CallActivity']`.
- A minimal application with the default configuration has about 9.2 MB of JavaScript (1.6 MB
  with gzip), mostly the bundled HL7 code systems. Measured with the code of
  [Integration](#integration) and Vite 8.
- Generated comments can be switched only in a modeler, not in a viewer.
- If you save a diagram with visible comments, the space inserted for them stays when you open it
  again ([What switching off restores](#what-switching-off-restores)).

Report other limits in the
[issue tracker](https://github.com/forschungsgruppe-digital-health/bpmn-extension-medical-terminology/issues).
