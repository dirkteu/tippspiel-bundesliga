/**
 * Die 18 Bundesliga-Klubs der Saison 2026/27.
 * Quelle: OpenLigaDB (getavailableteams/bl1/2026), Wappen einmalig nach
 * public/logos/ heruntergeladen (scripts/import-buli-spielplan.mjs --logos).
 *
 * Struktur bewusst identisch zum WM-Vorbild ({ name, flag }): `flag` trägt
 * hier den lokalen Logo-Pfad ("/logos/….svg|png|jpg") statt eines Emojis —
 * die UI rendert Werte mit führendem "/" als <img>, alles andere als Text.
 *
 * `openLigaName`/`openLigaId` dienen dem Spielplan-Import als Mapping.
 */
export interface BuliTeam {
  /** Anzeigename (Kurzform) — so steht das Team auch in matches.team_1/2. */
  name: string;
  /** Logo-Pfad (public/) — landet in matches.flag_1/2. */
  flag: string;
  /** Voller Vereinsname wie in OpenLigaDB (Import-Mapping). */
  openLigaName: string;
  /** OpenLigaDB teamId (Import-Mapping, robust gegen Umbenennungen). */
  openLigaId: number;
}

export const BULI_TEAMS: BuliTeam[] = [
  { name: "Augsburg",     flag: "/logos/fc-augsburg.png",              openLigaName: "FC Augsburg",              openLigaId: 95 },
  { name: "Bayern",       flag: "/logos/fc-bayern-muenchen.svg",       openLigaName: "FC Bayern München",        openLigaId: 40 },
  { name: "Bremen",       flag: "/logos/sv-werder-bremen.svg",         openLigaName: "SV Werder Bremen",         openLigaId: 134 },
  { name: "Dortmund",     flag: "/logos/borussia-dortmund.svg",        openLigaName: "Borussia Dortmund",        openLigaId: 7 },
  { name: "Elversberg",   flag: "/logos/sv-07-elversberg.png",         openLigaName: "SV 07 Elversberg",         openLigaId: 198 },
  { name: "Frankfurt",    flag: "/logos/eintracht-frankfurt.png",      openLigaName: "Eintracht Frankfurt",      openLigaId: 91 },
  { name: "Freiburg",     flag: "/logos/sc-freiburg.png",              openLigaName: "SC Freiburg",              openLigaId: 112 },
  { name: "Gladbach",     flag: "/logos/borussia-moenchengladbach.png", openLigaName: "Borussia Mönchengladbach", openLigaId: 87 },
  { name: "Hoffenheim",   flag: "/logos/tsg-hoffenheim.png",           openLigaName: "TSG Hoffenheim",           openLigaId: 175 },
  { name: "HSV",          flag: "/logos/hamburger-sv.svg",             openLigaName: "Hamburger SV",             openLigaId: 100 },
  { name: "Köln",         flag: "/logos/1-fc-koeln.svg",               openLigaName: "1. FC Köln",               openLigaId: 65 },
  { name: "Leipzig",      flag: "/logos/rb-leipzig.png",               openLigaName: "RB Leipzig",               openLigaId: 1635 },
  { name: "Leverkusen",   flag: "/logos/bayer-04-leverkusen.png",      openLigaName: "Bayer 04 Leverkusen",      openLigaId: 6 },
  { name: "Mainz",        flag: "/logos/1-fsv-mainz-05.svg",           openLigaName: "1. FSV Mainz 05",          openLigaId: 81 },
  { name: "Paderborn",    flag: "/logos/sc-paderborn-07.svg",          openLigaName: "SC Paderborn 07",          openLigaId: 31 },
  { name: "Schalke",      flag: "/logos/fc-schalke-04.png",            openLigaName: "FC Schalke 04",            openLigaId: 9 },
  { name: "Stuttgart",    flag: "/logos/vfb-stuttgart.png",            openLigaName: "VfB Stuttgart",            openLigaId: 16 },
  { name: "Union Berlin", flag: "/logos/1-fc-union-berlin.jpg",        openLigaName: "1. FC Union Berlin",       openLigaId: 80 },
];

/** Lookup Anzeigename → Team (für Admin-Picker etc.). */
export function findBuliTeam(name: string): BuliTeam | undefined {
  return BULI_TEAMS.find((t) => t.name === name);
}

/** Lookup OpenLigaDB-teamId → Team (für den Spielplan-Import). */
export function findByOpenLigaId(id: number): BuliTeam | undefined {
  return BULI_TEAMS.find((t) => t.openLigaId === id);
}
