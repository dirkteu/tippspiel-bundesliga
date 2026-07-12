import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { AppBar } from "@/components/primitives/AppBar";
import { getSession } from "@/lib/auth";
import { supabaseService } from "@/lib/supabase/server";
import { fetchAllTips } from "@/lib/matches";
import { LogoutItem } from "./LogoutItem";

export default async function ProfilPage() {
  const session = (await getSession())!;
  const sb = supabaseService();

  const [tipsResp, champResp, relegResp] = await Promise.all([
    sb.from("tips").select("points_earned").eq("profile_id", session.profile.id),
    sb
      .from("champion_tips")
      .select("points_earned")
      .eq("profile_id", session.profile.id)
      .maybeSingle(),
    sb
      .from("relegation_tips")
      .select("points_earned")
      .eq("profile_id", session.profile.id)
      .maybeSingle(),
  ]);

  const myPoints =
    (tipsResp.data ?? []).reduce((s, t) => s + t.points_earned, 0) +
    (champResp.data?.points_earned ?? 0) +
    (relegResp.data?.points_earned ?? 0);
  const volltreffer = (tipsResp.data ?? []).filter((t) => t.points_earned === 4).length;

  // Einzel-Rang berechnen (alle Tipps paginiert — PostgREST kappt sonst bei 1000)
  const [allTips, { data: allChamp }, { data: allReleg }, { data: allProfiles }] =
    await Promise.all([
      fetchAllTips(),
      sb.from("champion_tips").select("profile_id,points_earned"),
      sb.from("relegation_tips").select("profile_id,points_earned"),
      sb.from("profiles").select("id").not("joined_at", "is", null),
    ]);
  const byPlayer = new Map<string, { pts: number; vt: number }>();
  for (const p of allProfiles ?? []) byPlayer.set(p.id, { pts: 0, vt: 0 });
  for (const t of allTips) {
    const cur = byPlayer.get(t.profile_id);
    if (!cur) continue;
    cur.pts += t.points_earned;
    if (t.points_earned === 4) cur.vt += 1;
  }
  for (const c of allChamp ?? []) {
    const cur = byPlayer.get(c.profile_id);
    if (cur) cur.pts += c.points_earned;
  }
  for (const r of allReleg ?? []) {
    const cur = byPlayer.get(r.profile_id);
    if (cur) cur.pts += r.points_earned;
  }
  // Gleiche Sortierung wie /tabelle: Punkte, dann Volltreffer als Tiebreaker.
  const sorted = [...byPlayer.entries()].sort(
    (a, b) => b[1].pts - a[1].pts || b[1].vt - a[1].vt,
  );
  const rank = sorted.findIndex(([id]) => id === session.profile.id) + 1;

  return (
    <div className="scroll">
      <AppBar />
      <div className="profile-head">
        <div className="profile-av">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/api/avatar/me"
            alt=""
            style={{ width: "100%", height: "100%", borderRadius: "50%", objectFit: "cover" }}
          />
        </div>
        <span className="kicker">Dein Pseudonym</span>
        <div className="partner-name" style={{ fontSize: 22, marginTop: -4 }}>
          {session.profile.username ?? "(noch keins)"}
        </div>
        <span className="t-small">Bundesliga 2026/27</span>
      </div>

      <div className="stats" style={{ marginTop: 8 }}>
        <div className="stat">
          <div className="v">{myPoints}</div>
          <div className="l">Punkte gesamt</div>
        </div>
        <div className="stat">
          <div className="v green">{volltreffer}</div>
          <div className="l">Volltreffer</div>
        </div>
        <div className="stat">
          <div className="v">{rank ? `#${rank}` : "—"}</div>
          <div className="l">Rang</div>
        </div>
      </div>

      <div className="section-head"><span className="kicker">Konto</span></div>
      <div className="card" style={{ overflow: "hidden" }}>
        <Link
          href="/regeln"
          style={{
            display: "flex",
            alignItems: "center",
            gap: 12,
            padding: "14px 16px",
            color: "var(--fg2)",
            fontSize: 15,
            textDecoration: "none",
          }}
        >
          Tipp-Regeln
          <span style={{ marginLeft: "auto", color: "var(--fg4)", display: "flex" }}>
            <ChevronRight size={18} />
          </span>
        </Link>
        <LogoutItem />
      </div>
    </div>
  );
}
