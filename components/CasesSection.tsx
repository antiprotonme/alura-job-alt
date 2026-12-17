"use client";

import { useState } from "react";
import { CASE_STUDIES } from "../lib/oficio-data";

export function CasesSection() {
  const [openIds, setOpenIds] = useState<Record<string, boolean>>({});

  const toggleCase = (id: string) => {
    setOpenIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <section className="section-block section-subtle" id="proyectos">
      <div className="container">
        <div className="section-header">
          <div className="section-header-copy">
            <h2>Proyectos entregados por hitos en la región</h2>
            <p>
              Casos reales estructurados con alcance cerrado, entregables verificables y equipos en zona horaria compartida.
            </p>
          </div>
        </div>

        <div className="cases-stack">
          {CASE_STUDIES.map((item) => {
            const isOpen = Boolean(openIds[item.id]);
            const rowClass =
              item.layout === "reverse" ? "case-row case-row--reverse" : "case-row";

            return (
              <article key={item.id} className={rowClass}>
                <div className="case-visual">
                  {item.layout === "standard" && (
                    <>
                      <svg className="case-bg-svg" viewBox="0 0 560 390" fill="none" aria-hidden="true">
                        <circle cx="96" cy="76" r="54" fill="var(--shape-accent)" fillOpacity="0.9" />
                        <circle cx="478" cy="316" r="64" fill="var(--shape-primary)" fillOpacity="0.22" />
                        <g fill="var(--shape-dot)">
                          <circle cx="458" cy="48" r="3.5" /><circle cx="476" cy="48" r="3.5" /><circle cx="494" cy="48" r="3.5" /><circle cx="512" cy="48" r="3.5" />
                          <circle cx="458" cy="66" r="3.5" /><circle cx="476" cy="66" r="3.5" /><circle cx="494" cy="66" r="3.5" /><circle cx="512" cy="66" r="3.5" />
                          <circle cx="458" cy="84" r="3.5" /><circle cx="476" cy="84" r="3.5" /><circle cx="494" cy="84" r="3.5" /><circle cx="512" cy="84" r="3.5" />
                        </g>
                      </svg>
                      <div className="case-organic-mask">
                        <img src={item.image} alt={item.alt} loading="lazy" decoding="async" />
                      </div>
                    </>
                  )}

                  {item.layout === "reverse" && (
                    <>
                      <svg className="case-bg-svg" viewBox="0 0 560 390" fill="none" aria-hidden="true">
                        <circle cx="480" cy="84" r="52" fill="var(--shape-secondary)" fillOpacity="0.35" />
                        <circle cx="72" cy="316" r="42" fill="var(--shape-accent)" />
                        <path d="M40 72L56 88L40 104" stroke="var(--shape-primary)" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
                        <path d="M58 72L74 88L58 104" stroke="var(--shape-accent)" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
                      </svg>
                      <div className="case-organic-mask case-organic-mask--alt">
                        <img src={item.image} alt={item.alt} loading="lazy" decoding="async" />
                      </div>
                    </>
                  )}

                  {item.layout === "cutout" && (
                    <>
                      <svg className="case-bg-svg" viewBox="0 0 520 380" fill="none" aria-hidden="true">
                        <circle cx="264" cy="224" r="146" fill="var(--shape-primary)" />
                        <path
                          d="M110 218C136 122 252 84 344 128C414 162 430 250 388 318C346 382 222 386 150 342C94 308 88 282 110 218Z"
                          fill="var(--shape-secondary)"
                          fillOpacity="0.34"
                        />
                        <circle cx="420" cy="96" r="28" fill="var(--shape-accent)" />
                        <g fill="var(--shape-dot)">
                          <circle cx="48" cy="76" r="3.5" /><circle cx="66" cy="76" r="3.5" /><circle cx="84" cy="76" r="3.5" />
                          <circle cx="48" cy="94" r="3.5" /><circle cx="66" cy="94" r="3.5" /><circle cx="84" cy="94" r="3.5" />
                          <circle cx="48" cy="112" r="3.5" /><circle cx="66" cy="112" r="3.5" /><circle cx="84" cy="112" r="3.5" />
                        </g>
                      </svg>
                      <div className="case-cutout-stage">
                        <img className="case-cutout-img" src={item.image} alt={item.alt} loading="lazy" decoding="async" />
                      </div>
                    </>
                  )}
                </div>

                <div className="case-copy">
                  <span className="case-origin">{item.origin}</span>
                  <h3>{item.title}</h3>
                  <p className="case-desc">{item.description}</p>
                  <div className="case-stats">
                    <div className="case-stat">
                      <strong className="tabular">{item.milestonesCount}</strong>
                      <span>Entregas aprobadas</span>
                    </div>
                    <div className="case-stat">
                      <strong className="tabular">{item.duration}</strong>
                      <span>Plazo total</span>
                    </div>
                    <div className="case-stat">
                      <strong className="tabular">{item.budget}</strong>
                      <span>Presupuesto cerrado</span>
                    </div>
                  </div>
                  <div>
                    <button
                      type="button"
                      className="btn btn-secondary"
                      aria-expanded={isOpen}
                      onClick={() => toggleCase(item.id)}
                    >
                      {isOpen ? "Ocultar desglose de hitos" : "Ver desglose de hitos"}
                    </button>
                  </div>
                  <div className={`milestone-breakdown ${isOpen ? "is-open" : ""}`}>
                    {item.milestones.map((m) => (
                      <div key={m.label} className="milestone-line">
                        <span>{m.label}</span>
                        <strong className="tabular">{m.amount}</strong>
                      </div>
                    ))}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}
