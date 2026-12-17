"use client";

import { DISCIPLINES, DisciplineKey } from "../lib/oficio-data";

interface DisciplinesBandProps {
  activeDiscipline: DisciplineKey;
  onSelectDiscipline: (discipline: DisciplineKey) => void;
}

export function DisciplinesBand({
  activeDiscipline,
  onSelectDiscipline,
}: DisciplinesBandProps) {
  const current =
    DISCIPLINES.find((item) => item.key === activeDiscipline) ?? DISCIPLINES[0];

  return (
    <section className="disciplines-band" aria-label="Especialidades disponibles">
      <div className="container disciplines-layout">
        <div className="disciplines-pills">
          {DISCIPLINES.map((item) => (
            <button
              key={item.key}
              type="button"
              className="discipline-btn"
              aria-pressed={activeDiscipline === item.key}
              onClick={() => onSelectDiscipline(item.key)}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="disciplines-summary">
          <div className="discipline-metrics">
            <div className="metric-pair">
              <span>Tarifa horaria media</span>
              <strong className="tabular">{current.rate}</strong>
            </div>
            <div className="metric-pair">
              <span>Disponibles esta semana</span>
              <strong className="tabular">{current.count}</strong>
            </div>
            <div className="metric-pair">
              <span>Tiempo medio de arranque</span>
              <strong className="tabular">{current.start}</strong>
            </div>
          </div>
          <a href="#talento" className="btn btn-secondary">
            Ver perfiles disponibles
          </a>
        </div>
      </div>
    </section>
  );
}
