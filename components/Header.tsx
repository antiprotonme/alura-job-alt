"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";

interface HeaderProps {
  theme: "light" | "dark";
  onToggleTheme: () => void;
  onOpenModal?: (type: "login" | "project") => void;
}

export function Header({ theme, onToggleTheme, onOpenModal }: HeaderProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const pathname = usePathname();
  const isDark = theme === "dark";

  return (
    <>
      <a href="#inicio" className="skip-link">Saltar al contenido principal</a>
      <header className="site-header">
      <div className="container header-inner">
        <Link href="/" className="brand" aria-label="Oficio, ir al inicio">
          <span className="brand-mark" aria-hidden="true" />
          <span>Oficio</span>
        </Link>

        <nav aria-label="Navegación principal">
          <ul className="nav-links">
            <li>
              <Link href="/talento" aria-current={pathname === "/talento" ? "page" : undefined}>
                Explorar talento
              </Link>
            </li>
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
          {onOpenModal ? (
            <button type="button" className="btn btn-ghost" onClick={() => onOpenModal("login")}>
              Iniciar sesión
            </button>
          ) : (
            <Link href="/#inicio" className="btn btn-ghost">
              Inicio
            </Link>
          )}
          <Link href="/publicar" className="btn btn-primary">
            Publicar proyecto
          </Link>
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
              <path d="M3 5.5H17M3 10H17M3 14.5H17" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
            </svg>
          </button>
        </div>
      </div>

      <div className={`mobile-drawer ${menuOpen ? "is-open" : ""}`} id="mobileDrawer">
        <div className="container">
          <ul className="mobile-nav-list">
            <li><Link href="/talento" onClick={() => setMenuOpen(false)}>Explorar talento</Link></li>
            <li><Link href="/proyectos" onClick={() => setMenuOpen(false)}>Proyectos por hitos</Link></li>
            <li><Link href="/#como-funciona" onClick={() => setMenuOpen(false)}>Cómo funciona</Link></li>
            <li><Link href="/#tarifas" onClick={() => setMenuOpen(false)}>Tarifas</Link></li>
            <li><Link href="/publicar" onClick={() => setMenuOpen(false)}>Constructor de hitos</Link></li>
          </ul>
          <div className="mobile-drawer-actions">
            {onOpenModal && (
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => {
                  setMenuOpen(false);
                  onOpenModal("login");
                }}
              >
                Iniciar sesión
              </button>
            )}
            <Link href="/publicar" className="btn btn-primary" onClick={() => setMenuOpen(false)}>
              Publicar proyecto
            </Link>
          </div>
        </div>
      </div>
    </header>
    </>
  );
}
