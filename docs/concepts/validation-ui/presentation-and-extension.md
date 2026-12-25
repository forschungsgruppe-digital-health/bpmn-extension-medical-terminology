# Darstellung und Einbettung von Befunden – auch außerhalb der Modellvalidierung

Stand: 26.11.2026. Ergänzt [README.md](./README.md) in diesem Ordner. Geprüft gegen
die npm-Tarballs der genannten Pakete, den Repository-Code und die verlinkten
Richtlinien. Aussagen, die nur aus dem Quellcode abgeleitet und nicht per Test
gemessen sind, tragen den Vermerk *(Code-Lektüre)*.

## Kurzfazit

- bpmn.io hat keine eigene Richtlinie für Meldungen. Verbindlich sind die
  Design-Tokens aus `@bpmn-io/theme` und die Muster, die Eigenschaftenpanel und
  Linting bereits umsetzen. Für die Wahl des Meldungstyps eignen sich das
  Notification-Pattern von Carbon und die Error-Message-Guidelines der Nielsen
  Norman Group. Für Barrierefreiheit gilt WCAG 2.2.
- diagram-js und bpmn-js haben keinen Benachrichtigungs- oder Statusdienst.
  Meldungen ohne Elementbezug (Server nicht erreichbar, Zertifikat abgelehnt,
  Konfiguration ungültig) brauchen deshalb einen eigenen Kanal.
- Eigene Extension: Ja zu einem gemeinsamen Befund-Vertrag mit einem Aggregator.
  Nein zu einem eigenen Paket zum jetzigen Zeitpunkt. Der Aggregator entsteht
  zuerst als abgegrenztes Modul in dieser Extension und wird ausgelagert, sobald
  ein zweiter realer Konsument existiert.

## 1. Bestand

### 1.1 bpmn.io

| Baustein | Befund | Konsequenz |
|---|---|---|
| `@bpmn-io/theme` 0.3.0 | Semantische Tokens `--bio-danger*`, `--bio-warning*`, `--bio-info*`, `--bio-success`, dazu Marker-Tokens `--bio-*-marker` und Fokusringe je Schweregrad. Libraries kopieren die Tokens auf `.bio-theme-parent`. `bpmn-io-theme-validate` prüft Kopien auf Drift. | Gemeinsame Farbsprache für alle bpmn.io-Komponenten. Themes erreichen nur, wer die Tokens nutzt. |
| Marker-Regel im Theme | Ein Marker muss allein über die Farbe erkennbar sein (3:1) und ein helles Glyph tragen. Statusfarben müssen nur neben einem Label funktionieren. | Canvas-Marker immer mit Glyph, nie nur Farbfläche. |
| `@bpmn-io/properties-panel` 3.60.2 | Liest die Tokens (`--text-warning-color`, `--input-warning-*`, `--warning-badge-*`, `--error-badge-*`). Diagnostics mit Schweregrad und genau einer optionalen Aktion. | Eigene Panel-Einträge erben die Darstellung, wenn sie die Diagnostics-API nutzen. |
| diagram-js 15.30.1 | Module `overlays`, `tooltips`, `hover-tooltip`. Kein Modul für Benachrichtigungen, Banner oder Status. `aria-live`/`role` nur im Popup-Menü. | Anwendungsweite Meldungen liegen außerhalb von diagram-js. |
| bpmn-js-bpmnlint 0.25.0, `@camunda/linting` 4.4.0 | Overlays ohne `role`- oder `aria-*`-Attribute *(Code-Lektüre)*. | Canvas-Marker sind für Screenreader und Tastatur nicht erreichbar. Eine Befundliste ist die zugängliche Alternative. |
| Camunda Modeler | Problems-Panel für diagrammbezogenes Linting. Für andere Meldungen verweist das Team auf `log` und `displayNotification` der Plugin-API. | Bewährte Trennung: Diagrammbefunde in die Liste, Anwendungsereignisse in Benachrichtigungen. |

### 1.2 Repository

- Suchfehler erscheinen inline am Suchfeld. Zusätzlich feuert die Extension
  `medicalTerminology.error` mit dem strukturierten `TerminologyRequestError`
  (`kind`: `network`, `timeout`, `aborted`, `redirect`, `authorization`,
  `server`, `data`). Laut README schreibt die Extension bewusst keine
  Toast-Implementierung vor. Der Host entscheidet.
- Fehler werden nach Korrektur oder erfolgreichem Retry entfernt.
- Demo: Banner mit `role="note"`, Lizenzdialog als Modal (`role="dialog"`,
  `aria-modal="true"`) mit Ablehnen/Akzeptieren.
- Versionshinweis `⚠` mit `role="img"` und `aria-label="Version unavailable"`.
- Warnfarben sind Literale (`--term-panel-warning: #8a6500`,
  `--term-panel-warning-surface: #fff3cd`) statt `--bio-*`-Tokens.
- arc42 10.3 nennt ausdrücklich keine Ziele für Barrierefreiheit des Panels.

## 2. Leitlinien

| Nr. | Leitlinie | Begründung | Quelle |
|---|---|---|---|
| L1 | Drei Schweregrade für Befunde: `error`, `warning`, `info`. `success` nur für Bestätigungen. | Deckt sich mit bpmnlint, Panel-Diagnostics und Carbon. Ein Vokabular für alle Quellen. | bpmnlint, properties-panel, Carbon |
| L2 | Nie nur Farbe. Immer Icon und Text, Marker mit Glyph. | Farbfehlsichtigkeit, WCAG 1.4.1. | NN/g, `@bpmn-io/theme` |
| L3 | Meldung nah an der Ursache. Feld vor Element vor Diagramm vor Anwendung. Eine Übersicht ergänzt, ersetzt aber nicht. | Nähe erleichtert die Zuordnung. | NN/g |
| L4 | Der Auslöser bestimmt den Ort. Aufgabenbezogene Meldungen (Folge einer Nutzeraktion) erscheinen im Arbeitsbereich. Systembezogene Meldungen (Verbindung, Wartung, Sitzung) brauchen mehr Kontext und einen anwendungsweiten Kanal. | Systemmeldungen haben oft nichts mit der laufenden Aufgabe zu tun. | Carbon |
| L5 | Kritisches nie automatisch ausblenden. Befunde bleiben bis zur Behebung. | Manche Nutzer brauchen mehr Zeit. | Carbon |
| L6 | Höchstens eine Aktion pro Meldung. | Entspricht Carbon und dem `Diagnostic.action` des Panels. | Carbon, properties-panel |
| L7 | Modale Dialoge nur für Blockierendes, etwa eine Lizenzzustimmung. | Modals unterbrechen die Aufgabe. | Carbon |
| L8 | Text: was passiert ist, warum, was zu tun ist. Ohne Schuldzuweisung. Technik (Host, HTTP-Status) als Detail. | Verständlich und lösungsorientiert. | NN/g |
| L9 | Statusänderungen ohne Fokuswechsel über `role="status"` ansagen. `role="alert"` nur für Dringendes. | WCAG 4.1.3 (AA). | W3C |
| L10 | Gleiche Ursache nur einmal zeigen (Schlüssel aus Quelle, Art, Host). Nach Erfolg entfernen. | Verhindert Meldungsfluten bei Netzfehlern. Das Repo entfernt Suchfehler bereits nach Erfolg. | Repo, Carbon |
| L11 | Farben über `--bio-*`-Tokens, Drift per `bpmn-io-theme-validate` prüfen. | Themes greifen, Darstellung bleibt konsistent mit bpmn.io. | `@bpmn-io/theme` |

## 3. Darstellungsmatrix

| Befundart | Beispiel | Bezug | Primärer Ort | Ergänzend | Schwere | Lebensdauer |
|---|---|---|---|---|---|---|
| Feldvalidierung | ungültige Annotation-ID | Eintrag | Panel-Diagnostic am Feld | – | error | bis korrigiert |
| Modellregel | `mt:Annotation` ohne ID nach Import | Element | Canvas-Marker | Panel-Eintrag, Befundliste | error, warning, info | bis behoben |
| Asynchrone Fachprüfung | Code inaktiv, Version nicht verfügbar | Element, Eintrag | Panel-Diagnostic, ggf. mit Aktion „Nachfolger übernehmen“ | Canvas-Marker, Befundliste | warning, info | bis zur nächsten Prüfung, mit Prüfzeitpunkt |
| Anfragefehler bei Nutzeraktion | Suche: Timeout, HTTP 404 | Eintrag | inline am Suchfeld | Ereignis an den Host | error | bis Erfolg oder neue Suche |
| Systemstatus | Terminologieserver nicht erreichbar, mTLS-Verbindung abgelehnt, Konfiguration ungültig | Anwendung | Host: Banner oder Benachrichtigungsliste | einmaliger Hinweis am Terminologie-Eintrag im Panel | warning, error | bis der Zustand behoben ist, entdoppelt |
| Import- und Parserwarnung | unlesbarer `mt:`-Inhalt, unaufgelöste Referenz | Diagramm, Element | Befundliste | ein Toast nach dem Import („3 Warnungen“) | warning | bis zum nächsten Import |
| Rechtlicher Hinweis | Lizenzbedingungen | Anwendung | Modal nur für die Zustimmung, sonst Callout | – | info | bis bestätigt |
| Bestätigung | Kommentare neu erzeugt | Aktion | keine Meldung oder kurzer Toast | – | success | automatisch |

## 4. Einbettung: wer rendert was

```mermaid
flowchart LR
  subgraph Quellen
    L[bpmnlint<br/>linting.completed]
    I[Import<br/>import.done]
    T[Terminologie<br/>async validate, Requests]
    F[Feldvalidierung]
  end
  A[Aggregator<br/>Befund-Vertrag]
  L --> A
  I --> A
  T --> A
  F --> A
  A -->|Eintrag| P[Panel<br/>propertiesPanel.setDiagnostics]
  A -->|Element| O[Canvas-Overlays]
  A -->|Diagramm| B[Befundliste]
  A -->|Anwendung| H[Host<br/>Toast, Banner, Camunda displayNotification]
```

- Die Extension produziert Befunde und rendert nur dort, wo ihr die Fläche
  gehört: eigene Panel-Einträge über die Diagnostics-API und optional
  Canvas-Marker.
- Anwendungsweite Kanäle (Toast, Banner, Benachrichtigungsliste, Problems-Panel
  im Camunda Modeler) gehören dem Host. Die Extension liefert Ereignisse und
  Zustand. Das setzt die bestehende README-Entscheidung fort.
- Befundliste und Statuszeile können als abschaltbare Standard-Renderer
  mitkommen. Die Befundliste ist zugleich die zugängliche Alternative zu den
  Canvas-Markern.

Skizze der Einbettung: [sketch-editor.png](./sketch-editor.png), Board
„Befund-Anzeige bpmn.io (Skizze)“: <https://miro.com/app/board/uXjVEJNEqm0=/>

## 5. Eigene Extension?

### 5.1 Abwägung

| Für eine eigene Extension | Gegen eine eigene Extension (jetzt) |
|---|---|
| `propertiesPanel.setDiagnostics` ersetzt die komplette Map. Mehrere Produzenten überschreiben sich. Ein einziger Absender ist technisch nötig. | Die Upstream-APIs sind jung: Diagnostics seit @bpmn-io/properties-panel 3.56.0 (29.09.2026), `getEntryId` seit bpmn-js-properties-panel 5.63.0 (29.07.2026). Ein Wrapper müsste mitziehen. |
| bpmn.io hat keinen Kanal für Meldungen ohne Elementbezug. | Fremde Extensions übernehmen einen eigenen Vertrag kaum. Realistische Konsumenten sind nur eigene Extensions. |
| Einheitliche Darstellung und Barrierefreiheit einmal statt je Extension. | Hosts haben eigene Benachrichtigungssysteme. Eine Extension, die selbst Toasts rendert, doppelt oder kollidiert. |
| Quellen ohne Regel-Engine (asynchrone Prüfung, Import, Requests) brauchen ohnehin einen Sammelpunkt, weil bpmnlint-Regeln synchron laufen. | Ein zweites Paket berührt Entscheidung D3 (ein veröffentlichtes Paket) und braucht Release-, Doku- und Versionspflege. |

### 5.2 Optionen

| Option | Inhalt | Bewertung |
|---|---|---|
| A – Status quo | Ereignisse an den Host, `setErrors` im Panel | Löst die Kollision nicht. Warnungen und Infos gehen ab Panel 3.56 verloren. |
| B – internes Modul | `extension/src/diagnostics/` mit eigenem Vertrag, ohne Import aus Terminologie-Code, Export über Subpfad `./diagnostics` | **Empfohlen.** Bleibt ein Paket, löst die Kollision, bereitet die Auslagerung vor. |
| C – eigenes Paket | z. B. `bpmn-js-diagnostics` (Arbeitstitel) für mehrere Extensions | Sinnvoll, sobald die Kriterien in 5.3 erfüllt sind. |

### 5.3 Kriterien für die Auslagerung (Option C)

1. Ein zweiter realer Konsument existiert, nicht nur ein geplanter.
2. Die Diagnostics-API von bpmn.io blieb über mehrere Minor-Releases unverändert.
3. Der Vertrag hat sich in Option B ohne Bruch bewährt.
4. Ein ADR dokumentiert die Abweichung von D3.

### 5.4 Vertragsskizze

```js
/**
 * @typedef {'error' | 'warning' | 'info'} Severity
 *
 * @typedef {
 *   | { type: 'entry', elementId: string, entryId: string }
 *   | { type: 'element', elementId: string }
 *   | { type: 'diagram' }
 *   | { type: 'application' }
 * } Scope
 *
 * @typedef {Object} Finding
 * @property {string} key        stable dedupe key, e.g. 'terminology:network:tx.example.org'
 * @property {string} source     e.g. 'bpmnlint', 'import', 'medical-terminology'
 * @property {Severity} severity
 * @property {Scope} scope
 * @property {string} message    translated, user-facing
 * @property {string} [detail]   technical detail such as host or HTTP status
 * @property {{ label: string, onClick: () => void }} [action]
 * @property {number} [checkedAt]
 */

// Service API
diagnostics.set(source, findings);   // replaces all findings of one source
diagnostics.clear(source);
diagnostics.getAll();

// Events
// 'diagnostics.changed'  { findings }          -> overlays, list, host adapters
// 'diagnostics.notify'   { finding }           -> host channel for scope 'application'
```

Grundsätze:

- Der Aggregator ist der einzige Absender von `propertiesPanel.setDiagnostics`.
  Er berechnet die Map bei `selection.changed` und `diagnostics.changed` für das
  gewählte Element.
- Quellen-Adapter sind dünn: bpmnlint über `linting.completed`, Import über
  `import.done`, Terminologie über eigene Aufrufe.
- Senken-Adapter sind austauschbar: Panel, Overlays, Befundliste, Host. Für den
  Camunda Modeler genügt ein Client-Plugin, das `diagnostics.notify` auf
  `displayNotification` abbildet.
- Ein Host, der selbst `setDiagnostics` besitzt, schaltet den Panel-Adapter ab
  und konsumiert `diagnostics.changed`.

## 6. Nächste Schritte

| Schritt | Ort | Entscheidung durch Menschen |
|---|---|---|
| ADR „Befund-Vertrag und Aggregator“ (Status: vorgeschlagen) | `docs/adr/` | ja |
| Ziel für Barrierefreiheit festlegen, z. B. WCAG 2.2 AA | arc42 10.3 | ja |
| Warnfarben auf `--bio-warning-text` und `--bio-warning-surface` umstellen, `bpmn-io-theme-validate` in `verify` aufnehmen | `properties-panel.css`, `package.json` | nein |
| Befundliste als zugängliche Alternative zu Canvas-Markern | Demo, später Modul | nein |

## 7. Offen und nicht verifiziert

- Wie mTLS-Fehler im Browser bei `fetch` ankommen und auf `TerminologyRequestError.kind` abgebildet werden. Davon hängt ab, ob die Matrix Zertifikatsprobleme von Netzfehlern unterscheiden kann.
- Kontrast der heutigen Literale gegenüber den `--bio-*`-Werten (nicht gemessen).
- Ob bpmn.io einen eigenen Aggregator plant (keine Hinweise gefunden).

## Quellen

- `@bpmn-io/theme` 0.3.0, npm-Tarball, `README.md` und `assets/theme.css` (Tokens Z. 59–103); <https://github.com/bpmn-io/themes>
- `@bpmn-io/properties-panel` 3.60.2, `dist/assets/properties-panel.css` (Z. 30–148) und `dist/index.esm.js` (Diagnostics, Z. 630–700 und 1502–1513)
- diagram-js 15.30.1, npm-Tarball, `lib/features/*`
- bpmn-js-bpmnlint 0.25.0 `dist/index.esm.js`; `@camunda/linting` 4.4.0 `lib/modeler/*.js`
- Carbon Design System, Notification-Pattern: <https://carbondesignsystem.com/patterns/notification-pattern>; Notification Usage: <https://carbondesignsystem.com/components/notification/usage/>
- Nielsen Norman Group, Error-Message Guidelines: <https://www.nngroup.com/articles/error-message-guidelines/>
- W3C, Understanding SC 4.1.3 Status Messages: <https://www.w3.org/WAI/WCAG21/Understanding/status-messages>
- Forum bpmn.io zur Trennung von Problems-Panel und Benachrichtigungen: <https://forum.bpmn.io/t/create-separate-lett-panel-on-camunda-modeler-push-custom-error-messages-through-plugins/11311>
- Repository: `README.md` (Abschnitt zu `medicalTerminology.error`), `extension/src/core/TerminologyRequestError.js`, `extension/src/properties-panel/properties-panel.css`, `demo/index.html`, `docs/arc42/10_quality_requirements.md` (10.3)
