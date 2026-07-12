import { NextResponse } from "next/server";
import { z } from "zod";
import { getSession } from "@/lib/auth";
import { supabaseService } from "@/lib/supabase/server";

const Body = z.object({
  tips: z
    .array(
      z.object({
        match_id: z.string().uuid(),
        tip_1: z.number().int().min(0).max(30),
        tip_2: z.number().int().min(0).max(30),
      }),
    )
    .max(120),
  champion: z.string().min(2).max(40).optional(),
  // Absteiger-Tipp: genau 3 verschiedene Klubs, einmalig (DB-Trigger).
  relegation: z.array(z.string().min(2).max(40)).length(3).optional(),
});

export async function POST(req: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Nicht eingeloggt" }, { status: 401 });

  const parsed = Body.safeParse(await req.json());
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", details: parsed.error.format() },
      { status: 400 },
    );
  }
  const sb = supabaseService();
  const results: { match_id: string; ok: boolean; error?: string }[] = [];

  // Pro Tipp einzelne Upserts — der Sperrfrist-Trigger sperrt einzelne Spiele.
  // Ein gesperrtes Spiel rollt nicht alle anderen mit zurück.
  for (const t of parsed.data.tips) {
    const { error } = await sb
      .from("tips")
      .upsert(
        {
          profile_id: session.profile.id,
          match_id: t.match_id,
          tip_1: t.tip_1,
          tip_2: t.tip_2,
        },
        { onConflict: "profile_id,match_id" },
      );
    if (error) {
      results.push({ match_id: t.match_id, ok: false, error: friendly(error.message) });
    } else {
      results.push({ match_id: t.match_id, ok: true });
    }
  }

  let championResult: { ok: boolean; error?: string } | undefined;
  if (parsed.data.champion) {
    const { error } = await sb.from("champion_tips").upsert(
      {
        profile_id: session.profile.id,
        champion_team: parsed.data.champion,
      },
      { onConflict: "profile_id" },
    );
    championResult = error
      ? { ok: false, error: friendly(error.message) }
      : { ok: true };
  }

  let relegationResult: { ok: boolean; error?: string } | undefined;
  if (parsed.data.relegation) {
    const [r1, r2, r3] = parsed.data.relegation;
    if (new Set(parsed.data.relegation).size !== 3) {
      relegationResult = { ok: false, error: "Drei verschiedene Klubs wählen" };
    } else {
      const { error } = await sb.from("relegation_tips").upsert(
        {
          profile_id: session.profile.id,
          team_1: r1,
          team_2: r2,
          team_3: r3,
        },
        { onConflict: "profile_id" },
      );
      relegationResult = error
        ? { ok: false, error: friendly(error.message) }
        : { ok: true };
    }
  }

  return NextResponse.json({ results, champion: championResult, relegation: relegationResult });
}

function friendly(msg: string): string {
  if (msg.includes("Meister-Tipp ist final"))
    return "Meister-Tipp ist final — nicht mehr änderbar";
  if (msg.includes("Meister-Tipp gesperrt")) return "Meister-Sperrfrist überschritten";
  if (msg.includes("Absteiger-Tipp ist final"))
    return "Absteiger-Tipp ist final — nicht mehr änderbar";
  if (msg.includes("Absteiger-Tipp gesperrt")) return "Absteiger-Sperrfrist überschritten";
  if (msg.includes("Tippen gesperrt")) return "Sperrfrist überschritten";
  return msg;
}
