import Link from "next/link";
import { redirect } from "next/navigation";
import { createServerSupabaseClient, isSupabaseServerConfigured } from "../../../lib/supabase/server";
import { SignOutButton } from "../../../components/SignOutButton";

export default async function PanelEspecialistaPage() {
  if (!isSupabaseServerConfigured()) redirect("/acceso");
  const supabase = await createServerSupabaseClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/acceso");

  const { data: profile } = await supabase
    .from("profiles")
    .select("full_name, account_role, country_code, local_currency, onboarding_completed")
    .eq("id", user.id)
    .single();

  if (!profile?.onboarding_completed) redirect("/completar-perfil");
  if (profile.account_role !== "specialist") redirect("/panel/cliente");

  return (
    <main className="container" style={{ padding: "3rem 1rem", maxWidth: "820px" }}>
      <div className="auth-card">
        <h1 className="auth-heading" style={{ fontSize: "1.7rem" }}>Panel Especialista conectado</h1>
        <p className="auth-lead" style={{ margin: "0.5rem 0 1.25rem" }}>
          Sesión activa en Supabase para <strong>{profile.full_name}</strong> · País: <strong>{profile.country_code}</strong> · Moneda local: <strong>{profile.local_currency}</strong> (y USD internacional).
        </p>
        <p style={{ color: "var(--text-secondary)", marginBottom: "1.5rem" }}>
          La autenticación y la base de datos de Fase 5A están operativas. En la Fase 5B activaremos aquí todas las vistas del Dashboard de Especialista, Mensajes y Portafolio/Cursos.
        </p>
        <div style={{ display: "flex", gap: "0.75rem", flexWrap: "wrap" }}>
          <Link href="/" className="btn btn-primary">Volver al inicio</Link>
          <SignOutButton />
        </div>
      </div>
    </main>
  );
}
