"use client";

import { DisciplineKey, SPECIALISTS, SpecialistProfile } from "../lib/oficio-data";

interface TalentBentoProps {
  activeDiscipline: DisciplineKey;
  searchQuery: string;
  onResetFilters: () => void;
  onOpenProfile: (profile: SpecialistProfile) => void;
  onOpenProject: () => void;
}

function CutoutBackdrop({ id }: { id: string }) {
  if (id === "camila") {
    return (
      <svg className="cutout-stage-svg" viewBox="0 0 280 300" fill="none" aria-hidden="true">
        <circle cx="144" cy="186" r="102" fill="var(--shape-primary)" />
        <circle cx="232" cy="86" r="22" fill="var(--shape-accent)" />
        <path d="M36 220C50 144 128 112 200 132" stroke="var(--shape-secondary)" strokeWidth="4" strokeLinecap="round" />
        <g fill="var(--shape-dot)">
          <circle cx="28" cy="64" r="3" /><circle cx="42" cy="64" r="3" /><circle cx="56" cy="64" r="3" />
          <circle cx="28" cy="78" r="3" /><circle cx="42" cy="78" r="3" /><circle cx="56" cy="78" r="3" />
          <circle cx="28" cy="92" r="3" /><circle cx="42" cy="92" r="3" /><circle cx="56" cy="92" r="3" />
        </g>
      </svg>
    );
  }
  if (id === "mateo") {
    return (
      <svg className="cutout-stage-svg" viewBox="0 0 260 240" fill="none" aria-hidden="true">
        <path d="M40 220C40 132 104 82 178 96C222 104 236 154 228 220H40Z" fill="var(--shape-secondary)" />
        <circle cx="54" cy="82" r="18" fill="var(--shape-accent)" />
        <path d="M196 58L208 70L196 82" stroke="var(--shape-primary)" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M210 58L222 70L210 82" stroke="var(--shape-accent)" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  }
  if (id === "sofia") {
    return (
      <svg className="cutout-stage-svg" viewBox="0 0 260 240" fill="none" aria-hidden="true">
        <circle cx="132" cy="158" r="88" fill="var(--shape-primary)" />
        <circle cx="210" cy="76" r="14" fill="var(--shape-accent)" />
        <g fill="var(--shape-dot)">
          <circle cx="26" cy="52" r="3" /><circle cx="40" cy="52" r="3" /><circle cx="54" cy="52" r="3" />
          <circle cx="26" cy="66" r="3" /><circle cx="40" cy="66" r="3" /><circle cx="54" cy="66" r="3" />
          <circle cx="26" cy="80" r="3" /><circle cx="40" cy="80" r="3" /><circle cx="54" cy="80" r="3" />
        </g>
      </svg>
    );
  }
  return (
    <svg className="cutout-stage-svg" viewBox="0 0 240 210" fill="none" aria-hidden="true">
      <circle cx="120" cy="138" r="78" fill="var(--shape-secondary)" />
      <circle cx="192" cy="56" r="16" fill="var(--shape-accent)" />
      <circle cx="42" cy="170" r="10" fill="var(--shape-primary)" />
    </svg>
  );
}

export function TalentBento({
  activeDiscipline,
  searchQuery,
  onResetFilters,
  onOpenProfile,
  onOpenProject,
}: TalentBentoProps) {
  const q = searchQuery.trim().toLowerCase();
  const visibleSpecialists = SPECIALISTS.filter((s) => {
    const matchesDisc = activeDiscipline === "all" || s.discipline === activeDiscipline;
    const matchesQ = !q || s.keywords.toLowerCase().includes(q);
    return matchesDisc && matchesQ;
  });

  return (
    <section className="section-block" id="talento">
      <div className="container">
        <div className="section-header">
          <div className="section-header-copy">
            <h2>Talento verificado disponible esta semana</h2>
            <p>
              Cada especialista supera una evaluación técnica práctica y validación de historial antes de recibir invitaciones a proyectos.
            </p>
          </div>
          <button type="button" className="btn btn-secondary" onClick={onResetFilters}>
            Mostrar todos
          </button>
        </div>

        <div className="talent-bento">
          {visibleSpecialists.map((person) => {
            const cardClass =
              person.variant === "featured"
                ? "talent-card talent-card--featured"
                : person.variant === "wide"
                ? "talent-card talent-card--wide"
                : "talent-card";

            return (
              <article key={person.id} className={cardClass}>
                <div className="cutout-stage">
                  <CutoutBackdrop id={person.id} />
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
                    {person.variant === "featured" ? <h3>{person.name}</h3> : <h4>{person.name}</h4>}
                    <p className="talent-role">{person.shortRole}</p>
                  </div>
                  <p className="talent-summary">{person.summary}</p>
                  {person.variant !== "wide" && (
                    <div className="talent-footer">
                      <div className="talent-rate">
                        <strong className="tabular">{person.rate}</strong>
                        <span>{person.deliveries}</span>
                      </div>
                      <button
                        type="button"
                        className="btn btn-secondary"
                        onClick={() => onOpenProfile(person)}
                      >
                        Ver perfil
                      </button>
                    </div>
                  )}
                </div>

                {person.variant === "wide" && (
                  <div className="talent-wide-action">
                    <div className="talent-rate">
                      <strong className="tabular">{person.rate}</strong>
                      <span>{person.deliveries}</span>
                    </div>
                    <button
                      type="button"
                      className="btn btn-secondary"
                      onClick={() => onOpenProfile(person)}
                    >
                      Ver perfil
                    </button>
                  </div>
                )}
              </article>
            );
          })}

          {visibleSpecialists.length === 0 && (
            <div className="talent-empty is-visible">
              <h4>No hay especialistas destacados en esta vista para esa combinación</h4>
              <p className="talent-summary">
                Publica tu proyecto por hitos y te enviaremos hasta 5 perfiles verificados de nuestra red privada en 48 horas.
              </p>
              <button type="button" className="btn btn-primary" onClick={onOpenProject}>
                Publicar proyecto
              </button>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
