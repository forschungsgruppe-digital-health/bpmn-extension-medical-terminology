# Anwendung ausprobieren – Prozessdesign

## 1. Modell öffnen

- [ ] **Einstieg:** Öffne ein vorhandenes Prozessmodell oder lege ein kleines Diagramm mit Aufgaben, Ereignissen, Gateways und Datenobjekten an, und prüfe, dass rechts im Eigenschaften-Panel die Gruppe „Medical terminology“ erscheint.

## 2. Prozessschritte annotieren

- [ ] **Freitext hinterlegen:** Klicke eine Aufgabe an, öffne „Medical terminology“ und speichere über „+ Add annotation“ eine kurze Beschreibung.
- [ ] **Fachbegriff suchen & zuordnen:** Lege eine weitere Annotation an, wähle ein Terminologie-System wie KDL, OPS oder LOINC, suche nach einem Begriff, übernimm einen Treffer und speichere.
- [ ] **Suche nach Code & Tastaturbedienung:** Suche einmal direkt nach einem Code statt nach einem Wort, wähle einen Treffer mit den Pfeiltasten sowie `Enter` oder `Tab` aus und probiere einen unsinnigen Suchbegriff, bei dem statt einer leeren Liste eine klare Rückmeldung erscheint.
- [ ] **Weitere BPMN-Elemente:** Klicke auch ein Datenobjekt, ein Gateway oder ein Start-/Endereignis an und hinterlege dort eine Annotation.
- [ ] **Mehrere Codes & Bearbeitung:** Öffne eine gespeicherte Annotation über „Edit“, ergänze einen zweiten Code und speichere. Probiere auch „Cancel“ zum Verwerfen einer Änderung und „×“ zum Löschen einer Annotation.
- [ ] **Elementwechsel während der Bearbeitung:** Öffne das Formular, tippe etwas ein, ohne zu speichern, und klicke auf ein anderes Element – das Formular schließt sich sauber, ohne unfertige Daten zu übernehmen.
- [ ] **Schutz vor Fehleingaben:** Versuche, eine leere Annotation ohne Text und Code zu speichern, denselben Code am selben Element erneut anzulegen oder dieselbe ID an einem zweiten Element erneut zu vergeben – die Anwendung verhindert das mit einem verständlichen Hinweis (denselben Code an einem anderen Element zu verwenden ist dagegen erlaubt).
- [ ] **Rückgängig & Wiederherstellen:** Prüfe mit `Strg+Z` und `Strg+Y`, dass sich Änderungen schrittweise zurücknehmen und wiederherstellen lassen.

## 3. Anzeige im Diagramm

- [ ] **`MT`-Symbole:** Annotierte Elemente zeigen ein rundes `MT`-Symbol, Sequenzflüsse neben der Mitte ihres längsten Abschnitts. Schalte es über „Show MT badges“ global aus und wieder ein.
- [ ] **BPMN-Kommentare:** Schalte „Show terminology as BPMN comments“ ein. Neben annotierten Elementen erscheinen lesbare Kommentar-Boxen mit Freitext und Codes, ohne das Diagramm zu überdecken.
- [ ] **Längere Texte & mehrere Annotationen:** Versehe eine Aufgabe mit einem längeren Freitext und mehreren Codes und prüfe im Kommentar, dass der Text sauber umbricht, nichts abgeschnitten wird und Nachbarelemente lesbar bleiben.
- [ ] **Unabhängigkeit von `MT`-Symbolen:** Schalte bei aktiven Kommentaren „Show MT badges“ aus – die Kommentar-Boxen bleiben sichtbar und aktualisieren sich weiter, wenn du eine Annotation änderst.
- [ ] **Kommentare ausblenden:** Schalte „Show terminology as BPMN comments“ wieder aus – die Kommentar-Boxen verschwinden, die gespeicherten Annotationen im Panel bleiben erhalten.

## 4. Modell speichern & exportieren

- [ ] **Speichern & prüfen:** Speichere bzw. exportiere das bearbeitete Modell als BPMN-Datei und öffne es erneut oder prüfe die gespeicherte Datei, um sicherzustellen, dass deine Annotationen vollständig erhalten bleiben.
