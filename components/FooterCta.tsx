"use client";

import { DisciplineKey } from "../lib/oficio-data";

interface FooterCtaProps {
  regionClock: string;
  onChangeRegion: (value: string) => void;
  onSelectDiscipline: (discipline: DisciplineKey) => void;
  onOpenModal: (type: "project" | "apply") => void;
}

export function FooterCta({
  regionClock,
  onChangeRegion,
  onSelectDiscipline,
  onOpenModal,
}: FooterCtaProps) {
  return (
    <div className="ink-band" id="empresas">
      <section className="cta-section">
        <div className="container cta-grid">
          <div className="cta-copy">
            <h2>Publica tu primer proyecto hoy y recibe propuestas verificadas en 48 horas</h2>
            <p>
              Trabaja con especialistas independientes de toda Latinoamérica bajo un acuerdo por hitos simple, auditable y sin cargos mensuales fijos.
            </p>
          </div>
          <div className="cta-actions">
            <button
              type="button"
              className="btn btn-on-ink-primary"
              onClick={() => onOpenModal("project")}
            >
              Publicar proyecto
            </button>
            <button
              type="button"
              className="btn btn-on-ink-secondary"
              onClick={() => onOpenModal("apply")}
            >
              Postular como especialista
            </button>
          </div>
        </div>
      </section>

      <footer className="site-footer">
        <div className="container">
          <div className="footer-grid">
            <div className="footer-brand">
              <a href="#inicio" className="brand" style={{ color: "#ebebeb" }}>
                <span className="brand-mark" aria-hidden="true" />
                <span>Oficio</span>
              </a>
              <p>
                Plataforma latinoamericana de talento digital verificado y contratación por hitos con custodia.
              </p>
            </div>

            <div className="footer-col">
              <h4>Plataforma</h4>
              <ul>
                <li><a href="#talento">Explorar talento</a></li>
                <li><a href="#proyectos">Casos entregados</a></li>
                <li><a href="#como-funciona">Cómo funciona</a></li>
                <li><a href="#tarifas">Tarifas y custodia</a></li>
              </ul>
            </div>

            <div className="footer-col">
              <h4>Disciplinas</h4>
              <ul>
                <li><a href="#talento" onClick={() => onSelectDiscipline("ingenieria")}>Ingeniería Fullstack</a></li>
                <li><a href="#talento" onClick={() => onSelectDiscipline("diseno")}>Diseño de Producto</a></li>
                <li><a href="#talento" onClick={() => onSelectDiscipline("datos")}>Datos e IA</a></li>
                <li><a href="#talento" onClick={() => onSelectDiscipline("cloud")}>Arquitectura Cloud</a></li>
              </ul>
            </div>

            <div className="footer-col">
              <h4>Confianza y soporte</h4>
              <ul>
                <li><a href="#tarifas">Protección de pagos</a></li>
                <li><a href="#como-funciona">Proceso de verificación</a></li>
                <li><a href="#empresas">Atención para empresas</a></li>
                <li><a href="#empresas">Términos de custodia</a></li>
              </ul>
            </div>
          </div>

          <div className="footer-bottom">
            <span>Oficio Latinoamérica. Plataforma Next.js App Router.</span>
            <label className="sr-only" htmlFor="regionSelect">Zona horaria de referencia</label>
            <select
              id="regionSelect"
              className="region-select"
              value={regionClock}
              onChange={(e) => onChangeRegion(e.target.value)}
            >
              <option value="GMT-5 (Bogotá / Lima)">USD — GMT-5 (Bogotá / Lima)</option>
              <option value="GMT-6 (Ciudad de México)">USD — GMT-6 (Ciudad de México)</option>
              <option value="GMT-4 (La Paz / Santiago)">USD — GMT-4 (La Paz / Santiago)</option>
              <option value="GMT-3 (Buenos Aires / Montevideo)">USD — GMT-3 (Buenos Aires / Montevideo)</option>
            </select>
          </div>
        </div>
      </footer>
    </div>
  );
}
