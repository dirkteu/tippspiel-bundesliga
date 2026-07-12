"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/primitives/Button";

interface Props {
  code: string;
}

export function JoinForm({ code }: Props) {
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const ready = username.trim().length >= 2;

  async function submit() {
    if (!ready) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch("/api/profiles/create", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          invite_code: code,
          username: username.trim(),
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error ?? "Fehler beim Anlegen");
        setSubmitting(false);
        return;
      }
      if (json.login_token) localStorage.setItem("bt_login_token", json.login_token);
      router.replace("/spieltag");
    } catch (e) {
      setError("Netzwerkfehler");
      console.error(e);
      setSubmitting(false);
    }
  }

  return (
    <div
      className="scroll"
      style={{ padding: "0 24px 40px", display: "flex", flexDirection: "column" }}
    >
      <button
        type="button"
        className="icon-btn"
        style={{ marginTop: 8 }}
        onClick={() => history.back()}
        aria-label="Zurück"
      >
        <ArrowLeft size={19} />
      </button>
      <span className="kicker" style={{ marginTop: 22 }}>
        Buli-Tipp beitreten
      </span>
      <h1 className="h1" style={{ marginTop: 6 }}>
        Tritt dem Tippspiel bei.
      </h1>
      <p className="t-small" style={{ marginTop: 8, marginBottom: 26 }}>
        Lege dein Pseudonym fest — unter diesem Namen erscheinst du in der Rangliste.
      </p>

      <label className="kicker" style={{ marginBottom: 8 }}>Pseudonym</label>
      <input
        className="field-input"
        value={username}
        onChange={(e) => setUsername(e.target.value)}
        placeholder="z. B. SchwarzwaldBomber"
        maxLength={20}
        autoComplete="off"
      />

      {error && (
        <p style={{ color: "var(--loss)", marginTop: 14, fontSize: 14 }}>{error}</p>
      )}

      <Button variant="primary" disabled={!ready || submitting} onClick={submit} style={{ marginTop: 24 }}>
        {submitting ? "Speichere…" : "Beitreten & Tippen"}
      </Button>
    </div>
  );
}
