"use client";

import { FormEvent, useEffect } from "react";
import { SpecialistProfile } from "../lib/oficio-data";

export type ModalState =
  | null
  | { type: "login" }
  | { type: "apply" }
  | { type: "escrow" }
  | { type: "project"; initialTitle?: string; initialBudget?: number }
  | { type: "profile"; profile: SpecialistProfile };

interface OficioModalProps {
  modal: ModalState;
  onClose: () => void;
  onOpenProject: () => void;
  onNotify: (msg: string) => void;
}

export function OficioModal({
  modal,
  onClose,
  onOpenProject,
  onNotify,
}: OficioModalProps) {
  useEffect(() => {
    if (!modal) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [modal, onClose]);

  const title = !modal
    ? ""
    : modal.type === "project"
    ? "Publicar proyecto por hitos"
    : modal.type === "login"
    ? "Iniciar sesión en Oficio"
    : modal.type === "apply"
    ? "Postular como especialista verificado"
    : modal.type === "escrow"
    ? "Hito 2 de 3 en custodia"
    : modal.profile.name;

  const handleSubmit = (e: FormEvent, message: string) => {
    e.preventDefault();
    onClose();
    onNotify(message);
  };

  return (
    <div
      className={`modal-backdrop ${modal ? "is-open" : ""}`}
      role="dialog"
      aria-modal="true"
      aria-hidden={!modal}
      aria-labelledby="modalTitle"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-panel">
        <div className="modal-header">
          <h3 id="modalTitle">{title}</h3>
          <button type="button" className="modal-close" aria-label="Cerrar ventana" onClick={onClose}>
            &times;
          </button>
        </div>

        {modal?.type === "project" && (
          <form
            className="modal-form"
            onSubmit={(e) =>
              handleSubmit(
                e,
                "Proyecto publicado. Recibirás hasta 5 propuestas verificadas en 48 horas."
              )
            }
          >
            <div className="field-group">
              <label htmlFor="projTitle">Objetivo del proyecto</label>
              <input
                id="projTitle"
                className="field-input"
                required
                defaultValue={modal.initialTitle ?? ""}
                placeholder="Ej: Rediseño del portal de clientes"
              />
            </div>
            <div className="field-group">
              <label htmlFor="projMilestone">Primer hito verificable</label>
              <input
                id="projMilestone"
                className="field-input"
                required
                placeholder="Ej: Prototipo interactivo aprobado en Figma"
              />
            </div>
            <div className="field-group">
              <label htmlFor="projBudget">Presupuesto estimado del primer hito (USD)</label>
              <input
                id="projBudget"
                type="number"
                min={100}
                step={50}
                className="field-input tabular"
                required
                defaultValue={modal.initialBudget ?? 1400}
              />
            </div>
            <button type="submit" className="btn btn-primary">
              Publicar proyecto
            </button>
          </form>
        )}

        {modal?.type === "login" && (
          <form
            className="modal-form"
            onSubmit={(e) => handleSubmit(e, "Enlace de acceso enviado a tu correo.")}
          >
            <div className="field-group">
              <label htmlFor="loginEmail">Correo de trabajo</label>
              <input
                id="loginEmail"
                type="email"
                className="field-input"
                required
                placeholder="nombre@empresa.com"
              />
            </div>
            <button type="submit" className="btn btn-primary">
              Enviar enlace de acceso
            </button>
          </form>
        )}

        {modal?.type === "apply" && (
          <form
            className="modal-form"
            onSubmit={(e) =>
              handleSubmit(e, "Postulación recibida. Te enviaremos la prueba técnica en 24 horas.")
            }
          >
            <div className="field-group">
              <label htmlFor="applyName">Nombre completo</label>
              <input id="applyName" className="field-input" required placeholder="Tu nombre y apellido" />
            </div>
            <div className="field-group">
              <label htmlFor="applyTrack">Disciplina principal</label>
              <select id="applyTrack" className="field-input">
                <option>Ingeniería Fullstack</option>
                <option>Diseño de Producto</option>
                <option>Datos e IA</option>
                <option>Arquitectura Cloud</option>
                <option>Identidad y Marca</option>
              </select>
            </div>
            <div className="field-group">
              <label htmlFor="applyLink">Portafolio o repositorio principal</label>
              <input id="applyLink" type="url" className="field-input" required placeholder="https://..." />
            </div>
            <button type="submit" className="btn btn-primary">
              Enviar postulación
            </button>
          </form>
        )}

        {modal?.type === "escrow" && (
          <div className="modal-form">
            <p style={{ color: "var(--text-secondary)" }}>
              Ejemplo real de cómo se protege cada entrega dentro de Oficio antes de liberar fondos.
            </p>
            <div className="milestone-breakdown is-open">
              <div className="milestone-line">
                <span>Entregable</span>
                <strong>Sistema de checkout y validación bancaria</strong>
              </div>
              <div className="milestone-line">
                <span>Monto en custodia</span>
                <strong className="tabular">$1,400 USD</strong>
              </div>
              <div className="milestone-line">
                <span>Estado actual</span>
                <strong style={{ color: "var(--azure-deep)" }}>Listo para aprobación del cliente</strong>
              </div>
              <div className="milestone-line">
                <span>Liberación tras aprobar</span>
                <strong>Menos de 24 horas hábiles</strong>
              </div>
            </div>
            <button type="button" className="btn btn-primary" onClick={onOpenProject}>
              Crear un proyecto con custodia
            </button>
          </div>
        )}

        {modal?.type === "profile" && (
          <div className="modal-form">
            <p style={{ color: "var(--text-secondary)" }}>
              {modal.profile.role} — {modal.profile.timezone}
            </p>
            <p>{modal.profile.bio}</p>
            <div className="profile-stack">
              {modal.profile.stack.map((tech) => (
                <span key={tech} className="stack-chip">
                  {tech}
                </span>
              ))}
            </div>
            <div className="milestone-breakdown is-open">
              <div className="milestone-line">
                <span>Tarifa de referencia</span>
                <strong className="tabular">{modal.profile.rate}</strong>
              </div>
              <div className="milestone-line">
                <span>Hito típico</span>
                <span>{modal.profile.sampleMilestone}</span>
              </div>
            </div>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => {
                const name = modal.profile.name;
                onClose();
                onNotify(`Invitación enviada a ${name}. Responde en menos de 24 horas.`);
              }}
            >
              Solicitar propuesta por hitos
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
