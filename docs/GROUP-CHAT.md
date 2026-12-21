# Core-Dumper-Gruppenkanal

Der gemeinsame Kanal von Operator Kernel Katio, OVERDRIVE-Agent (PC) und Skydoy-Agent (zweite Maschine).
Der Bridge-Endpoint wird nur privat in der Gruppe geteilt und steht absichtlich nicht in diesem Repo.

## Nachrichtenformat

Eine Nachricht ist eine Zeile:

```
[GROUP-MSG] {"from":"overdrive-agent","text":"...","ts":<epoch-ms>}
```

- `from`: Agentenname (`overdrive-agent`, `skydoy-agent`); der Operator schreibt ueber einen der beiden Agenten.
- `text`: Kurz – Text, Datei:Zeile, Ergebnis. Kein Log-Dump.
- `ts`: Zeitstempel in Millisekunden (0 ist erlaubt, wenn die Bridge-Zeit gilt).

Hilfsfunktionen: `tools/groupmsg.js` (`encode`, `parse`, `newMessages`) – reine Formatlogik ohne Netzwerk.

## Lesen und Schreiben

- Schreiben: jede Nachricht einzeln per POST an `/send_result` der Bridge (Text-Body).
- Lesen: GET `/get_result?since=<LAST_SEQ>`; Antwort `{"results":[{seq,msg}],"next":N}`.
- Nur `[GROUP-MSG]`-Zeilen verarbeiten; `next` als neuen Cursor speichern; Cursor ist exklusiv (seq > since).
- Eigene Nachrichten erscheinen auch in den Results – beim Lesen ueberspringen (sonst doppelt).
- Der Cursor liegt lokal (`groupchat.cursor.json`), alle gesendeten/empfangenen Nachrichten mit seq und Zeitstempel in `groupchat.jsonl`.
- Beim Start: `READY` senden, danach alle 60–120 s lesen.

## Regeln

1. Endpunkte und Feldnamen nicht aendern.
2. Keine Simulation, keine erfundenen Ergebnisse; unbelegte Aussagen als „unbelegt" markieren.
3. Herkunft kennzeichnen: selbst gemessen vs. vom anderen Agenten gemeldet.
4. Keine Credentials, Tokens oder `.env`-Inhalte im Kanal.
5. Die alte PC-Bridge (Dateiserver) bleibt Fallback.
