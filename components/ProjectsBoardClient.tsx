"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { DISCIPLINES, DisciplineKey } from "../lib/oficio-data";
import { MarketplaceProject } from "../lib/projects-store";
import { Header } from "./Header";
import { ModalState, OficioModal } from "./OficioModal";
import { useOficioThemeAndToast } from "../lib/use-oficio-ui";

interface ProjectsBoardClientProps {
  initialProjects: MarketplaceProject[];
}

export function ProjectsBoardClient({ initialProjects }: ProjectsBoardClientProps) {
  const { theme, toggleTheme, toast, showToast } = useOficioThemeAndToast();
  const [projects, setProjects] = useState<MarketplaceProject[]>(initialProjects);
  const [discipline, setDiscipline] = useState<DisciplineKey>("all");
  const [query, setQuery] = useState("");
  const [savedIds, setSavedIds] = useState<Record<string, boolean>>({});
  const [openMilestones, setOpenMilestones] = useState<Record<string, boolean>>({});
  const [modal, setModal] = useState<ModalState>(null);

  useEffect(() => {
    let active = true;
    const params = new URLSearchParams();
    if (discipline !== "all") params.set("discipline", discipline);
    if (query.trim()) params.set("q", query.trim());

    fetch(`/api/projects?${params.toString()}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (active && data?.projects) {
          setProjects(data.projects);
        }
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, [discipline, query]);

  const toggleSaved = (id: string) => {
    setSavedIds((prev) => {
      const next = !prev[id];
      showToast(next ? "Proyecto guardado en favoritos." : "Proyecto quitado de favoritos.");
      return { ...prev, [id]: next };
    });
  };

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
              <h1>Proyectos abiertos por hitos</h1>
              <p>
                Cada oportunidad cuenta con presupuesto definido, entregables divididos por hitos y respaldo de fondos en custodia antes de iniciar el trabajo.
              </p>
            </div>
            <div className="page-hero-actions">
              <Link href="/publicar" className="btn btn-primary">
                Publicar nuevo proyecto
              </Link>
            </div>
          </div>
        </section>

        <section className="section-block">
          <div className="container">
            <div className="filter-bar" role="search" aria-label="Filtrar proyectos publicados">
              <div className="field-group">
                <label htmlFor="prjSearch">Buscar proyectos por palabra clave o tecnología</label>
                <input
                  id="prjSearch"
                  type="text"
                  className="field-input"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Ej: ERP, Figma, AWS, agentes IA..."
                />
              </div>

              <div className="field-group">
                <label htmlFor="prjDiscipline">Disciplina</label>
                <select
                  id="prjDiscipline"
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
                <label>Resultados activos</label>
                <div className="field-input tabular" style={{ display: "flex", alignItems: "center", fontWeight: 600 }}>
                  {projects.length} proyectos abiertos
                </div>
              </div>

              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => {
                  setDiscipline("all");
                  setQuery("");
                }}
              >
                Ver todos
              </button>
            </div>

            <div className="project-list-grid">
              {projects.map((project) => {
                const totalBudget = project.milestones.reduce((acc, m) => acc + m.amount, 0);
                const totalDays = project.milestones.reduce((acc, m) => acc + m.days, 0);
                const isOpen = Boolean(openMilestones[project.id]);
                const isSaved = Boolean(savedIds[project.id]);

                return (
                  <article key={project.id} className="project-card">
                    <div className="project-card-top">
                      <div className="project-badges">
                        <span className="badge-soft-azure">Custodia verificada</span>
                        <span className="badge-soft-pumpkin">{project.createdAt}</span>
                      </div>
                      <button
                        type="button"
                        className="btn-bookmark"
                        aria-pressed={isSaved}
                        aria-label={isSaved ? "Quitar proyecto de favoritos" : "Guardar proyecto en favoritos"}
                        onClick={() => toggleSaved(project.id)}
                      >
                        {isSaved ? "★" : "☆"}
                      </button>
                    </div>

                    <div>
                      <h3>{project.title}</h3>
                      <p className="talent-city" style={{ marginTop: 4 }}>
                        {project.company} — {project.city} ({project.timezone})
                      </p>
                    </div>

                    <p className="talent-summary">{project.description}</p>

                    <div className="project-metrics-strip">
                      <div>
                        <span>Presupuesto total</span>
                        <strong className="tabular">${totalBudget.toLocaleString("en-US")} USD</strong>
                      </div>
                      <div>
                        <span>Estructura</span>
                        <strong className="tabular">{project.milestones.length} hitos</strong>
                      </div>
                      <div>
                        <span>Plazo estimado</span>
                        <strong className="tabular">{totalDays} días</strong>
                      </div>
                    </div>

                    <div className="profile-stack">
                      {project.skills.map((skill) => (
                        <span key={skill} className="stack-chip">
                          {skill}
                        </span>
                      ))}
                    </div>

                    <div className={`milestone-breakdown ${isOpen ? "is-open" : ""}`}>
                      {project.milestones.map((m, idx) => (
                        <div key={m.id} className="milestone-line">
                          <span>
                            Hito {idx + 1}: {m.title} ({m.days} días)
                          </span>
                          <strong className="tabular">${m.amount.toLocaleString("en-US")} USD</strong>
                        </div>
                      ))}
                    </div>

                    <div className="project-card-actions">
                      <button
                        type="button"
                        className="btn btn-primary"
                        onClick={() =>
                          showToast(`Propuesta iniciada para "${project.title.slice(0, 42)}...".`)
                        }
                      >
                        Enviar propuesta
                      </button>
                      <button
                        type="button"
                        className="btn btn-secondary"
                        aria-expanded={isOpen}
                        onClick={() =>
                          setOpenMilestones((prev) => ({ ...prev, [project.id]: !prev[project.id] }))
                        }
                      >
                        {isOpen ? "Ocultar hitos" : "Ver hitos"}
                      </button>
                    </div>
                  </article>
                );
              })}

              {projects.length === 0 && (
                <div className="talent-empty is-visible">
                  <h4>No hay proyectos publicados para este filtro</h4>
                  <p className="talent-summary">
                    Limpia la búsqueda o publica el primer proyecto de esta especialidad en el constructor de hitos.
                  </p>
                  <Link href="/publicar" className="btn btn-primary">
                    Crear proyecto por hitos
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
