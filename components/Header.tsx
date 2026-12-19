"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { createClient, isSupabaseConfigured } from "../lib/supabase/client";

interface HeaderProps {
  theme: "light" | "dark";
  onToggleTheme: () => void;
  onOpenModal?: (type: "login" | "project") => void;
}

interface SessionSummary {
  fullName: string;
  panelHref: string;
  roleLabel: string;
  accountRole: "client" | "specialist" | "admin" | "onboarding";
}

export function Header({ theme, onToggleTheme }: HeaderProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [sessionInfo, setSessionInfo] = useState<SessionSummary | null>(null);
  const pathname = usePathname();
  const router = useRouter();
  const isDark = theme === "dark";

  useEffect(() => {
    if (!isSupabaseConfigured()) return;
    const supabase = createClient();
    let mounted = true;

    async function loadSession() {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!mounted) return;
      if (!user) {
        setSessionInfo(null);
        return;
      }
      const { data: profile } = await supabase
        .from("profiles")
        .select("full_name, account_role, is_admin, onboarding_completed")
        .eq("id", user.id)
        .maybeSingle();

      if (!mounted) return;
      if (!profile || !profile.onboarding_completed) {
        setSessionInfo({
          fullName: user.user_metadata?.full_name || "Mi cuenta",
          panelHref: "/completar-perfil",
          roleLabel: "Completar perfil",
          accountRole: "onboarding",
        });
        return;
      }

      const accountRole: SessionSummary["accountRole"] = profile.is_admin
        ? "admin"
        : profile.account_role === "client"
        ? "client"
        : "specialist";

      const panelHref =
        accountRole === "admin"
          ? "/admin"
          : accountRole === "client"
          ? "/panel/cliente"
          : "/panel/especialista";

      const roleLabel =
        accountRole === "admin"
          ? "Consola Admin"
          : accountRole === "client"
          ? "Mi panel Cliente"
          : "Mi panel Especialista";

      setSessionInfo({
        fullName: profile.full_name || "Mi cuenta",
        panelHref,
        roleLabel,
        accountRole,
      });
    }

    loadSession();
    const { data: listener } = supabase.auth.onAuthStateChange(() => {
      loadSession();
    });

    return () => {
      mounted = false;
      listener.subscription.unsubscribe();
    };
  }, [pathname]);

  async function handleSignOut() {
    if (!isSupabaseConfigured()) return;
    const supabase = createClient();
    await supabase.auth.signOut();
    setSessionInfo(null);
    setMenuOpen(false);
    router.push("/");
    router.refresh();
  }

  const hideTalentDirectory = sessionInfo?.accountRole === "specialist";

  return (
    <>
      <a href="#inicio" className="skip-link">
        Saltar al contenido principal
      </a>
      <header className="site-header">
        <div className="container header-inner">
          <Link href="/" className="brand" aria-label="Oficio, ir al inicio">
            <span className="brand-mark" aria-hidden="true" />
            <span>Oficio</span>
          </Link>

          <nav aria-label="Navegación principal">
            <ul className="nav-links">
              {!hideTalentDirectory && (
                <li>
                  <Link href="/talento" aria-current={pathname === "/talento" ? "page" : undefined}>
                    Explorar talento
                  </Link>
                </li>
              )}
              <li>
                <Link href="/proyectos" aria-current={pathname === "/proyectos" ? "page" : undefined}>
                  Proyectos por hitos
                </Link>
              </li>
              <li>
                <Link href="/#como-funciona">Cómo funciona</Link>
              </li>
              <li>
                <Link href="/#tarifas">Tarifas</Link>
              </li>
              <li>
                <Link href="/publicar" aria-current={pathname === "/publicar" ? "page" : undefined}>
                  Constructor de hitos
                </Link>
              </li>
            </ul>
          </nav>

          <div className="header-actions">
            <button
              type="button"
              className="btn-theme"
              onClick={onToggleTheme}
              aria-pressed={isDark}
              aria-label="Cambiar entre tema claro y oscuro"
            >
              <span aria-hidden="true">{isDark ? "☀" : "☾"}</span>
              <span>{isDark ? "Claro" : "Oscuro"}</span>
            </button>

            {sessionInfo ? (
              <>
                <Link href={sessionInfo.panelHref} className="btn btn-primary">
                  {sessionInfo.roleLabel}
                </Link>
                <button type="button" className="btn btn-ghost" onClick={handleSignOut}>
                  Salir
                </button>
              </>
            ) : (
              <>
                <Link
                  href="/acceso"
                  className="btn btn-ghost"
                  aria-current={pathname === "/acceso" ? "page" : undefined}
                >
                  Iniciar sesión
                </Link>
                <Link href="/publicar" className="btn btn-primary">
                  Publicar proyecto
                </Link>
              </>
            )}
          </div>

          <div className="mobile-controls">
            <button
              type="button"
              className="btn-theme"
              onClick={onToggleTheme}
              aria-pressed={isDark}
              aria-label="Cambiar entre tema claro y oscuro"
            >
              <span aria-hidden="true">{isDark ? "☀" : "☾"}</span>
              <span>{isDark ? "Claro" : "Oscuro"}</span>
            </button>
            <button
              type="button"
              className="menu-toggle"
              aria-expanded={menuOpen}
              aria-controls="mobileDrawer"
              aria-label="Abrir menú de navegación"
              onClick={() => setMenuOpen((prev) => !prev)}
            >
              <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true">
                <path
                  d="M3 5.5H17M3 10H17M3 14.5H17"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                />
              </svg>
            </button>
          </div>
        </div>

        <div className={`mobile-drawer ${menuOpen ? "is-open" : ""}`} id="mobileDrawer">
          <div className="container">
            <ul className="mobile-nav-list">
              {!hideTalentDirectory && (
                <li>
                  <Link href="/talento" onClick={() => setMenuOpen(false)}>
                    Explorar talento
                  </Link>
                </li>
              )}
              <li>
                <Link href="/proyectos" onClick={() => setMenuOpen(false)}>
                  Proyectos por hitos
                </Link>
              </li>
              <li>
                <Link href="/#como-funciona" onClick={() => setMenuOpen(false)}>
                  Cómo funciona
                </Link>
              </li>
              <li>
                <Link href="/#tarifas" onClick={() => setMenuOpen(false)}>
                  Tarifas
                </Link>
              </li>
              <li>
                <Link href="/publicar" onClick={() => setMenuOpen(false)}>
                  Constructor de hitos
                </Link>
              </li>
            </ul>
            <div className="mobile-drawer-actions">
              {sessionInfo ? (
                <>
                  <Link
                    href={sessionInfo.panelHref}
                    className="btn btn-primary"
                    onClick={() => setMenuOpen(false)}
                  >
                    {sessionInfo.roleLabel}
                  </Link>
                  <button type="button" className="btn btn-ghost" onClick={handleSignOut}>
                    Salir
                  </button>
                </>
              ) : (
                <>
                  <Link href="/acceso" className="btn btn-ghost" onClick={() => setMenuOpen(false)}>
                    Iniciar sesión
                  </Link>
                  <Link href="/publicar" className="btn btn-primary" onClick={() => setMenuOpen(false)}>
                    Publicar proyecto
                  </Link>
                </>
              )}
            </div>
          </div>
        </div>
      </header>
    </>
  );
}
