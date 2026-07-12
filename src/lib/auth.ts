import "server-only";
import { cookies } from "next/headers";
import { supabaseService } from "@/lib/supabase/server";

export const LOGIN_TOKEN_COOKIE = "bt_login_token";

export interface AuthedSession {
  profile: {
    id: string;
    username: string;
    avatar_url: string | null;
    login_token: string;
  };
}

/**
 * Liest den login_token aus dem Cookie und liefert das Profil.
 * Liefert null, wenn nicht eingeloggt — Aufrufer entscheidet, ob umgeleitet wird.
 */
export async function getSession(): Promise<AuthedSession | null> {
  const c = await cookies();
  const token = c.get(LOGIN_TOKEN_COOKIE)?.value;
  if (!token) return null;
  return resolveToken(token);
}

export async function resolveToken(token: string): Promise<AuthedSession | null> {
  const sb = supabaseService();
  const { data: profile, error } = await sb
    .from("profiles")
    .select("id,username,avatar_url,login_token")
    .eq("login_token", token)
    .maybeSingle();
  if (error || !profile) return null;
  return { profile };
}

export function generateLoginToken(): string {
  return crypto.randomUUID().replace(/-/g, "") + crypto.randomUUID().replace(/-/g, "");
}

/**
 * Crockford-Base32-ähnliches Alphabet ohne verwechselbare Zeichen
 * (kein 0/O, 1/I/L). 31 Zeichen → 5-stellig ≈ 28,6 Mio Codes.
 * Reicht für eine Tipprunde (≤ 100 Spieler) locker, der Insert retried bei
 * Kollision in der API-Route.
 */
const INVITE_CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

export function generateInviteCode(length = 5): string {
  const buf = new Uint8Array(length);
  crypto.getRandomValues(buf);
  let out = "";
  for (let i = 0; i < length; i++) {
    out += INVITE_CODE_ALPHABET[buf[i] % INVITE_CODE_ALPHABET.length];
  }
  return out;
}
