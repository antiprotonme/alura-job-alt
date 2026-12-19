import { NextResponse } from "next/server";
import { createServerSupabaseClient } from "../../../lib/supabase/server";

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const next = searchParams.get("next");

  if (code) {
    const supabase = await createServerSupabaseClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);

    if (!error) {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (user) {
        const { data: profile } = await supabase
          .from("profiles")
          .select("account_role, is_admin, onboarding_completed")
          .eq("id", user.id)
          .single();

        if (!profile || !profile.onboarding_completed) {
          return NextResponse.redirect(`${origin}/completar-perfil`);
        }
        if (next && next.startsWith("/")) {
          return NextResponse.redirect(`${origin}${next}`);
        }
        if (profile.is_admin) {
          return NextResponse.redirect(`${origin}/admin`);
        }
        return NextResponse.redirect(
          `${origin}${profile.account_role === "client" ? "/panel/cliente" : "/panel/especialista"}`
        );
      }
    }
  }

  return NextResponse.redirect(`${origin}/acceso?error=auth_callback`);
}
