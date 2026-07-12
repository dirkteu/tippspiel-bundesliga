import Link from "next/link";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";

export default async function WelcomePage() {
  const session = await getSession();
  if (session) redirect("/spieltag");

  return (
    <div className="shell">
      <div className="screen">
        <div
          className="scroll"
          style={{ display: "flex", flexDirection: "column", padding: "0 24px 40px" }}
        >
          <div
            style={{
              flex: 1,
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "center",
              gap: 22,
              textAlign: "center",
              minHeight: "70vh",
            }}
          >
            <img
              src="/logo.png"
              alt="Buli-Tipp"
              width={96}
              height={96}
              style={{ display: "block", objectFit: "contain" }}
            />
            <div>
              <div
                style={{
                  fontFamily: "var(--font-display)",
                  fontWeight: 700,
                  fontSize: 34,
                  letterSpacing: "-.02em",
                  color: "var(--fg1)",
                }}
              >
                BULI-<span style={{ color: "var(--green-500)" }}>TIPP</span>
              </div>
              <p className="t-body" style={{ marginTop: 10, maxWidth: 280 }}>
                Tippe alle Spiele der Bundesliga-Saison 2026/27 — jeden Spieltag,
                von der Eröffnung bis zur Meisterschale.
              </p>
            </div>

            <p className="t-small" style={{ maxWidth: 280, marginTop: 8 }}>
              Du brauchst einen WhatsApp-Link von deinem Spielleiter, um
              loszulegen.
            </p>
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            <Link href="/admin" className="btn btn-ghost" style={{ display: "block", textAlign: "center", textDecoration: "none" }}>
              Admin-Bereich
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
