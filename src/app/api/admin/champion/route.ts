import { NextResponse } from "next/server";
import { z } from "zod";
import { supabaseService } from "@/lib/supabase/server";
import { isAdmin } from "@/lib/admin-auth";

const Body = z.object({
  official_champion: z.string().min(2).max(40).nullable(),
  // Die 3 Absteiger nach Saisonende (Recalc-Trigger vergibt je 5 P).
  official_relegated: z.array(z.string().min(2).max(40)).max(3).nullable().optional(),
});

export async function POST(req: Request) {
  if (!(await isAdmin())) return NextResponse.json({ error: "Verboten" }, { status: 403 });
  const parsed = Body.safeParse(await req.json());
  if (!parsed.success) return NextResponse.json({ error: "Validation" }, { status: 400 });
  const sb = supabaseService();
  const update: Record<string, unknown> = {
    official_champion: parsed.data.official_champion,
  };
  if (parsed.data.official_relegated !== undefined) {
    update.official_relegated = parsed.data.official_relegated;
  }
  const { error } = await sb.from("tournament_config").update(update).eq("id", 1);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
