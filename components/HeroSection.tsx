"use client";

import { FormEvent, useState } from "react";

interface HeroSectionProps {
  regionClock: string;
  searchQuery: string;
  onSearchQueryChange: (value: string) => void;
  onSearchTalent: (query: string) => void;
  onStartMilestone: (initialTitle: string) => void;
  onInspectEscrow: () => void;
}

export function HeroSection({
  regionClock,
  searchQuery,
  onSearchQueryChange,
  onSearchTalent,
  onStartMilestone,
  onInspectEscrow,
}: HeroSectionProps) {
  const [intent, setIntent] = useState<"talent" | "milestone">("talent");
  const [parallax, setParallax] = useState({ x: 0, y: 0 });

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (typeof window !== "undefined") {
      const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      const fine = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
      if (reduced || !fine) return;
    }
    const rect = e.currentTarget.getBoundingClientRect();
    const relX = (e.clientX - rect.left) / rect.width - 0.5;
    const relY = (e.clientY - rect.top) / rect.height - 0.5;
    setParallax({
      x: Math.round(relX * -14),
      y: Math.round(relY * -10),
    });
  };

  const handleMouseLeave = () => {
    setParallax({ x: 0, y: 0 });
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (intent === "talent") {
      onSearchTalent(searchQuery);
    } else {
      onStartMilestone(searchQuery);
    }
  };

  return (
    <section className="hero">
      <div className="container hero-grid">
        <div className="hero-copy">
          <h1>Contrata talento digital verificado y paga solo al aprobar cada hito</h1>
          <p className="hero-lead">
            Equipos y empresas de Latinoamérica trabajan con especialistas evaluados técnicamente en su misma zona horaria, con contratos claros y fondos protegidos en custodia.
          </p>

          <div className="intent-box">
            <div className="intent-tabs" role="tablist" aria-label="Modalidad de inicio">
              <button
                type="button"
                className="intent-tab"
                role="tab"
                aria-selected={intent === "talent"}
                onClick={() => setIntent("talent")}
              >
                Buscar talento
              </button>
              <button
                type="button"
                className="intent-tab"
                role="tab"
                aria-selected={intent === "milestone"}
                onClick={() => setIntent("milestone")}
              >
                Publicar por hitos
              </button>
            </div>

            <form className="intent-form" onSubmit={handleSubmit}>
              <label htmlFor="heroInput" className="sr-only">
                Describe el especialista o proyecto que necesitas
              </label>
              <input
                type="text"
                id="heroInput"
                className="intent-input"
                value={searchQuery}
                onChange={(e) => onSearchQueryChange(e.target.value)}
                placeholder={
                  intent === "talent"
                    ? "Ej: Ingeniera Next.js, diseño de producto o arquitectura AWS"
                    : "Ej: Rediseñar nuestro checkout web en 3 hitos"
                }
              />
              <button type="submit" className="btn btn-primary">
                {intent === "talent" ? "Buscar talento" : "Definir primer hito"}
              </button>
            </form>

            <p className="intent-helper">
              {intent === "talent"
                ? "Filtra perfiles con prueba técnica aprobada y disponibilidad semanal confirmada."
                : "Estructura tu alcance en entregables claros y recibe hasta 5 propuestas en 48 horas."}
            </p>
          </div>

          <div className="hero-footnote">
            <div className="hero-fact">
              <strong className="tabular">48 horas</strong>
              <span>Primeras 5 propuestas filtradas</span>
            </div>
            <div className="hero-fact">
              <strong className="tabular">6% fijo</strong>
              <span>Comisión única al aprobar hito</span>
            </div>
            <div className="hero-fact">
              <strong className="tabular">{regionClock}</strong>
              <span>Misma jornada laboral en LATAM</span>
            </div>
          </div>
        </div>

        <div
          className="hero-stage"
          onMouseMove={handleMouseMove}
          onMouseLeave={handleMouseLeave}
        >
          <svg
            className="hero-backdrop-svg hero-motion-layer"
            viewBox="0 0 480 560"
            fill="none"
            aria-hidden="true"
            style={{ transform: `translate3d(${parallax.x}px, ${parallax.y}px, 0)` }}
          >
            <circle cx="255" cy="315" r="188" fill="var(--shape-primary)" />
            <path
              d="M98 250C132 145 268 112 365 162C448 205 462 320 416 402C374 478 242 508 156 462C84 424 68 342 98 250Z"
              fill="var(--shape-secondary)"
              fillOpacity="0.34"
            />
            <circle cx="255" cy="315" r="212" stroke="var(--shape-ring)" strokeWidth="2" strokeDasharray="6 8" />
            <circle cx="424" cy="134" r="34" fill="var(--shape-accent)" />
            <circle cx="66" cy="210" r="16" fill="var(--shape-accent)" fillOpacity="0.9" />
            <g fill="var(--shape-dot)">
              <circle cx="38" cy="76" r="3.5" /><circle cx="56" cy="76" r="3.5" /><circle cx="74" cy="76" r="3.5" /><circle cx="92" cy="76" r="3.5" />
              <circle cx="38" cy="94" r="3.5" /><circle cx="56" cy="94" r="3.5" /><circle cx="74" cy="94" r="3.5" /><circle cx="92" cy="94" r="3.5" />
              <circle cx="38" cy="112" r="3.5" /><circle cx="56" cy="112" r="3.5" /><circle cx="74" cy="112" r="3.5" /><circle cx="92" cy="112" r="3.5" />
              <circle cx="38" cy="130" r="3.5" /><circle cx="56" cy="130" r="3.5" /><circle cx="74" cy="130" r="3.5" /><circle cx="92" cy="130" r="3.5" />
            </g>
            <path d="M56 320L70 334L56 348" stroke="var(--shape-accent)" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M72 320L86 334L72 348" stroke="var(--shape-secondary)" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
          </svg>

          <div className="hero-cutout-wrap">
            <img
              className="hero-cutout-img"
              src="/images/hero-especialista-estudio.webp"
              alt="Diseñadora de producto latinoamericana sonriente sosteniendo una laptop"
              fetchPriority="high"
            />
          </div>

          <div className="escrow-card">
            <div className="escrow-top">
              <span className="escrow-badge">
                <span className="escrow-dot" aria-hidden="true" />
                En custodia
              </span>
              <span className="escrow-step tabular">Hito 2 de 3</span>
            </div>
            <div className="escrow-title">Sistema de checkout y validación bancaria</div>
            <div className="escrow-bottom">
              <span className="escrow-amount tabular">$1,400 USD</span>
              <button type="button" className="escrow-link" onClick={onInspectEscrow}>
                Revisar hito
              </button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
