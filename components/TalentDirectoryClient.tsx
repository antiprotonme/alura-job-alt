"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient, isSupabaseConfigured } from "../lib/supabase/client";
import { DISCIPLINES, DisciplineKey, SPECIALISTS, SpecialistProfile } from "../lib/oficio-data";
import { Header } from "./Header";
import { ModalState, OficioModal } from "./OficioModal";
import { useOficioThemeAndToast } from "../lib/use-oficio-ui";

export function TalentDirectoryClient() {
  const router = useRouter();
  const { theme, toggleTheme, toast, showToast } = useOficioThemeAndToast();
  const [roleChecked, setRoleChecked] = useState(!isSupabaseConfigured());
  const [specialistBlocked, setSpecialistBlocked] = useState(false);

  useEffect(() => {
    if (!isSupabaseConfigured()) return;
    const supabase = createClient();
    let mounted = true;
    async function checkAccess() {
      const { data: { user } } = await supabase.auth.getUser();
      if (!mounted) return;
      if (!user) {
        setRoleChecked(true);
        return;
      }
      const { data: prof } = await supabase
        .from("profiles")
        .select("account_role, is_admin")
        .eq("id", user.id)
        .maybeSingle();
      if (!mounted) return;
      if (prof && prof.account_role === "specialist" && !prof.is_admin) {
        setSpecialistBlocked(true);
        setRoleChecked(true);
        router.replace("/panel/especialista");
        return;
      }
      setRoleChecked(true);
    }
    checkAccess();
    return () => {
      mounted = false;
    };
  }, [router]);
  const [discipline, setDiscipline] = useState<DisciplineKey>("all");
  const [query, setQuery] = useState("");
  const [maxRate, setMaxRate] = useState<number>(80);
  const [modal, setModal] = useState<ModalState>(null);

  const q = query.trim().toLowerCase();
  const filtered = SPECIALISTS.filter((person) => {
    const matchDisc = discipline === "all" || person.discipline === discipline;
    const matchQ =
      !q ||
      person.keywords.toLowerCase().includes(q) ||
      person.name.toLowerCase().includes(q) ||
      person.city.toLowerCase().includes(q);
    const rateNum = Number(person.rate.replace(/[^0-9]/g, "")) || 0;
    const matchRate = rateNum <= maxRate;
    return matchDisc && matchQ && matchRate;
  });

  const handleOpenProfile = (profile: SpecialistProfile) => {
    setModal({ type: "profile", profile });
  };

  if (!roleChecked || specialistBlocked) {
    return (
      <>
        <Header theme={theme} onToggleTheme={toggleTheme} />
        <main className="auth-main">
          <div className="auth-card" style={{ maxWidth: "520px", textAlign: "center" }}>
            <h1>{specialistBlocked ? "Acceso reservado a clientes" : "Verificando acceso..."}</h1>
            <p className="auth-subtitle">
              {specialistBlocked
                ? "Tu cuenta es de Especialista y ofrece servicios en Oficio. El directorio de talento está reservado para clientes que contratan."
                : "Validando tu tipo de cuenta en Oficio..."}
            </p>
            {specialistBlocked && (
              <div style={{ marginTop: "1.25rem", display: "flex", justifyContent: "center", gap: "0.75rem" }}>
                <Link href="/panel/especialista" className="btn btn-primary">
                  Ir a mi panel Especialista
                </Link>
              </div>
            )}
          </div>
        </main>
      </>
    );
  }

  return (
    <>
      <Header
        theme={theme}
        onToggleTheme={toggleTheme}
        onOpenModal={(type) => setModal(type === "login" ? { type: "login" } : { type: "project" })}
      />

      <main>
        <section className="page-hero">
          <div className="container page-hero-grid">
            <div>
              <h1>Directorio de talento verificado</h1>
              <p>
                Filtra especialistas independientes en Latinoamérica con prueba técnica aprobada, tarifa transparente y disponibilidad confirmada para proyectos por hitos.
              </p>
            </div>
            <div className="page-hero-actions">
              <Link href="/publicar" className="btn btn-primary">
                Publicar proyecto por hitos
              </Link>
            </div>
          </div>
        </section>

        <section className="section-block">
          <div className="container">
            <div className="filter-bar" role="search" aria-label="Filtros de especialistas">
              <div className="field-group">
                <label htmlFor="dirSearch">Buscar por especialidad, stack o ciudad</label>
                <input
                  id="dirSearch"
                  type="text"
                  className="field-input"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Ej: Next.js, Figma, Python, Lima..."
                />
              </div>

              <div className="field-group">
                <label htmlFor="dirDiscipline">Disciplina</label>
                <select
                  id="dirDiscipline"
                  className="field-input"
                  value={discipline}
                  onChange={(e) => setDiscipline(e.target.value as DisciplineKey)}
                >
                  {DISCIPLINES.map((d) => (
                    <option key={d.key} value={d.key}>
                      {d.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="field-group">
                <label htmlFor="dirRate">
                  Tarifa máxima: <strong className="tabular">${maxRate} USD/h</strong>
                </label>
                <input
                  id="dirRate"
                  type="range"
                  min={45}
                  max={90}
                  step={5}
                  value={maxRate}
                  onChange={(e) => setMaxRate(Number(e.target.value))}
                />
              </div>

              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => {
                  setDiscipline("all");
                  setQuery("");
                  setMaxRate(80);
                  showToast("Filtros restablecidos.");
                }}
              >
                Limpiar
              </button>
            </div>

            <div className="directory-grid">
              {filtered.map((person) => (
                <article key={person.id} className="talent-card talent-card--featured" style={{ gridColumn: "span 1" }}>
                  <div className="cutout-stage">
                    <svg className="cutout-stage-svg" viewBox="0 0 260 260" fill="none" aria-hidden="true">
                      <circle cx="132" cy="168" r="92" fill="var(--shape-primary)" />
                      <circle cx="212" cy="78" r="18" fill="var(--shape-accent)" />
                      <g fill="var(--shape-dot)">
                        <circle cx="28" cy="56" r="3" /><circle cx="42" cy="56" r="3" /><circle cx="56" cy="56" r="3" />
                        <circle cx="28" cy="70" r="3" /><circle cx="42" cy="70" r="3" /><circle cx="56" cy="70" r="3" />
                      </g>
                    </svg>
                    <img
                      className="cutout-portrait"
                      src={person.image}
                      alt={person.alt}
                      loading="lazy"
                      decoding="async"
                    />
                  </div>
                  <div className="talent-body">
                    <div className="talent-meta-row">
                      <span className="verified-tag">{person.verifiedLabel}</span>
                      <span className="talent-city">{person.city}</span>
                    </div>
                    <div>
                      <h3>{person.name}</h3>
                      <p className="talent-role">{person.shortRole}</p>
                    </div>
                    <p className="talent-summary">{person.summary}</p>
                    <div className="profile-stack">
                      {person.stack.slice(0, 3).map((tech) => (
                        <span key={tech} className="stack-chip">
                          {tech}
                        </span>
                      ))}
                    </div>
                    <div className="talent-footer">
                      <div className="talent-rate">
                        <strong className="tabular">{person.rate}</strong>
                        <span>{person.deliveries}</span>
                      </div>
                      <button
                        type="button"
                        className="btn btn-primary"
                        onClick={() => handleOpenProfile(person)}
                      >
                        Ver perfil
                      </button>
                    </div>
                  </div>
                </article>
              ))}

              {filtered.length === 0 && (
                <div className="talent-empty is-visible">
                  <h4>Ningún especialista coincide con ese rango y búsqueda</h4>
                  <p className="talent-summary">
                    Ajusta la tarifa máxima o publica tu proyecto para recibir propuestas directas de la red privada.
                  </p>
                  <Link href="/publicar" className="btn btn-primary">
                    Publicar proyecto
                  </Link>
                </div>
              )}
            </div>
          </div>
        </section>
      </main>

      <OficioModal
        modal={modal}
        onClose={() => setModal(null)}
        onOpenProject={() => setModal({ type: "project" })}
        onNotify={showToast}
      />

      <div className={`toast ${toast ? "is-visible" : ""}`} role="status" aria-live="polite">
        {toast}
      </div>
    </>
  );
}
