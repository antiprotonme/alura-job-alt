"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState, FormEvent } from "react";
import { Header } from "./Header";
import { useOficioThemeAndToast } from "../lib/use-oficio-ui";
import { LATAM_COUNTRIES, getCurrencyForCountry } from "../lib/currencies";
import { createClient, isSupabaseConfigured } from "../lib/supabase/client";

export function AuthPageClient() {
  const { theme, toggleTheme } = useOficioThemeAndToast();
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialTab = searchParams.get("modo") === "registro" ? "register" : "login";

  const [mode, setMode] = useState<"login" | "register">(initialTab);
  const [accountRole, setAccountRole] = useState<"specialist" | "client">("specialist");
  const [fullName, setFullName] = useState("");
  const [countryCode, setCountryCode] = useState("BO");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(
    searchParams.get("error") ? "No se pudo completar el acceso. Intenta nuevamente." : null
  );
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  const configured = isSupabaseConfigured();
  const [checkingSession, setCheckingSession] = useState(configured);

  useEffect(() => {
    if (!configured) return;
    const supabase = createClient();
    let mounted = true;
    async function redirectIfAuthenticated() {
      const { data: { user } } = await supabase.auth.getUser();
      if (!mounted) return;
      if (!user) {
        setCheckingSession(false);
        return;
      }
      const { data: prof } = await supabase
        .from("profiles")
        .select("account_role, is_admin, onboarding_completed")
        .eq("id", user.id)
        .maybeSingle();
      if (!mounted) return;
      if (!prof || !prof.onboarding_completed) {
        router.replace("/completar-perfil");
        return;
      }
      if (prof.is_admin) {
        router.replace("/admin");
        return;
      }
      router.replace(prof.account_role === "client" ? "/panel/cliente" : "/panel/especialista");
    }
    redirectIfAuthenticated();
    return () => {
      mounted = false;
    };
  }, [configured, router]);
  const selectedCurrency = getCurrencyForCountry(countryCode);

  async function handleGoogleAuth() {
    setErrorMsg(null);
    if (!configured) {
      setErrorMsg("Configura NEXT_PUBLIC_SUPABASE_URL y NEXT_PUBLIC_SUPABASE_ANON_KEY en tu archivo .env.local.");
      return;
    }
    setLoading(true);
    const supabase = createClient();
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo: `${window.location.origin}/auth/callback`,
      },
    });
    if (error) {
      setErrorMsg(error.message);
      setLoading(false);
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);

    if (!configured) {
      setErrorMsg("Falta configurar tus credenciales de Supabase en .env.local (revisa .env.local.example).");
      return;
    }

    setLoading(true);
    const supabase = createClient();

    try {
      if (mode === "login") {
        const { data, error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;

        if (data.user) {
          const { data: profile } = await supabase
            .from("profiles")
            .select("account_role, is_admin, onboarding_completed")
            .eq("id", data.user.id)
            .single();

          if (!profile || !profile.onboarding_completed) {
            router.push("/completar-perfil");
          } else if (profile.is_admin) {
            router.push("/admin");
          } else {
            router.push(profile.account_role === "client" ? "/panel/cliente" : "/panel/especialista");
          }
          router.refresh();
        }
      } else {
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            emailRedirectTo: `${window.location.origin}/auth/callback`,
            data: {
              full_name: fullName.trim(),
              account_role: accountRole,
              country_code: countryCode,
            },
          },
        });
        if (error) throw error;

        if (data.session) {
          router.push(accountRole === "client" ? "/panel/cliente" : "/panel/especialista");
          router.refresh();
        } else {
          setInfoMsg("Cuenta creada. Revisa tu correo para confirmar el enlace de Supabase y acceder a tu panel.");
        }
      }
    } catch (err: unknown) {
      setErrorMsg((err as { message?: string })?.message || "Ocurrió un error al autenticar.");
    } finally {
      setLoading(false);
    }
  }

  if (checkingSession) {
    return (
      <>
        <Header theme={theme} onToggleTheme={toggleTheme} />
        <main id="inicio" className="auth-shell">
          <div className="container" style={{ maxWidth: "520px", textAlign: "center", padding: "3rem 1rem" }}>
            <p className="auth-lead">Redirigiendo a tu panel en Oficio...</p>
          </div>
        </main>
      </>
    );
  }

  return (
    <>
      <Header theme={theme} onToggleTheme={toggleTheme} />
      <main id="inicio" className="auth-shell">
        <div className="container auth-grid">
          <section className="auth-intro">
            <h1 className="auth-heading">
              {mode === "login" ? "Ingresa a tu panel en Oficio" : "Crea tu cuenta exclusiva en Oficio"}
            </h1>
            <p className="auth-lead">
              Trabajo por hitos con escrow verificado en moneda local para proyectos de tu país y en USD para proyectos internacionales.
            </p>
            <ul className="auth-bullets">
              <li><strong>Cuenta exclusiva:</strong> eliges Especialista o Cliente al registrarte.</li>
              <li><strong>Comisión transparente:</strong> 0% para clientes y 6% fijo al especialista al liberar cada hito.</li>
              <li><strong>Hitos fondeados uno a uno:</strong> claridad total desde el primer entregable.</li>
            </ul>
            {!configured && (
              <div className="auth-alert auth-alert-warn" role="status">
                Entorno local sin claves de Supabase todavía. Copia <code>.env.local.example</code> a <code>.env.local</code> y pega tus claves del proyecto <strong>alura-job-alt</strong>.
              </div>
            )}
          </section>

          <section className="auth-card" aria-label="Formulario de acceso">
            <div className="auth-tabs" role="tablist">
              <button
                type="button"
                role="tab"
                aria-selected={mode === "login"}
                className={`auth-tab ${mode === "login" ? "is-active" : ""}`}
                onClick={() => { setMode("login"); setErrorMsg(null); setInfoMsg(null); }}
              >
                Iniciar sesión
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === "register"}
                className={`auth-tab ${mode === "register" ? "is-active" : ""}`}
                onClick={() => { setMode("register"); setErrorMsg(null); setInfoMsg(null); }}
              >
                Crear cuenta
              </button>
            </div>

            <button
              type="button"
              className="btn-google-oauth"
              onClick={handleGoogleAuth}
              disabled={loading}
            >
              <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
                <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
                <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
                <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z"/>
                <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/>
              </svg>
              <span>Continuar con Google</span>
            </button>

            <div className="auth-divider"><span>o con tu correo electrónico</span></div>

            {errorMsg && <div className="auth-alert auth-alert-error" role="alert">{errorMsg}</div>}
            {infoMsg && <div className="auth-alert auth-alert-ok" role="status">{infoMsg}</div>}

            <form onSubmit={handleSubmit} className="auth-form">
              {mode === "register" && (
                <>
                  <div className="auth-field">
                    <span className="auth-label">Tipo de cuenta (exclusivo)</span>
                    <div className="role-selector-grid">
                      <button
                        type="button"
                        className={`role-option-card ${accountRole === "specialist" ? "is-selected" : ""}`}
                        onClick={() => setAccountRole("specialist")}
                      >
                        <strong>Especialista</strong>
                        <span>Postula a proyectos, cobra hitos y gestiona tu portafolio.</span>
                      </button>
                      <button
                        type="button"
                        className={`role-option-card ${accountRole === "client" ? "is-selected" : ""}`}
                        onClick={() => setAccountRole("client")}
                      >
                        <strong>Cliente</strong>
                        <span>Publica proyectos, compara propuestas y fondea hitos.</span>
                      </button>
                    </div>
                  </div>

                  <div className="auth-field">
                    <label className="auth-label" htmlFor="authFullName">Nombre completo</label>
                    <input
                      id="authFullName"
                      type="text"
                      required
                      className="auth-input"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Ej. Camila Morales"
                    />
                  </div>

                  <div className="auth-field">
                    <label className="auth-label" htmlFor="authCountry">País (asigna tu moneda local)</label>
                    <select
                      id="authCountry"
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
                    <small className="auth-hint">
                      Proyectos dentro de tu país operarán en <strong>{selectedCurrency}</strong>; proyectos con otros países en <strong>USD</strong>.
                    </small>
                  </div>
                </>
              )}

              <div className="auth-field">
                <label className="auth-label" htmlFor="authEmail">Correo electrónico</label>
                <input
                  id="authEmail"
                  type="email"
                  required
                  autoComplete="email"
                  className="auth-input"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="tu@correo.com"
                />
              </div>

              <div className="auth-field">
                <label className="auth-label" htmlFor="authPassword">Contraseña</label>
                <div className="password-input-wrap">
                  <input
                    id="authPassword"
                    type={showPassword ? "text" : "password"}
                    required
                    minLength={6}
                    autoComplete={mode === "login" ? "current-password" : "new-password"}
                    className="auth-input password-input"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Mínimo 6 caracteres"
                  />
                  <button
                    type="button"
                    className="password-toggle-btn"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? "Ocultar contraseña" : "Mostrar contraseña"}
                    aria-pressed={showPassword}
                  >
                    {showPassword ? (
                      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94" />
                        <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19" />
                        <line x1="1" y1="1" x2="23" y2="23" />
                      </svg>
                    ) : (
                      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                        <circle cx="12" cy="12" r="3" />
                      </svg>
                    )}
                  </button>
                </div>
              </div>

              <button type="submit" className="btn btn-primary auth-submit" disabled={loading}>
                {loading
                  ? "Procesando..."
                  : mode === "login"
                  ? "Entrar a mi panel"
                  : "Crear cuenta en Oficio"}
              </button>
            </form>

            <p className="auth-foot-note">
              <Link href="/">← Volver al inicio de Oficio</Link>
            </p>
          </section>
        </div>
      </main>
    </>
  );
}
