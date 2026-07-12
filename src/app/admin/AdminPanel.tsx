"use client";
import { useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Camera,
  Check,
  Copy,
  Lock,
  Menu,
  Pencil,
  Plus,
  Trash2,
  Upload,
  UserPlus,
  X,
} from "lucide-react";
import { BULI_TEAMS } from "@/lib/teams-buli2627";
import { TeamBadge } from "@/components/TeamBadge";

/* =========================================================================
   AdminPanel — Buli-Tipp (Einzelspieler)
   - Mitspieler pflegen (Name → Einladungslink, Avatar optional)
   - Spiele pflegen (gruppiert nach Spieltag, Ergebnis-Eintrag)
   - Meister + Absteiger setzen (Saison-Bonustipps)
   ========================================================================= */

// ---------------------------------------------------------------- Types -----

interface RosterPlayer {
  id: string;
  real_name: string | null;
  invite_code: string | null;
  joined_at: string | null;
  username: string | null;
  avatar_url?: string | null;
}

interface Match {
  id: string;
  group_name: string | null;
  round: "group" | "r32" | "r16" | "qf" | "sf" | "3rd" | "final";
  team_1: string;
  team_2: string;
  flag_1: string | null;
  flag_2: string | null;
  match_date: string;
  locked_at: string | null;
  result_1: number | null;
  result_2: number | null;
  stadium: string | null;
}

interface TournamentConfig {
  id: number;
  champion_lock_at: string;
  official_champion: string | null;
  official_relegated: string[] | null;
}

interface Props {
  roster: RosterPlayer[];
  matches: Match[];
  config: TournamentConfig | null;
}

// ---------------------------------------------------------- Helpers --------

function fmtDateTime(iso: string): string {
  try {
    return new Date(iso).toLocaleString("de-DE", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      timeZone: "Europe/Berlin",
    });
  } catch {
    return iso;
  }
}

function toDatetimeLocal(iso: string): string {
  // ISO → "YYYY-MM-DDTHH:MM" für <input type="datetime-local">
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function fromDatetimeLocal(local: string): string {
  // "YYYY-MM-DDTHH:MM" → ISO mit Offset (lokal interpretiert)
  return new Date(local).toISOString();
}

/** "Spieltag 7" → 7 (unbekanntes Format → ans Ende sortieren). */
function spieltagNo(groupName: string | null): number {
  const m = /(\d+)/.exec(groupName ?? "");
  return m ? Number(m[1]) : 999;
}

// ====================================================== AdminPanel =========

type AdminTab = "A" | "B";
const TAB_TITLES: Record<AdminTab, string> = {
  A: "Mitspieler",
  B: "Spiele & Einstellungen",
};

export function AdminPanel({ roster, matches, config }: Props) {
  const router = useRouter();
  const [tab, setTab] = useState<AdminTab>("A");
  const [menuOpen, setMenuOpen] = useState(false);

  const refresh = () => router.refresh();

  function logout() {
    document.cookie = "sq_admin=; Max-Age=0; path=/";
    document.cookie = "sq_admin=; Max-Age=0; path=/admin";
    router.refresh();
  }

  function pickTab(next: AdminTab) {
    setTab(next);
    setMenuOpen(false);
  }

  return (
    <div className="scroll" style={{ padding: "0 20px 60px" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 22, gap: 12 }}>
        <button
          type="button"
          className="icon-btn"
          aria-label="Menü"
          onClick={() => setMenuOpen((v) => !v)}
        >
          <Menu size={19} />
        </button>
        <div style={{ flex: 1, minWidth: 0 }}>
          <span className="kicker">Admin</span>
          <h1 className="h1" style={{ marginTop: 2, fontSize: 22 }}>
            {TAB_TITLES[tab]}
          </h1>
        </div>
        <button
          className="btn btn-ghost"
          style={{ width: "auto", padding: "8px 14px", fontSize: 13 }}
          onClick={logout}
        >
          Abmelden
        </button>
      </div>

      {menuOpen && (
        <div
          className="card pad"
          style={{
            marginTop: 16,
            display: "flex",
            flexDirection: "column",
            gap: 6,
            background: "var(--bg-elevated)",
          }}
        >
          {(["A", "B"] as AdminTab[]).map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => pickTab(k)}
              className={`btn ${tab === k ? "btn-primary" : "btn-ghost"}`}
              style={{
                justifyContent: "flex-start",
                textAlign: "left",
                padding: "12px 14px",
                display: "flex",
                alignItems: "center",
                gap: 10,
              }}
            >
              <span
                style={{
                  width: 22,
                  height: 22,
                  borderRadius: 6,
                  background: tab === k ? "rgba(255,255,255,.18)" : "var(--surface-2)",
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontSize: 12,
                  fontWeight: 700,
                }}
              >
                {k}
              </span>
              {TAB_TITLES[k]}
            </button>
          ))}
        </div>
      )}

      {tab === "A" && <RosterSection roster={roster} onChange={refresh} />}
      {tab === "B" && (
        <>
          <MatchesSection matches={matches} onChange={refresh} />
          <ConfigSection config={config} onChange={refresh} />
        </>
      )}
    </div>
  );
}

// ====================================================== Mitspieler =========

function RosterSection({
  roster,
  onChange,
}: {
  roster: RosterPlayer[];
  onChange: () => void;
}) {
  return (
    <section>
      <div className="section-head">
        <span className="kicker">Mitspieler · {roster.length}</span>
      </div>
      <NewPlayerForm onCreated={onChange} />
      <div style={{ display: "flex", flexDirection: "column", gap: 10, marginTop: 14 }}>
        {roster.map((p) => (
          <PlayerCard key={p.id} player={p} onChange={onChange} />
        ))}
        {roster.length === 0 && (
          <p className="t-small" style={{ color: "var(--fg4)", marginTop: 8 }}>
            Noch keine Mitspieler — füge welche hinzu.
          </p>
        )}
      </div>
    </section>
  );
}

function NewPlayerForm({ onCreated }: { onCreated: () => void }) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function submit() {
    if (name.trim().length < 1) return;
    setBusy(true);
    setErr(null);
    try {
      const res = await fetch("/api/admin/roster", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ real_name: name.trim() }),
      });
      const json = await res.json();
      if (!res.ok) {
        setErr(json.error ?? "Fehler beim Anlegen");
        return;
      }
      setName("");
      setOpen(false);
      onCreated();
    } catch {
      setErr("Netzwerkfehler");
    } finally {
      setBusy(false);
    }
  }

  if (!open) {
    return (
      <button
        className="btn btn-secondary"
        style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 8 }}
        onClick={() => setOpen(true)}
      >
        <UserPlus size={18} /> Mitspieler hinzufügen
      </button>
    );
  }

  return (
    <div className="card pad" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      <input
        className="field-input"
        placeholder="Name (z. B. Christian G)"
        value={name}
        onChange={(e) => setName(e.target.value)}
        maxLength={60}
      />
      {err && <p style={{ color: "var(--loss)", fontSize: 13 }}>{err}</p>}
      <div style={{ display: "flex", gap: 8 }}>
        <button className="btn btn-ghost" style={{ flex: 1 }} onClick={() => setOpen(false)}>
          Abbrechen
        </button>
        <button
          className="btn btn-primary"
          style={{ flex: 1 }}
          onClick={submit}
          disabled={busy || name.trim().length < 1}
        >
          {busy ? "Speichere…" : "Anlegen"}
        </button>
      </div>
    </div>
  );
}

function PlayerCard({
  player,
  onChange,
}: {
  player: RosterPlayer;
  onChange: () => void;
}) {
  const joined = !!player.joined_at;
  const [busy, setBusy] = useState(false);

  async function remove() {
    if (joined) return;
    if (!confirm(`${player.real_name} wirklich löschen?`)) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/admin/roster/${player.id}`, { method: "DELETE" });
      if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        alert(json.error ?? "Fehler beim Löschen");
        return;
      }
      onChange();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="card pad" style={{ display: "flex", gap: 12 }}>
      <AvatarBlock player={player} onChange={onChange} />
      <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 4, minWidth: 0 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <span style={{ fontWeight: 600, color: "var(--fg1)" }}>
            {player.real_name ?? "—"}
          </span>
          {joined && (
            <span className="locked-pill" style={{ background: "rgba(5,150,105,.10)", color: "var(--green-400)" }}>
              beigetreten
            </span>
          )}
        </div>
        {player.username && (
          <div style={{ fontSize: 12, color: "var(--fg3)" }}>
            Pseudonym: <span style={{ color: "var(--fg2)" }}>{player.username}</span>
          </div>
        )}
        <InviteLink code={player.invite_code} />
        <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
          <button
            className="btn btn-ghost"
            style={{ width: "auto", padding: "8px 12px", fontSize: 13, display: "flex", alignItems: "center", gap: 6 }}
            onClick={remove}
            disabled={joined || busy}
            title={joined ? "Bereits beigetreten — Löschen blockiert" : ""}
          >
            <Trash2 size={14} /> Löschen
          </button>
        </div>
      </div>
    </div>
  );
}

function InviteLink({ code }: { code: string | null }) {
  const [copied, setCopied] = useState(false);
  if (!code) return null;
  const url = typeof window !== "undefined" ? `${window.location.origin}/join/${code}` : `/join/${code}`;
  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* ignore */
    }
  }
  return (
    <button
      type="button"
      onClick={copy}
      className="btn btn-ghost"
      style={{
        width: "auto",
        padding: "6px 10px",
        marginTop: 6,
        fontSize: 12,
        display: "inline-flex",
        alignItems: "center",
        gap: 6,
        background: "var(--bg-elevated)",
        wordBreak: "break-all",
        textAlign: "left",
        fontFamily: "monospace",
      }}
    >
      {copied ? <Check size={13} /> : <Copy size={13} />}
      <span>{copied ? "Link kopiert" : `/${code}`}</span>
    </button>
  );
}

// ----------------------------------------------------- Avatar-Block --------

function AvatarBlock({
  player,
  onChange,
}: {
  player: RosterPlayer;
  onChange: () => void;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  // Cache-Buster — wird nach Upload/Delete hochgezählt, damit der Browser den
  // Preview-Endpoint neu lädt. Aus Props + ver direkt abgeleitet (kein useEffect).
  const [ver, setVer] = useState(0);
  const previewSrc = player.avatar_url
    ? `/api/admin/roster/${player.id}/avatar/preview?v=${ver}`
    : null;

  async function fileChosen(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    e.target.value = ""; // Reset, damit gleiche Datei nochmal wählbar ist
    if (!f) return;
    if (f.size > 20 * 1024 * 1024) {
      alert("Foto zu groß (>20MB) — bitte kleineres Bild auswählen.");
      return;
    }
    setBusy(true);
    try {
      // Auf max 800×800 verkleinern + als JPEG q=0.85 → ~50–200 KB.
      const dataUrl = await downscaleImage(f, 800, 0.85);
      const res = await fetch(`/api/admin/roster/${player.id}/avatar`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ image_data_url: dataUrl }),
      });
      if (!res.ok) {
        const j = await res.json().catch(() => ({}));
        alert(j.error ?? "Upload fehlgeschlagen");
        return;
      }
      setVer((v) => v + 1);
      onChange();
    } catch (err) {
      alert("Bildverarbeitung fehlgeschlagen: " + (err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function removeAvatar() {
    if (!player.avatar_url) return;
    if (!confirm("Foto wirklich entfernen?")) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/admin/roster/${player.id}/avatar`, { method: "DELETE" });
      if (!res.ok) {
        alert("Löschen fehlgeschlagen");
        return;
      }
      setVer((v) => v + 1);
      onChange();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 6, width: 84 }}>
      <div
        style={{
          width: 72,
          height: 72,
          borderRadius: "50%",
          overflow: "hidden",
          background: "var(--surface-2)",
          border: "1px solid var(--border-soft)",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          color: "var(--fg4)",
        }}
      >
        {previewSrc ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={previewSrc} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
        ) : (
          <Camera size={22} />
        )}
      </div>
      <input
        ref={fileRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        style={{ display: "none" }}
        onChange={fileChosen}
      />
      <div style={{ display: "flex", gap: 4 }}>
        <button
          type="button"
          className="icon-btn"
          style={{ width: 30, height: 30 }}
          onClick={() => fileRef.current?.click()}
          disabled={busy}
          aria-label="Foto hochladen"
          title="Foto hochladen"
        >
          <Upload size={14} />
        </button>
        {player.avatar_url && (
          <button
            type="button"
            className="icon-btn"
            style={{ width: 30, height: 30 }}
            onClick={removeAvatar}
            disabled={busy}
            aria-label="Foto entfernen"
            title="Foto entfernen"
          >
            <X size={14} />
          </button>
        )}
      </div>
    </div>
  );
}

function readAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

/**
 * Lädt das Bild, skaliert auf max `maxSize` (längere Seite) und liefert
 * eine JPEG-data-URL mit der gegebenen Qualität.
 */
async function downscaleImage(
  file: File,
  maxSize: number,
  quality: number,
): Promise<string> {
  const dataUrl = await readAsDataUrl(file);
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const i = new Image();
    i.onload = () => resolve(i);
    i.onerror = () => reject(new Error("Bild nicht lesbar"));
    i.src = dataUrl;
  });
  const ratio = Math.min(1, maxSize / Math.max(img.width, img.height));
  const w = Math.round(img.width * ratio);
  const h = Math.round(img.height * ratio);
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas-Kontext nicht verfügbar");
  ctx.drawImage(img, 0, 0, w, h);
  return canvas.toDataURL("image/jpeg", quality);
}

// ====================================================== Matches ==========

function MatchesSection({
  matches,
  onChange,
}: {
  matches: Match[];
  onChange: () => void;
}) {
  // Nach Spieltag (group_name) gruppieren, numerisch sortiert.
  const grouped = useMemo(() => {
    const map = new Map<string, Match[]>();
    for (const m of matches) {
      const key = m.group_name ?? "Ohne Spieltag";
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(m);
    }
    return [...map.entries()].sort(
      (a, b) => spieltagNo(a[0]) - spieltagNo(b[0]) || a[0].localeCompare(b[0]),
    );
  }, [matches]);

  // Standard-offen: der erste Spieltag mit noch offenem Ergebnis.
  const defaultOpen = useMemo(() => {
    for (const [name, ms] of grouped) {
      if (ms.some((m) => m.result_1 == null || m.result_2 == null)) return name;
    }
    return grouped[0]?.[0] ?? "";
  }, [grouped]);

  return (
    <section>
      <div className="section-head">
        <span className="kicker">Spiele · {matches.length}</span>
      </div>
      <NewMatchForm onCreated={onChange} />
      <div style={{ display: "flex", flexDirection: "column", gap: 10, marginTop: 16 }}>
        {grouped.map(([name, ms]) => {
          const done = ms.filter((m) => m.result_1 != null && m.result_2 != null).length;
          return (
            <details key={name} open={name === defaultOpen}>
              <summary
                className="kicker"
                style={{ cursor: "pointer", padding: "6px 0", userSelect: "none" }}
              >
                {name} · {done}/{ms.length} gewertet
              </summary>
              <div style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 8 }}>
                {ms
                  .slice()
                  .sort((a, b) => a.match_date.localeCompare(b.match_date))
                  .map((m) => (
                    <AdminMatchCard key={m.id} match={m} onChange={onChange} />
                  ))}
              </div>
            </details>
          );
        })}
        {matches.length === 0 && (
          <p className="t-small" style={{ color: "var(--fg4)" }}>
            Noch keine Spiele — Spielplan per `node scripts/import-buli-spielplan.mjs` importieren.
          </p>
        )}
      </div>
    </section>
  );
}

function AdminMatchCard({ match, onChange }: { match: Match; onChange: () => void }) {
  const [editing, setEditing] = useState(false);
  const [r1, setR1] = useState<string>(match.result_1 == null ? "" : String(match.result_1));
  const [r2, setR2] = useState<string>(match.result_2 == null ? "" : String(match.result_2));
  const [savingResult, setSavingResult] = useState(false);
  const dirty =
    r1 !== (match.result_1 == null ? "" : String(match.result_1)) ||
    r2 !== (match.result_2 == null ? "" : String(match.result_2));

  async function saveResult() {
    setSavingResult(true);
    try {
      const res = await fetch("/api/admin/results", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          match_id: match.id,
          result_1: r1 === "" ? null : Number(r1),
          result_2: r2 === "" ? null : Number(r2),
        }),
      });
      if (!res.ok) {
        const j = await res.json().catch(() => ({}));
        alert(j.error ?? "Speichern fehlgeschlagen");
        return;
      }
      onChange();
    } finally {
      setSavingResult(false);
    }
  }

  return (
    <div className="card pad" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 11, color: "var(--fg4)" }}>
        <span>{fmtDateTime(match.match_date)}</span>
        <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
          {match.stadium ? `📍 ${match.stadium}` : ""}
          <button
            type="button"
            className="icon-btn"
            aria-label="Spiel bearbeiten"
            title="Spiel bearbeiten (Teams, Datum, Stadion)"
            onClick={() => setEditing((v) => !v)}
            style={{ width: 26, height: 26 }}
          >
            {editing ? <X size={13} /> : <Pencil size={13} />}
          </button>
        </span>
      </div>

      {editing ? (
        <EditMatchForm
          match={match}
          onSaved={() => {
            setEditing(false);
            onChange();
          }}
        />
      ) : (
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
          <div style={{ flex: 1, display: "flex", alignItems: "center", gap: 8 }}>
            <TeamBadge value={match.flag_1} size={24} />
            <span style={{ fontSize: 14, color: "var(--fg1)" }}>{match.team_1}</span>
          </div>
          <span style={{ color: "var(--fg4)", fontSize: 13 }}>vs</span>
          <div style={{ flex: 1, display: "flex", alignItems: "center", gap: 8, justifyContent: "flex-end" }}>
            <span style={{ fontSize: 14, color: "var(--fg1)" }}>{match.team_2}</span>
            <TeamBadge value={match.flag_2} size={24} />
          </div>
        </div>
      )}

      {/* Ergebnis-Block */}
      <div
        style={{
          background: "var(--bg-elevated)",
          borderRadius: 12,
          padding: "12px 14px",
          display: "flex",
          alignItems: "center",
          gap: 10,
        }}
      >
        <span className="kicker" style={{ marginRight: "auto" }}>Ergebnis</span>
        <input
          type="number"
          min={0}
          max={30}
          className="field-input"
          style={{ width: 64, padding: "8px 10px", textAlign: "center", fontSize: 18, fontWeight: 700 }}
          value={r1}
          onChange={(e) => setR1(e.target.value)}
        />
        <span style={{ color: "var(--fg4)" }}>:</span>
        <input
          type="number"
          min={0}
          max={30}
          className="field-input"
          style={{ width: 64, padding: "8px 10px", textAlign: "center", fontSize: 18, fontWeight: 700 }}
          value={r2}
          onChange={(e) => setR2(e.target.value)}
        />
        <button
          className="btn btn-primary"
          style={{ width: "auto", padding: "10px 14px", fontSize: 13 }}
          onClick={saveResult}
          disabled={savingResult || !dirty}
        >
          {savingResult ? "…" : <Check size={14} />}
        </button>
      </div>

      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        {match.locked_at && new Date(match.locked_at) < new Date() ? (
          <span className="locked-pill"><Lock size={11} /> gesperrt</span>
        ) : (
          <span style={{ fontSize: 11, color: "var(--fg4)" }}>
            sperrt {match.locked_at ? fmtDateTime(match.locked_at) : "—"}
          </span>
        )}
      </div>
    </div>
  );
}

function teamSelectOptions() {
  return BULI_TEAMS.map((t) => (
    <option key={t.name} value={t.name}>
      {t.name}
    </option>
  ));
}

/**
 * Inline-Bearbeitung eines Spiels (Teams, Anstoß, Stadion) via PATCH.
 * Für Terminverschiebungen der DFL oder manuelle Korrekturen.
 */
function EditMatchForm({ match, onSaved }: { match: Match; onSaved: () => void }) {
  const [t1, setT1] = useState(match.team_1);
  const [t2, setT2] = useState(match.team_2);
  const [f1, setF1] = useState(match.flag_1 ?? "");
  const [f2, setF2] = useState(match.flag_2 ?? "");
  const [date, setDate] = useState(toDatetimeLocal(match.match_date));
  const [stadium, setStadium] = useState(match.stadium ?? "");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  function fillTeam(slot: 1 | 2, name: string) {
    const t = BULI_TEAMS.find((x) => x.name === name);
    if (slot === 1) {
      setT1(name);
      setF1(t?.flag ?? "");
    } else {
      setT2(name);
      setF2(t?.flag ?? "");
    }
  }

  async function save() {
    setBusy(true);
    setErr(null);
    try {
      const res = await fetch(`/api/admin/matches/${match.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          team_1: t1.trim(),
          team_2: t2.trim(),
          flag_1: f1.trim() || "🏳️",
          flag_2: f2.trim() || "🏳️",
          match_date: fromDatetimeLocal(date),
          stadium: stadium.trim() || null,
        }),
      });
      if (!res.ok) {
        const j = await res.json().catch(() => ({}));
        setErr(j.error ?? "Speichern fehlgeschlagen");
        return;
      }
      onSaved();
    } catch {
      setErr("Netzwerkfehler");
    } finally {
      setBusy(false);
    }
  }

  function teamSelect(slot: 1 | 2, value: string) {
    return (
      <select
        className="field-input"
        value={value}
        onChange={(e) => fillTeam(slot, e.target.value)}
        style={{ flex: 1 }}
      >
        <option value="">— Mannschaft {slot} —</option>
        {teamSelectOptions()}
        {value && !BULI_TEAMS.some((t) => t.name === value) && (
          <option value={value}>{value}</option>
        )}
      </select>
    );
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
      <div style={{ display: "flex", gap: 8 }}>{teamSelect(1, t1)}</div>
      <div style={{ display: "flex", gap: 8 }}>{teamSelect(2, t2)}</div>
      <div style={{ display: "flex", gap: 8 }}>
        <input
          type="datetime-local"
          className="field-input"
          value={date}
          onChange={(e) => setDate(e.target.value)}
          style={{ flex: 1 }}
        />
        <input
          className="field-input"
          placeholder="Stadion"
          value={stadium}
          onChange={(e) => setStadium(e.target.value)}
          maxLength={80}
          style={{ flex: 1 }}
        />
      </div>
      {err && <p style={{ color: "var(--loss)", fontSize: 13, margin: 0 }}>{err}</p>}
      <button
        className="btn btn-primary"
        onClick={save}
        disabled={busy || !t1.trim() || !t2.trim() || !date}
      >
        {busy ? "Speichere…" : "Änderungen speichern"}
      </button>
    </div>
  );
}

/** Manuelles Anlegen einzelner Spiele (Normalfall ist der Spielplan-Import). */
function NewMatchForm({ onCreated }: { onCreated: () => void }) {
  const [open, setOpen] = useState(false);
  const [group, setGroup] = useState("");
  const [t1, setT1] = useState("");
  const [t2, setT2] = useState("");
  const [f1, setF1] = useState("");
  const [f2, setF2] = useState("");
  const [date, setDate] = useState(toDatetimeLocal(new Date().toISOString()));
  const [stadium, setStadium] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  function fillTeam(slot: 1 | 2, name: string) {
    const t = BULI_TEAMS.find((x) => x.name === name);
    if (slot === 1) {
      setT1(name);
      setF1(t?.flag ?? "");
    } else {
      setT2(name);
      setF2(t?.flag ?? "");
    }
  }

  async function submit() {
    setBusy(true);
    setErr(null);
    try {
      const res = await fetch("/api/admin/matches", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          group_name: group.trim() || "Spieltag ?",
          round: "group",
          team_1: t1.trim(),
          team_2: t2.trim(),
          flag_1: f1.trim() || "🏳️",
          flag_2: f2.trim() || "🏳️",
          match_date: fromDatetimeLocal(date),
          stadium: stadium.trim() || null,
        }),
      });
      const j = await res.json();
      if (!res.ok) {
        setErr(j.error ?? "Anlegen fehlgeschlagen");
        return;
      }
      setGroup(""); setT1(""); setT2(""); setF1(""); setF2(""); setStadium("");
      setOpen(false);
      onCreated();
    } finally {
      setBusy(false);
    }
  }

  if (!open) {
    return (
      <button
        className="btn btn-secondary"
        style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 8 }}
        onClick={() => setOpen(true)}
      >
        <Plus size={18} /> Spiel anlegen
      </button>
    );
  }

  return (
    <div className="card pad" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      <input
        className="field-input"
        placeholder="Spieltag (z. B. Spieltag 12)"
        value={group}
        onChange={(e) => setGroup(e.target.value)}
        maxLength={40}
      />

      <label className="kicker">Heim</label>
      <select
        className="field-input"
        value={t1}
        onChange={(e) => fillTeam(1, e.target.value)}
      >
        <option value="">— Heim-Mannschaft —</option>
        {teamSelectOptions()}
      </select>

      <label className="kicker">Auswärts</label>
      <select
        className="field-input"
        value={t2}
        onChange={(e) => fillTeam(2, e.target.value)}
      >
        <option value="">— Auswärts-Mannschaft —</option>
        {teamSelectOptions()}
      </select>

      <label className="kicker">Anstoß (lokale Zeit)</label>
      <input
        type="datetime-local"
        className="field-input"
        value={date}
        onChange={(e) => setDate(e.target.value)}
      />
      <input
        className="field-input"
        placeholder="Stadion (optional)"
        value={stadium}
        onChange={(e) => setStadium(e.target.value)}
        maxLength={80}
      />
      {err && <p style={{ color: "var(--loss)", fontSize: 13 }}>{err}</p>}
      <div style={{ display: "flex", gap: 8 }}>
        <button className="btn btn-ghost" style={{ flex: 1 }} onClick={() => setOpen(false)}>
          Abbrechen
        </button>
        <button
          className="btn btn-primary"
          style={{ flex: 1 }}
          onClick={submit}
          disabled={busy || !t1 || !t2 || !date}
        >
          {busy ? "Speichere…" : "Anlegen"}
        </button>
      </div>
    </div>
  );
}

// ====================================================== Config ==========

function ConfigSection({
  config,
  onChange,
}: {
  config: TournamentConfig | null;
  onChange: () => void;
}) {
  const [champion, setChampion] = useState(config?.official_champion ?? "");
  const relegated = config?.official_relegated ?? [];
  const [rel1, setRel1] = useState(relegated[0] ?? "");
  const [rel2, setRel2] = useState(relegated[1] ?? "");
  const [rel3, setRel3] = useState(relegated[2] ?? "");
  const [busy, setBusy] = useState(false);

  const relPicked = [rel1, rel2, rel3].filter(Boolean);
  const relDirty =
    JSON.stringify(relPicked) !== JSON.stringify(relegated);
  const dirty = champion !== (config?.official_champion ?? "") || relDirty;

  async function save() {
    setBusy(true);
    try {
      const res = await fetch("/api/admin/champion", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          official_champion: champion.trim() || null,
          official_relegated: relPicked.length > 0 ? relPicked : null,
        }),
      });
      if (!res.ok) {
        const j = await res.json().catch(() => ({}));
        alert(j.error ?? "Speichern fehlgeschlagen");
        return;
      }
      onChange();
    } finally {
      setBusy(false);
    }
  }

  function relSelect(value: string, set: (v: string) => void, label: string) {
    return (
      <select className="field-input" value={value} onChange={(e) => set(e.target.value)}>
        <option value="">{label}</option>
        {teamSelectOptions()}
      </select>
    );
  }

  return (
    <section style={{ marginBottom: 40 }}>
      <div className="section-head">
        <span className="kicker">Saison-Ergebnis</span>
      </div>
      <div className="champion-card">
        <p className="t-small" style={{ marginBottom: 10 }}>
          Nach Saisonende: Meister + die 3 Absteiger setzen — die Bonus-Punkte
          (10 P Meister, je 5 P Absteiger) werden automatisch neu gewertet.
        </p>
        <label className="kicker">Deutscher Meister</label>
        <select value={champion} onChange={(e) => setChampion(e.target.value)}>
          <option value="">— Noch unbekannt —</option>
          {teamSelectOptions()}
        </select>
        <label className="kicker" style={{ marginTop: 10, display: "block" }}>Absteiger</label>
        <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          {relSelect(rel1, setRel1, "— Absteiger 1 —")}
          {relSelect(rel2, setRel2, "— Absteiger 2 —")}
          {relSelect(rel3, setRel3, "— Absteiger 3 —")}
        </div>
        <button
          className="btn btn-primary"
          style={{ marginTop: 12 }}
          onClick={save}
          disabled={busy || !dirty}
        >
          {busy ? "Speichere…" : "Saison-Ergebnis speichern"}
        </button>
        {config?.champion_lock_at && (
          <p className="t-small" style={{ marginTop: 10, color: "var(--fg4)" }}>
            Tipp-Sperrfrist (Meister/Absteiger): {fmtDateTime(config.champion_lock_at)}
          </p>
        )}
      </div>
    </section>
  );
}
