"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, FormEvent } from "react";
import { Header } from "./Header";
import { useOficioThemeAndToast } from "../lib/use-oficio-ui";
import { LATAM_COUNTRIES, getCurrencyForCountry } from "../lib/currencies";
import { createClient, isSupabaseConfigured } from "../lib/supabase/client";

export function OnboardingClient() {
  const { theme, toggleTheme } = useOficioThemeAndToast();
  const router = useRouter();
  const [checking, setChecking] = useState(true);
  const [accountRole, setAccountRole] = useState<"specialist" | "client">("specialist");
  const [fullName, setFullName] = useState("");
  const [countryCode, setCountryCode] = useState("BO");
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    async function load() {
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
      const { data: profile } = await supabase
        .from("profiles")
        .select("full_name, account_role, country_code, onboarding_completed, is_admin")
        .eq("id", user.id)
        .maybeSingle();

      if (!active) return;

      if (profile?.onboarding_completed) {
        if (profile.is_admin) router.replace("/admin");
        else router.replace(profile.account_role === "client" ? "/panel/cliente" : "/panel/especialista");
        return;
      }

      setFullName(profile?.full_name || user.user_metadata?.full_name || user.user_metadata?.name || "");
      if (profile?.account_role === "client" || profile?.account_role === "specialist") {
        setAccountRole(profile.account_role);
      }
      if (profile?.country_code) setCountryCode(profile.country_code);
      setChecking(false);
    }
    load();
    return () => { active = false; };
  }, [router]);

  async function handleComplete(e: FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setLoading(true);
    const supabase = createClient();

    try {
      const { data: userData } = await supabase.auth.getUser();
      if (!userData.user) {
        router.push("/acceso");
        return;
      }

      const localCurrency = getCurrencyForCountry(countryCode);
      const { data: existing } = await supabase
        .from("profiles")
        .select("id")
        .eq("id", userData.user.id)
        .maybeSingle();

      const payload = {
        account_role: accountRole,
        full_name: fullName.trim(),
        country_code: countryCode,
        local_currency: localCurrency,
        onboarding_completed: true,
      };

      const { error } = existing
        ? await supabase.from("profiles").update(payload).eq("id", userData.user.id)
        : await supabase.from("profiles").insert({ id: userData.user.id, ...payload });

      if (error) throw error;

      if (accountRole === "specialist") {
        const slugBase = fullName.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-") || "especialista";
        await supabase.from("specialist_profiles").upsert(
          {
            user_id: userData.user.id,
            public_slug: `${slugBase}-${userData.user.id.slice(0, 6)}`,
            headline: "Especialista en Oficio",
          },
          { onConflict: "user_id" }
        );
      }

      router.push(accountRole === "client" ? "/panel/cliente" : "/panel/especialista");
      router.refresh();
    } catch (err: unknown) {
      setErrorMsg((err as { message?: string })?.message || "No se pudo guardar tu perfil.");
      setLoading(false);
    }
  }

  return (
    <>
      <Header theme={theme} onToggleTheme={toggleTheme} />
      <main id="inicio" className="auth-shell">
        <div className="container" style={{ maxWidth: "580px" }}>
          <section className="auth-card">
            {checking ? (
              <p className="auth-lead">Verificando tu sesión...</p>
            ) : (
              <>
                <h1 className="auth-heading" style={{ fontSize: "1.6rem", marginBottom: "0.4rem" }}>
                  Completa tu cuenta en Oficio
                </h1>
                <p className="auth-lead" style={{ marginBottom: "1.25rem" }}>
                  Elige tu tipo de cuenta exclusivo y tu país para configurar tu moneda local.
                </p>
                {errorMsg && <div className="auth-alert auth-alert-error" role="alert">{errorMsg}</div>}
                <form onSubmit={handleComplete} className="auth-form">
                  <div className="auth-field">
                    <span className="auth-label">Tipo de cuenta (no intercambiable después)</span>
                    <div className="role-selector-grid">
                      <button
                        type="button"
                        className={`role-option-card ${accountRole === "specialist" ? "is-selected" : ""}`}
                        onClick={() => setAccountRole("specialist")}
                      >
                        <strong>Especialista</strong>
                        <span>Ofrece tu trabajo por hitos y cobra de forma segura.</span>
                      </button>
                      <button
                        type="button"
                        className={`role-option-card ${accountRole === "client" ? "is-selected" : ""}`}
                        onClick={() => setAccountRole("client")}
                      >
                        <strong>Cliente</strong>
                        <span>Publica proyectos y aprueba entregas hito por hito.</span>
                      </button>
                    </div>
                  </div>

                  <div className="auth-field">
                    <label className="auth-label" htmlFor="onbName">Nombre completo</label>
                    <input
                      id="onbName"
                      type="text"
                      required
                      className="auth-input"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                    />
                  </div>

                  <div className="auth-field">
                    <label className="auth-label" htmlFor="onbCountry">País</label>
                    <select
                      id="onbCountry"
                      className="auth-input"
                      value={countryCode}
                      onChange={(e) => setCountryCode(e.target.value)}
                    >
                      {LATAM_COUNTRIES.map((c) => (
                        <option key={c.countryCode} value={c.countryCode}>
                          {c.countryName} ({c.currency})
                        </option>
                      ))}
                    </select>
                  </div>

                  <button type="submit" className="btn btn-primary auth-submit" disabled={loading}>
                    {loading ? "Guardando..." : "Ir a mi panel"}
                  </button>
                </form>
              </>
            )}
          </section>
        </div>
      </main>
    </>
  );
}
