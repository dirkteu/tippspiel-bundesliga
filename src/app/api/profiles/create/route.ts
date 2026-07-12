import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { z } from "zod";
import { supabaseService } from "@/lib/supabase/server";
import { generateLoginToken, LOGIN_TOKEN_COOKIE } from "@/lib/auth";

const Body = z.object({
  invite_code: z.string().min(4).max(64),
  // username optional: bei Re-Login (joined_at gesetzt) wird er ignoriert.
  username: z
    .string()
    .min(2)
    .max(20)
    .regex(/^[\p{L}\p{N} _.-]+$/u, "Nur Buchstaben, Zahlen, Leer-/Sonderzeichen")
    .optional(),
});

export async function POST(req: Request) {
  const json = await req.json();
  const parsed = Body.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", details: parsed.error.format() },
      { status: 400 },
    );
  }
  const { invite_code, username } = parsed.data;
  const sb = supabaseService();

  // 1. Profil über Invite-Code finden (existiert bereits — vom Admin angelegt)
  const { data: profile } = await sb
    .from("profiles")
    .select("id,joined_at,login_token,avatar_url")
    .eq("invite_code", invite_code)
    .maybeSingle();
  if (!profile) {
    return NextResponse.json({ error: "Ungültiger Einladungs-Code" }, { status: 404 });
  }

  // 2. Bereits beigetreten? → bestehenden Token zurückliefern
  if (profile.joined_at && profile.login_token) {
    const c = await cookies();
    c.set(LOGIN_TOKEN_COOKIE, profile.login_token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 24 * 365,
    });
    return NextResponse.json({
      login_token: profile.login_token,
      profile_id: profile.id,
      reused: true,
    });
  }

  // 3. Erst-Join: Pseudonym Pflicht + auf Eindeutigkeit prüfen
  if (!username) {
    return NextResponse.json(
      { error: "Pseudonym erforderlich" },
      { status: 400 },
    );
  }
  const { data: dupe } = await sb
    .from("profiles")
    .select("id")
    .eq("username", username)
    .neq("id", profile.id)
    .maybeSingle();
  if (dupe) {
    return NextResponse.json(
      { error: "Pseudonym bereits vergeben — bitte ein anderes wählen" },
      { status: 409 },
    );
  }

  // 4. Profil UPDATEn
  const login_token = generateLoginToken();
  const { error: updErr } = await sb
    .from("profiles")
    .update({
      username,
      login_token,
      joined_at: new Date().toISOString(),
    })
    .eq("id", profile.id);
  if (updErr) {
    return NextResponse.json({ error: "DB-Update fehlgeschlagen: " + updErr.message }, { status: 500 });
  }

  // 5. Cookie + Antwort
  const c = await cookies();
  c.set(LOGIN_TOKEN_COOKIE, login_token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
  });

  return NextResponse.json({
    login_token,
    profile_id: profile.id,
    reused: false,
  });
}
