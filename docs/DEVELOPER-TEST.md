# Bibliothek ausprobieren – Entwicklung & Integration

## 1. Installieren & einbinden

Für den aktuellen öffentlichen Release Candidate auf npm (kein Token nötig):

```bash
npm install @forschungsgruppe-digital-health/bpmn-extension-medical-terminology@rc
```

Das `@rc` nicht weglassen: Ohne Tag installiert npm nur eine leere Platzhalter-Version (`0.0.0-stage`). Welche Version installiert wurde, zeigt `npm ls @forschungsgruppe-digital-health/bpmn-extension-medical-terminology`.

Für eine stabile `0.x`-Version über GitHub Packages (nur mit GitHub-Konto, das Lesezugriff auf das private Paket hat, und nach `.npmrc`-Konfiguration mit `read:packages`, siehe [Installation & compatibility](https://forschungsgruppe-digital-health.github.io/bpmn-extension-medical-terminology/compatibility/#stable-releases-from-github-packages)):

```bash
npm install @forschungsgruppe-digital-health/bpmn-extension-medical-terminology
```

*(Falls das Host-Projekt ältere Versionen von `bpmn-js`, `bpmn-js-properties-panel` oder `@bpmn-io/properties-panel` hat, als das Paket verlangt, bricht npm mit `ERESOLVE` ab oder hebt sie ohne Meldung an. Dann zuerst [diese Pakete anheben](https://forschungsgruppe-digital-health.github.io/bpmn-extension-medical-terminology/compatibility/#older-versions-of-bpmn-js). `--legacy-peer-deps` nur ergänzen, wenn die Mindestversionen erfüllt sind, und die drei Pakete dann explizit mitinstallieren.)*

Minimal-Setup einbinden:

```js
import BpmnModeler from 'bpmn-js/lib/Modeler';
import { BpmnPropertiesPanelModule, BpmnPropertiesProviderModule } from 'bpmn-js-properties-panel';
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
  moddleExtensions: { mt: TerminologyModdleDescriptor }
});
```

- [ ] Die Anwendung startet ohne Konsolenfehler; ohne Server-Konfiguration gehen keine externen Requests raus.
- [ ] Die vier eingebauten Offline-Kataloge HL7, IHE XDS class, IHE XDS type und KDL sind im Properties Panel direkt durchsuchbar.

## 2. Server, Anbieter & Panel konfigurieren

Importiere zusätzlich `createTerminologyPropertiesPanelModule` und ersetze `TerminologyPropertiesPanelModule` sowie `createDefaultTerminologyModule()` in `additionalModules`:

```js
import {
  createTerminologyPropertiesPanelModule,
  createDefaultTerminologyModule
} from '@forschungsgruppe-digital-health/bpmn-extension-medical-terminology';

// in additionalModules:
createTerminologyPropertiesPanelModule({
  showBadges: false,
  excludeTypes: ['bpmn:UserTask']
}),
createDefaultTerminologyModule({
  serverConfig: { fhirBaseUrl: 'https://tx.fhir.de/fhir' },
  disabledProviderIds: ['atc'],
  fhirProviderOverrides: [
    { id: 'icd-10-gm', expandParameters: { valueSetVersion: '2025' } }
  ]
})
```

- [ ] **Server & Anbieter:** LOINC, OPS und ICD-10-GM in Version `2025` liefern Suchergebnisse ab 3 Zeichen; ATC ist ausgeblendet.
- [ ] **Panel-Optionen:** Das Diagramm startet ohne `MT`-Badges, die sich über den Schalter im Panel wieder einblenden lassen, und `UserTask` zeigt keinen Annotations-Editor. Optional lässt sich der Editor mit `showAnnotations: false` komplett auf Ansichtsmodus stellen, während bestehende `mt:`-Daten sowie die Badge- und Kommentarschalter erhalten bleiben.

## 3. Eigene Kataloge & Erweiterbarkeit

Probiere einen der beiden Erweiterungswege aus:

- [ ] **Eigener Anbieter mit `StaticProvider`:** `StaticProvider` importieren und über `providers: [...]` in `createDefaultTerminologyModule` registrieren, dann im Properties Panel auswählen:

```js
import { StaticProvider } from '@forschungsgruppe-digital-health/bpmn-extension-medical-terminology';

const customProvider = new StaticProvider(
  'custom-demo',
  'Eigener Katalog',
  'https://example.org/cs/demo',
  [{ code: 'DEMO-1', display: 'Beispielbegriff' }]
);
// in createDefaultTerminologyModule({ ..., providers: [customProvider] })
```

- [ ] **Vite Package Discovery (optional für zusätzliche Pakete):** Wenn zusätzliche installierte FHIR-Terminologiepakete geladen werden sollen, `terminologyVitePlugin({ autoDiscover: false, packages: { ... } })` aus `@forschungsgruppe-digital-health/bpmn-extension-medical-terminology/vite` in `vite.config.js` einbinden (für die 4 eingebauten Standardpakete ist das Plugin nicht nötig — `autoDiscover: true` würde sie doppelt bündeln). Details stehen in der [Discovery-Anleitung](https://forschungsgruppe-digital-health.github.io/bpmn-extension-medical-terminology/configuration/discovery/).

## 4. Fehlerverhalten & XML-Ausgabe

Zum schnellen Prüfen von Fehler-Events und XML-Ausgabe in der Browser-Konsole:

```js
import { TERMINOLOGY_ERROR_EVENT } from '@forschungsgruppe-digital-health/bpmn-extension-medical-terminology';

modeler.get('eventBus').on(TERMINOLOGY_ERROR_EVENT, console.warn);
// XML ausgeben:
console.log((await modeler.saveXML({ format: true })).xml);
```

- [ ] **Fehlerbehandlung:** Setze kurz eine nicht erreichbare `fhirBaseUrl` wie `http://127.0.0.1:1/fhir`. Das Panel zeigt eine klare Meldung ohne Absturz, `TERMINOLOGY_ERROR_EVENT` feuert auf dem `eventBus`; nach dem Zurücksetzen läuft die Suche sofort wieder. In Versionen nach `1.0.0-rc.4` enthält `modeler.get('bpmPlusDiagnostics').getAll()` außerdem je einen Befund für das Element und für die Anwendung.
- [ ] **XML-Ausgabe über `saveXML()`:** Gespeicherte Annotationen liegen samt CodeSystem-`version` sauber unter `bpmn:extensionElements` → `mt:annotations`, ohne Badge-Daten im XML.
- [ ] **BPMN-Kommentare:** Bei aktiviertem Schalter „Show terminology as BPMN comments“ entstehen reguläre `<bpmn:textAnnotation>`-Elemente mit `<mt:generatedComment/>`, die auch in einem Standard-`bpmn-js`-Viewer ohne Erweiterung lesbar sind.
