"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { createClient, isSupabaseConfigured } from "../lib/supabase/client";
import { useOficioThemeAndToast } from "../lib/use-oficio-ui";
import {
  OficioCurrency,
  calculateMilestoneBreakdownMinor,
  formatMinorMoney,
} from "../lib/currencies";
import { sanitizePreContractMessage } from "../lib/anti-evasion";

type ClientNav =
  | "resumen"
  | "publicar"
  | "proyectos"
  | "mensajes"
  | "pagos"
  | "configuracion";

type ProjectTab = "published" | "in_progress" | "completed";

interface ProfileRow {
  id: string;
  account_role: "client" | "specialist";
  full_name: string;
  company_name: string | null;
  country_code: string;
  local_currency: OficioCurrency;
  is_admin: boolean;
  onboarding_completed: boolean;
}

interface ProjectRow {
  id: string;
  title: string;
  description: string;
  category: string;
  scope_mode: "local" | "international";
  country_code: string;
  currency: OficioCurrency;
  budget_min_minor: number;
  budget_max_minor: number;
  status: string;
  created_at: string;
}

interface ProposalMilestoneRow {
  id: string;
  proposal_id: string;
  position: number;
  title: string;
  amount_minor: number;
  due_days: number;
}

interface ProposalRow {
  id: string;
  project_id: string;
  specialist_id: string;
  cover_letter: string;
  currency: OficioCurrency;
  total_amount_minor: number;
  status: string;
  created_at: string;
  specialist_name?: string;
  specialist_country?: string;
  milestones?: ProposalMilestoneRow[];
}

interface ContractRow {
  id: string;
  project_id: string;
  proposal_id: string;
  client_id: string;
  specialist_id: string;
  currency: OficioCurrency;
  total_amount_minor: number;
  status: string;
  created_at: string;
  completed_at: string | null;
  project_title?: string;
  specialist_name?: string;
}

interface MilestoneRow {
  id: string;
  contract_id: string;
  position: number;
  title: string;
  amount_minor: number;
  status: string;
  deliverable_note: string | null;
  deliverable_path: string | null;
  funded_at: string | null;
  delivered_at: string | null;
  released_at: string | null;
}

interface PaymentIntentRow {
  id: string;
  milestone_id: string;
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

interface ReviewRow {
  id: string;
  contract_id: string;
  reviewer_id: string;
  rating: number;
  comment: string;
  is_published: boolean;
  publish_after: string;
}

interface ConversationRow {
  id: string;
  project_id: string | null;
  contract_id: string | null;
  client_id: string;
  specialist_id: string;
  created_at: string;
  specialist_name?: string;
}

interface MessageRow {
  id: string;
  conversation_id: string;
  sender_id: string;
  sanitized_body: string;
  was_redacted: boolean;
  created_at: string;
}

interface NotificationRow {
  id: string;
  title: string;
  body: string;
  href: string;
  is_read: boolean;
  created_at: string;
}

interface SuggestedMilestoneDraft {
  title: string;
  amount: string;
  dueDays: string;
}

const CATEGORIES = [
  "Desarrollo web",
  "Diseño UI/UX",
  "Automatización e IA",
  "Datos y analítica",
  "Apps móviles",
  "Marketing digital",
];

function getErrorMessage(err: unknown, fallback: string): string {
  if (err && typeof err === "object" && "message" in err && typeof (err as { message?: unknown }).message === "string") {
    return (err as { message: string }).message;
  }
  return fallback;
}

const MOCK_PAYMENTS_ENABLED = process.env.NEXT_PUBLIC_ENABLE_MOCK_PAYMENTS !== "false";

export function ClientDashboardClient() {
  const router = useRouter();
  const { theme, toggleTheme, toast, showToast } = useOficioThemeAndToast();

  const [loading, setLoading] = useState(true);
  const [profile, setProfile] = useState<ProfileRow | null>(null);
  const [activeNav, setActiveNav] = useState<ClientNav>("resumen");
  const [projectTab, setProjectTab] = useState<ProjectTab>("published");
  const [currencyView, setCurrencyView] = useState<"local" | "USD">("local");
  const [sidebarOpen, setSidebarOpen] = useState(false);

  // Datos de Supabase
  const [projects, setProjects] = useState<ProjectRow[]>([]);
  const [proposals, setProposals] = useState<ProposalRow[]>([]);
  const [contracts, setContracts] = useState<ContractRow[]>([]);
  const [milestones, setMilestones] = useState<MilestoneRow[]>([]);
  const [payments, setPayments] = useState<PaymentIntentRow[]>([]);
  const [reviews, setReviews] = useState<ReviewRow[]>([]);
  const [conversations, setConversations] = useState<ConversationRow[]>([]);
  const [activeConvId, setActiveConvId] = useState<string | null>(null);
  const [messages, setMessages] = useState<MessageRow[]>([]);
  const [notifications, setNotifications] = useState<NotificationRow[]>([]);
  const [notifOpen, setNotifOpen] = useState(false);

  // Formulario Publicar proyecto (con hitos sugeridos opcionales)
  const [pubTitle, setPubTitle] = useState("");
  const [pubCategory, setPubCategory] = useState(CATEGORIES[0]);
  const [pubScope, setPubScope] = useState<"local" | "international">("local");
  const [pubBudgetMin, setPubBudgetMin] = useState("");
  const [pubBudgetMax, setPubBudgetMax] = useState("");
  const [pubDesc, setPubDesc] = useState("");
  const [suggestedMs, setSuggestedMs] = useState<SuggestedMilestoneDraft[]>([]);
  const [publishing, setPublishing] = useState(false);

  // Modal de fondeo dual (Mock + QR/Transferencia local)
  const [fundTarget, setFundTarget] = useState<{
    milestone: MilestoneRow;
    contract: ContractRow;
  } | null>(null);
  const [fundMethod, setFundMethod] = useState<"mock" | "local_qr_transfer">(
    MOCK_PAYMENTS_ENABLED ? "mock" : "local_qr_transfer"
  );
  const [qrBankName, setQrBankName] = useState("");
  const [qrReference, setQrReference] = useState("");
  const [qrProofFile, setQrProofFile] = useState<File | null>(null);
  const [fundingBusy, setFundingBusy] = useState(false);

  // Modal de disputa
  const [disputeTarget, setDisputeTarget] = useState<{
    milestone: MilestoneRow;
    contract: ContractRow;
  } | null>(null);
  const [disputeReason, setDisputeReason] = useState("");
  const [disputeBusy, setDisputeBusy] = useState(false);

  // Modal de reseña ciega (7 días)
  const [reviewTarget, setReviewTarget] = useState<ContractRow | null>(null);
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewComment, setReviewComment] = useState("");
  const [reviewBusy, setReviewBusy] = useState(false);

  // Mensajería
  const [msgText, setMsgText] = useState("");
  const [msgSearch, setMsgSearch] = useState("");
  const [sendingMsg, setSendingMsg] = useState(false);

  // Configuración simple de cliente
  const [cfgName, setCfgName] = useState("");
  const [cfgCompany, setCfgCompany] = useState("");
  const [savingCfg, setSavingCfg] = useState(false);

  const [actionBusyId, setActionBusyId] = useState<string | null>(null);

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
      .select("id, account_role, full_name, company_name, country_code, local_currency, is_admin, onboarding_completed")
      .eq("id", user.id)
      .maybeSingle();

    if (!prof || !prof.onboarding_completed) {
      router.replace("/completar-perfil");
      return;
    }

    if (prof.account_role !== "client" && !prof.is_admin) {
      router.replace("/panel/especialista");
      return;
    }

    const typedProf = prof as ProfileRow;
    setProfile(typedProf);
    setCfgName(typedProf.full_name || "");
    setCfgCompany(typedProf.company_name || "");

    const [projRes, contRes, payRes, revRes, convRes, notifRes] = await Promise.all([
      supabase
        .from("projects")
        .select("*")
        .eq("client_id", user.id)
        .order("created_at", { ascending: false }),
      supabase
        .from("contracts")
        .select("*")
        .eq("client_id", user.id)
        .order("created_at", { ascending: false }),
      supabase
        .from("payment_intents")
        .select("*")
        .eq("client_id", user.id)
        .order("created_at", { ascending: false }),
      supabase.from("reviews").select("*").eq("reviewer_id", user.id),
      supabase
        .from("conversations")
        .select("*")
        .eq("client_id", user.id)
        .order("created_at", { ascending: false }),
      supabase
        .from("notifications")
        .select("*")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false })
        .limit(20),
    ]);

    const loadedProjects = (projRes.data as ProjectRow[]) || [];
    const loadedContracts = (contRes.data as ContractRow[]) || [];
    setProjects(loadedProjects);
    setPayments((payRes.data as PaymentIntentRow[]) || []);
    setReviews((revRes.data as ReviewRow[]) || []);
    setNotifications((notifRes.data as NotificationRow[]) || []);

    // Cargar propuestas + hitos propuestos de mis proyectos
    if (loadedProjects.length > 0) {
      const pIds = loadedProjects.map((pr) => pr.id);
      const { data: rawProps } = await supabase
        .from("proposals")
        .select("*")
        .in("project_id", pIds)
        .order("created_at", { ascending: false });

      const typedProps = (rawProps as ProposalRow[]) || [];
      if (typedProps.length > 0) {
        const propIds = typedProps.map((pr) => pr.id);
        const specIds = Array.from(new Set(typedProps.map((pr) => pr.specialist_id)));
        const [pmRes, spProfRes] = await Promise.all([
          supabase.from("proposal_milestones").select("*").in("proposal_id", propIds).order("position", { ascending: true }),
          supabase.from("profiles").select("id, full_name, country_code").in("id", specIds),
        ]);

        const pmByProp = new Map<string, ProposalMilestoneRow[]>();
        ((pmRes.data as ProposalMilestoneRow[]) || []).forEach((m) => {
          const arr = pmByProp.get(m.proposal_id) || [];
          arr.push(m);
          pmByProp.set(m.proposal_id, arr);
        });

        const spMap = new Map<string, { full_name: string; country_code: string }>();
        ((spProfRes.data as { id: string; full_name: string; country_code: string }[]) || []).forEach((s) =>
          spMap.set(s.id, { full_name: s.full_name, country_code: s.country_code })
        );

        setProposals(
          typedProps.map((pr) => ({
            ...pr,
            specialist_name: spMap.get(pr.specialist_id)?.full_name || "Especialista Oficio",
            specialist_country: spMap.get(pr.specialist_id)?.country_code || "",
            milestones: pmByProp.get(pr.id) || [],
          }))
        );
      } else {
        setProposals([]);
      }
    } else {
      setProposals([]);
    }

    // Enriquecer contratos con título de proyecto, nombre del especialista e hitos
    const projTitleMap = new Map<string, string>();
    loadedProjects.forEach((pr) => projTitleMap.set(pr.id, pr.title));

    if (loadedContracts.length > 0) {
      const cIds = loadedContracts.map((c) => c.id);
      const cSpecIds = Array.from(new Set(loadedContracts.map((c) => c.specialist_id)));
      const [msRes, spNamesRes] = await Promise.all([
        supabase.from("milestones").select("*").in("contract_id", cIds).order("position", { ascending: true }),
        supabase.from("profiles").select("id, full_name").in("id", cSpecIds),
      ]);
      setMilestones((msRes.data as MilestoneRow[]) || []);
      const nameMap = new Map<string, string>();
      ((spNamesRes.data as { id: string; full_name: string }[]) || []).forEach((r) => nameMap.set(r.id, r.full_name));

      setContracts(
        loadedContracts.map((c) => ({
          ...c,
          project_title: projTitleMap.get(c.project_id) || "Contrato Oficio",
          specialist_name: nameMap.get(c.specialist_id) || "Especialista",
        }))
      );
    } else {
      setContracts([]);
      setMilestones([]);
    }

    // Enriquecer conversaciones con nombre del especialista
    const rawConvs = (convRes.data as ConversationRow[]) || [];
    if (rawConvs.length > 0) {
      const spIds = Array.from(new Set(rawConvs.map((c) => c.specialist_id)));
      const { data: spData } = await supabase.from("profiles").select("id, full_name").in("id", spIds);
      const spMap = new Map<string, string>();
      ((spData as { id: string; full_name: string }[]) || []).forEach((r) => spMap.set(r.id, r.full_name));
      const enriched = rawConvs.map((c) => ({
        ...c,
        specialist_name: spMap.get(c.specialist_id) || "Especialista Oficio",
      }));
      setConversations(enriched);
      if (!activeConvId && enriched[0]) setActiveConvId(enriched[0].id);
    } else {
      setConversations([]);
    }

    setLoading(false);
  }, [router, activeConvId]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  // Mensajes del hilo activo + Realtime
  useEffect(() => {
    if (!activeConvId || !isSupabaseConfigured()) return;
    const supabase = createClient();

    async function fetchMsgs() {
      const { data } = await supabase
        .from("messages")
        .select("id, conversation_id, sender_id, sanitized_body, was_redacted, created_at")
        .eq("conversation_id", activeConvId)
        .order("created_at", { ascending: true });
      setMessages((data as MessageRow[]) || []);
    }

    fetchMsgs();
    const channel = supabase
      .channel(`oficio-client-msgs-${activeConvId}`)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "messages", filter: `conversation_id=eq.${activeConvId}` },
        (payload) => {
          const next = payload.new as MessageRow;
          setMessages((prev) => (prev.some((m) => m.id === next.id) ? prev : [...prev, next]));
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [activeConvId]);

  // Notificaciones Realtime
  useEffect(() => {
    if (!profile?.id || !isSupabaseConfigured()) return;
    const supabase = createClient();
    const channel = supabase
      .channel(`oficio-client-notifs-${profile.id}`)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "notifications", filter: `user_id=eq.${profile.id}` },
        (payload) => {
          const n = payload.new as NotificationRow;
          setNotifications((prev) => [n, ...prev]);
          showToast(n.title);
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [profile?.id, showToast]);

  const activeCurrency: OficioCurrency = useMemo(() => {
    if (!profile) return "USD";
    return currencyView === "USD" ? "USD" : profile.local_currency;
  }, [profile, currencyView]);

  const metrics = useMemo(() => {
    const contractsInCurr = contracts.filter((c) => c.currency === activeCurrency);
    const cIds = new Set(contractsInCurr.map((c) => c.id));
    const msInCurr = milestones.filter((m) => cIds.has(m.contract_id));

    const escrowActiveMinor = msInCurr
      .filter((m) => m.status === "funded" || m.status === "in_review")
      .reduce((acc, m) => acc + Number(m.amount_minor), 0);

    const releasedMinor = msInCurr
      .filter((m) => m.status === "released")
      .reduce((acc, m) => acc + Number(m.amount_minor), 0);

    const publishedProjects = projects.filter(
      (pr) => pr.currency === activeCurrency && pr.status === "published"
    ).length;

    const actionMilestones = msInCurr.filter(
      (m) => m.status === "pending_fund" || m.status === "in_review"
    );

    return {
      escrowActiveMinor,
      releasedMinor,
      publishedProjects,
      activeContracts: contractsInCurr.filter((c) => c.status === "active").length,
      actionMilestones,
    };
  }, [contracts, milestones, projects, activeCurrency]);

  // Publicar proyecto con hitos sugeridos opcionales
  async function handlePublishProject(e: FormEvent) {
    e.preventDefault();
    if (!profile) return;
    const minNum = Number(pubBudgetMin);
    const maxNum = Number(pubBudgetMax || pubBudgetMin);
    if (!pubTitle.trim() || !pubDesc.trim() || !minNum || minNum <= 0 || maxNum < minNum) {
      showToast("Completa título, descripción y un presupuesto válido.");
      return;
    }

    const currency: OficioCurrency =
      pubScope === "local" ? profile.local_currency : "USD";

    setPublishing(true);
    try {
      const supabase = createClient();
      const { data: created, error } = await supabase
        .from("projects")
        .insert({
          client_id: profile.id,
          title: pubTitle.trim(),
          description: pubDesc.trim(),
          category: pubCategory,
          scope_mode: pubScope,
          country_code: profile.country_code,
          currency,
          budget_min_minor: Math.round(minNum * 100),
          budget_max_minor: Math.round(maxNum * 100),
          status: "published",
        })
        .select("id")
        .single();

      if (error || !created) throw error || new Error("No se pudo crear el proyecto.");

      const validMs = suggestedMs
        .map((m, idx) => ({
          project_id: created.id,
          position: idx + 1,
          title: m.title.trim(),
          amount_minor: Number(m.amount) > 0 ? Math.round(Number(m.amount) * 100) : null,
          due_days: Math.max(1, Number(m.dueDays) || 7),
        }))
        .filter((m) => m.title.length > 0);

      if (validMs.length > 0) {
        const { error: msErr } = await supabase
          .from("project_suggested_milestones")
          .insert(validMs);
        if (msErr) throw msErr;
      }

      setPubTitle("");
      setPubDesc("");
      setPubBudgetMin("");
      setPubBudgetMax("");
      setSuggestedMs([]);
      setCurrencyView(currency === "USD" ? "USD" : "local");
      setActiveNav("proyectos");
      setProjectTab("published");
      showToast("Proyecto publicado en Oficio.");
      await loadAll();
    } catch (err) {
      showToast(getErrorMessage(err, "No se pudo publicar el proyecto."));
    } finally {
      setPublishing(false);
    }
  }

  // Aceptar propuesta mediante RPC atómica
  async function handleAcceptProposal(proposalId: string) {
    setActionBusyId(proposalId);
    try {
      const supabase = createClient();
      const { error } = await supabase.rpc("accept_proposal_create_contract", {
        p_proposal_id: proposalId,
      });
      if (error) throw error;
      showToast("Propuesta aceptada. Contrato e hitos creados en 'En curso'.");
      setProjectTab("in_progress");
      await loadAll();
    } catch (err) {
      showToast(getErrorMessage(err, "No se pudo aceptar la propuesta."));
    } finally {
      setActionBusyId(null);
    }
  }

  // Cancelar proyecto publicado
  async function handleCancelProject(projectId: string) {
    setActionBusyId(projectId);
    try {
      const supabase = createClient();
      const { error } = await supabase
        .from("projects")
        .update({ status: "cancelled" })
        .eq("id", projectId);
      if (error) throw error;
      showToast("Proyecto cancelado.");
      await loadAll();
    } catch (err) {
      showToast(getErrorMessage(err, "No se pudo cancelar el proyecto."));
    } finally {
      setActionBusyId(null);
    }
  }

  // Abrir o crear chat con especialista desde propuesta
  async function handleOpenChat(projectId: string, specialistId: string, contractId: string | null) {
    if (!profile) return;
    try {
      const supabase = createClient();
      const existing = conversations.find(
        (c) => c.project_id === projectId && c.specialist_id === specialistId
      );
      if (existing) {
        setActiveConvId(existing.id);
        setActiveNav("mensajes");
        return;
      }
      const { data, error } = await supabase
        .from("conversations")
        .insert({
          project_id: projectId,
          contract_id: contractId,
          client_id: profile.id,
          specialist_id: specialistId,
        })
        .select("id")
        .single();
      if (error) throw error;
      await loadAll();
      if (data?.id) setActiveConvId(data.id);
      setActiveNav("mensajes");
    } catch (err) {
      showToast(getErrorMessage(err, "No se pudo abrir la conversación."));
    }
  }

  // Fondear hito (Mock instantáneo o QR/Transferencia local)
  async function handleFundMilestone(e: FormEvent) {
    e.preventDefault();
    if (!fundTarget || !profile) return;
    const { milestone, contract } = fundTarget;
    setFundingBusy(true);

    try {
      const supabase = createClient();
      const idempotencyKey = `fund_${milestone.id}_${Date.now()}`;

      if (fundMethod === "mock") {
        if (!MOCK_PAYMENTS_ENABLED) {
          throw new Error("El pago Mock está desactivado en este entorno.");
        }
        const refCode = `MOCK-${milestone.id.slice(0, 8).toUpperCase()}`;
        const { error: piErr } = await supabase.from("payment_intents").insert({
          milestone_id: milestone.id,
          client_id: profile.id,
          provider: "mock",
          currency: contract.currency,
          amount_minor: milestone.amount_minor,
          reference_code: refCode,
          bank_name: "Simulador Oficio Mock",
          status: "verified",
          idempotency_key: idempotencyKey,
        });
        if (piErr) throw piErr;

        const { error: msErr } = await supabase
          .from("milestones")
          .update({ status: "funded", funded_at: new Date().toISOString() })
          .eq("id", milestone.id);
        if (msErr) throw msErr;

        showToast("Hito fondeado en custodia (Mock). El especialista ya puede entregar.");
      } else {
        if (!qrBankName.trim() || !qrReference.trim()) {
          throw new Error("Indica tu banco/billetera y el número de comprobante.");
        }
        let proofPath: string | null = null;
        if (qrProofFile) {
          const ext = qrProofFile.name.split(".").pop() || "png";
          const storagePath = `${profile.id}/${milestone.id}-${Date.now()}.${ext}`;
          const { error: upErr } = await supabase.storage
            .from("payment-proofs")
            .upload(storagePath, qrProofFile, { upsert: true });
          if (upErr) throw upErr;
          proofPath = storagePath;
        }

        const { error: piErr } = await supabase.from("payment_intents").insert({
          milestone_id: milestone.id,
          client_id: profile.id,
          provider: "local_qr_transfer",
          currency: contract.currency,
          amount_minor: milestone.amount_minor,
          reference_code: qrReference.trim(),
          bank_name: qrBankName.trim(),
          proof_storage_path: proofPath,
          status: "submitted_proof",
          idempotency_key: idempotencyKey,
        });
        if (piErr) throw piErr;

        const { error: msErr } = await supabase
          .from("milestones")
          .update({ status: "funding_pending_review" })
          .eq("id", milestone.id);
        if (msErr) throw msErr;

        showToast("Comprobante QR/Transferencia enviado para validación en /admin.");
      }

      setFundTarget(null);
      setQrBankName("");
      setQrReference("");
      setQrProofFile(null);
      await loadAll();
    } catch (err) {
      showToast(getErrorMessage(err, "No se pudo procesar el fondeo del hito."));
    } finally {
      setFundingBusy(false);
    }
  }

  // Aprobar entrega y liberar hito con comisión 6% al especialista (RPC)
  async function handleApproveRelease(milestoneId: string) {
    setActionBusyId(milestoneId);
    try {
      const supabase = createClient();
      const { error } = await supabase.rpc("release_milestone_with_fee", {
        p_milestone_id: milestoneId,
      });
      if (error) throw error;
      showToast("Hito aprobado y liberado (0% cliente · 6% descontado al especialista).");
      await loadAll();
    } catch (err) {
      showToast(getErrorMessage(err, "No se pudo liberar el hito."));
    } finally {
      setActionBusyId(null);
    }
  }

  // Abrir disputa sobre hito
  async function handleOpenDispute(e: FormEvent) {
    e.preventDefault();
    if (!disputeTarget || !profile || !disputeReason.trim()) return;
    setDisputeBusy(true);
    try {
      const supabase = createClient();
      const { error: dErr } = await supabase.from("disputes").insert({
        contract_id: disputeTarget.contract.id,
        milestone_id: disputeTarget.milestone.id,
        opened_by: profile.id,
        reason: disputeReason.trim(),
      });
      if (dErr) throw dErr;

      await supabase
        .from("milestones")
        .update({ status: "disputed" })
        .eq("id", disputeTarget.milestone.id);

      setDisputeTarget(null);
      setDisputeReason("");
      showToast("Disputa registrada. Un mediador de Oficio la revisará en /admin.");
      await loadAll();
    } catch (err) {
      showToast(getErrorMessage(err, "No se pudo abrir la disputa."));
    } finally {
      setDisputeBusy(false);
    }
  }

  // Enviar reseña ciega (se publica al evaluar ambos o a los 7 días)
  async function handleSubmitReview(e: FormEvent) {
    e.preventDefault();
    if (!reviewTarget || !profile) return;
    setReviewBusy(true);
    try {
      const supabase = createClient();
      const { error } = await supabase.from("reviews").insert({
        contract_id: reviewTarget.id,
        reviewer_id: profile.id,
        reviewee_id: reviewTarget.specialist_id,
        rating: reviewRating,
        comment: reviewComment.trim(),
      });
      if (error) throw error;
      setReviewTarget(null);
      setReviewRating(5);
      setReviewComment("");
      showToast("Reseña ciega enviada. Se publicará al evaluar ambos o en 7 días.");
      await loadAll();
    } catch (err) {
      showToast(getErrorMessage(err, "No se pudo guardar tu reseña."));
    } finally {
      setReviewBusy(false);
    }
  }

  // Enviar mensaje con filtro anti-evasión pre-contrato
  async function handleSendMessage(e: FormEvent) {
    e.preventDefault();
    if (!activeConvId || !profile || !msgText.trim()) return;
    const conv = conversations.find((c) => c.id === activeConvId);
    const raw = msgText.trim();
    const isPreContract = !conv?.contract_id;
    const sanitized = isPreContract
      ? sanitizePreContractMessage(raw)
      : { sanitizedBody: raw, wasRedacted: false };

    setSendingMsg(true);
    try {
      const supabase = createClient();
      const { error } = await supabase.from("messages").insert({
        conversation_id: activeConvId,
        sender_id: profile.id,
        body: raw,
        sanitized_body: sanitized.sanitizedBody,
        was_redacted: sanitized.wasRedacted,
      });
      if (error) throw error;
      setMsgText("");
      if (sanitized.wasRedacted) {
        showToast("Protegimos datos de contacto antes de tener contrato activo.");
      }
    } catch (err) {
      showToast(getErrorMessage(err, "No se pudo enviar el mensaje."));
    } finally {
      setSendingMsg(false);
    }
  }

  // Guardar configuración simple de cliente
  async function handleSaveConfig(e: FormEvent) {
    e.preventDefault();
    if (!profile) return;
    setSavingCfg(true);
    try {
      const supabase = createClient();
      const { error } = await supabase
        .from("profiles")
        .update({
          full_name: cfgName.trim(),
          company_name: cfgCompany.trim() || null,
        })
        .eq("id", profile.id);
      if (error) throw error;
      showToast("Perfil de cliente actualizado.");
      await loadAll();
    } catch (err) {
      showToast(getErrorMessage(err, "No se pudo guardar la configuración."));
    } finally {
      setSavingCfg(false);
    }
  }

  async function handleMarkNotificationsRead() {
    if (!profile) return;
    const supabase = createClient();
    await supabase
      .from("notifications")
      .update({ is_read: true })
      .eq("user_id", profile.id)
      .eq("is_read", false);
    setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
  }

  async function handleSignOut() {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.push("/");
    router.refresh();
  }

  if (loading || !profile) {
    return (
      <div className="sp-loading">
        <p>Cargando tu panel de cliente en Oficio...</p>
      </div>
    );
  }

  const unreadNotifs = notifications.filter((n) => !n.is_read).length;
  const activeConv = conversations.find((c) => c.id === activeConvId) || null;
  const filteredConvs = conversations.filter((c) =>
    (c.specialist_name || "").toLowerCase().includes(msgSearch.trim().toLowerCase())
  );

  const publishedList = projects.filter(
    (pr) => pr.currency === activeCurrency && pr.status === "published"
  );
  const activeContractsList = contracts.filter(
    (c) => c.currency === activeCurrency && c.status !== "completed"
  );
  const completedContractsList = contracts.filter(
    (c) => c.currency === activeCurrency && c.status === "completed"
  );
  const paymentsInCurr = payments.filter((pi) => pi.currency === activeCurrency);

  return (
    <div className="sp-shell">
      {sidebarOpen && <div className="sp-backdrop" onClick={() => setSidebarOpen(false)} />}

      <aside className={`sp-sidebar ${sidebarOpen ? "is-open" : ""}`}>
        <div className="sp-side-head">
          <Link href="/" className="brand">
            <span className="brand-mark" aria-hidden="true" />
            <span>Oficio</span>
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

        <div className="sp-role-pill">Cuenta Cliente · {profile.country_code}</div>

        <nav className="sp-nav" aria-label="Navegación panel cliente">
          {(
            [
              ["resumen", "Resumen"],
              ["publicar", "Publicar proyecto"],
              ["proyectos", "Mis proyectos"],
              ["mensajes", "Mensajes"],
              ["pagos", "Pagos y escrow"],
              ["configuracion", "Configuración"],
            ] as [ClientNav, string][]
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              className={`sp-nav-item ${activeNav === key ? "is-active" : ""}`}
              onClick={() => {
                setActiveNav(key);
                setSidebarOpen(false);
              }}
            >
              <span>{label}</span>
            </button>
          ))}
        </nav>

        <div className="sp-side-foot">
          <Link href="/talento" className="btn btn-ghost" style={{ width: "100%", textAlign: "center" }}>
            Explorar talento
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
            <div className="sp-quick-links">
              <button
                type="button"
                className={`sp-pill ${activeNav === "resumen" ? "is-active" : ""}`}
                onClick={() => setActiveNav("resumen")}
              >
                Resumen
              </button>
              <button
                type="button"
                className={`sp-pill ${activeNav === "publicar" ? "is-active" : ""}`}
                onClick={() => setActiveNav("publicar")}
              >
                + Publicar proyecto
              </button>
              <button
                type="button"
                className={`sp-pill ${activeNav === "proyectos" ? "is-active" : ""}`}
                onClick={() => setActiveNav("proyectos")}
              >
                Mis proyectos
              </button>
              <button
                type="button"
                className={`sp-pill ${activeNav === "mensajes" ? "is-active" : ""}`}
                onClick={() => setActiveNav("mensajes")}
              >
                Mensajes
              </button>
            </div>
          </div>

          <div className="sp-top-right">
            <div className="sp-currency-toggle" role="group" aria-label="Selector de moneda">
              <button
                type="button"
                className={currencyView === "local" ? "is-active" : ""}
                onClick={() => setCurrencyView("local")}
              >
                {profile.local_currency}
              </button>
              <button
                type="button"
                className={currencyView === "USD" ? "is-active" : ""}
                onClick={() => setCurrencyView("USD")}
              >
                USD
              </button>
            </div>

            <div className="sp-notif-wrap">
              <button
                type="button"
                className="btn-theme"
                onClick={() => {
                  setNotifOpen((v) => !v);
                  if (unreadNotifs > 0) handleMarkNotificationsRead();
                }}
                aria-label="Notificaciones"
              >
                🔔 {unreadNotifs > 0 ? `(${unreadNotifs})` : ""}
              </button>
              {notifOpen && (
                <div className="sp-notif-popover">
                  <strong>Notificaciones</strong>
                  {notifications.length === 0 ? (
                    <p className="sp-muted">Sin novedades por ahora.</p>
                  ) : (
                    notifications.map((n) => (
                      <div key={n.id} className="sp-notif-item">
                        <div>{n.title}</div>
                        <small>{n.body}</small>
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>

            <button type="button" className="btn-theme" onClick={toggleTheme}>
              {theme === "dark" ? "☀ Claro" : "☾ Oscuro"}
            </button>
          </div>
        </header>

        <main className="sp-content">
          {/* RESUMEN */}
          {activeNav === "resumen" && (
            <section className="sp-section">
              <div className="sp-head-row">
                <div>
                  <h1>Hola, {profile.full_name}</h1>
                  <p className="sp-muted">
                    Panel Cliente en <strong>{activeCurrency}</strong> · 0% comisión al publicar o depositar hitos (6% se descuenta al especialista al liberar).
                  </p>
                </div>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => setActiveNav("publicar")}
                >
                  + Publicar proyecto
                </button>
              </div>

              <div className="sp-kpi-grid">
                <article className="sp-kpi">
                  <span>En custodia ({activeCurrency})</span>
                  <strong>{formatMinorMoney(metrics.escrowActiveMinor, activeCurrency)}</strong>
                </article>
                <article className="sp-kpi">
                  <span>Liberado total ({activeCurrency})</span>
                  <strong>{formatMinorMoney(metrics.releasedMinor, activeCurrency)}</strong>
                </article>
                <article className="sp-kpi">
                  <span>Proyectos publicados</span>
                  <strong>{metrics.publishedProjects}</strong>
                </article>
                <article className="sp-kpi">
                  <span>Contratos activos</span>
                  <strong>{metrics.activeContracts}</strong>
                </article>
              </div>

              <div className="sp-card">
                <h2>Hitos pendientes de tu acción ({activeCurrency})</h2>
                {metrics.actionMilestones.length === 0 ? (
                  <p className="sp-muted">
                    No tienes hitos pendientes por fondear o aprobar en {activeCurrency}.
                  </p>
                ) : (
                  <div className="sp-list">
                    {metrics.actionMilestones.map((m) => {
                      const contract = contracts.find((c) => c.id === m.contract_id);
                      if (!contract) return null;
                      return (
                        <div key={m.id} className="sp-row">
                          <div>
                            <strong>
                              Hito {m.position}: {m.title}
                            </strong>
                            <div className="sp-muted">
                              {contract.project_title} · {contract.specialist_name} ·{" "}
                              {formatMinorMoney(m.amount_minor, contract.currency)}
                            </div>
                          </div>
                          <div>
                            {m.status === "pending_fund" && (
                              <button
                                type="button"
                                className="btn btn-primary"
                                onClick={() => setFundTarget({ milestone: m, contract })}
                              >
                                Fondear hito
                              </button>
                            )}
                            {m.status === "in_review" && (
                              <button
                                type="button"
                                className="btn btn-primary"
                                disabled={actionBusyId === m.id}
                                onClick={() => handleApproveRelease(m.id)}
                              >
                                {actionBusyId === m.id ? "Liberando..." : "Aprobar y liberar"}
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </section>
          )}

          {/* PUBLICAR PROYECTO */}
          {activeNav === "publicar" && (
            <section className="sp-section">
              <div className="sp-head-row">
                <div>
                  <h1>Publicar nuevo proyecto</h1>
                  <p className="sp-muted">
                    Mismo país ({profile.country_code}) opera exclusivamente en{" "}
                    <strong>{profile.local_currency}</strong>; alcance internacional en{" "}
                    <strong>USD</strong>. Los hitos sugeridos son opcionales.
                  </p>
                </div>
              </div>

              <form className="sp-card sp-form" onSubmit={handlePublishProject}>
                <div className="sp-form-grid">
                  <label className="auth-label">
                    Título del proyecto
                    <input
                      type="text"
                      required
                      className="auth-input"
                      placeholder="Ej. Rediseño de tienda e-commerce en Next.js"
                      value={pubTitle}
                      onChange={(e) => setPubTitle(e.target.value)}
                    />
                  </label>
                  <label className="auth-label">
                    Categoría
                    <select
                      className="auth-input"
                      value={pubCategory}
                      onChange={(e) => setPubCategory(e.target.value)}
                    >
                      {CATEGORIES.map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                <div className="sp-form-grid">
                  <label className="auth-label">
                    Alcance y moneda obligatoria
                    <select
                      className="auth-input"
                      value={pubScope}
                      onChange={(e) => setPubScope(e.target.value as "local" | "international")}
                    >
                      <option value="local">
                        Solo talento de {profile.country_code} ({profile.local_currency})
                      </option>
                      <option value="international">
                        Talento de toda Latinoamérica (USD)
                      </option>
                    </select>
                  </label>
                  <div className="sp-form-grid" style={{ gap: "0.75rem" }}>
                    <label className="auth-label">
                      Presupuesto mín. ({pubScope === "local" ? profile.local_currency : "USD"})
                      <input
                        type="number"
                        step="0.01"
                        min="1"
                        required
                        className="auth-input"
                        value={pubBudgetMin}
                        onChange={(e) => setPubBudgetMin(e.target.value)}
                      />
                    </label>
                    <label className="auth-label">
                      Presupuesto máx. ({pubScope === "local" ? profile.local_currency : "USD"})
                      <input
                        type="number"
                        step="0.01"
                        min="1"
                        required
                        className="auth-input"
                        value={pubBudgetMax}
                        onChange={(e) => setPubBudgetMax(e.target.value)}
                      />
                    </label>
                  </div>
                </div>

                <label className="auth-label">
                  Descripción y entregables esperados
                  <textarea
                    rows={4}
                    required
                    className="auth-input"
                    placeholder="Describe el alcance, contexto técnico y criterios de aceptación..."
                    value={pubDesc}
                    onChange={(e) => setPubDesc(e.target.value)}
                  />
                </label>

                <div className="sp-subcard">
                  <div className="sp-head-row" style={{ marginBottom: "0.75rem" }}>
                    <div>
                      <strong>Hitos sugeridos (opcional)</strong>
                      <div className="sp-muted">
                        Puedes sugerir hitos o dejarlos vacíos para que el especialista los proponga.
                      </div>
                    </div>
                    <button
                      type="button"
                      className="btn btn-ghost"
                      onClick={() =>
                        setSuggestedMs((prev) => [...prev, { title: "", amount: "", dueDays: "7" }])
                      }
                    >
                      + Añadir hito sugerido
                    </button>
                  </div>

                  {suggestedMs.map((ms, idx) => (
                    <div key={idx} className="sp-ms-draft-row">
                      <input
                        type="text"
                        className="auth-input"
                        placeholder={`Hito ${idx + 1} (ej. Prototipo interactivo)`}
                        value={ms.title}
                        onChange={(e) =>
                          setSuggestedMs((prev) =>
                            prev.map((item, i) => (i === idx ? { ...item, title: e.target.value } : item))
                          )
                        }
                      />
                      <input
                        type="number"
                        step="0.01"
                        min="1"
                        className="auth-input"
                        placeholder="Monto estimado"
                        value={ms.amount}
                        onChange={(e) =>
                          setSuggestedMs((prev) =>
                            prev.map((item, i) => (i === idx ? { ...item, amount: e.target.value } : item))
                          )
                        }
                      />
                      <input
                        type="number"
                        min="1"
                        className="auth-input"
                        placeholder="Días"
                        value={ms.dueDays}
                        onChange={(e) =>
                          setSuggestedMs((prev) =>
                            prev.map((item, i) => (i === idx ? { ...item, dueDays: e.target.value } : item))
                          )
                        }
                      />
                      <button
                        type="button"
                        className="btn btn-ghost"
                        onClick={() => setSuggestedMs((prev) => prev.filter((_, i) => i !== idx))}
                      >
                        Quitar
                      </button>
                    </div>
                  ))}
                </div>

                <div>
                  <button type="submit" className="btn btn-primary" disabled={publishing}>
                    {publishing ? "Publicando..." : "Publicar proyecto en Oficio"}
                  </button>
                </div>
              </form>
            </section>
          )}

          {/* MIS PROYECTOS (3 PESTAÑAS: PUBLICADOS / EN CURSO / TERMINADOS) */}
          {activeNav === "proyectos" && (
            <section className="sp-section">
              <div className="sp-head-row">
                <div>
                  <h1>Mis proyectos ({activeCurrency})</h1>
                  <p className="sp-muted">
                    Gestiona propuestas, fondea hitos uno por uno y aprueba entregas con custodia protegida.
                  </p>
                </div>
                <div className="sp-tabs" role="tablist">
                  <button
                    type="button"
                    role="tab"
                    aria-selected={projectTab === "published"}
                    className={`sp-pill ${projectTab === "published" ? "is-active" : ""}`}
                    onClick={() => setProjectTab("published")}
                  >
                    Publicados ({publishedList.length})
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={projectTab === "in_progress"}
                    className={`sp-pill ${projectTab === "in_progress" ? "is-active" : ""}`}
                    onClick={() => setProjectTab("in_progress")}
                  >
                    En curso ({activeContractsList.length})
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={projectTab === "completed"}
                    className={`sp-pill ${projectTab === "completed" ? "is-active" : ""}`}
                    onClick={() => setProjectTab("completed")}
                  >
                    Terminados ({completedContractsList.length})
                  </button>
                </div>
              </div>

              {projectTab === "published" && (
                <div className="sp-list">
                  {publishedList.length === 0 ? (
                    <div className="sp-card">
                      <p className="sp-muted">No tienes proyectos publicados en {activeCurrency}.</p>
                    </div>
                  ) : (
                    publishedList.map((pr) => {
                      const incoming = proposals.filter((p) => p.project_id === pr.id);
                      return (
                        <article key={pr.id} className="sp-card">
                          <div className="sp-head-row">
                            <div>
                              <h3>{pr.title}</h3>
                              <div className="sp-muted">
                                {pr.category} · Presupuesto{" "}
                                {formatMinorMoney(pr.budget_min_minor, pr.currency)} –{" "}
                                {formatMinorMoney(pr.budget_max_minor, pr.currency)}
                              </div>
                            </div>
                            <button
                              type="button"
                              className="btn btn-ghost"
                              disabled={actionBusyId === pr.id}
                              onClick={() => handleCancelProject(pr.id)}
                            >
                              Cancelar proyecto
                            </button>
                          </div>
                          <p style={{ marginTop: "0.5rem" }}>{pr.description}</p>

                          <div style={{ marginTop: "1rem" }}>
                            <strong>Propuestas recibidas ({incoming.length})</strong>
                            {incoming.length === 0 ? (
                              <p className="sp-muted">Aún no llegan propuestas de especialistas.</p>
                            ) : (
                              <div className="sp-list" style={{ marginTop: "0.75rem" }}>
                                {incoming.map((prop) => (
                                  <div key={prop.id} className="sp-subcard">
                                    <div className="sp-head-row">
                                      <div>
                                        <strong>
                                          {prop.specialist_name} ({prop.specialist_country})
                                        </strong>
                                        <div className="sp-muted">
                                          Propuesta total:{" "}
                                          <strong>{formatMinorMoney(prop.total_amount_minor, prop.currency)}</strong> ·{" "}
                                          {(prop.milestones || []).length} hito(s)
                                        </div>
                                      </div>
                                      <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
                                        <button
                                          type="button"
                                          className="btn btn-ghost"
                                          onClick={() => handleOpenChat(pr.id, prop.specialist_id, null)}
                                        >
                                          Chatear
                                        </button>
                                        <button
                                          type="button"
                                          className="btn btn-primary"
                                          disabled={actionBusyId === prop.id}
                                          onClick={() => handleAcceptProposal(prop.id)}
                                        >
                                          {actionBusyId === prop.id ? "Creando contrato..." : "Aceptar propuesta"}
                                        </button>
                                      </div>
                                    </div>
                                    <p style={{ marginTop: "0.5rem" }}>{prop.cover_letter}</p>
                                    {(prop.milestones || []).length > 0 && (
                                      <ul className="sp-ms-mini">
                                        {(prop.milestones || []).map((pm) => (
                                          <li key={pm.id}>
                                            Hito {pm.position}: {pm.title} —{" "}
                                            {formatMinorMoney(pm.amount_minor, prop.currency)} ({pm.due_days} días)
                                          </li>
                                        ))}
                                      </ul>
                                    )}
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        </article>
                      );
                    })
                  )}
                </div>
              )}

              {projectTab === "in_progress" && (
                <div className="sp-list">
                  {activeContractsList.length === 0 ? (
                    <div className="sp-card">
                      <p className="sp-muted">No tienes contratos en curso en {activeCurrency}.</p>
                    </div>
                  ) : (
                    activeContractsList.map((c) => {
                      const cMs = milestones.filter((m) => m.contract_id === c.id);
                      return (
                        <article key={c.id} className="sp-card">
                          <div className="sp-head-row">
                            <div>
                              <h3>{c.project_title}</h3>
                              <div className="sp-muted">
                                Especialista: <strong>{c.specialist_name}</strong> · Total contrato:{" "}
                                <strong>{formatMinorMoney(c.total_amount_minor, c.currency)}</strong>
                              </div>
                            </div>
                            <button
                              type="button"
                              className="btn btn-ghost"
                              onClick={() => handleOpenChat(c.project_id, c.specialist_id, c.id)}
                            >
                              Abrir chat
                            </button>
                          </div>

                          <div className="sp-list" style={{ marginTop: "1rem" }}>
                            {cMs.map((m) => (
                              <div key={m.id} className="sp-row">
                                <div>
                                  <strong>
                                    Hito {m.position}: {m.title}
                                  </strong>
                                  <div className="sp-muted">
                                    {formatMinorMoney(m.amount_minor, c.currency)} · Estado: <strong>{m.status}</strong>
                                  </div>
                                  {m.deliverable_note && (
                                    <div className="sp-muted" style={{ marginTop: "4px" }}>
                                      Entrega del especialista: {m.deliverable_note}
                                    </div>
                                  )}
                                </div>
                                <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
                                  {m.status === "pending_fund" && (
                                    <button
                                      type="button"
                                      className="btn btn-primary"
                                      onClick={() => setFundTarget({ milestone: m, contract: c })}
                                    >
                                      Fondear hito
                                    </button>
                                  )}
                                  {m.status === "funding_pending_review" && (
                                    <span className="sp-badge">Validando comprobante en /admin</span>
                                  )}
                                  {m.status === "funded" && (
                                    <span className="sp-badge">En desarrollo (en custodia)</span>
                                  )}
                                  {m.status === "in_review" && (
                                    <>
                                      <button
                                        type="button"
                                        className="btn btn-primary"
                                        disabled={actionBusyId === m.id}
                                        onClick={() => handleApproveRelease(m.id)}
                                      >
                                        {actionBusyId === m.id ? "Liberando..." : "Aprobar y liberar"}
                                      </button>
                                      <button
                                        type="button"
                                        className="btn btn-ghost"
                                        onClick={() => setDisputeTarget({ milestone: m, contract: c })}
                                      >
                                        Abrir disputa
                                      </button>
                                    </>
                                  )}
                                  {m.status === "released" && <span className="sp-badge">Liberado</span>}
                                  {m.status === "disputed" && <span className="sp-badge">En disputa</span>}
                                </div>
                              </div>
                            ))}
                          </div>
                        </article>
                      );
                    })
                  )}
                </div>
              )}

              {projectTab === "completed" && (
                <div className="sp-list">
                  {completedContractsList.length === 0 ? (
                    <div className="sp-card">
                      <p className="sp-muted">Aún no tienes contratos terminados en {activeCurrency}.</p>
                    </div>
                  ) : (
                    completedContractsList.map((c) => {
                      const myReview = reviews.find((r) => r.contract_id === c.id);
                      return (
                        <article key={c.id} className="sp-card sp-row">
                          <div>
                            <h3>{c.project_title}</h3>
                            <div className="sp-muted">
                              Especialista: {c.specialist_name} · Total:{" "}
                              {formatMinorMoney(c.total_amount_minor, c.currency)}
                            </div>
                          </div>
                          <div>
                            {myReview ? (
                              <span className="sp-badge">
                                Reseña enviada ({myReview.rating}★ ·{" "}
                                {myReview.is_published ? "Publicada" : "Ciega 7 días"})
                              </span>
                            ) : (
                              <button
                                type="button"
                                className="btn btn-primary"
                                onClick={() => setReviewTarget(c)}
                              >
                                Dejar reseña ciega
                              </button>
                            )}
                          </div>
                        </article>
                      );
                    })
                  )}
                </div>
              )}
            </section>
          )}

          {/* MENSAJES CON REALTIME + ANTI-EVASIÓN PRE-CONTRATO */}
          {activeNav === "mensajes" && (
            <section className="sp-section">
              <h1>Mensajes</h1>
              <div className="sp-msg-layout">
                <div className="sp-msg-list">
                  <input
                    type="search"
                    className="auth-input"
                    placeholder="Buscar especialista..."
                    value={msgSearch}
                    onChange={(e) => setMsgSearch(e.target.value)}
                  />
                  {filteredConvs.length === 0 ? (
                    <p className="sp-muted" style={{ marginTop: "0.75rem" }}>
                      Aún no tienes conversaciones.
                    </p>
                  ) : (
                    filteredConvs.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        className={`sp-conv-item ${activeConvId === c.id ? "is-active" : ""}`}
                        onClick={() => setActiveConvId(c.id)}
                      >
                        <strong>{c.specialist_name}</strong>
                        <small>{c.contract_id ? "Contrato activo" : "Pre-contrato (protegido)"}</small>
                      </button>
                    ))
                  )}
                </div>

                <div className="sp-msg-thread">
                  {!activeConv ? (
                    <p className="sp-muted">Selecciona una conversación para chatear.</p>
                  ) : (
                    <>
                      <div className="sp-thread-head">
                        <strong>{activeConv.specialist_name}</strong>
                        <span className="sp-badge">
                          {activeConv.contract_id
                            ? "Contrato activo · Chat libre"
                            : "Pre-contrato · Filtro anti-evasión activo"}
                        </span>
                      </div>
                      <div className="sp-thread-body">
                        {messages.map((m) => (
                          <div
                            key={m.id}
                            className={`sp-bubble ${m.sender_id === profile.id ? "is-mine" : ""}`}
                          >
                            <div>{m.sanitized_body}</div>
                            {m.was_redacted && (
                              <small className="sp-muted">Contenido de contacto protegido antes del contrato.</small>
                            )}
                          </div>
                        ))}
                      </div>
                      <form className="sp-thread-form" onSubmit={handleSendMessage}>
                        <input
                          type="text"
                          className="auth-input"
                          placeholder="Escribe un mensaje..."
                          value={msgText}
                          onChange={(e) => setMsgText(e.target.value)}
                        />
                        <button type="submit" className="btn btn-primary" disabled={sendingMsg}>
                          Enviar
                        </button>
                      </form>
                    </>
                  )}
                </div>
              </div>
            </section>
          )}

          {/* PAGOS Y ESCROW */}
          {activeNav === "pagos" && (
            <section className="sp-section">
              <h1>Pagos y custodia ({activeCurrency})</h1>
              <p className="sp-muted">
                Oficio no cobra comisión al cliente (0%). Tus depósitos permanecen protegidos hasta que apruebes cada hito.
              </p>
              <div className="sp-card">
                {paymentsInCurr.length === 0 ? (
                  <p className="sp-muted">Aún no registras depósitos en {activeCurrency}.</p>
                ) : (
                  <div className="sp-list">
                    {paymentsInCurr.map((pi) => (
                      <div key={pi.id} className="sp-row">
                        <div>
                          <strong>
                            {formatMinorMoney(pi.amount_minor, pi.currency)} ·{" "}
                            {pi.provider === "mock" ? "Pago Mock" : "QR / Transferencia local"}
                          </strong>
                          <div className="sp-muted">
                            Ref: {pi.reference_code} {pi.bank_name ? `· ${pi.bank_name}` : ""}
                          </div>
                          {pi.rejection_reason && (
                            <div style={{ color: "#b91c1c", fontSize: "0.85rem" }}>
                              Motivo de rechazo: {pi.rejection_reason}
                            </div>
                          )}
                        </div>
                        <span className="sp-badge">{pi.status}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </section>
          )}

          {/* CONFIGURACIÓN SIMPLE DE CLIENTE */}
          {activeNav === "configuracion" && (
            <section className="sp-section">
              <h1>Configuración de cuenta</h1>
              <form className="sp-card sp-form" style={{ maxWidth: "560px" }} onSubmit={handleSaveConfig}>
                <label className="auth-label">
                  Nombre completo
                  <input
                    type="text"
                    required
                    className="auth-input"
                    value={cfgName}
                    onChange={(e) => setCfgName(e.target.value)}
                  />
                </label>
                <label className="auth-label">
                  Empresa o proyecto (opcional)
                  <input
                    type="text"
                    className="auth-input"
                    placeholder="Ej. Estudio Andino SRL"
                    value={cfgCompany}
                    onChange={(e) => setCfgCompany(e.target.value)}
                  />
                </label>
                <div className="sp-muted">
                  Tipo de cuenta: <strong>Cliente (exclusiva)</strong> · País:{" "}
                  <strong>{profile.country_code}</strong> · Moneda local:{" "}
                  <strong>{profile.local_currency}</strong>
                </div>
                <div>
                  <button type="submit" className="btn btn-primary" disabled={savingCfg}>
                    {savingCfg ? "Guardando..." : "Guardar cambios"}
                  </button>
                </div>
              </form>
            </section>
          )}
        </main>
      </div>

      {/* MODAL DUAL DE FONDEO DE HITO */}
      {fundTarget && (
        <div className="sp-modal-overlay" role="dialog" aria-modal="true" aria-label="Fondear hito en custodia">
          <div className="sp-modal">
            <div className="sp-head-row">
              <h2>Fondear Hito {fundTarget.milestone.position}</h2>
              <button type="button" className="btn btn-ghost" onClick={() => setFundTarget(null)}>
                ✕
              </button>
            </div>
            <p className="sp-muted">{fundTarget.milestone.title}</p>
            {(() => {
              const bd = calculateMilestoneBreakdownMinor(fundTarget.milestone.amount_minor);
              return (
                <div className="sp-subcard" style={{ margin: "0.75rem 0" }}>
                  <div>
                    Depositas en custodia (0% comisión cliente):{" "}
                    <strong>{formatMinorMoney(bd.clientDepositMinor, fundTarget.contract.currency)}</strong>
                  </div>
                  <div className="sp-muted">
                    Al liberar: el especialista recibe neto{" "}
                    {formatMinorMoney(bd.specialistNetMinor, fundTarget.contract.currency)} (6% comisión Oficio:{" "}
                    {formatMinorMoney(bd.platformFeeMinor, fundTarget.contract.currency)}).
                  </div>
                </div>
              );
            })()}

            <div className="sp-tabs" style={{ marginBottom: "1rem" }}>
              {MOCK_PAYMENTS_ENABLED && (
                <button
                  type="button"
                  className={`sp-pill ${fundMethod === "mock" ? "is-active" : ""}`}
                  onClick={() => setFundMethod("mock")}
                >
                  Pago Mock (pruebas)
                </button>
              )}
              <button
                type="button"
                className={`sp-pill ${fundMethod === "local_qr_transfer" ? "is-active" : ""}`}
                onClick={() => setFundMethod("local_qr_transfer")}
              >
                QR / Transferencia local
              </button>
            </div>

            <form className="sp-form" onSubmit={handleFundMilestone}>
              {fundMethod === "mock" ? (
                <p className="sp-muted">
                  Simula el fondeo inmediato para probar el flujo completo de entrega y liberación.
                </p>
              ) : (
                <>
                  <div className="sp-subcard">
                    <strong>Instrucciones QR / Transferencia ({fundTarget.contract.currency})</strong>
                    <div className="sp-muted">
                      Código de referencia sugerido:{" "}
                      <code>OFC-{fundTarget.milestone.id.slice(0, 8).toUpperCase()}</code>
                    </div>
                  </div>
                  <label className="auth-label">
                    Banco o billetera origen
                    <input
                      type="text"
                      required
                      className="auth-input"
                      placeholder="Ej. Banco Unión / BCP / Mercado Pago / PIX"
                      value={qrBankName}
                      onChange={(e) => setQrBankName(e.target.value)}
                    />
                  </label>
                  <label className="auth-label">
                    Número de operación o comprobante
                    <input
                      type="text"
                      required
                      className="auth-input"
                      placeholder="Ej. TRF-998812"
                      value={qrReference}
                      onChange={(e) => setQrReference(e.target.value)}
                    />
                  </label>
                  <label className="auth-label">
                    Adjuntar comprobante (imagen o PDF, privado)
                    <input
                      type="file"
                      accept="image/*,.pdf"
                      className="auth-input"
                      onChange={(e) => setQrProofFile(e.target.files?.[0] || null)}
                    />
                  </label>
                </>
              )}

              <div style={{ display: "flex", gap: "0.5rem", justifyContent: "flex-end" }}>
                <button type="button" className="btn btn-ghost" onClick={() => setFundTarget(null)}>
                  Cancelar
                </button>
                <button type="submit" className="btn btn-primary" disabled={fundingBusy}>
                  {fundingBusy
                    ? "Procesando..."
                    : fundMethod === "mock"
                    ? "Confirmar fondeo Mock"
                    : "Enviar comprobante"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL DISPUTA */}
      {disputeTarget && (
        <div className="sp-modal-overlay" role="dialog" aria-modal="true" aria-label="Abrir disputa de hito">
          <div className="sp-modal">
            <div className="sp-head-row">
              <h2>Abrir disputa · Hito {disputeTarget.milestone.position}</h2>
              <button type="button" className="btn btn-ghost" onClick={() => setDisputeTarget(null)}>
                ✕
              </button>
            </div>
            <form className="sp-form" onSubmit={handleOpenDispute}>
              <label className="auth-label">
                Describe el motivo de la disputa
                <textarea
                  rows={4}
                  required
                  className="auth-input"
                  placeholder="Detalla qué entregables faltan o qué criterio pactado no se cumplió..."
                  value={disputeReason}
                  onChange={(e) => setDisputeReason(e.target.value)}
                />
              </label>
              <div style={{ display: "flex", gap: "0.5rem", justifyContent: "flex-end" }}>
                <button type="button" className="btn btn-ghost" onClick={() => setDisputeTarget(null)}>
                  Cancelar
                </button>
                <button type="submit" className="btn btn-primary" disabled={disputeBusy}>
                  {disputeBusy ? "Registrando..." : "Registrar disputa"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL RESEÑA CIEGA (7 DÍAS) */}
      {reviewTarget && (
        <div className="sp-modal-overlay" role="dialog" aria-modal="true" aria-label="Dejar reseña ciega">
          <div className="sp-modal">
            <div className="sp-head-row">
              <h2>Reseña ciega · {reviewTarget.specialist_name}</h2>
              <button type="button" className="btn btn-ghost" onClick={() => setReviewTarget(null)}>
                ✕
              </button>
            </div>
            <p className="sp-muted">
              Tu evaluación queda oculta hasta que el especialista también evalúe o pasen 7 días.
            </p>
            <form className="sp-form" onSubmit={handleSubmitReview}>
              <label className="auth-label">
                Calificación (1 a 5)
                <select
                  className="auth-input"
                  value={reviewRating}
                  onChange={(e) => setReviewRating(Number(e.target.value))}
                >
                  <option value={5}>5 estrellas — Excelente</option>
                  <option value={4}>4 estrellas — Muy bueno</option>
                  <option value={3}>3 estrellas — Bueno</option>
                  <option value={2}>2 estrellas — Regular</option>
                  <option value={1}>1 estrella — Deficiente</option>
                </select>
              </label>
              <label className="auth-label">
                Comentario
                <textarea
                  rows={3}
                  required
                  className="auth-input"
                  placeholder="¿Cómo fue la comunicación, puntualidad y calidad de los hitos?"
                  value={reviewComment}
                  onChange={(e) => setReviewComment(e.target.value)}
                />
              </label>
              <div style={{ display: "flex", gap: "0.5rem", justifyContent: "flex-end" }}>
                <button type="button" className="btn btn-ghost" onClick={() => setReviewTarget(null)}>
                  Cancelar
                </button>
                <button type="submit" className="btn btn-primary" disabled={reviewBusy}>
                  {reviewBusy ? "Enviando..." : "Enviar reseña ciega"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {toast && <div className="toast-banner" role="status">{toast}</div>}
    </div>
  );
}
