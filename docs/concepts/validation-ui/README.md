# Validierungshinweise im bpmn-js-Editor – Recherche

Stand: 26.11.2026. Geprüft gegen die veröffentlichten npm-Tarballs, den Quellcode
im Workspace (`node_modules`) und die GitHub-Repositories der Projekte. Aussagen,
die nur aus dem Quellcode abgeleitet und nicht per Test gemessen sind, tragen den
Vermerk *(Code-Lektüre)*.

## Kurzfazit

Es gibt keine eigenständige, herstellerneutrale Bibliothek, die Erfassung,
Bündelung und Anzeige von Fehlern, Warnungen und Hinweisen für bpmn-js komplett
abdeckt. Das bpmn.io-Ökosystem liefert aber alle Bausteine dafür.

| Ebene | Baustein | Leistung |
|---|---|---|
| Regeln | `bpmnlint` 12.2.0 | Regel-Engine mit den Kategorien `error`, `warn`, `info`. Reports tragen beliebige Zusatzdaten (`path`, `data`, …). |
| Canvas | `bpmn-js-bpmnlint` 0.25.0 | Overlay je Element, Zähl-Button, Ereignis `linting.completed`. |
| Eigenschaftenpanel | `@bpmn-io/properties-panel` ≥ 3.56.0 | Diagnostics-API mit Schweregrad, Meldung und optionaler Aktion (z. B. Schnellkorrektur). |
| Befund → Feld | `bpmn-js-properties-panel` ≥ 5.63.0 | `PropertiesProvider#getEntryId(element, path)` bildet moddle-Pfade auf Einträge ab. |
| Verdrahtung | `@camunda/linting/modeler` 4.4.0 | Marker am Element, Klick → Auswahl → Feld, `propertiesPanel.setDiagnostics`. |
| Parser | bpmn-moddle / moddle-xml | Import-Warnungen über `import.done`. |

Am nächsten an einer Komplettlösung ist `@camunda/linting`. Dessen Linter
arbeitet aber nur mit Camunda-Diagrammen, und das Paket zieht Camunda-spezifische
Abhängigkeiten nach. Eine Problemliste (alle Befunde des Diagramms, Klick
navigiert zum Element) existiert nur in der Camunda-Modeler-Anwendung, nicht als
Bibliothek.

Darstellung, Einbettung und die Frage nach einer eigenen Extension behandelt
[presentation-and-extension.md](./presentation-and-extension.md).

## 1. Ausgangslage im Repository

- `extension/lint/bpmnlint-plugin-terminology` enthält die Regel
  `annotation-requires-id` (Kategorie `error`). Sie läuft nur über die CLI
  (`npm run lint:bpmn`), nicht im Editor. Die Regel meldet `node.id` ohne `path`.
- `usePropertiesPanelErrors` und `PropertiesPanelErrorEntry` publizieren lokale
  Fehler über `propertiesPanel.setErrors` und lesen sie über `useErrors` und
  `useError`.
- `TERMINOLOGY_ERROR_EVENT` (`medicalTerminology.error`) meldet Such- und
  Anfragefehler über den EventBus.
- moddle-Roundtrip und XSD-Prüfung laufen nur in `tools/` (CLI und CI).
- Installiert im Workspace-Root: bpmn-js 18.14.0, diagram-js 15.11.0,
  bpmn-js-properties-panel 5.53.0, @bpmn-io/properties-panel 3.40.6,
  bpmnlint 11.12.1. Peer-Ranges der Extension: bpmn-js `>=15.0.0`,
  bpmn-js-properties-panel `>=5.0.0`, @bpmn-io/properties-panel `>=3.0.0`.

## 2. Bausteine im Detail

### 2.1 bpmnlint – Regel-Engine

- Aktuell 12.2.0 (MIT). 12.0.0 verlangt Node 24 und baut auf
  `@bpmn-io/lint-core` auf, das bpmnlint und dmnlint gemeinsam nutzen. Das Repo
  verwendet 11.12.1 und deklariert bereits `node >=24`.
- Kategorien: `off`, `warn`, `error`, `info`. Wirft eine Regel eine Ausnahme,
  erscheint der Befund als `rule-error`.
- `reporter.report(id, message, pathOrData)` akzeptiert als drittes Argument ein
  Pfad-Array oder ein Objekt. Objektfelder wie `path`, `data` oder
  `propertiesPanel` landen unverändert im Report. Der Linter ergänzt `category`
  und `meta` aus `rule.meta` (z. B. `meta.documentation.url`).
- Regeln laufen synchron im Traversal (`check(node, reporter)`). Asynchrone
  Prüfungen wie `TerminologyRegistry#validate(code)` gegen einen
  Terminologieserver lassen sich in einer Regel nicht ausführen *(Code-Lektüre)*.
- Für den Browser wird die Konfiguration gepackt: `rollup-plugin-bpmnlint`,
  `bpmnlint-loader` (Webpack) oder `bpmnlint-pack-config`. Die moddle-Erweiterung
  ist im Browser nicht zusätzlich anzugeben, weil bpmn-js-bpmnlint die bereits
  geparsten Definitions des Modelers prüft (`bpmnjs.getDefinitions()`).
- `bpmnlint-playground` dient zum Entwickeln von Regeln mit Live-Feedback.

### 2.2 bpmn-js-bpmnlint – Anzeige im Canvas

- 0.25.0 (MIT, 14.10.2026). Der Build ist byte-identisch mit 0.24.0 (md5
  geprüft). 0.25.0 verschärft nur die Peer-Ranges auf bpmn-js `>= 18.30` und
  diagram-js `>= 15.27`. 0.24.0 deklariert `*`. Mit der installierten bpmn-js
  18.14.0 passt deshalb 0.24.0 ohne Peer-Konflikt, oder bpmn-js wird angehoben.
- Linting läuft bei `import.done`, `elements.changed`, `linting.configChanged`
  und `linting.toggle`. Änderungen über das Eigenschaftenpanel lösen also ein
  erneutes Linting aus.
- Anzeige: Overlay je Element mit Icon (Fehler, Warnung, Info) und Dropdown mit
  Meldung, Regelname und Dokumentationslink. Toggle-Button im Canvas mit Zählern
  („{errors} Errors, {warnings} Warnings“). Editor-Aktion `toggleLinting`.
  Meldungen laufen durch `translate`.
- Befunde für Elemente ohne Shape (z. B. `bpmn:Process` in einer Kollaboration)
  hängt das Modul an den Participant oder das Root-Element und zeigt sie als
  „Issues for child elements“ mit der Original-ID.
- `linting.completed` liefert alle Befunde gruppiert nach Element-ID. Darauf lässt
  sich eine eigene Problemliste aufbauen.
- Keine Anbindung an das Eigenschaftenpanel und keine Navigation per Klick.

### 2.3 Diagnostics-API im Eigenschaftenpanel

`@bpmn-io/properties-panel` ab 3.56.0 (29.09.2026, ermittelt per Vergleich der
Tarballs 3.55.0 und 3.56.0):

- Ereignis `propertiesPanel.setDiagnostics` mit
  `{ diagnostics: { [entryId]: Diagnostic | Diagnostic[] } }`.
- `Diagnostic = { severity: 'error' | 'warning' | 'info', message?, action? }`.
  `action = { label, ariaLabel?, tooltip?, onClick }` rendert einen Button an der
  Meldung, etwa für eine Schnellkorrektur.
- Hooks `useDiagnostics(id)` und `useAllDiagnostics()`, Komponente
  `DiagnosticMessage`. Gruppen- und Listen-Badges zeigen den höchsten
  Schweregrad ihrer Einträge. Fehler setzen `has-error`, Warnungen `has-warning`,
  Infos markieren den Eintrag nicht.
- `validate` an Standard-Einträgen darf einen String oder ein `Diagnostic`
  zurückgeben.
- `propertiesPanel.setErrors`, `useError` und `useErrors` sind deprecated.
  `setErrors` wird intern in Diagnostics der Schwere `error` übersetzt.
- Beide Ereignisse ersetzen die komplette Diagnostics-Map. Mehrere Quellen werden
  nicht zusammengeführt.

`bpmn-js-properties-panel` ab 5.63.0 (29.07.2026, ermittelt per Vergleich der
Tarballs 5.62.0 und 5.63.0):

- `PropertiesProvider#getEntryId(element, path)` und
  `propertiesPanel.getEntryId(element, path)`. Der Renderer fragt die Provider in
  umgekehrter Render-Reihenfolge. Ein Provider kann damit einen moddle-Pfad aus
  einem Lint-Report auf den Eintrag abbilden, der diesen Pfad bearbeitet.
- `propertiesPanel.showEntry` (`{ id, focus }`) öffnet und fokussiert einen
  Eintrag.

### 2.4 @camunda/linting – fertige Verdrahtung

- 4.4.0 (MIT, Camunda). Zwei Teile: `Linter` und das Modul
  `@camunda/linting/modeler`.
- `Linter` liefert ein leeres Ergebnis, wenn `modeler:executionPlatform` oder
  `modeler:executionPlatformVersion` fehlt. Er ist damit nur für Camunda-7/8-
  Diagramme brauchbar.
- Das Modeler-Modul ist von diesem Linter entkoppelt. `linting.setErrors(reports)`
  nimmt beliebige bpmnlint-artige Reports an. Das Modul
  - zeichnet Severity-Marker am Element, aber nicht am Root-Element,
  - selektiert bei Klick das Element, scrollt dorthin und feuert
    `propertiesPanel.showEntry`,
  - feuert bei jeder Auswahländerung `propertiesPanel.setDiagnostics` für das
    gewählte Element,
  - ermittelt den Eintrag aus `report.propertiesPanel.entryIds` (Vorrang) oder
    über `report.path`/`report.paths` und `propertiesPanel.getEntryId`.
- Seit 4.1.0 erscheinen auch Warnungen und Infos im Panel. Voraussetzung ist
  `@bpmn-io/properties-panel` ≥ 3.56.0.
- Einschränkungen: Das Paket bringt `bpmnlint-plugin-camunda-compat`,
  `zeebe-bpmn-moddle`, `camunda-bpmn-moddle` und `modeler-moddle` als
  Abhängigkeiten mit. Die Meldungsaufbereitung ist auf Camunda-Felder
  zugeschnitten und fällt für andere Reports auf `report.message` zurück. Es gibt
  weder Zähl-Button noch Problemliste. Der Service heißt wie bei
  bpmn-js-bpmnlint `linting`, beide Module schließen sich gegenseitig aus
  *(Code-Lektüre)*.

### 2.5 Import-Warnungen aus moddle

- bpmn-moddle liest mit `lax: true`. Unlesbare Inhalte („unparsable content …
  detected“) und unaufgelöste Referenzen („unresolved reference <id>“) werden zu
  Warnungen statt zu Abbrüchen.
- bpmn-js liefert diese Warnungen in `importXML()` und im Ereignis `import.done`
  (`warnings`). Warnungen mit `element` lassen sich einem Element zuordnen, reine
  Parserwarnungen nur dem Diagramm.
- Für die `mt:`-Erweiterung ist das im Editor die einzige Quelle für Strukturfehler
  unterhalb der Regel-Ebene. Eine XSD-Prüfung im Browser wäre mit `xmllint-wasm`
  (5.3.0, MIT) denkbar. Das ist nicht erprobt.

### 2.6 Weitere Funde

| Paket / Projekt | Bewertung |
|---|---|
| `camunda-modeler-linter-plugin` 0.6.0 | bpmn-js-bpmnlint als Plugin für die Camunda-Desktop-App. Für eingebettetes bpmn-js nicht nötig. |
| Camunda Modeler, Problems-Panel | Teil der Anwendung, keine Bibliothek. Vorbild für eine Problemliste. |
| `bpmnlint-plugin-custom-messages` 1.0.1 (2022) | Zwei Regeln melden `customErrorMessage` und `customWarningMessage` am Business-Objekt. Zeigt das Muster, extern ermittelte Befunde in die Lint-Anzeige einzuspeisen. Nicht als Abhängigkeit empfohlen. |
| `@bpmn-io/feel-lint` 3.2.0 | CodeMirror-Linting für FEEL-Ausdrücke. Für `mt:` nicht relevant. |

## 3. Abgleich mit dem Repository

1. `usePropertiesPanelErrors` nutzt die deprecated API. Mit
   @bpmn-io/properties-panel ≥ 3.56.0, das der Peer-Range `>=3.0.0` zulässt, gilt:
   Publiziert der Hook über `setErrors`, ersetzt das Panel alle Diagnostics durch
   reine Fehler. Warnungen und Infos anderer Quellen gehen verloren. Der Hook
   hört außerdem nur auf `setErrors` und bemerkt `setDiagnostics` anderer Quellen
   erst beim nächsten Render *(Code-Lektüre, nicht per Test gemessen)*.
2. Umgekehrt überschreibt ein Host mit `@camunda/linting/modeler` bei jeder
   Auswahländerung die Map und damit die vom Hook publizierten Fehler
   *(Code-Lektüre)*.
3. Die Lint-Regel meldet keinen `path`. Ein Klick auf den Befund kann deshalb
   nicht gezielt zum `mt:`-Eintrag führen.
4. Die Entry-IDs sind nicht je Annotation eindeutig. `annotation-id`,
   `annotation-search` und `annotation-form` gelten für das gerade geöffnete
   Formular. Ein Befund zu Annotation *j* lässt sich nur auf
   `medical-terminology` (Listeneintrag) abbilden, solange es keine indexierten
   IDs gibt.
5. Das Lint-Plugin ist privat (`"private": true`) und CommonJS. Hosts können die
   `mt:`-Regeln im Editor nur nutzen, wenn die Regeln als gepackte Konfiguration
   oder als eigenes Paket veröffentlicht werden. Das berührt Entscheidung D3
   (ein veröffentlichtes Paket) und bräuchte einen ADR.

## 4. Empfehlung

Herstellerneutral und in Schritten:

| Schritt | Inhalt | Ort | Voraussetzung |
|---|---|---|---|
| 1 | `usePropertiesPanelErrors` durch einen Diagnostics-Hook ersetzen, der Schweregrade transportiert. `TerminologyPropertiesProvider#getEntryId` implementieren. | `extension/` | Peer-Ranges `@bpmn-io/properties-panel >= 3.56.0`, `bpmn-js-properties-panel >= 5.63.0` |
| 2 | Regeln melden `path` und optional `propertiesPanel.entryIds`. `info`-Regeln für Hinweise ergänzen. Konfiguration packen. | `extension/lint/` | Entscheidung zur Veröffentlichung (ADR) |
| 3 | bpmn-js-bpmnlint für Overlays. Kleine Problemliste auf `linting.completed`. Klick → `selection.select`, `canvas.scrollToElement`, `propertiesPanel.showEntry`. | `demo/` bzw. Host | bpmn-js-bpmnlint 0.24.0 oder bpmn-js ≥ 18.30 |
| 4 | Ein Aggregator-Service sammelt Befunde je Quelle (bpmnlint, Import-Warnungen, asynchrone Terminologieprüfung, lokale Feldvalidierung) und ist der einzige Absender von `propertiesPanel.setDiagnostics`. Die Extension liefert ihre Befunde per Ereignis zu, statt die Map selbst zu ersetzen. | Extension (optional abschaltbar) oder Host | Schritte 1–2 |

Schritt 4 löst die Kollisionen aus Abschnitt 3. Die asynchrone Terminologieprüfung
gehört als eigene Quelle in den Aggregator, weil bpmnlint-Regeln synchron laufen.

Alternative zu den Schritten 3 und 4: `@camunda/linting/modeler` mit eigenen
Reports. Das spart die Verdrahtung, bindet aber Camunda-Abhängigkeiten ein und
läuft der herstellerneutralen Ausrichtung zuwider.

### Skizzen

Regel mit Pfad (Ausschnitt):

```js
reporter.report(node.id, 'mt:Annotation requires a non-empty valid "id" attribute', {
  path: [ 'extensionElements', 'values', valueIndex, 'values', annotationIndex, 'id' ],
  propertiesPanel: { entryIds: [ 'medical-terminology' ] }
});
```

Zuordnung im Provider:

```js
TerminologyPropertiesProvider.prototype.getEntryId = function (element, path) {
  const [ first, , valueIndex ] = path;

  if (first !== 'extensionElements') {
    return null;
  }

  const value = element.businessObject.extensionElements?.values?.[valueIndex];

  return is(value, 'mt:Annotations') ? MEDICAL_TERMINOLOGY_ENTRY_ID : null;
};
```

Hinweis mit Aktion:

```js
eventBus.fire('propertiesPanel.setDiagnostics', {
  diagnostics: {
    'medical-terminology': [ {
      severity: 'warning',
      message: 'Code is marked inactive by the terminology server.',
      action: { label: 'Use successor', onClick: () => { /* modeling command */ } }
    } ]
  }
});
```

## 5. Offen und nicht verifiziert

- Zusammenspiel von `rollup-plugin-bpmnlint` mit Vite.
- Kollisionsverhalten der Diagnostics-Map im Demo (Test fehlt).
- `xmllint-wasm` im Browser mit BPMN-XSD und `schema/medical-terminology.xsd`.
- Migrationsaufwand bpmnlint 11 → 12 für das Lint-Plugin.

## Quellen

- bpmn-js-bpmnlint 0.25.0 und 0.24.0, npm-Tarballs, `dist/index.esm.js` (Ereignisse Z. 77–84, Fallback für Elemente ohne Shape Z. 164–191, `linting.completed` Z. 288–290, Button Z. 510–593); <https://github.com/bpmn-io/bpmn-js-bpmnlint>
- bpmnlint 12.2.0, npm-Tarball; CHANGELOG <https://github.com/bpmn-io/bpmnlint/blob/main/CHANGELOG.md>
- @bpmn-io/lint-core 0.1.1, `lib/test-rule.js` (`Reporter#report`), `lib/linter.js` (`applyRule`, Kategorien)
- @bpmn-io/properties-panel 3.60.2, `dist/index.esm.js` (Typen Z. 630–700, Hooks Z. 804–925, Ereignisse Z. 1502–1513, Normalisierung Z. 1592–1638); Bisektion 3.55.0/3.56.0; <https://github.com/bpmn-io/properties-panel>
- bpmn-js-properties-panel 5.65.4, `dist/index.esm.js` (`getEntryId` Z. 1776–1798); Bisektion 5.62.0/5.63.0
- @camunda/linting 4.4.0, `lib/modeler/Linting.js`, `lib/modeler/LintingAnnotations.js`, `lib/utils/properties-panel.js`, `lib/Linter.js`; CHANGELOG <https://github.com/camunda/linting/blob/main/CHANGELOG.md>
- bpmn-moddle 10.0.0 `dist/index.esm.js` Z. 55; moddle-xml 12.0.0 `dist/index.js` Z. 695–760; bpmn-js 18.14.0 `lib/BaseViewer.js` Z. 226–279 (jeweils im Workspace installiert)
- npm-Registry-Metadaten (Version, Lizenz, Peer-Abhängigkeiten) per `npm view`, abgerufen am 26.11.2026
- Forum: <https://forum.bpmn.io/t/how-to-get-a-list-of-validation-errors-from-bpmn-js-properties-panel/7867>; <https://forum.bpmn.io/t/linting-and-properties-panel/14970>; <https://forum.bpmn.io/t/create-separate-lett-panel-on-camunda-modeler-push-custom-error-messages-through-plugins/11311>
- <https://www.npmjs.com/package/bpmnlint-plugin-custom-messages>
