# WoT Clan Vergleich

Statische Vergleichsseite für World of Tanks: **wALTERwEGO** (Xbox) gegen **holgi_blue** (PlayStation), Clan BOING.

Läuft auf GitHub Pages: https://wegow.github.io/wot-clan-vergleich/

- Drei Tabs: Lifetime, 30 Tage, Letzte Session
- Zahlen kommen von [WoTStars](https://www.wotstars.com), WN8 wird aus den Tank-Snapshots gerechnet (`scripts/wn8.py`)
- Aktualisierung: GitHub Actions, jeden Sonntag 15:45 Europe/Berlin (zwei UTC-Termine wegen Sommerzeit, der Job prüft die Berliner Stunde). Manuell über den Actions-Reiter (`workflow_dispatch`).

## Aufbau

| Datei | Zweck |
|---|---|
| `index.html`, `assets/style.css`, `assets/app.js` | Die Seite (kein Build, kein Framework) |
| `data/stats.json` | Die Zahlen, vom Workflow geschrieben |
| `scripts/fetch_stats.py` | Sammler: WoTStars tankopedia + tankhistory, Perioden als Snapshot-Differenz |
| `scripts/wn8.py` | WN8 pro Panzer und kontoweit (battle-gewichteter Mittelwert) |
| `tests/test_wn8.py` | Tests der Formel |
| `.github/workflows/update.yml` | Sonntagslauf und Handstart |

## Lokal

```bash
python3 -m http.server 8765
# dann http://127.0.0.1:8765/
python3 scripts/fetch_stats.py   # holt frische Daten, schreibt data/stats.json
pytest tests/test_wn8.py -q
```
