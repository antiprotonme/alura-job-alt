"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Header } from "./Header";
import { SignOutButton } from "./SignOutButton";
import { useOficioThemeAndToast } from "../lib/use-oficio-ui";
import { createClient, isSupabaseConfigured } from "../lib/supabase/client";

interface ProfileRow {
  full_name: string;
  account_role: "client" | "specialist";
  country_code: string;
  local_currency: string;
  is_admin: boolean;
  onboarding_completed: boolean;
}

export function PanelGuardClient({ expected }: { expected: "specialist" | "client" | "admin" }) {
  const { theme, toggleTheme } = useOficioThemeAndToast();
  const router = useRouter();
  const [profile, setProfile] = useState<ProfileRow | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    async function check() {
      if (!isSupabaseConfigured()) {
        router.replace("/acceso");
        return;
      }
      const supabase = createClient();
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        router.replace("/acceso");
        return;
      }
      const { data } = await supabase
        .from("profiles")
        .select("full_name, account_role, country_code, local_currency, is_admin, onboarding_completed")
        .eq("id", user.id)
        .maybeSingle();

      if (!active) return;

      if (!data || !data.onboarding_completed) {
        router.replace("/completar-perfil");
        return;
      }
      if (expected === "admin" && !data.is_admin) {
        router.replace(data.account_role === "client" ? "/panel/cliente" : "/panel/especialista");
        return;
      }
      if (expected === "specialist" && data.account_role !== "specialist") {
        router.replace("/panel/cliente");
        return;
      }
      if (expected === "client" && data.account_role !== "client") {
        router.replace("/panel/especialista");
        return;
      }

      setProfile(data as ProfileRow);
      setLoading(false);
    }
    check();
    return () => { active = false; };
  }, [expected, router]);

  const title =
    expected === "admin"
      ? "Consola /admin conectada"
      : expected === "client"
      ? "Panel Cliente conectado"
      : "Panel Especialista conectado";

  const nextNote =
    expected === "admin"
      ? "En la Fase 5D conectaremos aquí los 5 módulos operativos: Pagos QR, Retiros, Disputas y Reseñas, Verificaciones y Auditoría."
      : expected === "client"
      ? "En la Fase 5C activaremos aquí el Dashboard de Cliente, Mis Proyectos (3 pestañas), Propuestas y Escrow."
      : "En la Fase 5B activaremos aquí todas las vistas del Dashboard de Especialista, Mensajes y Portafolio/Cursos.";

  return (
    <>
      <Header theme={theme} onToggleTheme={toggleTheme} />
      <main id="inicio" className="container" style={{ padding: "3rem 1rem", maxWidth: "820px" }}>
        <div className="auth-card">
          {loading || !profile ? (
            <p className="auth-lead">Cargando tu sesión de Oficio...</p>
          ) : (
            <>
              <h1 className="auth-heading" style={{ fontSize: "1.7rem" }}>{title}</h1>
              <p className="auth-lead" style={{ margin: "0.5rem 0 1.25rem" }}>
                Sesión activa en Supabase para <strong>{profile.full_name}</strong> · País: <strong>{profile.country_code}</strong> · Moneda local: <strong>{profile.local_currency}</strong> (y USD internacional).
              </p>
              <p style={{ color: "var(--text-secondary)", marginBottom: "1.5rem" }}>{nextNote}</p>
              <div style={{ display: "flex", gap: "0.75rem", flexWrap: "wrap" }}>
                <Link href="/" className="btn btn-primary">Volver al inicio</Link>
                <SignOutButton />
              </div>
            </>
          )}
        </div>
      </main>
    </>
  );
}
