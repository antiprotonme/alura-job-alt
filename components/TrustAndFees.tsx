"use client";

interface TrustAndFeesProps {
  milestoneAmount: number;
  onMilestoneAmountChange: (amount: number) => void;
  onUseAmountInProject: () => void;
}

export function TrustAndFees({
  milestoneAmount,
  onMilestoneAmountChange,
  onUseAmountInProject,
}: TrustAndFeesProps) {
  const safeAmount = Number.isFinite(milestoneAmount) && milestoneAmount > 0 ? milestoneAmount : 0;
  const fee = Math.round(safeAmount * 0.06);
  const total = safeAmount + fee;
  const fmt = (n: number) => `$${n.toLocaleString("en-US")} USD`;

  return (
    <section className="section-block section-surface" id="tarifas">
      <div className="container">
        <div className="section-header">
          <div className="section-header-copy">
            <h2>Reglas claras y una sola comisión transparente</h2>
            <p>
              Sin suscripciones obligatorias para publicar proyectos ni tarifas ocultas al liberar pagos internacionales.
            </p>
          </div>
        </div>

        <div className="trust-grid">
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th scope="col">Criterio</th>
                  <th scope="col">Contratación informal</th>
                  <th scope="col">Oficio por hitos</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>Validación de talento</td>
                  <td>Revisión manual de portafolios sin verificar</td>
                  <td>Prueba técnica práctica y referencias comprobadas</td>
                </tr>
                <tr>
                  <td>Protección de pagos</td>
                  <td>Anticipo directo sin respaldo ante retrasos</td>
                  <td>Fondos en custodia liberados solo tras tu aprobación</td>
                </tr>
                <tr>
                  <td>Volumen de propuestas</td>
                  <td>Decenas de ofertas genéricas difíciles de filtrar</td>
                  <td>Máximo 5 perfiles compatibles en menos de 48 horas</td>
                </tr>
                <tr>
                  <td>Comisión de plataforma</td>
                  <td>Costos variables de transferencia y cambio</td>
                  <td>6% fijo para la empresa, 0% para publicar</td>
                </tr>
                <tr>
                  <td>Facturación y respaldo</td>
                  <td>Acuerdos por correo sin contrato estándar</td>
                  <td>Comprobante unificado y cesión clara de propiedad</td>
                </tr>
              </tbody>
            </table>
          </div>

          <aside className="fee-calc" aria-label="Calculadora rápida de comisión por hito">
            <h3>Calcula un hito en custodia</h3>
            <p>Ingresa el monto acordado con el especialista para ver el costo total sin sorpresas.</p>
            <div className="field-group">
              <label htmlFor="milestoneAmount">Monto del hito (USD)</label>
              <input
                type="number"
                id="milestoneAmount"
                className="field-input tabular"
                value={milestoneAmount}
                min={100}
                max={100000}
                step={50}
                onChange={(e) => onMilestoneAmountChange(Number(e.target.value))}
              />
            </div>
            <div className="fee-results">
              <div className="fee-row">
                <span>Recibe el especialista</span>
                <strong className="tabular">{fmt(safeAmount)}</strong>
              </div>
              <div className="fee-row">
                <span>Comisión Oficio (6% custodia y soporte)</span>
                <strong className="tabular">{fmt(fee)}</strong>
              </div>
              <div className="fee-row fee-row--total">
                <span>Total a depositar en custodia</span>
                <strong className="tabular">{fmt(total)}</strong>
              </div>
            </div>
            <button type="button" className="btn btn-primary" onClick={onUseAmountInProject}>
              Usar este monto en un proyecto
            </button>
          </aside>
        </div>
      </div>
    </section>
  );
}
