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
  resolveContractCurrency,
} from "../lib/currencies";
import { sanitizePreContractMessage } from "../lib/anti-evasion";

type NavSection =
  | "resumen"
  | "proyectos"
  | "propuestas"
  | "contratos"
  | "mensajes"
  | "portafolio"
  | "billetera"
  | "configuracion";

interface ProfileRow {
  id: string;
  full_name: string;
  account_role: "client" | "specialist";
  country_code: string;
  local_currency: OficioCurrency;
  identity_verified: boolean;
  is_admin: boolean;
  onboarding_completed: boolean;
}

interface SpecialistProfileRow {
  user_id: string;
  public_slug: string;
  headline: string;
  specialty: string;
  bio: string;
  skills: string[];
  rating_avg: number;
  rating_count: number;
}

interface PortfolioCaseRow {
  id: string;
  title: string;
  client_sector: string;
  description: string;
  tags: string[];
  year_label: string;
  project_url: string | null;
}

interface CertificateRow {
  id: string;
  course_name: string;
  institution: string;
  completed_label: string;
  verification_code: string;
  verification_status: "pending" | "verified" | "rejected";
}

interface ProjectRow {
  id: string;
  client_id: string;
  title: string;
  description: string;
  category: string;
  scope_mode: string;
  country_code: string;
  currency: OficioCurrency;
  budget_min_minor: number;
  budget_max_minor: number;
  created_at: string;
}

interface ProposalRow {
  id: string;
  project_id: string;
  cover_letter: string;
  currency: OficioCurrency;
  total_amount_minor: number;
  status: string;
  created_at: string;
  projects?: { title: string } | null;
}

interface ContractRow {
  id: string;
  project_id: string;
  client_id: string;
  currency: OficioCurrency;
  total_amount_minor: number;
  status: string;
  projects?: { title: string } | null;
}

interface MilestoneRow {
  id: string;
  contract_id: string;
  position: number;
  title: string;
  amount_minor: number;
  status: string;
  deliverable_note: string | null;
}

interface LedgerRow {
  id: string;
  currency: OficioCurrency;
  account_type: string;
  direction: "debit" | "credit";
  amount_minor: number;
}

interface WithdrawalRow {
  id: string;
  currency: OficioCurrency;
  amount_minor: number;
  payout_method: string;
  payout_destination: string;
  status: "pending" | "paid" | "rejected";
  created_at: string;
}

interface ConversationRow {
  id: string;
  project_id: string | null;
  contract_id: string | null;
  client_id: string;
  specialist_id: string;
  created_at: string;
  client_name?: string;
  project_title?: string;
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

export function SpecialistDashboardClient() {
  const router = useRouter();
  const { theme, toggleTheme, toast, showToast } = useOficioThemeAndToast();
  const isDark = theme === "dark";

  const [loading, setLoading] = useState(true);
  const [activeNav, setActiveNav] = useState<NavSection>("resumen");
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [currencyMode, setCurrencyMode] = useState<"local" | "usd">("local");
  const [notifOpen, setNotifOpen] = useState(false);

  const [profile, setProfile] = useState<ProfileRow | null>(null);
  const [specProfile, setSpecProfile] = useState<SpecialistProfileRow | null>(null);
  const [cases, setCases] = useState<PortfolioCaseRow[]>([]);
  const [certs, setCerts] = useState<CertificateRow[]>([]);
  const [openProjects, setOpenProjects] = useState<ProjectRow[]>([]);
  const [proposals, setProposals] = useState<ProposalRow[]>([]);
  const [contracts, setContracts] = useState<ContractRow[]>([]);
  const [milestones, setMilestones] = useState<MilestoneRow[]>([]);
  const [ledger, setLedger] = useState<LedgerRow[]>([]);
  const [withdrawals, setWithdrawals] = useState<WithdrawalRow[]>([]);
  const [conversations, setConversations] = useState<ConversationRow[]>([]);
  const [activeConvId, setActiveConvId] = useState<string | null>(null);
  const [messages, setMessages] = useState<MessageRow[]>([]);
  const [chatSearch, setChatSearch] = useState("");
  const [chatDraft, setChatDraft] = useState("");
  const [notifications, setNotifications] = useState<NotificationRow[]>([]);

  // Modales y formularios
  const [caseModalOpen, setCaseModalOpen] = useState(false);
  const [caseTitle, setCaseTitle] = useState("");
  const [caseSector, setCaseSector] = useState("");
  const [caseDesc, setCaseDesc] = useState("");
  const [caseTags, setCaseTags] = useState("");

  const [certModalOpen, setCertModalOpen] = useState(false);
  const [certName, setCertName] = useState("");
  const [certOrg, setCertOrg] = useState("");
  const [certDate, setCertDate] = useState("");
  const [certCode, setCertCode] = useState("");

  const [applyProject, setApplyProject] = useState<ProjectRow | null>(null);
  const [applyLetter, setApplyLetter] = useState("");
  const [applyMsTitle, setApplyMsTitle] = useState("Hito 1 · Entrega inicial");
  const [applyMsAmount, setApplyMsAmount] = useState("");

  const [wdAmount, setWdAmount] = useState("");
  const [wdDest, setWdDest] = useState("");

  const [cfgName, setCfgName] = useState("");
  const [cfgHeadline, setCfgHeadline] = useState("");
  const [cfgSpecialty, setCfgSpecialty] = useState("");
  const [cfgBio, setCfgBio] = useState("");
  const [cfgSkills, setCfgSkills] = useState("");

  const loadAll = useCallback(async () => {
    if (!isSupabaseConfigured()) {
      router.replace("/acceso");
      return;
    }
    const supabase = createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      router.replace("/acceso");
      return;
    }

    const { data: prof } = await supabase
      .from("profiles")
      .select("id, full_name, account_role, country_code, local_currency, identity_verified, is_admin, onboarding_completed")
      .eq("id", user.id)
      .maybeSingle();

    if (!prof || !prof.onboarding_completed) {
      router.replace("/completar-perfil");
      return;
    }
    if (prof.account_role !== "specialist") {
      router.replace(prof.is_admin ? "/admin" : "/panel/cliente");
      return;
    }

    const typedProf = prof as ProfileRow;
    setProfile(typedProf);
    setCfgName(typedProf.full_name || "");

    // Asegurar fila specialist_profiles
    let { data: sp } = await supabase
      .from("specialist_profiles")
      .select("user_id, public_slug, headline, specialty, bio, skills, rating_avg, rating_count")
      .eq("user_id", user.id)
      .maybeSingle();

    if (!sp) {
      const slugBase = (typedProf.full_name || "especialista").toLowerCase().replace(/[^a-z0-9]+/g, "-");
      const { data: createdSp } = await supabase
        .from("specialist_profiles")
        .upsert(
          { user_id: user.id, public_slug: `${slugBase}-${user.id.slice(0, 6)}`, headline: "Especialista en Oficio" },
          { onConflict: "user_id" }
        )
        .select("user_id, public_slug, headline, specialty, bio, skills, rating_avg, rating_count")
        .single();
      sp = createdSp;
    }

    if (sp) {
      const typedSp = sp as SpecialistProfileRow;
      setSpecProfile(typedSp);
      setCfgHeadline(typedSp.headline || "");
      setCfgSpecialty(typedSp.specialty || "");
      setCfgBio(typedSp.bio || "");
      setCfgSkills((typedSp.skills || []).join(", "));
    }

    const [
      casesRes,
      certsRes,
      projRes,
      propRes,
      contRes,
      ledRes,
      wdRes,
      convRes,
      notifRes,
    ] = await Promise.all([
      supabase.from("portfolio_cases").select("id, title, client_sector, description, tags, year_label, project_url").eq("specialist_id", user.id).order("created_at", { ascending: false }),
      supabase.from("specialist_certificates").select("id, course_name, institution, completed_label, verification_code, verification_status").eq("specialist_id", user.id).order("created_at", { ascending: false }),
      supabase.from("projects").select("id, client_id, title, description, category, scope_mode, country_code, currency, budget_min_minor, budget_max_minor, created_at").eq("status", "published").order("created_at", { ascending: false }).limit(20),
      supabase.from("proposals").select("id, project_id, cover_letter, currency, total_amount_minor, status, created_at, projects(title)").eq("specialist_id", user.id).order("created_at", { ascending: false }),
      supabase.from("contracts").select("id, project_id, client_id, currency, total_amount_minor, status, projects(title)").eq("specialist_id", user.id).order("created_at", { ascending: false }),
      supabase.from("ledger_entries").select("id, currency, account_type, direction, amount_minor").eq("user_id", user.id),
      supabase.from("withdrawal_requests").select("id, currency, amount_minor, payout_method, payout_destination, status, created_at").eq("specialist_id", user.id).order("created_at", { ascending: false }),
      supabase.from("conversations").select("id, project_id, contract_id, client_id, specialist_id, created_at").eq("specialist_id", user.id).order("created_at", { ascending: false }),
      supabase.from("notifications").select("id, title, body, href, is_read, created_at").eq("user_id", user.id).order("created_at", { ascending: false }).limit(15),
    ]);

    setCases((casesRes.data as PortfolioCaseRow[]) || []);
    setCerts((certsRes.data as CertificateRow[]) || []);
    setOpenProjects((projRes.data as ProjectRow[]) || []);
    setProposals((propRes.data as unknown as ProposalRow[]) || []);
    const loadedContracts = (contRes.data as unknown as ContractRow[]) || [];
    setContracts(loadedContracts);
    setLedger((ledRes.data as LedgerRow[]) || []);
    setWithdrawals((wdRes.data as WithdrawalRow[]) || []);
    setNotifications((notifRes.data as NotificationRow[]) || []);

    if (loadedContracts.length > 0) {
      const cIds = loadedContracts.map((c) => c.id);
      const { data: msData } = await supabase
        .from("milestones")
        .select("id, contract_id, position, title, amount_minor, status, deliverable_note")
        .in("contract_id", cIds)
        .order("position", { ascending: true });
      setMilestones((msData as MilestoneRow[]) || []);
    } else {
      setMilestones([]);
    }

    const rawConvs = (convRes.data as ConversationRow[]) || [];
    if (rawConvs.length > 0) {
      const clientIds = Array.from(new Set(rawConvs.map((c) => c.client_id)));
      const { data: clientsData } = await supabase.from("profiles").select("id, full_name").in("id", clientIds);
      const clientMap = new Map<string, string>();
      (clientsData || []).forEach((row: { id: string; full_name: string }) => clientMap.set(row.id, row.full_name));
      const enriched = rawConvs.map((c) => ({
        ...c,
        client_name: clientMap.get(c.client_id) || "Cliente Oficio",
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

  // Cargar mensajes del hilo activo + suscripción Realtime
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
      .channel(`oficio-msgs-${activeConvId}`)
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
      .channel(`oficio-notifs-${profile.id}`)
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
    if (!profile) return "BOB";
    return currencyMode === "usd" ? "USD" : profile.local_currency;
  }, [currencyMode, profile]);

  const metrics = useMemo(() => {
    const earningsMinor = ledger
      .filter((l) => l.currency === activeCurrency && l.account_type === "specialist_payable" && l.direction === "credit")
      .reduce((acc, l) => acc + Number(l.amount_minor), 0);

    const paidOutMinor = withdrawals
      .filter((w) => w.currency === activeCurrency && w.status === "paid")
      .reduce((acc, w) => acc + Number(w.amount_minor), 0);

    const pendingOutMinor = withdrawals
      .filter((w) => w.currency === activeCurrency && w.status === "pending")
      .reduce((acc, w) => acc + Number(w.amount_minor), 0);

    const availableMinor = Math.max(0, earningsMinor - paidOutMinor - pendingOutMinor);

    const contractsInCurr = contracts.filter((c) => c.currency === activeCurrency);
    const cIds = new Set(contractsInCurr.map((c) => c.id));
    const msInCurr = milestones.filter((m) => cIds.has(m.contract_id));

    const escrowGrossMinor = msInCurr
      .filter((m) => m.status === "funded" || m.status === "in_review")
      .reduce((acc, m) => acc + Number(m.amount_minor), 0);
    const escrowNetMinor = calculateMilestoneBreakdownMinor(escrowGrossMinor).specialistNetMinor;

    return {
      availableMinor,
      escrowNetMinor,
      earningsMinor,
      paidOutMinor,
      activeContracts: contractsInCurr.filter((c) => c.status === "active").length,
      proposalsCount: proposals.filter((p) => p.currency === activeCurrency).length,
      completedMs: msInCurr.filter((m) => m.status === "released").length,
      inReviewMs: msInCurr.filter((m) => m.status === "in_review").length,
      fundedMilestones: msInCurr.filter((m) => m.status === "funded" || m.status === "in_review"),
    };
  }, [ledger, withdrawals, contracts, milestones, proposals, activeCurrency]);

  async function handleDeliverMilestone(ms: MilestoneRow) {
    const supabase = createClient();
    const { error } = await supabase
      .from("milestones")
      .update({
        status: "in_review",
        delivered_at: new Date().toISOString(),
        deliverable_note: "Entregable marcado desde Panel Especialista.",
      })
      .eq("id", ms.id);

    if (error) {
      showToast(error.message);
      return;
    }
    showToast("Hito entregado. Se envió a revisión del cliente.");
    loadAll();
  }

  async function handleCreateCase(e: FormEvent) {
    e.preventDefault();
    if (!profile) return;
    const supabase = createClient();
    const tags = caseTags.split(",").map((t) => t.trim()).filter(Boolean);
    const { error } = await supabase.from("portfolio_cases").insert({
      specialist_id: profile.id,
      title: caseTitle.trim(),
      client_sector: caseSector.trim(),
      description: caseDesc.trim(),
      tags,
      year_label: String(new Date().getFullYear()),
    });
    if (error) {
      showToast(error.message);
      return;
    }
    setCaseTitle("");
    setCaseSector("");
    setCaseDesc("");
    setCaseTags("");
    setCaseModalOpen(false);
    showToast("Caso publicado en tu portafolio y perfil público.");
    loadAll();
  }

  async function handleDeleteCase(id: string) {
    const supabase = createClient();
    await supabase.from("portfolio_cases").delete().eq("id", id);
    showToast("Caso eliminado del portafolio.");
    loadAll();
  }

  async function handleCreateCert(e: FormEvent) {
    e.preventDefault();
    if (!profile) return;
    const supabase = createClient();
    const { error } = await supabase.from("specialist_certificates").insert({
      specialist_id: profile.id,
      course_name: certName.trim(),
      institution: certOrg.trim(),
      completed_label: certDate.trim(),
      verification_code: certCode.trim(),
      verification_status: "pending",
    });
    if (error) {
      showToast(error.message);
      return;
    }
    setCertName("");
    setCertOrg("");
    setCertDate("");
    setCertCode("");
    setCertModalOpen(false);
    showToast("Curso y certificado agregados (pendiente de verificación en /admin).");
    loadAll();
  }

  async function handleDeleteCert(id: string) {
    const supabase = createClient();
    await supabase.from("specialist_certificates").delete().eq("id", id);
    showToast("Certificado eliminado.");
    loadAll();
  }

  async function handleSubmitProposal(e: FormEvent) {
    e.preventDefault();
    if (!profile || !applyProject) return;
    const supabase = createClient();
    const major = Number(applyMsAmount) || 0;
    if (major <= 0) {
      showToast("Ingresa un monto válido para el hito.");
      return;
    }
    const amountMinor = Math.round(major * 100);
    const contractCurr = resolveContractCurrency(applyProject.country_code, profile.country_code);

    const { data: prop, error } = await supabase
      .from("proposals")
      .insert({
        project_id: applyProject.id,
        specialist_id: profile.id,
        cover_letter: applyLetter.trim(),
        currency: contractCurr,
        total_amount_minor: amountMinor,
      })
      .select("id")
      .single();

    if (error || !prop) {
      showToast(error?.message || "No se pudo enviar la propuesta.");
      return;
    }

    await supabase.from("proposal_milestones").insert({
      proposal_id: prop.id,
      position: 1,
      title: applyMsTitle.trim() || "Hito 1 · Entrega completa",
      amount_minor: amountMinor,
      due_days: 7,
    });

    // Crear conversación pre-contrato
    await supabase.from("conversations").upsert(
      {
        project_id: applyProject.id,
        client_id: applyProject.client_id,
        specialist_id: profile.id,
      },
      { onConflict: "project_id,client_id,specialist_id" }
    );

    setApplyProject(null);
    setApplyLetter("");
    setApplyMsAmount("");
    showToast(`Propuesta enviada en ${contractCurr}.`);
    loadAll();
  }

  async function handleSendMessage(e: FormEvent) {
    e.preventDefault();
    if (!profile || !activeConvId || !chatDraft.trim()) return;
    const activeConv = conversations.find((c) => c.id === activeConvId);
    const raw = chatDraft.trim();
    const isPreContract = !activeConv?.contract_id;
    const result = isPreContract
      ? sanitizePreContractMessage(raw)
      : { sanitizedBody: raw, wasRedacted: false };

    const supabase = createClient();
    const { error } = await supabase.from("messages").insert({
      conversation_id: activeConvId,
      sender_id: profile.id,
      body: raw,
      sanitized_body: result.sanitizedBody,
      was_redacted: result.wasRedacted,
    });

    if (error) {
      showToast(error.message);
      return;
    }
    setChatDraft("");
    if (result.wasRedacted) {
      showToast("Filtro anti-evasión: datos de contacto protegidos hasta iniciar contrato.");
    }
  }

  async function handleRequestWithdrawal(e: FormEvent) {
    e.preventDefault();
    if (!profile) return;
    const amountMinor = Math.round((Number(wdAmount) || 0) * 100);
    if (amountMinor <= 0 || amountMinor > metrics.availableMinor) {
      showToast("El monto debe ser mayor a 0 y menor o igual a tu saldo disponible.");
      return;
    }
    const supabase = createClient();
    const { error } = await supabase.from("withdrawal_requests").insert({
      specialist_id: profile.id,
      currency: activeCurrency,
      amount_minor: amountMinor,
      payout_method: activeCurrency === "USD" ? "Transferencia internacional USD" : `Transferencia local ${activeCurrency}`,
      payout_destination: wdDest.trim(),
    });
    if (error) {
      showToast(error.message);
      return;
    }
    setWdAmount("");
    setWdDest("");
    showToast(`Solicitud de retiro en ${activeCurrency} enviada a /admin.`);
    loadAll();
  }

  async function handleSaveConfig(e: FormEvent) {
    e.preventDefault();
    if (!profile) return;
    const supabase = createClient();
    const { error: e1 } = await supabase
      .from("profiles")
      .update({ full_name: cfgName.trim() })
      .eq("id", profile.id);

    const { error: e2 } = await supabase
      .from("specialist_profiles")
      .update({
        headline: cfgHeadline.trim(),
        specialty: cfgSpecialty.trim(),
        bio: cfgBio.trim(),
        skills: cfgSkills.split(",").map((s) => s.trim()).filter(Boolean),
      })
      .eq("user_id", profile.id);

    if (e1 || e2) {
      showToast((e1 || e2)?.message || "Error al guardar.");
      return;
    }
    showToast("Perfil especialista actualizado.");
    loadAll();
  }

  async function handleMarkAllRead() {
    if (!profile) return;
    const supabase = createClient();
    await supabase.from("notifications").update({ is_read: true }).eq("user_id", profile.id).eq("is_read", false);
    setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
  }

  async function handleSignOut() {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.push("/acceso");
    router.refresh();
  }

  if (loading || !profile) {
    return (
      <main className="container" style={{ padding: "4rem 1rem" }}>
        <p style={{ color: "var(--text-secondary)" }}>Cargando tu Panel Especialista en Oficio...</p>
      </main>
    );
  }

  const unreadNotifs = notifications.filter((n) => !n.is_read).length;
  const activeConv = conversations.find((c) => c.id === activeConvId) || null;
  const filteredConvs = conversations.filter((c) =>
    !chatSearch.trim() || (c.client_name || "").toLowerCase().includes(chatSearch.trim().toLowerCase())
  );

  return (
    <div className="sp-shell">
      {sidebarOpen && <div className="sp-backdrop" onClick={() => setSidebarOpen(false)} />}

      <aside className={`sp-sidebar ${sidebarOpen ? "is-open" : ""}`} aria-label="Navegación Panel Especialista">
        <div className="sp-brand-row">
          <Link href="/" className="brand">
            <span className="brand-mark" aria-hidden="true" />
            <span>Oficio</span>
          </Link>
          <button type="button" className="sp-mobile-close" onClick={() => setSidebarOpen(false)} aria-label="Cerrar menú">
            ✕
          </button>
        </div>

        <div className="sp-account-box">
          <div className="sp-account-label">Cuenta exclusiva</div>
          <div className="sp-account-role">
            {profile.identity_verified ? "Especialista verificado ✓" : "Especialista · Pendiente verificación"}
          </div>
          <div className="sp-account-sub">{profile.full_name} · {profile.country_code} ({profile.local_currency} / USD)</div>
        </div>

        <nav className="sp-nav">
          {(
            [
              ["resumen", "Resumen"],
              ["proyectos", "Explorar proyectos"],
              ["propuestas", "Mis propuestas"],
              ["contratos", "Contratos e hitos"],
              ["mensajes", "Mensajes"],
              ["portafolio", "Portafolio y cursos"],
              ["billetera", "Billetera y retiros"],
              ["configuracion", "Configuración"],
            ] as [NavSection, string][]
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

          <div className="sp-divider" />
          <button type="button" className="sp-nav-item is-danger" onClick={handleSignOut}>
            <span>Cerrar sesión</span>
          </button>
        </nav>
      </aside>

      <div className="sp-main-col">
        <header className="sp-topbar">
          <div className="sp-topbar-left">
            <button
              type="button"
              className="sp-menu-btn"
              onClick={() => setSidebarOpen(true)}
              aria-label="Abrir menú lateral"
            >
              ☰
            </button>
            <div className="sp-quick-tabs">
              <button type="button" className={`sp-pill ${activeNav === "resumen" ? "is-active" : ""}`} onClick={() => setActiveNav("resumen")}>Dashboard</button>
              <button type="button" className={`sp-pill ${activeNav === "mensajes" ? "is-active" : ""}`} onClick={() => setActiveNav("mensajes")}>Mensajes</button>
              <button type="button" className={`sp-pill ${activeNav === "portafolio" ? "is-active" : ""}`} onClick={() => setActiveNav("portafolio")}>Portafolio y cursos</button>
            </div>
          </div>

          <div className="sp-topbar-right">
            <span className="sp-role-chip">Cuenta Especialista</span>

            <div className="sp-notif-wrap">
              <button
                type="button"
                className="sp-icon-btn"
                onClick={() => setNotifOpen((prev) => !prev)}
                aria-label="Notificaciones"
              >
                🔔
                {unreadNotifs > 0 && <span className="sp-icon-badge">{unreadNotifs}</span>}
              </button>
              {notifOpen && (
                <div className="sp-popover">
                  <div className="sp-popover-head">
                    <strong>Notificaciones</strong>
                    <button type="button" className="sp-link-btn" onClick={handleMarkAllRead}>Marcar leídas</button>
                  </div>
                  <div className="sp-popover-list">
                    {notifications.length === 0 ? (
                      <p className="sp-muted" style={{ padding: "1rem" }}>Sin notificaciones nuevas.</p>
                    ) : (
                      notifications.map((n) => (
                        <div key={n.id} className={`sp-notif-item ${!n.is_read ? "is-unread" : ""}`}>
                          <strong>{n.title}</strong>
                          <span>{n.body}</span>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            <button type="button" className="btn-theme" onClick={toggleTheme} aria-pressed={isDark}>
              <span aria-hidden="true">{isDark ? "☀" : "☾"}</span>
              <span>{isDark ? "Claro" : "Oscuro"}</span>
            </button>
          </div>
        </header>

        <main className="sp-content">
          {/* === RESUMEN === */}
          {activeNav === "resumen" && (
            <section>
              <div className="sp-page-head">
                <div>
                  <h1 className="sp-title">Resumen de especialista</h1>
                  <p className="sp-sub">Saldos separados por moneda, hitos fondeados y actividad en vivo desde Supabase.</p>
                </div>
                <div className="sp-curr-switch" role="group" aria-label="Selector de moneda">
                  <button
                    type="button"
                    className={`sp-curr-btn ${currencyMode === "local" ? "is-active" : ""}`}
                    onClick={() => setCurrencyMode("local")}
                  >
                    {profile.local_currency} · Local
                  </button>
                  <button
                    type="button"
                    className={`sp-curr-btn ${currencyMode === "usd" ? "is-active" : ""}`}
                    onClick={() => setCurrencyMode("usd")}
                  >
                    USD · Internacional
                  </button>
                </div>
              </div>

              <div className="sp-fee-banner">
                <span>
                  Viendo saldos en <strong>{activeCurrency}</strong>. Proyectos en tu mismo país operan en <strong>{profile.local_currency}</strong>; proyectos con otros países en <strong>USD</strong>.
                </span>
                <span className="sp-badge sp-badge-orange">Comisión Oficio: 6% al liberar hito</span>
              </div>

              <div className="sp-kpi-3">
                <article className="sp-kpi-card">
                  <div className="sp-kpi-val">{formatMinorMoney(metrics.availableMinor, activeCurrency)}</div>
                  <div className="sp-kpi-label">Saldo disponible</div>
                  <div className="sp-kpi-meta">Listo para retirar (neto tras 6%)</div>
                </article>
                <article className="sp-kpi-card">
                  <div className="sp-kpi-val">{formatMinorMoney(metrics.escrowNetMinor, activeCurrency)}</div>
                  <div className="sp-kpi-label">En escrow por liberar</div>
                  <div className="sp-kpi-meta">Hitos fondeados activos (neto 94%)</div>
                </article>
                <article className="sp-kpi-card">
                  <div className="sp-kpi-val">{formatMinorMoney(metrics.earningsMinor, activeCurrency)}</div>
                  <div className="sp-kpi-label">Ganancias totales netas</div>
                  <div className="sp-kpi-meta">Histórico cobrado en {activeCurrency}</div>
                </article>
              </div>

              <div className="sp-kpi-4">
                <article className="sp-kpi-card">
                  <div className="sp-kpi-val">{metrics.activeContracts}</div>
                  <div className="sp-kpi-label">Contratos activos</div>
                </article>
                <article className="sp-kpi-card">
                  <div className="sp-kpi-val">{metrics.proposalsCount}</div>
                  <div className="sp-kpi-label">Propuestas ({activeCurrency})</div>
                </article>
                <article className="sp-kpi-card">
                  <div className="sp-kpi-val">{Number(specProfile?.rating_avg || 0).toFixed(1)} ★</div>
                  <div className="sp-kpi-label">Calificación ({specProfile?.rating_count || 0})</div>
                </article>
                <article className="sp-kpi-card">
                  <div className="sp-kpi-val">{cases.length} / {certs.length}</div>
                  <div className="sp-kpi-label">Portafolio / Cursos</div>
                </article>
              </div>

              <div className="sp-quick-2">
                <div className="sp-panel">
                  <div className="sp-panel-head">
                    <h2>Próximos hitos por entregar</h2>
                    <button type="button" className="sp-link-btn" onClick={() => setActiveNav("contratos")}>Ver todos</button>
                  </div>
                  <div className="sp-panel-body">
                    {metrics.fundedMilestones.length === 0 ? (
                      <p className="sp-muted">Aún no tienes hitos fondeados en {activeCurrency}. Explora proyectos para postular.</p>
                    ) : (
                      metrics.fundedMilestones.map((m) => {
                        const bd = calculateMilestoneBreakdownMinor(m.amount_minor);
                        return (
                          <div key={m.id} className="sp-item-row">
                            <div>
                              <strong>{m.title}</strong>
                              <div className="sp-muted">
                                Bruto: {formatMinorMoney(m.amount_minor, activeCurrency)} · Recibes neto (94%): <strong>{formatMinorMoney(bd.specialistNetMinor, activeCurrency)}</strong>
                              </div>
                            </div>
                            {m.status === "funded" ? (
                              <button type="button" className="btn btn-primary" onClick={() => handleDeliverMilestone(m)}>
                                Entregar hito
                              </button>
                            ) : (
                              <span className="sp-badge sp-badge-blue">En revisión</span>
                            )}
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>

                <div className="sp-panel">
                  <div className="sp-panel-head">
                    <h2>Últimas propuestas</h2>
                    <button type="button" className="sp-link-btn" onClick={() => setActiveNav("propuestas")}>Ver todas</button>
                  </div>
                  <div className="sp-panel-body">
                    {proposals.length === 0 ? (
                      <p className="sp-muted">Todavía no has enviado propuestas. Haz clic en Explorar proyectos.</p>
                    ) : (
                      proposals.slice(0, 4).map((p) => (
                        <div key={p.id} className="sp-item-row">
                          <div>
                            <strong>{p.projects?.title || "Proyecto Oficio"}</strong>
                            <div className="sp-muted">Total: {formatMinorMoney(p.total_amount_minor, p.currency)}</div>
                          </div>
                          <span className="sp-badge sp-badge-blue">{p.status}</span>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>
            </section>
          )}

          {/* === EXPLORAR PROYECTOS === */}
          {activeNav === "proyectos" && (
            <section>
              <div className="sp-page-head">
                <div>
                  <h1 className="sp-title">Explorar proyectos publicados</h1>
                  <p className="sp-sub">Mismo país opera en {profile.local_currency}; otros países en USD.</p>
                </div>
              </div>
              <div className="sp-stack">
                {openProjects.length === 0 ? (
                  <div className="sp-panel"><div className="sp-panel-body"><p className="sp-muted">Aún no hay proyectos publicados en Supabase. Cuando un cliente publique en Fase 5C aparecerán aquí.</p></div></div>
                ) : (
                  openProjects.map((p) => {
                    const curr = resolveContractCurrency(p.country_code, profile.country_code);
                    return (
                      <div key={p.id} className="sp-item-row sp-surface">
                        <div>
                          <strong>{p.title}</strong>
                          <div className="sp-muted">{p.category} · País cliente: {p.country_code} · Moneda aplicable: <strong>{curr}</strong></div>
                          <p className="sp-muted" style={{ marginTop: "4px" }}>{p.description}</p>
                        </div>
                        <button type="button" className="btn btn-primary" onClick={() => setApplyProject(p)}>
                          Enviar propuesta
                        </button>
                      </div>
                    );
                  })
                )}
              </div>
            </section>
          )}

          {/* === MIS PROPUESTAS === */}
          {activeNav === "propuestas" && (
            <section>
              <div className="sp-page-head">
                <div>
                  <h1 className="sp-title">Mis propuestas</h1>
                  <p className="sp-sub">Seguimiento de tus postulaciones con hitos propuestos.</p>
                </div>
              </div>
              <div className="sp-stack">
                {proposals.length === 0 ? (
                  <div className="sp-panel"><div className="sp-panel-body"><p className="sp-muted">No has enviado propuestas todavía.</p></div></div>
                ) : (
                  proposals.map((p) => (
                    <div key={p.id} className="sp-item-row sp-surface">
                      <div>
                        <strong>{p.projects?.title || "Proyecto"}</strong>
                        <div className="sp-muted">{p.cover_letter}</div>
                        <div style={{ marginTop: "4px", fontWeight: 600 }}>{formatMinorMoney(p.total_amount_minor, p.currency)}</div>
                      </div>
                      <span className="sp-badge sp-badge-blue">{p.status}</span>
                    </div>
                  ))
                )}
              </div>
            </section>
          )}

          {/* === CONTRATOS E HITOS === */}
          {activeNav === "contratos" && (
            <section>
              <div className="sp-page-head">
                <div>
                  <h1 className="sp-title">Contratos e hitos</h1>
                  <p className="sp-sub">Cada hito se fondea uno por uno y descuenta 6% al liberarse.</p>
                </div>
              </div>
              <div className="sp-stack">
                {contracts.length === 0 ? (
                  <div className="sp-panel"><div className="sp-panel-body"><p className="sp-muted">Aún no tienes contratos activos.</p></div></div>
                ) : (
                  contracts.map((c) => {
                    const cms = milestones.filter((m) => m.contract_id === c.id);
                    return (
                      <div key={c.id} className="sp-panel">
                        <div className="sp-panel-head">
                          <strong>{c.projects?.title || "Contrato activo"} ({c.currency})</strong>
                          <span className="sp-badge sp-badge-blue">{c.status}</span>
                        </div>
                        <div className="sp-panel-body">
                          {cms.map((m) => (
                            <div key={m.id} className="sp-item-row">
                              <div>
                                <strong>{m.position}. {m.title}</strong>
                                <div className="sp-muted">Monto: {formatMinorMoney(m.amount_minor, c.currency)} · Estado: {m.status}</div>
                              </div>
                              {m.status === "funded" && (
                                <button type="button" className="btn btn-primary" onClick={() => handleDeliverMilestone(m)}>
                                  Entregar hito
                                </button>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </section>
          )}

          {/* === MENSAJES (Bandeja dividida + Realtime + Anti-evasión) === */}
          {activeNav === "mensajes" && (
            <section>
              <div className="sp-page-head">
                <div>
                  <h1 className="sp-title">Mensajes</h1>
                  <p className="sp-sub">Chat en tiempo real con filtro anti-evasión automático antes de iniciar contrato.</p>
                </div>
              </div>

              <div className="sp-chat-shell">
                <div className="sp-chat-list">
                  <div style={{ padding: "12px", borderBottom: "1px solid var(--border-subtle)" }}>
                    <input
                      type="search"
                      className="auth-input"
                      placeholder="Buscar cliente..."
                      value={chatSearch}
                      onChange={(e) => setChatSearch(e.target.value)}
                    />
                  </div>
                  <div className="sp-chat-threads">
                    {filteredConvs.length === 0 ? (
                      <p className="sp-muted" style={{ padding: "1rem" }}>Sin conversaciones todavía. Al enviar una propuesta se abrirá el hilo con el cliente.</p>
                    ) : (
                      filteredConvs.map((c) => (
                        <button
                          key={c.id}
                          type="button"
                          className={`sp-thread-btn ${activeConvId === c.id ? "is-active" : ""}`}
                          onClick={() => setActiveConvId(c.id)}
                        >
                          <strong>{c.client_name}</strong>
                          <span className="sp-badge sp-badge-blue">{c.contract_id ? "Contrato activo" : "Pre-contrato"}</span>
                        </button>
                      ))
                    )}
                  </div>
                </div>

                <div className="sp-chat-main">
                  {activeConv ? (
                    <>
                      <div className="sp-chat-head">
                        <strong>{activeConv.client_name}</strong>
                        <span className="sp-badge sp-badge-orange">
                          {activeConv.contract_id ? "Contrato activo" : "Pre-contrato · Filtro anti-evasión activo"}
                        </span>
                      </div>
                      <div className="sp-chat-msgs">
                        {messages.map((m) => (
                          <div key={m.id} className={`sp-msg ${m.sender_id === profile.id ? "is-me" : "is-them"}`}>
                            <div className="sp-bubble">{m.sanitized_body}</div>
                          </div>
                        ))}
                      </div>
                      <form className="sp-chat-form" onSubmit={handleSendMessage}>
                        <input
                          type="text"
                          className="auth-input"
                          placeholder="Escribe tu mensaje..."
                          value={chatDraft}
                          onChange={(e) => setChatDraft(e.target.value)}
                        />
                        <button type="submit" className="btn btn-primary">Enviar</button>
                      </form>
                    </>
                  ) : (
                    <div style={{ padding: "2rem", color: "var(--text-secondary)" }}>
                      Selecciona una conversación para ver los mensajes.
                    </div>
                  )}
                </div>
              </div>
            </section>
          )}

          {/* === PORTAFOLIO Y CURSOS CON CERTIFICADOS === */}
          {activeNav === "portafolio" && (
            <section>
              <div className="sp-page-head">
                <div>
                  <h1 className="sp-title">Portafolio y cursos</h1>
                  <p className="sp-sub">Se sincroniza automáticamente con tu perfil público en Oficio.</p>
                </div>
                <div style={{ display: "flex", gap: "0.6rem", flexWrap: "wrap" }}>
                  {specProfile?.public_slug && (
                    <Link href={`/talento/${specProfile.public_slug}`} className="btn btn-ghost">
                      Ver perfil público ↗
                    </Link>
                  )}
                  <button type="button" className="btn btn-secondary" onClick={() => setCaseModalOpen(true)}>
                    + Nuevo caso
                  </button>
                  <button type="button" className="btn btn-primary" onClick={() => setCertModalOpen(true)}>
                    + Agregar curso / certificado
                  </button>
                </div>
              </div>

              <h2 className="sp-section-h2">Casos y trabajos destacados ({cases.length})</h2>
              <div className="sp-cases-grid">
                {cases.length === 0 ? (
                  <p className="sp-muted">Agrega tu primer caso de trabajo para que los clientes lo vean en tu perfil público.</p>
                ) : (
                  cases.map((c) => (
                    <article key={c.id} className="sp-panel">
                      <div className="sp-panel-body">
                        <strong>{c.title}</strong>
                        <span className="sp-muted">{c.client_sector} · {c.year_label}</span>
                        <p className="sp-muted">{c.description}</p>
                        <div className="sp-tags">
                          {(c.tags || []).map((t) => <span key={t} className="sp-badge sp-badge-blue">{t}</span>)}
                        </div>
                        <button type="button" className="sp-link-btn is-danger" onClick={() => handleDeleteCase(c.id)}>
                          Eliminar caso
                        </button>
                      </div>
                    </article>
                  ))
                )}
              </div>

              <h2 className="sp-section-h2" style={{ marginTop: "2rem" }}>Cursos recientes y certificados ({certs.length})</h2>
              <div className="sp-certs-grid">
                {certs.length === 0 ? (
                  <p className="sp-muted">Agrega tus cursos recientes con código de certificado para validarlos en Oficio.</p>
                ) : (
                  certs.map((cert) => (
                    <article key={cert.id} className="sp-item-row sp-surface">
                      <div>
                        <strong>{cert.course_name}</strong>
                        <div className="sp-muted">{cert.institution} · {cert.completed_label}</div>
                        <div className="sp-muted">Código: <code>{cert.verification_code}</code></div>
                      </div>
                      <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                        <span className="sp-badge sp-badge-orange">
                          {cert.verification_status === "verified" ? "Verificado ✓" : cert.verification_status === "rejected" ? "Observado" : "Pendiente"}
                        </span>
                        <button type="button" className="sp-link-btn is-danger" onClick={() => handleDeleteCert(cert.id)}>
                          Quitar
                        </button>
                      </div>
                    </article>
                  ))
                )}
              </div>
            </section>
          )}

          {/* === BILLETERA Y RETIROS === */}
          {activeNav === "billetera" && (
            <section>
              <div className="sp-page-head">
                <div>
                  <h1 className="sp-title">Billetera y retiros ({activeCurrency})</h1>
                  <p className="sp-sub">Alterna entre {profile.local_currency} y USD desde Resumen o aquí mismo.</p>
                </div>
                <div className="sp-curr-switch">
                  <button type="button" className={`sp-curr-btn ${currencyMode === "local" ? "is-active" : ""}`} onClick={() => setCurrencyMode("local")}>{profile.local_currency}</button>
                  <button type="button" className={`sp-curr-btn ${currencyMode === "usd" ? "is-active" : ""}`} onClick={() => setCurrencyMode("usd")}>USD</button>
                </div>
              </div>

              <div className="sp-kpi-3">
                <article className="sp-kpi-card">
                  <div className="sp-kpi-val">{formatMinorMoney(metrics.availableMinor, activeCurrency)}</div>
                  <div className="sp-kpi-label">Saldo disponible ({activeCurrency})</div>
                </article>
                <article className="sp-kpi-card">
                  <div className="sp-kpi-val">{formatMinorMoney(metrics.paidOutMinor, activeCurrency)}</div>
                  <div className="sp-kpi-label">Total retirado</div>
                </article>
                <article className="sp-kpi-card">
                  <div className="sp-kpi-val">6%</div>
                  <div className="sp-kpi-label">Comisión fija al liberar hito</div>
                </article>
              </div>

              <div className="sp-panel" style={{ maxWidth: "560px", marginTop: "1rem" }}>
                <div className="sp-panel-head"><h2>Solicitar retiro en {activeCurrency}</h2></div>
                <form className="sp-panel-body" onSubmit={handleRequestWithdrawal}>
                  <input type="number" step="0.01" min="1" required className="auth-input" placeholder={`Monto en ${activeCurrency}`} value={wdAmount} onChange={(e) => setWdAmount(e.target.value)} />
                  <input type="text" required className="auth-input" placeholder="Banco y número de cuenta o QR destino" value={wdDest} onChange={(e) => setWdDest(e.target.value)} />
                  <button type="submit" className="btn btn-primary">Enviar solicitud de retiro</button>
                </form>
              </div>
            </section>
          )}

          {/* === CONFIGURACIÓN === */}
          {activeNav === "configuracion" && (
            <section>
              <div className="sp-page-head">
                <div>
                  <h1 className="sp-title">Configuración de perfil</h1>
                  <p className="sp-sub">Cuenta exclusiva de Especialista · País: {profile.country_code} ({profile.local_currency}).</p>
                </div>
              </div>
              <div className="sp-panel" style={{ maxWidth: "640px" }}>
                <form className="sp-panel-body" onSubmit={handleSaveConfig}>
                  <label className="auth-label">Nombre completo<input className="auth-input" value={cfgName} onChange={(e) => setCfgName(e.target.value)} required /></label>
                  <label className="auth-label">Titular profesional<input className="auth-input" value={cfgHeadline} onChange={(e) => setCfgHeadline(e.target.value)} placeholder="Ej. Arquitecta Frontend Next.js" /></label>
                  <label className="auth-label">Especialidad<input className="auth-input" value={cfgSpecialty} onChange={(e) => setCfgSpecialty(e.target.value)} placeholder="Ej. Desarrollo Web & Sistemas de Diseño" /></label>
                  <label className="auth-label">Biografía<textarea className="auth-input" rows={3} value={cfgBio} onChange={(e) => setCfgBio(e.target.value)} /></label>
                  <label className="auth-label">Habilidades (separadas por coma)<input className="auth-input" value={cfgSkills} onChange={(e) => setCfgSkills(e.target.value)} placeholder="Next.js, TypeScript, Supabase" /></label>
                  <button type="submit" className="btn btn-primary">Guardar cambios</button>
                </form>
              </div>
            </section>
          )}
        </main>
      </div>

      {/* MODAL NUEVO CASO */}
      {caseModalOpen && (
        <div className="sp-modal-bg" role="dialog" aria-modal="true">
          <div className="sp-modal-card">
            <div className="sp-panel-head">
              <strong>Nuevo caso de portafolio</strong>
              <button type="button" onClick={() => setCaseModalOpen(false)} aria-label="Cerrar">✕</button>
            </div>
            <form className="sp-panel-body" onSubmit={handleCreateCase}>
              <input className="auth-input" required placeholder="Título del proyecto" value={caseTitle} onChange={(e) => setCaseTitle(e.target.value)} />
              <input className="auth-input" required placeholder="Cliente o sector (ej. Fintech · Bolivia)" value={caseSector} onChange={(e) => setCaseSector(e.target.value)} />
              <textarea className="auth-input" rows={3} required placeholder="Alcance y resultado medible" value={caseDesc} onChange={(e) => setCaseDesc(e.target.value)} />
              <input className="auth-input" placeholder="Etiquetas separadas por coma" value={caseTags} onChange={(e) => setCaseTags(e.target.value)} />
              <button type="submit" className="btn btn-primary">Publicar en portafolio</button>
            </form>
          </div>
        </div>
      )}

      {/* MODAL NUEVO CERTIFICADO */}
      {certModalOpen && (
        <div className="sp-modal-bg" role="dialog" aria-modal="true">
          <div className="sp-modal-card">
            <div className="sp-panel-head">
              <strong>Agregar curso y certificado</strong>
              <button type="button" onClick={() => setCertModalOpen(false)} aria-label="Cerrar">✕</button>
            </div>
            <form className="sp-panel-body" onSubmit={handleCreateCert}>
              <input className="auth-input" required placeholder="Nombre del curso" value={certName} onChange={(e) => setCertName(e.target.value)} />
              <input className="auth-input" required placeholder="Institución / Plataforma" value={certOrg} onChange={(e) => setCertOrg(e.target.value)} />
              <input className="auth-input" required placeholder="Fecha (ej. Noviembre 2026)" value={certDate} onChange={(e) => setCertDate(e.target.value)} />
              <input className="auth-input" required placeholder="Código o URL de verificación" value={certCode} onChange={(e) => setCertCode(e.target.value)} />
              <button type="submit" className="btn btn-primary">Guardar certificado</button>
            </form>
          </div>
        </div>
      )}

      {/* MODAL POSTULAR A PROYECTO */}
      {applyProject && (
        <div className="sp-modal-bg" role="dialog" aria-modal="true">
          <div className="sp-modal-card">
            <div className="sp-panel-head">
              <strong>Postular a: {applyProject.title}</strong>
              <button type="button" onClick={() => setApplyProject(null)} aria-label="Cerrar">✕</button>
            </div>
            <form className="sp-panel-body" onSubmit={handleSubmitProposal}>
              <textarea className="auth-input" rows={3} required placeholder="Explica tu enfoque y experiencia" value={applyLetter} onChange={(e) => setApplyLetter(e.target.value)} />
              <input className="auth-input" required placeholder="Nombre del Hito 1" value={applyMsTitle} onChange={(e) => setApplyMsTitle(e.target.value)} />
              <input type="number" step="0.01" min="1" required className="auth-input" placeholder={`Monto en ${resolveContractCurrency(applyProject.country_code, profile.country_code)}`} value={applyMsAmount} onChange={(e) => setApplyMsAmount(e.target.value)} />
              <button type="submit" className="btn btn-primary">Enviar propuesta</button>
            </form>
          </div>
        </div>
      )}

      {toast && <div className="toast is-visible" role="status">{toast}</div>}
    </div>
  );
}
