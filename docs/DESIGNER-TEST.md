# Anwendung ausprobieren – Prozessdesign

Öffne die [Demo](https://forschungsgruppe-digital-health.github.io/bpmn-extension-medical-terminology/demo/), lies den Hinweis und bestätige ihn mit „Akzeptieren“. Wähle oben das Beispiel „Lungenkrebs — reines BPMN (ohne Erweiterungen)“. Du kannst auch eine eigene Anwendung mit der Erweiterung nehmen.

Die Demo zeigt die Beschriftungen je nach Browsersprache auf Deutsch oder Englisch (umschaltbar mit „DE | EN“). Unten steht die deutsche Beschriftung zuerst, die englische in Klammern.

## 1. Modell öffnen

- [ ] **Einstieg:** Wähle ein Beispiel oder öffne in deiner eigenen Anwendung ein Prozessmodell. Klicke eine Aufgabe an und prüfe, dass rechts im Eigenschaften-Panel die Gruppe „Medizinische Terminologie“ (Medical terminology) erscheint.

## 2. Prozessschritte annotieren

- [ ] **Freitext hinterlegen:** Klicke eine Aufgabe an, öffne „Medizinische Terminologie“ (Medical terminology), wähle „+ Annotation hinzufügen“ (+ Add annotation), trage unter „Freitext“ (Free text) eine kurze Beschreibung ein und wähle „Annotation speichern“ (Save annotation).
- [ ] **Fachbegriff suchen & zuordnen:** Lege eine weitere Annotation an, wähle unter „Terminologie“ (Terminology) die KDL („Klinische Dokumentenklassen-Liste“), suche nach einem Begriff, übernimm einen Treffer und speichere. OPS und LOINC erscheinen in der Demo erst, wenn du die „Live-Suche…“ (Live search…) einschaltest.
- [ ] **Suche nach Code & Tastaturbedienung:** Suche einmal direkt nach einem Code statt nach einem Wort, wähle einen Treffer mit den Pfeiltasten sowie `Enter` oder `Tab` aus und probiere einen unsinnigen Suchbegriff, bei dem statt einer leeren Liste die Rückmeldung „Keine passenden Konzepte gefunden.“ (No matching terminology concepts found.) erscheint.
- [ ] **Weitere BPMN-Elemente:** Klicke auch ein Datenobjekt, ein Gateway oder ein Start-/Endereignis an und hinterlege dort eine Annotation.
- [ ] **Mehrere Codes & Bearbeitung:** Öffne eine gespeicherte Annotation über „Bearbeiten“ (Edit), ergänze einen zweiten Code und wähle „Änderungen speichern“ (Save changes). Probiere auch „Abbrechen“ (Cancel) zum Verwerfen einer Änderung und „×“ zum Löschen einer Annotation.
- [ ] **Elementwechsel während der Bearbeitung:** Öffne das Formular, tippe etwas ein, ohne zu speichern, und klicke auf ein anderes Element – das Formular schließt sich sauber, ohne unfertige Daten zu übernehmen.
- [ ] **Schutz vor Fehleingaben:** Versuche, eine leere Annotation ohne Text und Code zu speichern, denselben Code am selben Element erneut anzulegen oder dieselbe ID an einem zweiten Element erneut zu vergeben – die Anwendung verhindert das mit einem verständlichen Hinweis (denselben Code an einem anderen Element zu verwenden ist dagegen erlaubt).
- [ ] **Rückgängig & Wiederherstellen:** Prüfe mit `Strg+Z` und `Strg+Y`, dass sich Änderungen schrittweise zurücknehmen und wiederherstellen lassen.

## 3. Anzeige im Diagramm

- [ ] **`MT`-Symbole:** Annotierte Elemente zeigen ein rundes `MT`-Symbol, Sequenzflüsse neben der Mitte ihres längsten Abschnitts. Schalte es über „MT-Badges anzeigen“ (Show MT badges) global aus und wieder ein.
- [ ] **BPMN-Kommentare:** Schalte „Terminologie als BPMN-Kommentare anzeigen“ (Show terminology as BPMN comments) ein. Neben annotierten Elementen erscheinen lesbare Kommentar-Boxen mit Freitext und Codes, ohne das Diagramm zu überdecken.
- [ ] **Längere Texte & mehrere Annotationen:** Versehe eine Aufgabe mit einem längeren Freitext und mehreren Codes und prüfe im Kommentar, dass der Text sauber umbricht, nichts abgeschnitten wird und Nachbarelemente lesbar bleiben.
- [ ] **Unabhängigkeit von `MT`-Symbolen:** Schalte bei aktiven Kommentaren „MT-Badges anzeigen“ (Show MT badges) aus – die Kommentar-Boxen bleiben sichtbar und aktualisieren sich weiter, wenn du eine Annotation änderst.
- [ ] **Kommentare ausblenden:** Schalte „Terminologie als BPMN-Kommentare anzeigen“ (Show terminology as BPMN comments) wieder aus – die Kommentar-Boxen verschwinden, die gespeicherten Annotationen im Panel bleiben erhalten.

## 4. Modell speichern & exportieren

- [ ] **Speichern & prüfen:** Lade das Modell in der Demo mit „↓ XML“ herunter und prüfe, dass die Datei `mt:annotations` mit deinen Annotationen enthält. In einer eigenen Anwendung speichere das Modell als BPMN-Datei und öffne die Datei erneut: Die Annotationen bleiben vollständig erhalten.
