"use client";

import { useState } from "react";

interface HeaderProps {
  theme: "light" | "dark";
  onToggleTheme: () => void;
  onOpenModal: (type: "login" | "project") => void;
}

export function Header({ theme, onToggleTheme, onOpenModal }: HeaderProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const isDark = theme === "dark";

  return (
    <header className="site-header">
      <div className="container header-inner">
        <a href="#inicio" className="brand" aria-label="Oficio, ir al inicio">
          <span className="brand-mark" aria-hidden="true" />
          <span>Oficio</span>
        </a>

        <nav aria-label="Navegación principal">
          <ul className="nav-links">
            <li><a href="#talento">Explorar talento</a></li>
            <li><a href="#proyectos">Proyectos por hitos</a></li>
            <li><a href="#como-funciona">Cómo funciona</a></li>
            <li><a href="#tarifas">Tarifas</a></li>
            <li><a href="#empresas">Para empresas</a></li>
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
          <button type="button" className="btn btn-ghost" onClick={() => onOpenModal("login")}>
            Iniciar sesión
          </button>
          <button type="button" className="btn btn-primary" onClick={() => onOpenModal("project")}>
            Publicar proyecto
          </button>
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
            <li><a href="#talento" onClick={() => setMenuOpen(false)}>Explorar talento</a></li>
            <li><a href="#proyectos" onClick={() => setMenuOpen(false)}>Proyectos por hitos</a></li>
            <li><a href="#como-funciona" onClick={() => setMenuOpen(false)}>Cómo funciona</a></li>
            <li><a href="#tarifas" onClick={() => setMenuOpen(false)}>Tarifas</a></li>
            <li><a href="#empresas" onClick={() => setMenuOpen(false)}>Para empresas</a></li>
          </ul>
          <div className="mobile-drawer-actions">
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
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => {
                setMenuOpen(false);
                onOpenModal("project");
              }}
            >
              Publicar proyecto
            </button>
          </div>
        </div>
      </div>
    </header>
  );
}
