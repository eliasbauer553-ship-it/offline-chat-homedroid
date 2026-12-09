# Implementierungsstatus

| Phase | Inhalt | Status |
|---|---|---|
| 1 | Bestandsaufnahme und Architektur | **erledigt** (nur Doku, kein Code geändert) |
| 2 | Migrationen und Permission Engine | **erledigt** (v7.1, Node- und Browser-getestet; Gerätetest offen) |
| 3 | Server/Community/Kanäle | **erledigt** (v7.2, Node- und Browser-getestet; Gerätetest offen) |
| 4 | DMs und Soziales | offen |
| 5 | Erweiterte Nachrichten | offen |
| 6 | Moderation und Audit | offen |
| 7 | WebRTC erweitern | offen (Basis vorhanden) |
| 8 | Bots und Apps | offen |
| 9 | Themes und Profile | offen |
| 10 | Integration und QA | offen |

## Abweichungen vom Plan, die eine Entscheidung brauchen
1. **Datenbank:** Der Plan nennt Tabellen, Fremdschlüssel, Indizes. Vorhanden ist eine JSON-Datei im RAM. Vorschlag: bei JSON bleiben, aber mit `schemaVersion`, nummerierten Migrationsdateien, Backup vor jeder Migration, Index-Maps im Speicher und Prüfung der Verweise. Ein Wechsel zu SQLite wäre ein nativer Baustein und ist ohne Gerätetest laut Plan verboten.
2. **Rechte:** Bestehende Strings `manage/moderate/invite` auf die 25 Rechte abbilden und alte Rollen automatisch migrieren.
3. **Modulstruktur:** `server.js` schrittweise in `src/` zerlegen, aber nur dort, wo ein neues Modul es braucht (kein Komplettumbau).
4. **Audit-Log:** Hash-Kette über Einträge einführen.
5. **node_modules:** siehe DEPENDENCIES.md.

Auf dem Handy nicht testbar von hier aus: LAN-, Akku-, WLAN-Wechsel- und Hintergrundtests aus Abschnitt 22 müssen auf dem Gerät laufen. Ich kann nur Node-seitig und per Skript prüfen.


## Phase 2 – Stand
Umgesetzt: Migrationen 2–5, Schema-Registry, Indizes, Permission Engine, Audit-Kette, Event-Bus, Rechte-Oberfläche. Tests: `node --test tests/phase2.test.js` (12 Tests).
Entscheidungen (aus Phase 1 übernommen, weil Phase 2 freigegeben wurde): bei JSON bleiben; Rechte auf 26 Rechte abbilden; Audit-Hash-Kette; `server.js` nur dort zerlegen, wo nötig (neue Module liegen unter `src/`).
Abweichung vom Plan: `dm_messages`, `dm_conversations`, `dm_members` werden nicht als eigene Sammlungen angelegt (Plan verbietet eine zweite Nachrichtendatenbank; DMs bleiben Räume). Phase 4 setzt Gruppen-DMs als Raum-Erweiterung um.
Nicht in Phase 2: Mitglied-Überschreibungen haben API, aber noch keine Oberfläche.


## Phase 3 – Stand
Umgesetzt: Kanaltypen (Text, Ankündigungen, Forum, Medien, Sprache, Stage), Kanalbaum mit Reihenfolge, Community (Profil, Entdecken, Willkommen, Regeln, Onboarding, Beitrittsnachrichten, Boost), Termine mit Zusagen und Erinnerungen. Tests: `node --test tests/phase2.test.js tests/phase3.test.js` (23 Tests) und `tests/smoke.js` (Ende-zu-Ende gegen laufenden Server, 54 Prüfungen).
Entscheidungen: Community-Funktionen sind pro Server schaltbar, Kanaltypen aber nicht daran gebunden (Forum/Stage gibt es auf jedem Server). Boost ist ein internes Punktesystem. Foren nutzen die vorhandene Nachrichtentabelle.
Nicht in Phase 3 (gehört zu späteren Phasen): Schlagwort-/Raid-Schutz und Verifizierungsstufen (Phase 6), Stage-Medienserver (Phase 7), eigene Emojis/Sticker (Phase 5), Servervorlagen.
