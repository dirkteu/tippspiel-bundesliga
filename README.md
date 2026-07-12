# Buli-Tipp — Bundesliga 2026/27 Tippspiel

Privates Einzelspieler-Tippspiel zur Bundesliga-Saison 2026/27 —
alle 306 Spiele (34 Spieltage), dazu Saison-Bonustipps auf Meister und
Absteiger. Abgeleitet vom WM-2026-Tippspiel „Secret Squad", ohne die
Partner-/Kachel-Mechanik.

## Stack

- **Next.js 16** (App Router, TypeScript strict, Turbopack)
- **Supabase** (Postgres + Trigger für Wertung/Sperren, Storage für Avatare)
- Deploy: Docker auf Hetzner-VM, TLS über den geteilten nginx des
  secret-squad-Stacks → `deploy/DEPLOYMENT.md`

## Regeln

- Spiel-Tipps: **4-3-2-0** (Volltreffer / Tordifferenz / Tendenz / daneben),
  Sperre 5 Minuten vor Anpfiff, Auto-Save.
- **Meister-Tipp:** +10 P, einmalig, bis 5 Min vor dem Eröffnungsspiel.
- **Absteiger-Tipp:** 3 Klubs, je +5 P, einmalig, gleiche Sperre.
- Rangliste: Einzelwertung; bei Punktgleichstand entscheiden die Volltreffer.

## Daten

- Spielplan-Import von **OpenLigaDB** (`bl1/2026`, ohne API-Key):
  `node scripts/import-buli-spielplan.mjs` — idempotent über `api_fixture_id`;
  `--update-dates` zieht DFL-Terminierungen nach.
- 18 Klubs + lokale Vereinswappen: `src/lib/teams-buli2627.ts`, `public/logos/`.
- Ergebnisse trägt der Admin ein (`/admin`); die DB-Trigger werten alle
  Tipps automatisch neu.

## Setup

1. Neues Supabase-Projekt; `supabase/migrations/0001_buli_schema.sql`
   im SQL-Editor ausführen.
2. `.env.local` aus `.env.example` (neue Keys!).
3. `npm install && npm run dev`
4. Spielplan importieren (s. o.), im Admin Mitspieler anlegen,
   Einladungslinks verschicken.
