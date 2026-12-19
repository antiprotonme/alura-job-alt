import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const next = searchParams.get("next");

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL || "";
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "";

  if (!code || !url || !anonKey) {
    return NextResponse.redirect(`${origin}/acceso?error=auth_callback`);
  }

  let redirectTo = `${origin}/completar-perfil`;
  const cookiesToApply: Array<{ name: string; value: string; options?: Record<string, unknown> }> = [];

  const supabase = createServerClient(url, anonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach((c) => cookiesToApply.push(c));
      },
    },
  });

  const { error } = await supabase.auth.exchangeCodeForSession(code);

  if (!error) {
    const { data: { user } } = await supabase.auth.getUser();
    if (user) {
      const { data: profile } = await supabase
        .from("profiles")
        .select("account_role, is_admin, onboarding_completed")
        .eq("id", user.id)
        .single();

      if (!profile || !profile.onboarding_completed) {
        redirectTo = `${origin}/completar-perfil`;
      } else if (next && next.startsWith("/")) {
        redirectTo = `${origin}${next}`;
      } else if (profile.is_admin) {
        redirectTo = `${origin}/admin`;
      } else {
        redirectTo = `${origin}${profile.account_role === "client" ? "/panel/cliente" : "/panel/especialista"}`;
      }
    }
  } else {
    redirectTo = `${origin}/acceso?error=auth_callback`;
  }

  const response = NextResponse.redirect(redirectTo);
  cookiesToApply.forEach(({ name, value, options }) => {
    response.cookies.set(name, value, options);
  });
  return response;
}
