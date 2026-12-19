import Link from "next/link";
import { redirect } from "next/navigation";
import { createServerSupabaseClient, isSupabaseServerConfigured } from "../../lib/supabase/server";
import { SignOutButton } from "../../components/SignOutButton";

export default async function AdminPage() {
  if (!isSupabaseServerConfigured()) redirect("/acceso");
  const supabase = await createServerSupabaseClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/acceso");

  const { data: profile } = await supabase
    .from("profiles")
    .select("full_name, is_admin, account_role")
    .eq("id", user.id)
    .single();

  if (!profile?.is_admin) {
    redirect(profile?.account_role === "client" ? "/panel/cliente" : "/panel/especialista");
  }

  return (
    <main className="container" style={{ padding: "3rem 1rem", maxWidth: "820px" }}>
      <div className="auth-card">
        <h1 className="auth-heading" style={{ fontSize: "1.7rem" }}>Consola /admin conectada</h1>
        <p className="auth-lead" style={{ margin: "0.5rem 0 1.25rem" }}>
          Acceso administrativo verificado para <strong>{profile.full_name}</strong>.
        </p>
        <p style={{ color: "var(--text-secondary)", marginBottom: "1.5rem" }}>
          En la Fase 5D conectaremos aquí los 5 módulos operativos: Pagos QR, Retiros, Disputas y Reseñas, Verificaciones y Auditoría.
        </p>
        <div style={{ display: "flex", gap: "0.75rem", flexWrap: "wrap" }}>
          <Link href="/" className="btn btn-primary">Volver al inicio</Link>
          <SignOutButton />
        </div>
      </div>
    </main>
  );
}
