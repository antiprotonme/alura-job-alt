"use client";

import Link from "next/link";
import { FormEvent, useState } from "react";
import { DISCIPLINES, DisciplineKey } from "../lib/oficio-data";
import { Header } from "./Header";
import { ModalState, OficioModal } from "./OficioModal";
import { useOficioThemeAndToast } from "../lib/use-oficio-ui";

interface DraftMilestone {
  id: string;
  title: string;
  days: number;
  amount: number;
}

export function MilestoneBuilderClient() {
  const { theme, toggleTheme, toast, showToast } = useOficioThemeAndToast();
  const [modal, setModal] = useState<ModalState>(null);

  const [title, setTitle] = useState("");
  const [company, setCompany] = useState("");
  const [city, setCity] = useState("Bogotá");
  const [discipline, setDiscipline] = useState<DisciplineKey>("ingenieria");
  const [timezone, setTimezone] = useState("GMT-5 (Bogotá / Lima)");
  const [description, setDescription] = useState("");
  const [skillsText, setSkillsText] = useState("Next.js, TypeScript, PostgreSQL");
  const [milestones, setMilestones] = useState<DraftMilestone[]>([
    { id: "d1", title: "Arquitectura y prototipo aprobado", days: 5, amount: 900 },
    { id: "d2", title: "Implementación principal y pruebas", days: 10, amount: 1600 },
  ]);
  const [submitting, setSubmitting] = useState(false);
  const [publishedTitle, setPublishedTitle] = useState<string | null>(null);

  const subtotal = milestones.reduce((acc, m) => acc + (Number(m.amount) || 0), 0);
  const fee = Math.round(subtotal * 0.06);
  const totalEscrow = subtotal + fee;
  const totalDays = milestones.reduce((acc, m) => acc + (Number(m.days) || 0), 0);

  const addMilestoneRow = () => {
    setMilestones((prev) => [
      ...prev,
      { id: `d-${Date.now()}`, title: "", days: 5, amount: 600 },
    ]);
  };

  const removeMilestoneRow = (id: string) => {
    if (milestones.length <= 1) {
      showToast("El proyecto debe tener al menos un hito.");
      return;
    }
    setMilestones((prev) => prev.filter((m) => m.id !== id));
  };

  const updateMilestone = (id: string, field: keyof DraftMilestone, value: string | number) => {
    setMilestones((prev) =>
      prev.map((m) => (m.id === id ? { ...m, [field]: value } : m))
    );
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const skills = skillsText
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);

      const res = await fetch("/api/projects", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          company: company || "Empresa verificada",
          city,
          discipline,
          timezone,
          description,
          skills,
          milestones,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || "Revisa los campos obligatorios e intenta nuevamente.");
        return;
      }

      setPublishedTitle(data.project.title);
      showToast("Proyecto publicado en el tablero con custodia activa.");
      setTitle("");
      setDescription("");
    } catch {
      showToast("No pudimos conectar con el servidor. Intenta de nuevo.");
    } finally {
      setSubmitting(false);
    }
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
              <h1>Constructor de proyecto por hitos</h1>
              <p>
                Define cada entregable con plazo y monto claros. Al publicar, tu proyecto aparece en vivo en el tablero para especialistas verificados.
              </p>
            </div>
            <div className="page-hero-actions">
              <Link href="/proyectos" className="btn btn-secondary">
                Ver proyectos publicados
              </Link>
            </div>
          </div>
        </section>

        <section className="section-block">
          <div className="container builder-grid">
            <form className="builder-card" onSubmit={handleSubmit}>
              {publishedTitle && (
                <div className="success-banner" role="status">
                  <h4>Proyecto publicado: {publishedTitle}</h4>
                  <p className="talent-summary">
                    Ya está visible en el tablero de proyectos abiertos y listo para recibir hasta 5 propuestas verificadas en 48 horas.
                  </p>
                  <div>
                    <Link href="/proyectos" className="btn btn-primary">
                      Ver en el tablero de proyectos
                    </Link>
                  </div>
                </div>
              )}

              <div className="field-group">
                <label htmlFor="bTitle">Título del proyecto</label>
                <input
                  id="bTitle"
                  className="field-input"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Ej: Desarrollo de portal de clientes con pagos por hitos"
                />
              </div>

              <div className="builder-two-col">
                <div className="field-group">
                  <label htmlFor="bCompany">Empresa o equipo</label>
                  <input
                    id="bCompany"
                    className="field-input"
                    value={company}
                    onChange={(e) => setCompany(e.target.value)}
                    placeholder="Ej: Soluciones Pacífico"
                  />
                </div>
                <div className="field-group">
                  <label htmlFor="bCity">Ciudad</label>
                  <input
                    id="bCity"
                    className="field-input"
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    placeholder="Ej: La Paz, Bogotá, CDMX..."
                  />
                </div>
              </div>

              <div className="builder-two-col">
                <div className="field-group">
                  <label htmlFor="bDiscipline">Disciplina principal</label>
                  <select
                    id="bDiscipline"
                    className="field-input"
                    value={discipline}
                    onChange={(e) => setDiscipline(e.target.value as DisciplineKey)}
                  >
                    {DISCIPLINES.filter((d) => d.key !== "all").map((d) => (
                      <option key={d.key} value={d.key}>
                        {d.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="field-group">
                  <label htmlFor="bTimezone">Zona horaria preferida</label>
                  <select
                    id="bTimezone"
                    className="field-input"
                    value={timezone}
                    onChange={(e) => setTimezone(e.target.value)}
                  >
                    <option value="GMT-5 (Bogotá / Lima)">GMT-5 (Bogotá / Lima)</option>
                    <option value="GMT-6 (Ciudad de México)">GMT-6 (Ciudad de México)</option>
                    <option value="GMT-4 (La Paz / Santiago)">GMT-4 (La Paz / Santiago)</option>
                    <option value="GMT-3 (Buenos Aires / Montevideo)">GMT-3 (Buenos Aires / Montevideo)</option>
                  </select>
                </div>
              </div>

              <div className="field-group">
                <label htmlFor="bDesc">Alcance y resultado esperado</label>
                <textarea
                  id="bDesc"
                  className="field-input"
                  style={{ minHeight: 110, paddingBlock: 12, resize: "vertical" }}
                  required
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Describe qué problema resuelves, qué sistema existe hoy y cómo sabrás que el proyecto está terminado."
                />
              </div>

              <div className="field-group">
                <label htmlFor="bSkills">Tecnologías o herramientas clave (separadas por coma)</label>
                <input
                  id="bSkills"
                  className="field-input"
                  value={skillsText}
                  onChange={(e) => setSkillsText(e.target.value)}
                />
              </div>

              <div>
                <div className="talent-meta-row" style={{ marginBottom: 12 }}>
                  <h3>Hitos y entregables</h3>
                  <button type="button" className="btn btn-secondary" onClick={addMilestoneRow}>
                    Agregar hito
                  </button>
                </div>

                <div className="milestone-editor-list">
                  {milestones.map((m, idx) => (
                    <div key={m.id} className="milestone-editor-row">
                      <span className="milestone-index tabular">0{idx + 1}</span>
                      <input
                        className="field-input"
                        required
                        aria-label={`Entregable del hito ${idx + 1}`}
                        value={m.title}
                        onChange={(e) => updateMilestone(m.id, "title", e.target.value)}
                        placeholder="Nombre del entregable"
                      />
                      <input
                        type="number"
                        min={1}
                        max={90}
                        className="field-input tabular"
                        required
                        aria-label={`Días del hito ${idx + 1}`}
                        value={m.days}
                        onChange={(e) => updateMilestone(m.id, "days", Number(e.target.value))}
                        placeholder="Días"
                      />
                      <input
                        type="number"
                        min={100}
                        step={50}
                        className="field-input tabular"
                        required
                        aria-label={`Monto USD del hito ${idx + 1}`}
                        value={m.amount}
                        onChange={(e) => updateMilestone(m.id, "amount", Number(e.target.value))}
                        placeholder="USD"
                      />
                      <button
                        type="button"
                        className="btn-remove-row"
                        aria-label={`Quitar hito ${idx + 1}`}
                        onClick={() => removeMilestoneRow(m.id)}
                      >
                        &times;
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <button type="submit" className="btn btn-primary" disabled={submitting}>
                  {submitting ? "Publicando proyecto..." : "Publicar proyecto con custodia"}
                </button>
              </div>
            </form>

            <aside className="builder-summary" aria-label="Resumen financiero de custodia">
              <h3>Resumen de custodia</h3>
              <p className="talent-summary">
                Solo depositas el hito activo cuando eliges a un especialista. Publicar no tiene costo.
              </p>

              <div className="fee-results">
                <div className="fee-row">
                  <span>Hitos configurados</span>
                  <strong className="tabular">{milestones.length} entregas</strong>
                </div>
                <div className="fee-row">
                  <span>Plazo total estimado</span>
                  <strong className="tabular">{totalDays} días</strong>
                </div>
                <div className="fee-row">
                  <span>Subtotal para el especialista</span>
                  <strong className="tabular">${subtotal.toLocaleString("en-US")} USD</strong>
                </div>
                <div className="fee-row">
                  <span>Comisión Oficio (6% fijo)</span>
                  <strong className="tabular">${fee.toLocaleString("en-US")} USD</strong>
                </div>
                <div className="fee-row fee-row--total">
                  <span>Total proyectado en custodia</span>
                  <strong className="tabular">${totalEscrow.toLocaleString("en-US")} USD</strong>
                </div>
              </div>
            </aside>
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
