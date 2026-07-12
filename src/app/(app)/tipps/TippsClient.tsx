"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Award, Info, TrendingDown } from "lucide-react";
import { AppBar } from "@/components/primitives/AppBar";
import { MatchCard, type MatchInfo, type TipState } from "@/components/MatchCard";
import { Toast } from "@/components/primitives/Toast";
import { BULI_TEAMS } from "@/lib/teams-buli2627";

export interface TippsInitial {
  matches: MatchInfo[];
  tips: Record<string, { tip_1: number; tip_2: number; points: number | null }>;
  championTip: string | null;
  /** Bereits gesetzter Absteiger-Tipp (3 Klubs) oder null. */
  relegationTip: string[] | null;
  /** Sperre für beide Saison-Bonustipps (Meister + Absteiger). */
  seasonLocked: boolean;
  seasonLockAt: string | null;
}

const SAVE_DEBOUNCE_MS = 3000;
const TOAST_THROTTLE_MS = 4000;

export function TippsClient({ initial }: { initial: TippsInitial }) {
  const [state, setState] = useState<Record<string, TipState>>(() => {
    const out: Record<string, TipState> = {};
    for (const m of initial.matches) {
      const t = initial.tips[m.id];
      out[m.id] = t
        ? { tip_1: t.tip_1, tip_2: t.tip_2, saved: true, points: t.points }
        : { tip_1: 0, tip_2: 0, saved: false };
    }
    return out;
  });
  const [champion, setChampion] = useState<string>(initial.championTip ?? "");
  // Meister- und Absteiger-Tipp sind einmalig & final (DB-Trigger) — daher
  // KEIN Debounce-Autosave, sondern expliziter Button mit Bestätigung.
  const [championFinal, setChampionFinal] = useState<boolean>(!!initial.championTip);
  const [championBusy, setChampionBusy] = useState(false);
  const [rel1, setRel1] = useState<string>(initial.relegationTip?.[0] ?? "");
  const [rel2, setRel2] = useState<string>(initial.relegationTip?.[1] ?? "");
  const [rel3, setRel3] = useState<string>(initial.relegationTip?.[2] ?? "");
  const [relegationFinal, setRelegationFinal] = useState<boolean>(!!initial.relegationTip);
  const [relegationBusy, setRelegationBusy] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});

  // Pro Match-ID ein Debounce-Timer, damit +/− Klicks gebündelt werden.
  const matchTimers = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());
  // Noch nicht persistierte Tipps — wird beim Tab-Close per sendBeacon geflusht.
  const pending = useRef<Map<string, { tip_1: number; tip_2: number }>>(new Map());
  const lastToastAt = useRef<number>(0);

  // Bei Unmount alle Timer aufräumen.
  useEffect(() => {
    const timers = matchTimers.current;
    return () => {
      for (const h of timers.values()) clearTimeout(h);
    };
  }, []);

  // Safety-Flush: Tab schließen oder in den Hintergrund schicken → noch pending
  // markierte Tipps per navigator.sendBeacon nachsenden, damit nichts verloren geht.
  useEffect(() => {
    function flushPending() {
      const tips = Array.from(pending.current, ([match_id, v]) => ({
        match_id,
        tip_1: v.tip_1,
        tip_2: v.tip_2,
      }));
      if (tips.length === 0) return;
      const body: { tips: typeof tips } = { tips };
      try {
        const blob = new Blob([JSON.stringify(body)], { type: "application/json" });
        navigator.sendBeacon("/api/tips/bulk", blob);
      } catch {
        /* ignore — Best-Effort beim Verlassen */
      }
    }
    function onVisibility() {
      if (document.visibilityState === "hidden") flushPending();
    }
    window.addEventListener("beforeunload", flushPending);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.removeEventListener("beforeunload", flushPending);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  // Offene Spiele nach Spieltag gruppieren (meta_primary = "Spieltag N") —
  // bei 306 Saisonspielen wäre eine flache Liste unbenutzbar.
  const openBySpieltag = useMemo(() => {
    const map = new Map<string, MatchInfo[]>();
    for (const m of initial.matches) {
      if (m.locked) continue;
      const key = m.meta_primary || "Spiele";
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(m);
    }
    const no = (s: string) => Number(/(\d+)/.exec(s)?.[1] ?? 999);
    return [...map.entries()].sort((a, b) => no(a[0]) - no(b[0]));
  }, [initial.matches]);
  const firstOpenSpieltag = openBySpieltag[0]?.[0] ?? "";
  const lockedMatches = initial.matches.filter((m) => m.locked);

  function showToast(msg: string) {
    // Throttle: bei vielen Saves in Folge nur einmal pro 4 s einen Toast.
    const now = Date.now();
    if (now - lastToastAt.current < TOAST_THROTTLE_MS) return;
    lastToastAt.current = now;
    setToast(msg);
    setTimeout(() => setToast(null), 1600);
  }

  function setMatch(id: string, t: { tip_1: number; tip_2: number }) {
    setState((p) => ({
      ...p,
      [id]: { tip_1: t.tip_1, tip_2: t.tip_2, saved: false, points: p[id]?.points ?? null },
    }));
    // Wert als pending markieren, damit der Safety-Flush ihn beim Tab-Close kennt.
    pending.current.set(id, t);
    // Debounced Auto-Save: jeden +/- Klick auf SAVE_DEBOUNCE_MS hinauszögern.
    const existing = matchTimers.current.get(id);
    if (existing) clearTimeout(existing);
    const handle = setTimeout(() => saveMatch(id, t), SAVE_DEBOUNCE_MS);
    matchTimers.current.set(id, handle);
  }

  function editMatch(id: string) {
    // "Bearbeiten" → lokal als ungespeichert markieren, Werte bleiben.
    setState((p) => ({
      ...p,
      [id]: { ...p[id], saved: false },
    }));
  }

  async function saveMatch(id: string, t: { tip_1: number; tip_2: number }) {
    setErrors((p) => {
      if (!(id in p)) return p;
      const next = { ...p };
      delete next[id];
      return next;
    });
    try {
      const res = await fetch("/api/tips/bulk", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tips: [{ match_id: id, tip_1: t.tip_1, tip_2: t.tip_2 }],
        }),
      });
      const json = await res.json();
      const result = json.results?.[0] as
        | { match_id: string; ok: boolean; error?: string }
        | undefined;
      if (res.ok && result?.ok) {
        setState((p) => ({ ...p, [id]: { ...p[id], saved: true } }));
        pending.current.delete(id);
        showToast("Tipp gespeichert");
      } else {
        setErrors((p) => ({ ...p, [id]: result?.error ?? "Speichern fehlgeschlagen" }));
      }
    } catch {
      setErrors((p) => ({ ...p, [id]: "Netzwerkfehler" }));
    }
  }

  async function confirmAndSaveChampion() {
    if (!champion || championBusy || championFinal || initial.seasonLocked) return;
    const sure = window.confirm(
      `${champion} als deinen Meister setzen?\n\nAchtung: Der Tipp ist EINMALIG und kann danach nicht mehr geändert werden.`,
    );
    if (!sure) return;
    setChampionBusy(true);
    try {
      const res = await fetch("/api/tips/bulk", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tips: [], champion }),
      });
      const json = await res.json();
      if (res.ok && json.champion?.ok) {
        setChampionFinal(true);
        showToast("Meister-Tipp gespeichert");
      } else {
        showToast(json.champion?.error ?? "Meister-Tipp fehlgeschlagen");
      }
    } catch {
      showToast("Netzwerkfehler");
    } finally {
      setChampionBusy(false);
    }
  }

  const relPicked = [rel1, rel2, rel3].filter(Boolean);
  const relReady = relPicked.length === 3 && new Set(relPicked).size === 3;

  async function confirmAndSaveRelegation() {
    if (!relReady || relegationBusy || relegationFinal || initial.seasonLocked) return;
    const sure = window.confirm(
      `${rel1}, ${rel2} und ${rel3} als deine Absteiger setzen?\n\nAchtung: Der Tipp ist EINMALIG und kann danach nicht mehr geändert werden.`,
    );
    if (!sure) return;
    setRelegationBusy(true);
    try {
      const res = await fetch("/api/tips/bulk", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tips: [], relegation: [rel1, rel2, rel3] }),
      });
      const json = await res.json();
      if (res.ok && json.relegation?.ok) {
        setRelegationFinal(true);
        showToast("Absteiger-Tipp gespeichert");
      } else {
        showToast(json.relegation?.error ?? "Absteiger-Tipp fehlgeschlagen");
      }
    } catch {
      showToast("Netzwerkfehler");
    } finally {
      setRelegationBusy(false);
    }
  }

  function teamOptions(exclude: string[] = []) {
    return BULI_TEAMS.filter((t) => !exclude.includes(t.name)).map((t) => (
      <option key={t.name} value={t.name}>
        {t.name}
      </option>
    ));
  }

  return (
    <>
      <div className="scroll">
        <AppBar
          action={
            <Link href="/regeln" className="icon-btn" aria-label="Tipp-Regeln">
              <Info size={19} />
            </Link>
          }
        />
        <span className="kicker">Deine Tipps</span>
        <h1 className="h1" style={{ marginTop: 4 }}>Bundesliga 2026/27</h1>
        <p className="t-small" style={{ marginTop: 6, marginBottom: 8 }}>
          Tipps werden automatisch gespeichert — kein Klick nötig.
        </p>

        {/* Meister-Tipp */}
        <div className="champion-card" style={{ marginTop: 18 }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 12 }}>
            <span className="kicker" style={{ display: "flex", alignItems: "center", gap: 6 }}>
              <Award size={14} /> Mein Meister
            </span>
            <span className="points-badge">+10 Pkt</span>
          </div>
          <select
            value={champion}
            onChange={(e) => setChampion(e.target.value)}
            disabled={initial.seasonLocked || championFinal}
          >
            <option value="">– wähle einen Klub –</option>
            {teamOptions()}
            {champion && !BULI_TEAMS.some((t) => t.name === champion) && (
              <option value={champion}>{champion}</option>
            )}
          </select>
          {!championFinal && !initial.seasonLocked && (
            <button
              className="btn btn-primary"
              style={{ marginTop: 10 }}
              onClick={confirmAndSaveChampion}
              disabled={!champion || championBusy}
            >
              {championBusy ? "Speichere…" : "Meister final setzen"}
            </button>
          )}
          <p className="t-small" style={{ marginTop: 8 }}>
            {championFinal
              ? "Dein Meister-Tipp ist final — kann nicht mehr geändert werden."
              : initial.seasonLocked
              ? "Sperrfrist überschritten — kein Meister-Tipp mehr möglich."
              : initial.seasonLockAt
              ? `Einmalig bis ${new Date(initial.seasonLockAt).toLocaleString("de-DE", { timeZone: "Europe/Berlin" })} Uhr setzbar — danach final.`
              : "Du kannst deinen Tipp einmalig setzen — Sperre ab Saisonstart."}
          </p>
        </div>

        {/* Absteiger-Tipp */}
        <div className="champion-card" style={{ marginTop: 12 }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 12 }}>
            <span className="kicker" style={{ display: "flex", alignItems: "center", gap: 6 }}>
              <TrendingDown size={14} /> Meine Absteiger
            </span>
            <span className="points-badge">je +5 Pkt</span>
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <select
              value={rel1}
              onChange={(e) => setRel1(e.target.value)}
              disabled={initial.seasonLocked || relegationFinal}
            >
              <option value="">– Absteiger 1 –</option>
              {teamOptions([rel2, rel3])}
              {rel1 && !BULI_TEAMS.some((t) => t.name === rel1) && (
                <option value={rel1}>{rel1}</option>
              )}
            </select>
            <select
              value={rel2}
              onChange={(e) => setRel2(e.target.value)}
              disabled={initial.seasonLocked || relegationFinal}
            >
              <option value="">– Absteiger 2 –</option>
              {teamOptions([rel1, rel3])}
              {rel2 && !BULI_TEAMS.some((t) => t.name === rel2) && (
                <option value={rel2}>{rel2}</option>
              )}
            </select>
            <select
              value={rel3}
              onChange={(e) => setRel3(e.target.value)}
              disabled={initial.seasonLocked || relegationFinal}
            >
              <option value="">– Absteiger 3 –</option>
              {teamOptions([rel1, rel2])}
              {rel3 && !BULI_TEAMS.some((t) => t.name === rel3) && (
                <option value={rel3}>{rel3}</option>
              )}
            </select>
          </div>
          {!relegationFinal && !initial.seasonLocked && (
            <button
              className="btn btn-primary"
              style={{ marginTop: 10 }}
              onClick={confirmAndSaveRelegation}
              disabled={!relReady || relegationBusy}
            >
              {relegationBusy ? "Speichere…" : "Absteiger final setzen"}
            </button>
          )}
          <p className="t-small" style={{ marginTop: 8 }}>
            {relegationFinal
              ? "Dein Absteiger-Tipp ist final — kann nicht mehr geändert werden."
              : initial.seasonLocked
              ? "Sperrfrist überschritten — kein Absteiger-Tipp mehr möglich."
              : "Wähle die 3 Klubs, die am Saisonende absteigen (Plätze 16–18)."}
          </p>
        </div>

        {openBySpieltag.length === 0 && (
          <p className="t-small" style={{ marginTop: 24 }}>Keine offenen Spiele.</p>
        )}

        {openBySpieltag.map(([name, ms]) => (
          <details key={name} open={name === firstOpenSpieltag} style={{ marginTop: 14 }}>
            <summary
              className="kicker"
              style={{ cursor: "pointer", padding: "6px 0", userSelect: "none" }}
            >
              {name} · {ms.length} Spiele
            </summary>
            {ms.map((m) => (
              <div key={m.id}>
                <MatchCard
                  match={m}
                  tip={state[m.id]}
                  onChange={(t) => setMatch(m.id, t)}
                  onEdit={() => editMatch(m.id)}
                />
                {errors[m.id] && (
                  <div style={{ color: "var(--loss)", fontSize: 12, padding: "0 8px 12px" }}>
                    {errors[m.id]}
                  </div>
                )}
              </div>
            ))}
          </details>
        ))}

        {lockedMatches.length > 0 && (
          <>
            <div className="section-head">
              <span className="kicker">Gesperrte Spiele</span>
            </div>
            {lockedMatches.map((m) => (
              <MatchCard key={m.id} match={m} tip={state[m.id]} />
            ))}
          </>
        )}
      </div>

      <Toast show={!!toast}>{toast}</Toast>
    </>
  );
}
