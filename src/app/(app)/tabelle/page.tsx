import { AppBar } from "@/components/primitives/AppBar";
import { getSession } from "@/lib/auth";
import { supabaseService } from "@/lib/supabase/server";
import { fetchAllMatches, fetchAllTips } from "@/lib/matches";

interface Ranking {
  id: string;
  username: string;
  total_points: number;
  volltreffer: number;
  /** Positionswechsel seit dem letzten beendeten Spiel. >0 = aufgestiegen, <0 = abgestiegen, 0 = gleich, null = noch keine Vergleichsdaten */
  tendency: number | null;
  is_me: boolean;
}

const RANK_CLS = ["gold", "silver", "bronze"];

function rankIcon(place: number, isLast: boolean): string {
  if (place === 1) return "⭐⭐⭐";
  if (isLast) return "💋";
  return "";
}

/** Tendenz-Pille: ▲ aufgestiegen / ▼ abgestiegen / ▬ keine Bewegung. */
function Tendency({ value }: { value: number }) {
  const color =
    value > 0 ? "var(--win, #16a34a)" : value < 0 ? "var(--loss, #dc2626)" : "var(--fg4)";
  const icon = value > 0 ? "▲" : value < 0 ? "▼" : "▬";
  const label = value === 0 ? "" : Math.abs(value).toString();
  return (
    <span
      title="Veränderung seit letztem beendeten Spiel"
      style={{ marginLeft: 8, color, fontWeight: 600, fontSize: 12 }}
    >
      {icon}
      {label && <span style={{ marginLeft: 2 }}>{label}</span>}
    </span>
  );
}

export default async function TabellePage() {
  const session = (await getSession())!;
  const sb = supabaseService();

  const [{ data: profiles }, tips, { data: champTips }, { data: relegTips }, allMatches] =
    await Promise.all([
      sb.from("profiles").select("id,username,joined_at"),
      fetchAllTips(),
      sb.from("champion_tips").select("profile_id,points_earned"),
      sb.from("relegation_tips").select("profile_id,points_earned"),
      fetchAllMatches(),
    ]);

  // Punkte + Volltreffer je Spieler
  const stats = new Map<string, { total: number; vt: number }>();
  const ensure = (id: string) => {
    const cur = stats.get(id) ?? { total: 0, vt: 0 };
    stats.set(id, cur);
    return cur;
  };
  for (const t of tips) {
    const cur = ensure(t.profile_id);
    cur.total += t.points_earned;
    if (t.points_earned === 4) cur.vt += 1;
  }
  for (const c of champTips ?? []) ensure(c.profile_id).total += c.points_earned;
  for (const r of relegTips ?? []) ensure(r.profile_id).total += r.points_earned;

  // Tendenz: Vergleich Ranking vor vs. nach dem letzten beendeten Spiel.
  const completedMatches = allMatches.filter(
    (m) => m.result_1 != null && m.result_2 != null,
  );
  const lastMatch = completedMatches.length > 0
    ? completedMatches.reduce((a, b) =>
        new Date(a.match_date).getTime() > new Date(b.match_date).getTime() ? a : b,
      )
    : null;

  const lastMatchContrib = new Map<string, number>();
  if (lastMatch) {
    for (const t of tips) {
      if (t.match_id !== lastMatch.id) continue;
      lastMatchContrib.set(
        t.profile_id,
        (lastMatchContrib.get(t.profile_id) ?? 0) + t.points_earned,
      );
    }
  }

  const joined = (profiles ?? []).filter((p) => p.joined_at && p.username);

  function buildRankMap(points: Map<string, number>): Map<string, number> {
    const ids = joined.map((p) => p.id);
    const sorted = [...ids].sort((a, b) => {
      const pa = points.get(a) ?? 0;
      const pb = points.get(b) ?? 0;
      if (pb !== pa) return pb - pa;
      return a.localeCompare(b);
    });
    const ranks = new Map<string, number>();
    sorted.forEach((id, i) => ranks.set(id, i + 1));
    return ranks;
  }

  const currentPoints = new Map<string, number>();
  const previousPoints = new Map<string, number>();
  for (const p of joined) {
    const total = stats.get(p.id)?.total ?? 0;
    currentPoints.set(p.id, total);
    previousPoints.set(p.id, total - (lastMatchContrib.get(p.id) ?? 0));
  }
  const currentRankMap = buildRankMap(currentPoints);
  const previousRankMap = lastMatch ? buildRankMap(previousPoints) : null;

  const ranking: Ranking[] = joined
    .map((p) => ({
      id: p.id,
      username: p.username!,
      total_points: stats.get(p.id)?.total ?? 0,
      volltreffer: stats.get(p.id)?.vt ?? 0,
      tendency: previousRankMap
        ? (previousRankMap.get(p.id) ?? 0) - (currentRankMap.get(p.id) ?? 0)
        : null,
      is_me: p.id === session.profile.id,
    }))
    // Bei Punktgleichstand entscheidet die Zahl der Volltreffer (nächste Wertung).
    .sort(
      (a, b) =>
        b.total_points - a.total_points ||
        b.volltreffer - a.volltreffer ||
        a.username.localeCompare(b.username),
    );

  return (
    <div className="scroll">
      <AppBar />
      <span className="kicker">Deine Tabelle</span>
      <h1 className="h1" style={{ marginTop: 4 }}>Rangliste</h1>

      <div className="lb" style={{ marginTop: 16 }}>
        {ranking.length === 0 && (
          <p className="t-small">Noch keine Mitspieler beigetreten.</p>
        )}
        {ranking.map((r, i) => (
          <div key={r.id} className={`lb-row${r.is_me ? " me" : ""}`}>
            <span className={`lb-rank ${RANK_CLS[i] ?? ""}`}>{i + 1}</span>
            <div>
              <div className="lb-name">
                {r.username}
                {rankIcon(i + 1, i === ranking.length - 1 && ranking.length > 1) && (
                  <span style={{ marginLeft: 6, fontSize: 13 }}>
                    {rankIcon(i + 1, i === ranking.length - 1 && ranking.length > 1)}
                  </span>
                )}
              </div>
              <div className="lb-sub">
                {r.volltreffer} Volltreffer
                {r.tendency !== null && <Tendency value={r.tendency} />}
              </div>
            </div>
            <span className="lb-pts">
              {r.total_points}
              <small> Pkt</small>
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
