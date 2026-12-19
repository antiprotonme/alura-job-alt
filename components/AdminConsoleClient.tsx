"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { createClient, isSupabaseConfigured } from "../lib/supabase/client";
import { useOficioThemeAndToast } from "../lib/use-oficio-ui";
import {
  OficioCurrency,
  calculateMilestoneBreakdownMinor,
  formatMinorMoney,
} from "../lib/currencies";

type AdminModule =
  | "pagos"
  | "retiros"
  | "disputas"
  | "verificaciones"
  | "auditoria";

interface AdminProfileRow {
  id: string;
  account_role: "client" | "specialist";
  full_name: string;
  country_code: string;
  local_currency: OficioCurrency;
  is_admin: boolean;
  onboarding_completed: boolean;
}

interface PaymentIntentRow {
  id: string;
  milestone_id: string;
  client_id: string;
  provider: "mock" | "local_qr_transfer";
  currency: OficioCurrency;
  amount_minor: number;
  reference_code: string;
  bank_name: string | null;
  proof_storage_path: string | null;
  status: string;
  rejection_reason: string | null;
  created_at: string;
}

interface WithdrawalRow {
  id: string;
  specialist_id: string;
  currency: OficioCurrency;
  amount_minor: number;
  payout_method: string;
  payout_destination: string;
  status: string;
  transfer_reference: string | null;
  created_at: string;
}

interface DisputeRow {
  id: string;
  contract_id: string;
  milestone_id: string;
  opened_by: string;
  reason: string;
  status: "open" | "resolved";
  specialist_share_pct: number | null;
  resolution_note: string | null;
  created_at: string;
}

interface MilestoneInfo {
  id: string;
  title: string;
  amount_minor: number;
  status: string;
  contract_id: string;
}

interface ContractCurrencyMap {
  id: string;
  currency: OficioCurrency;
}

interface ReviewRow {
  id: string;
  contract_id: string;
  reviewer_id: string;
  reviewee_id: string;
  rating: number;
  comment: string;
  is_published: boolean;
  publish_after: string;
  claim_status: "none" | "pending" | "edit_unlocked" | "kept";
  claim_reason: string | null;
  edit_unlocked_until: string | null;
  created_at: string;
}

interface SpecialistVerifyRow {
  id: string;
  full_name: string;
  country_code: string;
  local_currency: OficioCurrency;
  identity_verified: boolean;
  verification_status: "pending" | "verified" | "rejected";
  created_at: string;
}

interface CertificateRow {
  id: string;
  specialist_id: string;
  course_name: string;
  institution: string;
  completed_label: string;
  verification_code: string;
  certificate_url: string | null;
  verification_status: "pending" | "verified" | "rejected";
  created_at: string;
}

interface AuditLogRow {
  id: string;
  actor_id: string | null;
  module: string;
  action: string;
  target_type: string;
  target_id: string | null;
  detail: string;
  created_at: string;
}

function getErrMsg(err: unknown, fallback: string): string {
  if (err && typeof err === "object" && "message" in err && typeof (err as { message?: unknown }).message === "string") {
    return (err as { message: string }).message;
  }
  return fallback;
}

export function AdminConsoleClient() {
  const router = useRouter();
  const { theme, toggleTheme, toast, showToast } = useOficioThemeAndToast();

  const [loading, setLoading] = useState(true);
  const [adminProfile, setAdminProfile] = useState<AdminProfileRow | null>(null);
  const [notAdminRole, setNotAdminRole] = useState<"client" | "specialist" | null>(null);
  const [activeMod, setActiveMod] = useState<AdminModule>("pagos");
  const [sidebarOpen, setSidebarOpen] = useState(false);

  // Datos de los 5 módulos
  const [payments, setPayments] = useState<PaymentIntentRow[]>([]);
  const [withdrawals, setWithdrawals] = useState<WithdrawalRow[]>([]);
  const [disputes, setDisputes] = useState<DisputeRow[]>([]);
  const [milestonesMap, setMilestonesMap] = useState<Map<string, MilestoneInfo>>(new Map());
  const [contractCurrMap, setContractCurrMap] = useState<Map<string, OficioCurrency>>(new Map());
  const [namesMap, setNamesMap] = useState<Map<string, string>>(new Map());
  const [reviews, setReviews] = useState<ReviewRow[]>([]);
  const [specialists, setSpecialists] = useState<SpecialistVerifyRow[]>([]);
  const [certificates, setCertificates] = useState<CertificateRow[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogRow[]>([]);

  // Estados de formularios por fila
  const [rejectReasons, setRejectReasons] = useState<Record<string, string>>({});
  const [transferRefs, setTransferRefs] = useState<Record<string, string>>({});
  const [disputePct, setDisputePct] = useState<Record<string, number>>({});
  const [disputeNotes, setDisputeNotes] = useState<Record<string, string>>({});
  const [auditSearch, setAuditSearch] = useState("");
  const [auditModuleFilter, setAuditModuleFilter] = useState("all");
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    if (!isSupabaseConfigured()) {
      setLoading(false);
      return;
    }
    const supabase = createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      router.replace("/acceso");
      return;
    }

    const { data: prof } = await supabase
      .from("profiles")
      .select("id, account_role, full_name, country_code, local_currency, is_admin, onboarding_completed")
      .eq("id", user.id)
      .maybeSingle();

    if (!prof || !prof.onboarding_completed) {
      router.replace("/completar-perfil");
      return;
    }

    if (!prof.is_admin) {
      setNotAdminRole(prof.account_role === "client" ? "client" : "specialist");
      setLoading(false);
      return;
    }

    setAdminProfile(prof as AdminProfileRow);
    setNotAdminRole(null);

    const [payRes, wdRes, dispRes, revRes, spRes, certRes, audRes, profsRes, msRes, contRes] =
      await Promise.all([
        supabase.from("payment_intents").select("*").order("created_at", { ascending: false }).limit(100),
        supabase.from("withdrawal_requests").select("*").order("created_at", { ascending: false }).limit(100),
        supabase.from("disputes").select("*").order("created_at", { ascending: false }).limit(100),
        supabase.from("reviews").select("*").order("created_at", { ascending: false }).limit(100),
        supabase
          .from("profiles")
          .select("id, full_name, country_code, local_currency, identity_verified, verification_status, created_at")
          .eq("account_role", "specialist")
          .order("created_at", { ascending: false })
          .limit(100),
        supabase.from("specialist_certificates").select("*").order("created_at", { ascending: false }).limit(100),
        supabase.from("audit_logs").select("*").order("created_at", { ascending: false }).limit(150),
        supabase.from("profiles").select("id, full_name").limit(300),
        supabase.from("milestones").select("id, title, amount_minor, status, contract_id").limit(300),
        supabase.from("contracts").select("id, currency").limit(300),
      ]);

    setPayments((payRes.data as PaymentIntentRow[]) || []);
    setWithdrawals((wdRes.data as WithdrawalRow[]) || []);
    setDisputes((dispRes.data as DisputeRow[]) || []);
    setReviews((revRes.data as ReviewRow[]) || []);
    setSpecialists((spRes.data as SpecialistVerifyRow[]) || []);
    setCertificates((certRes.data as CertificateRow[]) || []);
    setAuditLogs((audRes.data as AuditLogRow[]) || []);

    const nMap = new Map<string, string>();
    ((profsRes.data as { id: string; full_name: string }[]) || []).forEach((r) =>
      nMap.set(r.id, r.full_name || "Usuario Oficio")
    );
    setNamesMap(nMap);

    const mMap = new Map<string, MilestoneInfo>();
    ((msRes.data as MilestoneInfo[]) || []).forEach((m) => mMap.set(m.id, m));
    setMilestonesMap(mMap);

    const cMap = new Map<string, OficioCurrency>();
    ((contRes.data as ContractCurrencyMap[]) || []).forEach((c) => cMap.set(c.id, c.currency));
    setContractCurrMap(cMap);

    setLoading(false);
  }, [router]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  async function logAudit(
    moduleName: string,
    action: string,
    targetType: string,
    targetId: string | null,
    detail: string
  ) {
    if (!adminProfile) return;
    const supabase = createClient();
    await supabase.from("audit_logs").insert({
      actor_id: adminProfile.id,
      module: moduleName,
      action,
      target_type: targetType,
      target_id: targetId,
      detail,
    });
  }

  // MÓDULO 1: PAGOS QR / LOCALES
  async function handleOpenProof(storagePath: string) {
    try {
      const supabase = createClient();
      const { data, error } = await supabase.storage
        .from("payment-proofs")
        .createSignedUrl(storagePath, 120);
      if (error || !data?.signedUrl) throw error || new Error("No se pudo abrir el comprobante.");
      window.open(data.signedUrl, "_blank", "noopener,noreferrer");
    } catch (err) {
      showToast(getErrMsg(err, "No se pudo abrir el comprobante privado."));
    }
  }

  async function handleApprovePayment(pi: PaymentIntentRow) {
    if (!adminProfile) return;
    setBusyId(pi.id);
    try {
      const supabase = createClient();
      const nowIso = new Date().toISOString();

      const { error: piErr } = await supabase
        .from("payment_intents")
        .update({
          status: "verified",
          reviewed_by: adminProfile.id,
          reviewed_at: nowIso,
          rejection_reason: null,
        })
        .eq("id", pi.id);
      if (piErr) throw piErr;

      const { error: msErr } = await supabase
        .from("milestones")
        .update({ status: "funded", funded_at: nowIso })
        .eq("id", pi.milestone_id);
      if (msErr) throw msErr;

      await logAudit(
        "pagos",
        "approve_payment_intent",
        "payment_intent",
        pi.id,
        `Aprobado ${formatMinorMoney(pi.amount_minor, pi.currency)} (${pi.reference_code}) y hito fondeado.`
      );
      showToast("Pago aprobado y hito marcado como fondeado.");
      await loadAll();
    } catch (err) {
      showToast(getErrMsg(err, "No se pudo aprobar el pago."));
    } finally {
      setBusyId(null);
    }
  }

  async function handleRejectPayment(pi: PaymentIntentRow) {
    if (!adminProfile) return;
    const reason = (rejectReasons[pi.id] || "").trim() || "Comprobante no verificado.";
    setBusyId(pi.id);
    try {
      const supabase = createClient();
      const { error: piErr } = await supabase
        .from("payment_intents")
        .update({
          status: "rejected",
          reviewed_by: adminProfile.id,
          reviewed_at: new Date().toISOString(),
          rejection_reason: reason,
        })
        .eq("id", pi.id);
      if (piErr) throw piErr;

      await supabase
        .from("milestones")
        .update({ status: "pending_fund" })
        .eq("id", pi.milestone_id);

      await logAudit(
        "pagos",
        "reject_payment_intent",
        "payment_intent",
        pi.id,
        `Rechazado (${pi.reference_code}): ${reason}`
      );
      showToast("Pago rechazado; el hito volvió a pending_fund.");
      await loadAll();
    } catch (err) {
      showToast(getErrMsg(err, "No se pudo rechazar el pago."));
    } finally {
      setBusyId(null);
    }
  }

  // MÓDULO 2: RETIROS ESPECIALISTAS
  async function handleResolveWithdrawal(w: WithdrawalRow, decision: "paid" | "rejected") {
    if (!adminProfile) return;
    const ref = (transferRefs[w.id] || "").trim();
    if (decision === "paid" && !ref) {
      showToast("Ingresa la referencia bancaria/QR de la transferencia antes de marcar como pagado.");
      return;
    }
    setBusyId(w.id);
    try {
      const supabase = createClient();
      const { error } = await supabase
        .from("withdrawal_requests")
        .update({
          status: decision,
          transfer_reference: decision === "paid" ? ref : null,
          reviewed_by: adminProfile.id,
          reviewed_at: new Date().toISOString(),
        })
        .eq("id", w.id);
      if (error) throw error;

      await logAudit(
        "retiros",
        decision === "paid" ? "mark_withdrawal_paid" : "reject_withdrawal",
        "withdrawal_request",
        w.id,
        `Retiro ${formatMinorMoney(w.amount_minor, w.currency)} -> ${decision} ${ref ? `(Ref: ${ref})` : ""}`
      );
      showToast(decision === "paid" ? "Retiro marcado como pagado." : "Retiro rechazado.");
      await loadAll();
    } catch (err) {
      showToast(getErrMsg(err, "No se pudo actualizar el retiro."));
    } finally {
      setBusyId(null);
    }
  }

  // MÓDULO 3: DISPUTAS + RESEÑAS CIEGAS (7 DÍAS)
  async function handleResolveDispute(d: DisputeRow) {
    if (!adminProfile) return;
    const pct = disputePct[d.id] ?? 50;
    const note = (disputeNotes[d.id] || "").trim() || `Resolución mediada: ${pct}% especialista / ${100 - pct}% cliente.`;
    setBusyId(d.id);
    try {
      const supabase = createClient();
      const nowIso = new Date().toISOString();
      const { error: dErr } = await supabase
        .from("disputes")
        .update({
          status: "resolved",
          specialist_share_pct: pct,
          resolution_note: note,
          resolved_by: adminProfile.id,
          resolved_at: nowIso,
        })
        .eq("id", d.id);
      if (dErr) throw dErr;

      await supabase
        .from("milestones")
        .update({
          status: pct > 0 ? "released" : "refunded",
          released_at: pct > 0 ? nowIso : null,
        })
        .eq("id", d.milestone_id);

      await logAudit(
        "disputas",
        "resolve_dispute",
        "dispute",
        d.id,
        `Split ${pct}% especialista / ${100 - pct}% cliente. Nota: ${note}`
      );
      showToast("Disputa resuelta y registrada en auditoría.");
      await loadAll();
    } catch (err) {
      showToast(getErrMsg(err, "No se pudo resolver la disputa."));
    } finally {
      setBusyId(null);
    }
  }

  async function handlePublishDueReviews() {
    setBusyId("publish_reviews");
    try {
      const supabase = createClient();
      const { data, error } = await supabase.rpc("publish_due_blind_reviews");
      if (error) throw error;
      const count = typeof data === "number" ? data : 0;
      await logAudit(
        "disputas",
        "publish_due_blind_reviews",
        "reviews",
        null,
        `Publicación manual ejecutada: ${count} reseña(s) publicada(s).`
      );
      showToast(`Publicadas ${count} reseña(s) ciega(s) vencidas o completas.`);
      await loadAll();
    } catch (err) {
      showToast(getErrMsg(err, "No se pudo ejecutar publish_due_blind_reviews."));
    } finally {
      setBusyId(null);
    }
  }

  async function handleReviewClaim(rev: ReviewRow, decision: "edit_unlocked" | "kept") {
    setBusyId(rev.id);
    try {
      const supabase = createClient();
      const unlockUntil =
        decision === "edit_unlocked"
          ? new Date(Date.now() + 48 * 60 * 60 * 1000).toISOString()
          : null;
      const { error } = await supabase
        .from("reviews")
        .update({
          claim_status: decision,
          edit_unlocked_until: unlockUntil,
        })
        .eq("id", rev.id);
      if (error) throw error;

      await logAudit(
        "disputas",
        decision === "edit_unlocked" ? "unlock_review_edit_48h" : "keep_review",
        "review",
        rev.id,
        `Decisión sobre reseña: ${decision}`
      );
      showToast(
        decision === "edit_unlocked"
          ? "Edición de reseña desbloqueada por 48 horas."
          : "Reseña mantenida sin cambios."
      );
      await loadAll();
    } catch (err) {
      showToast(getErrMsg(err, "No se pudo actualizar la reseña."));
    } finally {
      setBusyId(null);
    }
  }

  // MÓDULO 4: VERIFICACIONES DE ESPECIALISTAS Y CERTIFICADOS
  async function handleVerifySpecialist(sp: SpecialistVerifyRow, status: "verified" | "rejected") {
    setBusyId(sp.id);
    try {
      const supabase = createClient();
      const { error } = await supabase
        .from("profiles")
        .update({
          identity_verified: status === "verified",
          verification_status: status,
        })
        .eq("id", sp.id);
      if (error) throw error;

      await logAudit(
        "verificaciones",
        status === "verified" ? "verify_specialist" : "reject_specialist",
        "profile",
        sp.id,
        `Especialista ${sp.full_name} -> ${status}`
      );
      showToast(status === "verified" ? "Especialista verificado." : "Verificación rechazada.");
      await loadAll();
    } catch (err) {
      showToast(getErrMsg(err, "No se pudo actualizar el estado de verificación."));
    } finally {
      setBusyId(null);
    }
  }

  async function handleVerifyCertificate(cert: CertificateRow, status: "verified" | "rejected") {
    if (!adminProfile) return;
    setBusyId(cert.id);
    try {
      const supabase = createClient();
      const { error } = await supabase
        .from("specialist_certificates")
        .update({
          verification_status: status,
          verified_by: adminProfile.id,
          verified_at: new Date().toISOString(),
        })
        .eq("id", cert.id);
      if (error) throw error;

      await logAudit(
        "verificaciones",
        status === "verified" ? "verify_certificate" : "reject_certificate",
        "specialist_certificate",
        cert.id,
        `Certificado "${cert.course_name}" (${cert.verification_code}) -> ${status}`
      );
      showToast(status === "verified" ? "Certificado verificado." : "Certificado rechazado.");
      await loadAll();
    } catch (err) {
      showToast(getErrMsg(err, "No se pudo actualizar el certificado."));
    } finally {
      setBusyId(null);
    }
  }

  async function handleSignOut() {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.push("/");
    router.refresh();
  }

  const filteredAudits = useMemo(() => {
    const q = auditSearch.trim().toLowerCase();
    return auditLogs.filter((a) => {
      const matchMod = auditModuleFilter === "all" || a.module === auditModuleFilter;
      const matchQ =
        !q ||
        a.action.toLowerCase().includes(q) ||
        a.detail.toLowerCase().includes(q) ||
        a.target_type.toLowerCase().includes(q);
      return matchMod && matchQ;
    });
  }, [auditLogs, auditModuleFilter, auditSearch]);

  if (loading) {
    return (
      <div className="sp-loading">
        <p>Cargando Consola Admin de Oficio...</p>
      </div>
    );
  }

  if (notAdminRole || !adminProfile) {
    return (
      <div className="sp-loading" style={{ flexDirection: "column", gap: "1rem", padding: "2rem", textAlign: "center" }}>
        <h1>Acceso exclusivo de administración</h1>
        <p className="sp-muted" style={{ maxWidth: "540px" }}>
          Tu cuenta actual no tiene permisos de administrador (<code>is_admin = true</code> en <code>public.profiles</code>).
        </p>
        <Link
          href={notAdminRole === "client" ? "/panel/cliente" : "/panel/especialista"}
          className="btn btn-primary"
        >
          Volver a mi panel
        </Link>
      </div>
    );
  }

  const pendingPaymentsCount = payments.filter((p) => p.status === "submitted_proof" || p.status === "pending").length;
  const pendingWithdrawalsCount = withdrawals.filter((w) => w.status === "pending").length;
  const openDisputesCount = disputes.filter((d) => d.status === "open").length;
  const pendingVerifsCount =
    specialists.filter((s) => s.verification_status === "pending").length +
    certificates.filter((c) => c.verification_status === "pending").length;

  return (
    <div className="sp-shell">
      {sidebarOpen && <div className="sp-backdrop" onClick={() => setSidebarOpen(false)} />}

      <aside className={`sp-sidebar ${sidebarOpen ? "is-open" : ""}`}>
        <div className="sp-side-head">
          <Link href="/" className="brand">
            <span className="brand-mark" aria-hidden="true" />
            <span>Oficio Admin</span>
          </Link>
          <button
            type="button"
            className="sp-mobile-close"
            onClick={() => setSidebarOpen(false)}
            aria-label="Cerrar menú"
          >
            ✕
          </button>
        </div>

        <div className="sp-role-pill">Consola Operativa · {adminProfile.full_name}</div>

        <nav className="sp-nav" aria-label="Módulos de administración">
          {(
            [
              ["pagos", `Pagos QR / Locales (${pendingPaymentsCount})`],
              ["retiros", `Retiros especialistas (${pendingWithdrawalsCount})`],
              ["disputas", `Disputas y reseñas (${openDisputesCount})`],
              ["verificaciones", `Verificaciones (${pendingVerifsCount})`],
              ["auditoria", `Auditoría (${auditLogs.length})`],
            ] as [AdminModule, string][]
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              className={`sp-nav-item ${activeMod === key ? "is-active" : ""}`}
              onClick={() => {
                setActiveMod(key);
                setSidebarOpen(false);
              }}
            >
              <span>{label}</span>
            </button>
          ))}
        </nav>

        <div className="sp-side-foot">
          <Link href="/" className="btn btn-ghost" style={{ width: "100%", textAlign: "center" }}>
            Ir al inicio
          </Link>
          <button type="button" className="btn btn-ghost" style={{ width: "100%" }} onClick={handleSignOut}>
            Cerrar sesión
          </button>
        </div>
      </aside>

      <div className="sp-main">
        <header className="sp-topbar">
          <div className="sp-top-left">
            <button
              type="button"
              className="sp-menu-btn"
              onClick={() => setSidebarOpen(true)}
              aria-label="Abrir menú lateral"
            >
              ☰
            </button>
            <strong>Consola /admin · Oficio LATAM</strong>
          </div>
          <div className="sp-top-right">
            <button type="button" className="btn-theme" onClick={() => loadAll()}>
              ↻ Actualizar
            </button>
            <button type="button" className="btn-theme" onClick={toggleTheme}>
              {theme === "dark" ? "☀ Claro" : "☾ Oscuro"}
            </button>
          </div>
        </header>

        <main className="sp-content">
          {/* KPIs GLOBALES */}
          <div className="sp-kpi-grid" style={{ marginBottom: "1.5rem" }}>
            <article className="sp-kpi">
              <span>Pagos QR por validar</span>
              <strong>{pendingPaymentsCount}</strong>
            </article>
            <article className="sp-kpi">
              <span>Retiros pendientes</span>
              <strong>{pendingWithdrawalsCount}</strong>
            </article>
            <article className="sp-kpi">
              <span>Disputas abiertas</span>
              <strong>{openDisputesCount}</strong>
            </article>
            <article className="sp-kpi">
              <span>Verificaciones pendientes</span>
              <strong>{pendingVerifsCount}</strong>
            </article>
          </div>

          {/* MÓDULO 1: PAGOS QR / LOCALES */}
          {activeMod === "pagos" && (
            <section className="sp-section">
              <h1>Pagos QR y Transferencias locales</h1>
              <p className="sp-muted">
                Valida comprobantes privados para pasar el hito a custodia activa (<code>funded</code>).
              </p>
              <div className="sp-list">
                {payments.length === 0 ? (
                  <div className="sp-card"><p className="sp-muted">No hay intenciones de pago registradas.</p></div>
                ) : (
                  payments.map((pi) => {
                    const ms = milestonesMap.get(pi.milestone_id);
                    const isPending = pi.status === "submitted_proof" || pi.status === "pending";
                    return (
                      <article key={pi.id} className="sp-card">
                        <div className="sp-head-row">
                          <div>
                            <strong>
                              {formatMinorMoney(pi.amount_minor, pi.currency)} · {pi.provider === "mock" ? "Mock" : "QR / Transferencia"}
                            </strong>
                            <div className="sp-muted">
                              Cliente: {namesMap.get(pi.client_id) || "Cliente"} · Ref: <strong>{pi.reference_code}</strong>{" "}
                              {pi.bank_name ? `· ${pi.bank_name}` : ""}
                            </div>
                            {ms && <div className="sp-muted">Hito: {ms.title} (estado actual: {ms.status})</div>}
                          </div>
                          <span className="sp-badge">{pi.status}</span>
                        </div>

                        {pi.proof_storage_path && (
                          <div style={{ marginTop: "0.65rem" }}>
                            <button
                              type="button"
                              className="btn btn-ghost"
                              onClick={() => handleOpenProof(pi.proof_storage_path!)}
                            >
                              Ver comprobante privado
                            </button>
                          </div>
                        )}

                        {isPending && (
                          <div style={{ marginTop: "0.9rem", display: "flex", gap: "0.6rem", flexWrap: "wrap", alignItems: "center" }}>
                            <button
                              type="button"
                              className="btn btn-primary"
                              disabled={busyId === pi.id}
                              onClick={() => handleApprovePayment(pi)}
                            >
                              {busyId === pi.id ? "Procesando..." : "Aprobar y fondear hito"}
                            </button>
                            <input
                              type="text"
                              className="auth-input"
                              style={{ maxWidth: "280px" }}
                              placeholder="Motivo si rechazas..."
                              value={rejectReasons[pi.id] || ""}
                              onChange={(e) => setRejectReasons((prev) => ({ ...prev, [pi.id]: e.target.value }))}
                            />
                            <button
                              type="button"
                              className="btn btn-ghost"
                              disabled={busyId === pi.id}
                              onClick={() => handleRejectPayment(pi)}
                            >
                              Rechazar
                            </button>
                          </div>
                        )}
                      </article>
                    );
                  })
                )}
              </div>
            </section>
          )}

          {/* MÓDULO 2: RETIROS ESPECIALISTAS */}
          {activeMod === "retiros" && (
            <section className="sp-section">
              <h1>Retiros de especialistas</h1>
              <div className="sp-list">
                {withdrawals.length === 0 ? (
                  <div className="sp-card"><p className="sp-muted">No hay solicitudes de retiro.</p></div>
                ) : (
                  withdrawals.map((w) => (
                    <article key={w.id} className="sp-card">
                      <div className="sp-head-row">
                        <div>
                          <strong>
                            {formatMinorMoney(w.amount_minor, w.currency)} · {namesMap.get(w.specialist_id) || "Especialista"}
                          </strong>
                          <div className="sp-muted">
                            Método: {w.payout_method} · Destino: <strong>{w.payout_destination}</strong>
                          </div>
                          {w.transfer_reference && (
                            <div className="sp-muted">Referencia de pago: {w.transfer_reference}</div>
                          )}
                        </div>
                        <span className="sp-badge">{w.status}</span>
                      </div>
                      {w.status === "pending" && (
                        <div style={{ marginTop: "0.9rem", display: "flex", gap: "0.6rem", flexWrap: "wrap", alignItems: "center" }}>
                          <input
                            type="text"
                            className="auth-input"
                            style={{ maxWidth: "280px" }}
                            placeholder="Ref. transferencia / QR..."
                            value={transferRefs[w.id] || ""}
                            onChange={(e) => setTransferRefs((prev) => ({ ...prev, [w.id]: e.target.value }))}
                          />
                          <button
                            type="button"
                            className="btn btn-primary"
                            disabled={busyId === w.id}
                            onClick={() => handleResolveWithdrawal(w, "paid")}
                          >
                            Marcar como pagado
                          </button>
                          <button
                            type="button"
                            className="btn btn-ghost"
                            disabled={busyId === w.id}
                            onClick={() => handleResolveWithdrawal(w, "rejected")}
                          >
                            Rechazar
                          </button>
                        </div>
                      )}
                    </article>
                  ))
                )}
              </div>
            </section>
          )}

          {/* MÓDULO 3: DISPUTAS + RESEÑAS CIEGAS (7 DÍAS) */}
          {activeMod === "disputas" && (
            <section className="sp-section">
              <div className="sp-head-row">
                <div>
                  <h1>Disputas de hitos y reseñas ciegas (7 días)</h1>
                  <p className="sp-muted">
                    Calcula el split con comisión fija 6% sobre la porción del especialista y gestiona reclamos de reseñas.
                  </p>
                </div>
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={busyId === "publish_reviews"}
                  onClick={handlePublishDueReviews}
                >
                  {busyId === "publish_reviews" ? "Publicando..." : "Publicar reseñas vencidas (7 días)"}
                </button>
              </div>

              <h2>Disputas de hitos ({disputes.length})</h2>
              <div className="sp-list" style={{ marginBottom: "1.5rem" }}>
                {disputes.length === 0 ? (
                  <div className="sp-card"><p className="sp-muted">No hay disputas registradas.</p></div>
                ) : (
                  disputes.map((d) => {
                    const ms = milestonesMap.get(d.milestone_id);
                    const curr: OficioCurrency = contractCurrMap.get(d.contract_id) || "USD";
                    const pct = disputePct[d.id] ?? d.specialist_share_pct ?? 50;
                    const grossSpec = ms ? Math.round((ms.amount_minor * pct) / 100) : 0;
                    const refundClient = ms ? ms.amount_minor - grossSpec : 0;
                    const bd = calculateMilestoneBreakdownMinor(grossSpec);

                    return (
                      <article key={d.id} className="sp-card">
                        <div className="sp-head-row">
                          <div>
                            <strong>{ms ? `Hito: ${ms.title}` : "Hito en disputa"}</strong>
                            <div className="sp-muted">
                              Abierta por: {namesMap.get(d.opened_by) || "Usuario"} · Monto:{" "}
                              {ms ? formatMinorMoney(ms.amount_minor, curr) : "—"}
                            </div>
                          </div>
                          <span className="sp-badge">{d.status}</span>
                        </div>
                        <p style={{ marginTop: "0.5rem" }}>{d.reason}</p>

                        {d.status === "open" ? (
                          <div className="sp-subcard" style={{ marginTop: "0.85rem" }}>
                            <label className="auth-label">
                              Porcentaje para Especialista: <strong>{pct}%</strong> (Reembolso Cliente: {100 - pct}%)
                              <input
                                type="range"
                                min={0}
                                max={100}
                                step={5}
                                value={pct}
                                onChange={(e) => setDisputePct((prev) => ({ ...prev, [d.id]: Number(e.target.value) }))}
                              />
                            </label>
                            {ms && (
                              <div className="sp-muted" style={{ marginBottom: "0.65rem" }}>
                                Reembolso cliente: <strong>{formatMinorMoney(refundClient, curr)}</strong> · Especialista neto (94%):{" "}
                                <strong>{formatMinorMoney(bd.specialistNetMinor, curr)}</strong> · Comisión Oficio (6%):{" "}
                                <strong>{formatMinorMoney(bd.platformFeeMinor, curr)}</strong>
                              </div>
                            )}
                            <div style={{ display: "flex", gap: "0.6rem", flexWrap: "wrap" }}>
                              <input
                                type="text"
                                className="auth-input"
                                style={{ flex: 1, minWidth: "220px" }}
                                placeholder="Nota de resolución para auditoría..."
                                value={disputeNotes[d.id] || ""}
                                onChange={(e) => setDisputeNotes((prev) => ({ ...prev, [d.id]: e.target.value }))}
                              />
                              <button
                                type="button"
                                className="btn btn-primary"
                                disabled={busyId === d.id}
                                onClick={() => handleResolveDispute(d)}
                              >
                                Resolver disputa
                              </button>
                            </div>
                          </div>
                        ) : (
                          <div className="sp-muted" style={{ marginTop: "0.5rem" }}>
                            Resuelta: {d.specialist_share_pct}% especialista · {d.resolution_note}
                          </div>
                        )}
                      </article>
                    );
                  })
                )}
              </div>

              <h2>Reseñas ciegas y reclamos ({reviews.length})</h2>
              <div className="sp-list">
                {reviews.length === 0 ? (
                  <div className="sp-card"><p className="sp-muted">Aún no hay reseñas registradas.</p></div>
                ) : (
                  reviews.map((r) => (
                    <article key={r.id} className="sp-card">
                      <div className="sp-head-row">
                        <div>
                          <strong>
                            {r.rating}★ · {namesMap.get(r.reviewer_id) || "Evaluador"} → {namesMap.get(r.reviewee_id) || "Evaluado"}
                          </strong>
                          <div className="sp-muted">
                            {r.is_published ? "Publicada" : `Ciega hasta ${new Date(r.publish_after).toLocaleDateString("es-BO")}`} · Reclamo:{" "}
                            <strong>{r.claim_status}</strong>
                          </div>
                        </div>
                        <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
                          <button
                            type="button"
                            className="btn btn-primary"
                            disabled={busyId === r.id}
                            onClick={() => handleReviewClaim(r, "edit_unlocked")}
                          >
                            Desbloquear edición (48h)
                          </button>
                          <button
                            type="button"
                            className="btn btn-ghost"
                            disabled={busyId === r.id}
                            onClick={() => handleReviewClaim(r, "kept")}
                          >
                            Mantener reseña
                          </button>
                        </div>
                      </div>
                      <p style={{ marginTop: "0.5rem" }}>{r.comment}</p>
                      {r.claim_reason && <div className="sp-muted">Motivo del reclamo: {r.claim_reason}</div>}
                    </article>
                  ))
                )}
              </div>
            </section>
          )}

          {/* MÓDULO 4: VERIFICACIONES */}
          {activeMod === "verificaciones" && (
            <section className="sp-section">
              <h1>Verificaciones de especialistas y certificados</h1>

              <h2>Identidad de especialistas ({specialists.length})</h2>
              <div className="sp-list" style={{ marginBottom: "1.5rem" }}>
                {specialists.map((sp) => (
                  <article key={sp.id} className="sp-card sp-row">
                    <div>
                      <strong>{sp.full_name}</strong>
                      <div className="sp-muted">
                        País: {sp.country_code} ({sp.local_currency}) · Estado: <strong>{sp.verification_status}</strong>
                      </div>
                    </div>
                    <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
                      <button
                        type="button"
                        className="btn btn-primary"
                        disabled={busyId === sp.id || sp.verification_status === "verified"}
                        onClick={() => handleVerifySpecialist(sp, "verified")}
                      >
                        Aprobar
                      </button>
                      <button
                        type="button"
                        className="btn btn-ghost"
                        disabled={busyId === sp.id || sp.verification_status === "rejected"}
                        onClick={() => handleVerifySpecialist(sp, "rejected")}
                      >
                        Rechazar
                      </button>
                    </div>
                  </article>
                ))}
              </div>

              <h2>Cursos y certificados ({certificates.length})</h2>
              <div className="sp-list">
                {certificates.length === 0 ? (
                  <div className="sp-card"><p className="sp-muted">No hay certificados cargados todavía.</p></div>
                ) : (
                  certificates.map((cert) => (
                    <article key={cert.id} className="sp-card sp-row">
                      <div>
                        <strong>{cert.course_name}</strong>
                        <div className="sp-muted">
                          {namesMap.get(cert.specialist_id) || "Especialista"} · {cert.institution} ({cert.completed_label}) · Código:{" "}
                          <code>{cert.verification_code}</code> · Estado: <strong>{cert.verification_status}</strong>
                        </div>
                        {cert.certificate_url && (
                          <a href={cert.certificate_url} target="_blank" rel="noopener noreferrer" style={{ fontSize: "0.85rem" }}>
                            Abrir enlace de verificación ↗
                          </a>
                        )}
                      </div>
                      <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
                        <button
                          type="button"
                          className="btn btn-primary"
                          disabled={busyId === cert.id || cert.verification_status === "verified"}
                          onClick={() => handleVerifyCertificate(cert, "verified")}
                        >
                          Verificar
                        </button>
                        <button
                          type="button"
                          className="btn btn-ghost"
                          disabled={busyId === cert.id || cert.verification_status === "rejected"}
                          onClick={() => handleVerifyCertificate(cert, "rejected")}
                        >
                          Rechazar
                        </button>
                      </div>
                    </article>
                  ))
                )}
              </div>
            </section>
          )}

          {/* MÓDULO 5: AUDITORÍA INMUTABLE */}
          {activeMod === "auditoria" && (
            <section className="sp-section">
              <h1>Auditoría inmutable</h1>
              <div style={{ display: "flex", gap: "0.75rem", flexWrap: "wrap", marginBottom: "1rem" }}>
                <input
                  type="search"
                  className="auth-input"
                  style={{ maxWidth: "320px" }}
                  placeholder="Buscar acción o detalle..."
                  value={auditSearch}
                  onChange={(e) => setAuditSearch(e.target.value)}
                />
                <select
                  className="auth-input"
                  style={{ maxWidth: "220px" }}
                  value={auditModuleFilter}
                  onChange={(e) => setAuditModuleFilter(e.target.value)}
                >
                  <option value="all">Todos los módulos</option>
                  <option value="pagos">Pagos</option>
                  <option value="retiros">Retiros</option>
                  <option value="disputas">Disputas y reseñas</option>
                  <option value="verificaciones">Verificaciones</option>
                </select>
              </div>

              <div className="sp-card">
                {filteredAudits.length === 0 ? (
                  <p className="sp-muted">No hay registros de auditoría que coincidan.</p>
                ) : (
                  <div className="sp-list">
                    {filteredAudits.map((a) => (
                      <div key={a.id} className="sp-row">
                        <div>
                          <strong>
                            [{a.module}] {a.action}
                          </strong>
                          <div className="sp-muted">{a.detail}</div>
                        </div>
                        <small className="sp-muted">
                          {new Date(a.created_at).toLocaleString("es-BO")}
                        </small>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </section>
          )}
        </main>
      </div>

      {toast && <div className="toast-banner" role="status">{toast}</div>}
    </div>
  );
}
