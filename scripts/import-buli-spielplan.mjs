// Importiert den kompletten Bundesliga-Spielplan 2026/27 (306 Spiele) von
// OpenLigaDB in die matches-Tabelle.
//
//   node scripts/import-buli-spielplan.mjs                → neue Spiele anlegen
//   node scripts/import-buli-spielplan.mjs --update-dates → nur Anstoßzeiten/
//                                                           Stadien bestehender
//                                                           Spiele aktualisieren
//                                                           (DFL-Terminierungen)
//
// Idempotent über api_fixture_id (= OpenLigaDB matchID). Teamnamen/Logos
// kommen aus src/lib/teams-buli2627.ts (Mapping über openLigaId, harter
// Abbruch bei unbekanntem Team). Muster analog zu den bewährten WM-Seeds.
import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";

const UPDATE_DATES = process.argv.includes("--update-dates");
const SEASON_URL = "https://api.openligadb.de/getmatchdata/bl1/2026";

// ---- .env.local einlesen ----
const env = Object.fromEntries(
  readFileSync(".env.local", "utf8")
    .split("\n")
    .filter((l) => l && !l.startsWith("#") && l.includes("="))
    .map((l) => {
      const i = l.indexOf("=");
      return [l.slice(0, i).trim(), l.slice(i + 1).trim()];
    }),
);

const sb = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false },
});

// ---- Team-Mapping aus src/lib/teams-buli2627.ts parsen (kein Hardcoden) ----
const teamsSrc = readFileSync("src/lib/teams-buli2627.ts", "utf8");
const BY_OPENLIGA_ID = {};
for (const m of teamsSrc.matchAll(
  /\{\s*name:\s*"([^"]+)",\s*flag:\s*"([^"]+)",\s*openLigaName:\s*"([^"]+)",\s*openLigaId:\s*(\d+)\s*\}/g,
)) {
  BY_OPENLIGA_ID[Number(m[4])] = { name: m[1], flag: m[2] };
}
if (Object.keys(BY_OPENLIGA_ID).length !== 18) {
  console.error(`❌ Team-Mapping unvollständig: ${Object.keys(BY_OPENLIGA_ID).length}/18 Teams geparst.`);
  process.exit(1);
}

function mapTeam(t) {
  const found = BY_OPENLIGA_ID[t.teamId];
  if (!found) {
    console.error(`❌ Unbekanntes OpenLigaDB-Team: ${t.teamName} (id ${t.teamId}). Abbruch.`);
    process.exit(1);
  }
  return found;
}

// ---- Spielplan holen ----
console.log(`Hole Spielplan von ${SEASON_URL} …`);
const res = await fetch(SEASON_URL);
if (!res.ok) {
  console.error(`❌ OpenLigaDB antwortet mit HTTP ${res.status}`);
  process.exit(1);
}
const fixtures = await res.json();
console.log(`Spiele im Spielplan: ${fixtures.length}`);
if (fixtures.length !== 306) {
  console.warn(`⚠ Erwartet 306 Spiele, bekommen ${fixtures.length} — fahre trotzdem fort.`);
}

// ---- Bestehende Spiele (api_fixture_id) laden — paginiert ----
const existing = new Map(); // api_fixture_id -> { id, match_date, stadium }
for (let from = 0; ; from += 1000) {
  const { data, error } = await sb
    .from("matches")
    .select("id,api_fixture_id,match_date,stadium")
    .not("api_fixture_id", "is", null)
    .order("api_fixture_id", { ascending: true })
    .range(from, from + 999);
  if (error) {
    console.error("❌ Lesen bestehender Spiele fehlgeschlagen:", error.message);
    process.exit(1);
  }
  for (const row of data ?? []) existing.set(Number(row.api_fixture_id), row);
  if (!data || data.length < 1000) break;
}
console.log(`Bereits in DB: ${existing.size} Spiele mit api_fixture_id.`);

let created = 0;
let updated = 0;
let skipped = 0;
let failed = 0;

for (const f of fixtures) {
  const spieltag = f.group?.groupOrderID;
  const t1 = mapTeam(f.team1);
  const t2 = mapTeam(f.team2);
  // matchDateTimeUTC ist verlässlich UTC ("…Z") — timestamptz speichert korrekt.
  const matchDate = f.matchDateTimeUTC;
  const stadium = f.location?.locationStadium ?? null;
  const label = `Spieltag ${spieltag}: ${t1.name} – ${t2.name}`;

  const prev = existing.get(f.matchID);

  if (prev) {
    if (!UPDATE_DATES) {
      skipped++;
      continue;
    }
    // Nur Datum/Stadion nachziehen, wenn sich etwas geändert hat.
    const dateChanged = new Date(prev.match_date).getTime() !== new Date(matchDate).getTime();
    const stadiumChanged = (prev.stadium ?? null) !== stadium;
    if (!dateChanged && !stadiumChanged) {
      skipped++;
      continue;
    }
    const { error } = await sb
      .from("matches")
      .update({ match_date: matchDate, stadium })
      .eq("id", prev.id);
    if (error) {
      console.error(`  ❌ Update ${label}: ${error.message}`);
      failed++;
    } else {
      console.log(`  🔄 ${label} → ${matchDate}`);
      updated++;
    }
    continue;
  }

  if (UPDATE_DATES) {
    // Im Update-Modus keine neuen Spiele anlegen.
    skipped++;
    continue;
  }

  const { error } = await sb.from("matches").insert({
    group_name: `Spieltag ${spieltag}`,
    round: "group",
    team_1: t1.name,
    flag_1: t1.flag,
    team_2: t2.name,
    flag_2: t2.flag,
    match_date: matchDate,
    stadium,
    api_fixture_id: f.matchID,
  });
  if (error) {
    console.error(`  ❌ ${label}: ${error.message}`);
    failed++;
  } else {
    created++;
    if (created <= 5 || created % 50 === 0) console.log(`  ✅ ${label} (${matchDate})`);
  }
}

console.log(
  `\nFertig. ${created} angelegt, ${updated} aktualisiert, ${skipped} übersprungen, ${failed} Fehler.`,
);
if (failed > 0) process.exit(1);
