import { notFound, redirect } from "next/navigation";
import { supabaseService } from "@/lib/supabase/server";
import { getSession } from "@/lib/auth";
import { JoinForm } from "./JoinForm";
import { AutoRelogin } from "./AutoRelogin";

interface PageProps {
  params: Promise<{ code: string }>;
}

export default async function JoinPage({ params }: PageProps) {
  const { code } = await params;

  const session = await getSession();
  if (session) redirect("/spieltag");

  const sb = supabaseService();
  const { data: profile } = await sb
    .from("profiles")
    .select("id,joined_at,username")
    .eq("invite_code", code)
    .maybeSingle();

  if (!profile) notFound();

  // Bereits beigetreten? → Auto-Relogin in einem anderen Browser.
  // Keine erneute Pseudonym-Abfrage, einfach Cookie setzen und weiter.
  if (profile.joined_at) {
    return (
      <div className="shell">
        <div className="screen">
          <AutoRelogin code={code} username={profile.username} />
        </div>
      </div>
    );
  }

  return (
    <div className="shell">
      <div className="screen">
        <JoinForm code={code} />
      </div>
    </div>
  );
}
