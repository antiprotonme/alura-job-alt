import { redirect } from "next/navigation";
import { createServerSupabaseClient, isSupabaseServerConfigured } from "../../lib/supabase/server";
import { OnboardingClient } from "../../components/OnboardingClient";

export default async function CompletarPerfilPage() {
  if (!isSupabaseServerConfigured()) {
    redirect("/acceso");
  }
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect("/acceso");

  const { data: profile } = await supabase
    .from("profiles")
    .select("full_name, account_role, onboarding_completed")
    .eq("id", user.id)
    .single();

  if (profile?.onboarding_completed) {
    redirect(profile.account_role === "client" ? "/panel/cliente" : "/panel/especialista");
  }

  return <OnboardingClient initialName={profile?.full_name || user.user_metadata?.full_name || ""} />;
}
