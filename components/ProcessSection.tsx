"use client";

import { useState } from "react";
import { PROCESS_STEPS } from "../lib/oficio-data";

export function ProcessSection() {
  const [activeStep, setActiveStep] = useState<number>(1);
  const current = PROCESS_STEPS.find((s) => s.step === activeStep) ?? PROCESS_STEPS[0];

  return (
    <section className="section-block section-surface" id="como-funciona">
      <div className="container process-grid">
        <div className="process-sticky">
          <h2>Un contrato claro antes de escribir la primera línea</h2>
          <p>
            Cada proyecto se divide en entregables concretos con fecha y monto acordados por ambas partes. Nadie trabaja a ciegas ni paga por horas sin respaldo.
          </p>
          <div className="process-preview" aria-live="polite">
            <span className="process-preview-label">{current.previewStatus}</span>
            <div className="process-preview-title">{current.previewTitle}</div>
            <p className="process-preview-desc">{current.previewDesc}</p>
          </div>
        </div>

        <div className="process-list" role="list">
          {PROCESS_STEPS.map((item) => (
            <button
              key={item.step}
              type="button"
              className="process-item"
              aria-current={activeStep === item.step ? "step" : undefined}
              onClick={() => setActiveStep(item.step)}
            >
              <span className="process-num tabular">{item.numberLabel}</span>
              <div className="process-content">
                <h3>{item.title}</h3>
                <p>{item.description}</p>
              </div>
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}
