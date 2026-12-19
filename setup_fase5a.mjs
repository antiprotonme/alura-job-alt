import fs from "node:fs";
import path from "node:path";

const cwd = process.cwd();
const hasSrcApp = fs.existsSync(path.join(cwd, "src", "app"));
const appRoot = hasSrcApp ? path.join("src", "app") : "app";
const baseRoot = hasSrcApp ? "src" : ".";

console.log(`Oficio — Fase 5A (Supabase propio + Auth): Detectada estructura ${appRoot}`);

function writeFile(relPath, content) {
  const full = path.join(cwd, relPath);
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, content, "utf8");
  console.log(`  ✓ ${relPath}`);
}

// 1. Limpiar caché .next si existe
const nextDir = path.join(cwd, ".next");
if (fs.existsSync(nextDir)) {
  fs.rmSync(nextDir, { recursive: true, force: true });
  console.log("  ✓ .next limpiado");
}

// 2. Migración SQL completa para Supabase (alura-job-alt)
const sqlMigration = `-- ============================================================================
-- OFICIO (oficio.lat) — Esquema SQL limpio para Supabase (Fase 5A)
-- Reglas de negocio fijadas:
--   * Cuenta exclusiva: 'client' o 'specialist' (no intercambiable)
--   * Comisión: 0% cliente / 6% (600 bps) descontado al especialista al liberar
--   * Hitos híbridos: sugeridos opcionales al publicar; fondeo hito por hito
--   * 9 monedas: USD + BOB, MXN, COP, CLP, PEN, BRL, UYU, ARS
--   * Mismo país = solo moneda local; países distintos = USD
--   * Reseñas ciegas: se publican al evaluar ambos o a los 7 días (+ reclamo)
--   * Admin (/admin): pagos QR, retiros, disputas/reseñas, verificaciones, auditoría
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- 1. Tipos ENUM
DO $$ BEGIN CREATE TYPE public.oficio_account_role AS ENUM ('client', 'specialist'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE public.oficio_currency AS ENUM ('USD', 'BOB', 'MXN', 'COP', 'CLP', 'PEN', 'BRL', 'UYU', 'ARS'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE public.oficio_project_status AS ENUM ('draft', 'published', 'in_progress', 'completed', 'cancelled'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE public.oficio_proposal_status AS ENUM ('submitted', 'shortlisted', 'accepted', 'rejected', 'withdrawn'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE public.oficio_contract_status AS ENUM ('active', 'completed', 'disputed', 'cancelled'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE public.oficio_milestone_status AS ENUM ('pending_fund', 'funding_pending_review', 'funded', 'in_review', 'released', 'disputed', 'refunded'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE public.oficio_payment_provider AS ENUM ('mock', 'local_qr_transfer'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE public.oficio_payment_status AS ENUM ('pending', 'submitted_proof', 'verified', 'rejected', 'refunded'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE public.oficio_withdrawal_status AS ENUM ('pending', 'paid', 'rejected'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE public.oficio_dispute_status AS ENUM ('open', 'resolved'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE public.oficio_verification_status AS ENUM ('pending', 'verified', 'rejected'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE public.oficio_review_claim_status AS ENUM ('none', 'pending', 'edit_unlocked', 'kept'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- 2. Perfiles (cuenta exclusiva Cliente o Especialista)
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  account_role public.oficio_account_role NOT NULL DEFAULT 'specialist',
  full_name TEXT NOT NULL DEFAULT '',
  company_name TEXT,
  country_code CHAR(2) NOT NULL DEFAULT 'BO',
  local_currency public.oficio_currency NOT NULL DEFAULT 'BOB',
  avatar_url TEXT,
  is_admin BOOLEAN NOT NULL DEFAULT FALSE,
  identity_verified BOOLEAN NOT NULL DEFAULT FALSE,
  verification_status public.oficio_verification_status NOT NULL DEFAULT 'pending',
  onboarding_completed BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Perfil extendido de especialista
CREATE TABLE IF NOT EXISTS public.specialist_profiles (
  user_id UUID PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  public_slug TEXT UNIQUE NOT NULL,
  headline TEXT NOT NULL DEFAULT '',
  specialty TEXT NOT NULL DEFAULT '',
  bio TEXT NOT NULL DEFAULT '',
  skills TEXT[] NOT NULL DEFAULT '{}',
  hourly_rate_minor BIGINT NOT NULL DEFAULT 0 CHECK (hourly_rate_minor >= 0),
  rating_avg NUMERIC(3,2) NOT NULL DEFAULT 0,
  rating_count INTEGER NOT NULL DEFAULT 0,
  completed_contracts INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. Portafolio de casos del especialista (alimenta /talento/[id])
CREATE TABLE IF NOT EXISTS public.portfolio_cases (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  specialist_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  client_sector TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  tags TEXT[] NOT NULL DEFAULT '{}',
  image_url TEXT,
  project_url TEXT,
  year_label TEXT NOT NULL DEFAULT '2026',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. Cursos recientes y certificados del especialista
CREATE TABLE IF NOT EXISTS public.specialist_certificates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  specialist_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  course_name TEXT NOT NULL,
  institution TEXT NOT NULL,
  completed_label TEXT NOT NULL,
  verification_code TEXT NOT NULL,
  certificate_url TEXT,
  verification_status public.oficio_verification_status NOT NULL DEFAULT 'pending',
  verified_by UUID REFERENCES public.profiles(id),
  verified_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. Proyectos publicados por clientes
CREATE TABLE IF NOT EXISTS public.projects (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'Desarrollo web',
  scope_mode TEXT NOT NULL DEFAULT 'local' CHECK (scope_mode IN ('local', 'international')),
  country_code CHAR(2) NOT NULL DEFAULT 'BO',
  currency public.oficio_currency NOT NULL DEFAULT 'BOB',
  budget_min_minor BIGINT NOT NULL CHECK (budget_min_minor > 0),
  budget_max_minor BIGINT NOT NULL CHECK (budget_max_minor >= budget_min_minor),
  status public.oficio_project_status NOT NULL DEFAULT 'published',
  search_tsv TSVECTOR GENERATED ALWAYS AS (
    to_tsvector('spanish', coalesce(title, '') || ' ' || coalesce(description, '') || ' ' || coalesce(category, ''))
  ) STORED,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_projects_search_tsv ON public.projects USING GIN (search_tsv);
CREATE INDEX IF NOT EXISTS idx_projects_status_created ON public.projects (status, created_at DESC);

-- 7. Hitos sugeridos opcionales del cliente
CREATE TABLE IF NOT EXISTS public.project_suggested_milestones (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  position INTEGER NOT NULL CHECK (position > 0),
  title TEXT NOT NULL,
  amount_minor BIGINT CHECK (amount_minor IS NULL OR amount_minor > 0),
  due_days INTEGER NOT NULL DEFAULT 7 CHECK (due_days > 0)
);

-- 8. Propuestas de especialistas
CREATE TABLE IF NOT EXISTS public.proposals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  specialist_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  cover_letter TEXT NOT NULL,
  currency public.oficio_currency NOT NULL,
  total_amount_minor BIGINT NOT NULL CHECK (total_amount_minor > 0),
  status public.oficio_proposal_status NOT NULL DEFAULT 'submitted',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (project_id, specialist_id)
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_one_accepted_proposal_per_project
  ON public.proposals (project_id) WHERE status = 'accepted';

CREATE TABLE IF NOT EXISTS public.proposal_milestones (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  proposal_id UUID NOT NULL REFERENCES public.proposals(id) ON DELETE CASCADE,
  position INTEGER NOT NULL CHECK (position > 0),
  title TEXT NOT NULL,
  amount_minor BIGINT NOT NULL CHECK (amount_minor > 0),
  due_days INTEGER NOT NULL DEFAULT 7 CHECK (due_days > 0)
);

-- 9. Contratos e hitos (0% cliente / 6% especialista = 600 bps)
CREATE TABLE IF NOT EXISTS public.contracts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL UNIQUE REFERENCES public.projects(id) ON DELETE RESTRICT,
  proposal_id UUID NOT NULL UNIQUE REFERENCES public.proposals(id) ON DELETE RESTRICT,
  client_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  specialist_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  currency public.oficio_currency NOT NULL,
  total_amount_minor BIGINT NOT NULL CHECK (total_amount_minor > 0),
  client_fee_bps INTEGER NOT NULL DEFAULT 0 CHECK (client_fee_bps = 0),
  specialist_fee_bps INTEGER NOT NULL DEFAULT 600 CHECK (specialist_fee_bps = 600),
  status public.oficio_contract_status NOT NULL DEFAULT 'active',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  completed_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS public.milestones (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  contract_id UUID NOT NULL REFERENCES public.contracts(id) ON DELETE CASCADE,
  position INTEGER NOT NULL CHECK (position > 0),
  title TEXT NOT NULL,
  amount_minor BIGINT NOT NULL CHECK (amount_minor > 0),
  status public.oficio_milestone_status NOT NULL DEFAULT 'pending_fund',
  deliverable_note TEXT,
  deliverable_path TEXT,
  funded_at TIMESTAMPTZ,
  delivered_at TIMESTAMPTZ,
  released_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (contract_id, position)
);

-- 10. Intenciones de pago (Mock + QR/Transferencia local)
CREATE TABLE IF NOT EXISTS public.payment_intents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  milestone_id UUID NOT NULL REFERENCES public.milestones(id) ON DELETE CASCADE,
  client_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  provider public.oficio_payment_provider NOT NULL,
  currency public.oficio_currency NOT NULL,
  amount_minor BIGINT NOT NULL CHECK (amount_minor > 0),
  reference_code TEXT NOT NULL,
  bank_name TEXT,
  proof_storage_path TEXT,
  status public.oficio_payment_status NOT NULL DEFAULT 'pending',
  reviewed_by UUID REFERENCES public.profiles(id),
  reviewed_at TIMESTAMPTZ,
  rejection_reason TEXT,
  idempotency_key TEXT UNIQUE NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 11. Ledger contable inmutable (doble partida en centavos enteros)
CREATE TABLE IF NOT EXISTS public.ledger_entries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  contract_id UUID REFERENCES public.contracts(id) ON DELETE RESTRICT,
  milestone_id UUID REFERENCES public.milestones(id) ON DELETE RESTRICT,
  user_id UUID REFERENCES public.profiles(id) ON DELETE RESTRICT,
  currency public.oficio_currency NOT NULL,
  account_type TEXT NOT NULL CHECK (account_type IN ('client_escrow', 'platform_fee', 'specialist_payable', 'refund_pool')),
  direction TEXT NOT NULL CHECK (direction IN ('debit', 'credit')),
  amount_minor BIGINT NOT NULL CHECK (amount_minor > 0),
  idempotency_key TEXT UNIQUE NOT NULL,
  memo TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 12. Retiros de especialistas
CREATE TABLE IF NOT EXISTS public.withdrawal_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  specialist_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  currency public.oficio_currency NOT NULL,
  amount_minor BIGINT NOT NULL CHECK (amount_minor > 0),
  payout_method TEXT NOT NULL,
  payout_destination TEXT NOT NULL,
  status public.oficio_withdrawal_status NOT NULL DEFAULT 'pending',
  transfer_reference TEXT,
  reviewed_by UUID REFERENCES public.profiles(id),
  reviewed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 13. Disputas de hitos
CREATE TABLE IF NOT EXISTS public.disputes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  contract_id UUID NOT NULL REFERENCES public.contracts(id) ON DELETE CASCADE,
  milestone_id UUID NOT NULL UNIQUE REFERENCES public.milestones(id) ON DELETE CASCADE,
  opened_by UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  reason TEXT NOT NULL,
  status public.oficio_dispute_status NOT NULL DEFAULT 'open',
  specialist_share_pct INTEGER CHECK (specialist_share_pct BETWEEN 0 AND 100),
  resolution_note TEXT,
  resolved_by UUID REFERENCES public.profiles(id),
  resolved_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 14. Conversaciones y mensajes
CREATE TABLE IF NOT EXISTS public.conversations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID REFERENCES public.projects(id) ON DELETE SET NULL,
  contract_id UUID REFERENCES public.contracts(id) ON DELETE SET NULL,
  client_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  specialist_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (project_id, client_id, specialist_id)
);

CREATE TABLE IF NOT EXISTS public.messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id UUID NOT NULL REFERENCES public.conversations(id) ON DELETE CASCADE,
  sender_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  body TEXT NOT NULL,
  sanitized_body TEXT NOT NULL,
  was_redacted BOOLEAN NOT NULL DEFAULT FALSE,
  read_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 15. Notificaciones in-app (Realtime)
CREATE TABLE IF NOT EXISTS public.notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  body TEXT NOT NULL DEFAULT '',
  href TEXT NOT NULL DEFAULT '/',
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 16. Reseñas ciegas (publicación a los 7 días o al evaluar ambos + reclamo)
CREATE TABLE IF NOT EXISTS public.reviews (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  contract_id UUID NOT NULL REFERENCES public.contracts(id) ON DELETE CASCADE,
  reviewer_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  reviewee_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment TEXT NOT NULL DEFAULT '',
  is_published BOOLEAN NOT NULL DEFAULT FALSE,
  publish_after TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '7 days'),
  claim_status public.oficio_review_claim_status NOT NULL DEFAULT 'none',
  claim_reason TEXT,
  edit_unlocked_until TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (contract_id, reviewer_id)
);

-- 17. Auditoría inmutable de /admin
CREATE TABLE IF NOT EXISTS public.audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  module TEXT NOT NULL,
  action TEXT NOT NULL,
  target_type TEXT NOT NULL,
  target_id UUID,
  detail TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================================
-- TRIGGERS DE PROTECCIÓN Y ALTA AUTOMÁTICA DE USUARIOS
-- ============================================================================

CREATE OR REPLACE FUNCTION public.is_current_user_admin()
RETURNS BOOLEAN
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE((SELECT is_admin FROM public.profiles WHERE id = auth.uid()), FALSE);
$$;

CREATE OR REPLACE FUNCTION public.prevent_sensitive_profile_updates()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NOT NULL AND NOT public.is_current_user_admin() THEN
    IF NEW.is_admin IS DISTINCT FROM OLD.is_admin
       OR NEW.identity_verified IS DISTINCT FROM OLD.identity_verified
       OR NEW.verification_status IS DISTINCT FROM OLD.verification_status THEN
      RAISE EXCEPTION 'No autorizado para modificar campos administrativos del perfil.';
    END IF;
    -- Una vez completado el onboarding, la cuenta es exclusiva y no puede cambiar de rol
    IF OLD.onboarding_completed = TRUE AND NEW.account_role IS DISTINCT FROM OLD.account_role THEN
      RAISE EXCEPTION 'El tipo de cuenta (cliente o especialista) es exclusivo y no puede cambiarse.';
    END IF;
  END IF;
  NEW.updated_at := NOW();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_prevent_sensitive_profile_updates ON public.profiles;
CREATE TRIGGER trg_prevent_sensitive_profile_updates
BEFORE UPDATE ON public.profiles
FOR EACH ROW EXECUTE FUNCTION public.prevent_sensitive_profile_updates();

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_role_text TEXT := COALESCE(NEW.raw_user_meta_data->>'account_role', '');
  v_role public.oficio_account_role := CASE WHEN v_role_text = 'client' THEN 'client'::public.oficio_account_role ELSE 'specialist'::public.oficio_account_role END;
  v_country CHAR(2) := COALESCE(NULLIF(UPPER(NEW.raw_user_meta_data->>'country_code'), ''), 'BO');
  v_curr public.oficio_currency := CASE v_country
    WHEN 'BO' THEN 'BOB'::public.oficio_currency
    WHEN 'MX' THEN 'MXN'::public.oficio_currency
    WHEN 'CO' THEN 'COP'::public.oficio_currency
    WHEN 'CL' THEN 'CLP'::public.oficio_currency
    WHEN 'PE' THEN 'PEN'::public.oficio_currency
    WHEN 'BR' THEN 'BRL'::public.oficio_currency
    WHEN 'UY' THEN 'UYU'::public.oficio_currency
    WHEN 'AR' THEN 'ARS'::public.oficio_currency
    ELSE 'USD'::public.oficio_currency
  END;
  v_name TEXT := COALESCE(
    NULLIF(NEW.raw_user_meta_data->>'full_name', ''),
    NULLIF(NEW.raw_user_meta_data->>'name', ''),
    split_part(COALESCE(NEW.email, 'usuario'), '@', 1)
  );
  v_onboarded BOOLEAN := (v_role_text IN ('client', 'specialist') AND NULLIF(NEW.raw_user_meta_data->>'country_code', '') IS NOT NULL);
  v_slug TEXT := lower(regexp_replace(v_name, '[^a-zA-Z0-9]+', '-', 'g')) || '-' || substr(NEW.id::text, 1, 6);
BEGIN
  INSERT INTO public.profiles (
    id, account_role, full_name, country_code, local_currency, avatar_url, onboarding_completed
  ) VALUES (
    NEW.id, v_role, v_name, v_country, v_curr, NEW.raw_user_meta_data->>'avatar_url', v_onboarded
  ) ON CONFLICT (id) DO NOTHING;

  IF v_role = 'specialist' AND v_onboarded THEN
    INSERT INTO public.specialist_profiles (user_id, public_slug, headline)
    VALUES (NEW.id, v_slug, 'Especialista en Oficio')
    ON CONFLICT (user_id) DO NOTHING;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
AFTER INSERT ON auth.users
FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- ============================================================================
-- RPCs ATÓMICAS DE NEGOCIO (Hitos, 6% Especialista y Reseñas 7 días)
-- ============================================================================

CREATE OR REPLACE FUNCTION public.accept_proposal_create_contract(p_proposal_id UUID)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_prop public.proposals%ROWTYPE;
  v_proj public.projects%ROWTYPE;
  v_client public.profiles%ROWTYPE;
  v_spec public.profiles%ROWTYPE;
  v_expected_currency public.oficio_currency;
  v_contract_id UUID;
BEGIN
  SELECT * INTO v_prop FROM public.proposals WHERE id = p_proposal_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Propuesta no encontrada.'; END IF;

  SELECT * INTO v_proj FROM public.projects WHERE id = v_prop.project_id FOR UPDATE;
  IF v_proj.client_id <> auth.uid() THEN RAISE EXCEPTION 'Solo el cliente dueño del proyecto puede aceptar propuestas.'; END IF;
  IF v_proj.status <> 'published' THEN RAISE EXCEPTION 'El proyecto ya no acepta propuestas.'; END IF;

  SELECT * INTO v_client FROM public.profiles WHERE id = v_proj.client_id;
  SELECT * INTO v_spec FROM public.profiles WHERE id = v_prop.specialist_id;

  -- Regla estricta de moneda: mismo país = local; distinto país = USD
  IF v_client.country_code = v_spec.country_code THEN
    v_expected_currency := v_client.local_currency;
  ELSE
    v_expected_currency := 'USD'::public.oficio_currency;
  END IF;

  UPDATE public.proposals SET status = 'accepted' WHERE id = v_prop.id;
  UPDATE public.proposals SET status = 'rejected' WHERE project_id = v_proj.id AND id <> v_prop.id AND status IN ('submitted', 'shortlisted');
  UPDATE public.projects SET status = 'in_progress', updated_at = NOW() WHERE id = v_proj.id;

  INSERT INTO public.contracts (
    project_id, proposal_id, client_id, specialist_id, currency, total_amount_minor, client_fee_bps, specialist_fee_bps
  ) VALUES (
    v_proj.id, v_prop.id, v_proj.client_id, v_prop.specialist_id, v_expected_currency, v_prop.total_amount_minor, 0, 600
  ) RETURNING id INTO v_contract_id;

  INSERT INTO public.milestones (contract_id, position, title, amount_minor, status)
  SELECT v_contract_id, pm.position, pm.title, pm.amount_minor, 'pending_fund'
  FROM public.proposal_milestones pm
  WHERE pm.proposal_id = v_prop.id
  ORDER BY pm.position;

  INSERT INTO public.conversations (project_id, contract_id, client_id, specialist_id)
  VALUES (v_proj.id, v_contract_id, v_proj.client_id, v_prop.specialist_id)
  ON CONFLICT (project_id, client_id, specialist_id)
  DO UPDATE SET contract_id = EXCLUDED.contract_id;

  RETURN v_contract_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.release_milestone_with_fee(p_milestone_id UUID)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_ms public.milestones%ROWTYPE;
  v_contract public.contracts%ROWTYPE;
  v_fee_minor BIGINT;
  v_net_minor BIGINT;
  v_remaining INTEGER;
BEGIN
  SELECT * INTO v_ms FROM public.milestones WHERE id = p_milestone_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Hito no encontrado.'; END IF;

  SELECT * INTO v_contract FROM public.contracts WHERE id = v_ms.contract_id FOR UPDATE;
  IF v_contract.client_id <> auth.uid() AND NOT public.is_current_user_admin() THEN
    RAISE EXCEPTION 'Solo el cliente del contrato puede aprobar y liberar el hito.';
  END IF;
  IF v_ms.status <> 'in_review' THEN
    RAISE EXCEPTION 'El hito debe estar en estado in_review para liberarse.';
  END IF;

  -- Comisión fija 6% (600 bps) descontada al especialista
  v_fee_minor := ROUND((v_ms.amount_minor::NUMERIC * v_contract.specialist_fee_bps) / 10000.0);
  v_net_minor := v_ms.amount_minor - v_fee_minor;

  INSERT INTO public.ledger_entries (contract_id, milestone_id, user_id, currency, account_type, direction, amount_minor, idempotency_key, memo)
  VALUES
    (v_contract.id, v_ms.id, v_contract.client_id, v_contract.currency, 'client_escrow', 'debit', v_ms.amount_minor, 'release_escrow_' || v_ms.id, 'Liberación de hito aprobado'),
    (v_contract.id, v_ms.id, v_contract.specialist_id, v_contract.currency, 'specialist_payable', 'credit', v_net_minor, 'release_spec_' || v_ms.id, 'Pago neto hito (94% tras comisión 6%)'),
    (v_contract.id, v_ms.id, NULL, v_contract.currency, 'platform_fee', 'credit', v_fee_minor, 'release_fee_' || v_ms.id, 'Comisión Oficio 6% al especialista');

  UPDATE public.milestones SET status = 'released', released_at = NOW() WHERE id = v_ms.id;

  SELECT COUNT(*) INTO v_remaining FROM public.milestones WHERE contract_id = v_contract.id AND status <> 'released';
  IF v_remaining = 0 THEN
    UPDATE public.contracts SET status = 'completed', completed_at = NOW() WHERE id = v_contract.id;
    UPDATE public.projects SET status = 'completed', updated_at = NOW() WHERE id = v_contract.project_id;
  END IF;

  RETURN TRUE;
END;
$$;

CREATE OR REPLACE FUNCTION public.publish_due_blind_reviews()
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_count INTEGER := 0;
BEGIN
  WITH ready_contracts AS (
    SELECT contract_id FROM public.reviews GROUP BY contract_id HAVING COUNT(*) >= 2
  ),
  updated AS (
    UPDATE public.reviews r
    SET is_published = TRUE, updated_at = NOW()
    WHERE r.is_published = FALSE
      AND (r.publish_after <= NOW() OR r.contract_id IN (SELECT contract_id FROM ready_contracts))
    RETURNING r.id
  )
  SELECT COUNT(*) INTO v_count FROM updated;

  RETURN v_count;
END;
$$;

-- ============================================================================
-- ROW LEVEL SECURITY (RLS) EN TODAS LAS TABLAS
-- ============================================================================
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.specialist_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.portfolio_cases ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.specialist_certificates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.project_suggested_milestones ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.proposals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.proposal_milestones ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.contracts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.milestones ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_intents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ledger_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.withdrawal_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.disputes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

-- Políticas esenciales
DROP POLICY IF EXISTS "profiles_select_public" ON public.profiles;
CREATE POLICY "profiles_select_public" ON public.profiles FOR SELECT USING (TRUE);
DROP POLICY IF EXISTS "profiles_insert_own" ON public.profiles;
CREATE POLICY "profiles_insert_own" ON public.profiles FOR INSERT WITH CHECK (auth.uid() = id);
DROP POLICY IF EXISTS "profiles_update_own" ON public.profiles;
CREATE POLICY "profiles_update_own" ON public.profiles FOR UPDATE USING (auth.uid() = id OR public.is_current_user_admin()) WITH CHECK (auth.uid() = id OR public.is_current_user_admin());

DROP POLICY IF EXISTS "specialist_profiles_select_public" ON public.specialist_profiles;
CREATE POLICY "specialist_profiles_select_public" ON public.specialist_profiles FOR SELECT USING (TRUE);
DROP POLICY IF EXISTS "specialist_profiles_write_own" ON public.specialist_profiles;
CREATE POLICY "specialist_profiles_write_own" ON public.specialist_profiles FOR ALL USING (auth.uid() = user_id OR public.is_current_user_admin());

DROP POLICY IF EXISTS "portfolio_cases_select_public" ON public.portfolio_cases;
CREATE POLICY "portfolio_cases_select_public" ON public.portfolio_cases FOR SELECT USING (TRUE);
DROP POLICY IF EXISTS "portfolio_cases_write_own" ON public.portfolio_cases;
CREATE POLICY "portfolio_cases_write_own" ON public.portfolio_cases FOR ALL USING (auth.uid() = specialist_id OR public.is_current_user_admin());

DROP POLICY IF EXISTS "certificates_select_public" ON public.specialist_certificates;
CREATE POLICY "certificates_select_public" ON public.specialist_certificates FOR SELECT USING (TRUE);
DROP POLICY IF EXISTS "certificates_write_own" ON public.specialist_certificates;
CREATE POLICY "certificates_write_own" ON public.specialist_certificates FOR ALL USING (auth.uid() = specialist_id OR public.is_current_user_admin());

DROP POLICY IF EXISTS "projects_select_published_or_owner" ON public.projects;
CREATE POLICY "projects_select_published_or_owner" ON public.projects FOR SELECT USING (status = 'published' OR client_id = auth.uid() OR public.is_current_user_admin());
DROP POLICY IF EXISTS "projects_write_client" ON public.projects;
CREATE POLICY "projects_write_client" ON public.projects FOR ALL USING (client_id = auth.uid() OR public.is_current_user_admin());

DROP POLICY IF EXISTS "suggested_ms_select" ON public.project_suggested_milestones;
CREATE POLICY "suggested_ms_select" ON public.project_suggested_milestones FOR SELECT USING (TRUE);
DROP POLICY IF EXISTS "suggested_ms_write" ON public.project_suggested_milestones;
CREATE POLICY "suggested_ms_write" ON public.project_suggested_milestones FOR ALL USING (
  EXISTS (SELECT 1 FROM public.projects p WHERE p.id = project_id AND p.client_id = auth.uid())
);

DROP POLICY IF EXISTS "proposals_select_parties" ON public.proposals;
CREATE POLICY "proposals_select_parties" ON public.proposals FOR SELECT USING (
  specialist_id = auth.uid()
  OR EXISTS (SELECT 1 FROM public.projects p WHERE p.id = project_id AND p.client_id = auth.uid())
  OR public.is_current_user_admin()
);
DROP POLICY IF EXISTS "proposals_insert_specialist" ON public.proposals;
CREATE POLICY "proposals_insert_specialist" ON public.proposals FOR INSERT WITH CHECK (specialist_id = auth.uid());

DROP POLICY IF EXISTS "proposal_ms_select" ON public.proposal_milestones;
CREATE POLICY "proposal_ms_select" ON public.proposal_milestones FOR SELECT USING (
  EXISTS (
    SELECT 1 FROM public.proposals pr
    JOIN public.projects p ON p.id = pr.project_id
    WHERE pr.id = proposal_id AND (pr.specialist_id = auth.uid() OR p.client_id = auth.uid() OR public.is_current_user_admin())
  )
);
DROP POLICY IF EXISTS "proposal_ms_insert" ON public.proposal_milestones;
CREATE POLICY "proposal_ms_insert" ON public.proposal_milestones FOR INSERT WITH CHECK (
  EXISTS (SELECT 1 FROM public.proposals pr WHERE pr.id = proposal_id AND pr.specialist_id = auth.uid())
);

DROP POLICY IF EXISTS "contracts_select_parties" ON public.contracts;
CREATE POLICY "contracts_select_parties" ON public.contracts FOR SELECT USING (client_id = auth.uid() OR specialist_id = auth.uid() OR public.is_current_user_admin());

DROP POLICY IF EXISTS "milestones_select_parties" ON public.milestones;
CREATE POLICY "milestones_select_parties" ON public.milestones FOR SELECT USING (
  EXISTS (SELECT 1 FROM public.contracts c WHERE c.id = contract_id AND (c.client_id = auth.uid() OR c.specialist_id = auth.uid() OR public.is_current_user_admin()))
);
DROP POLICY IF EXISTS "milestones_update_parties" ON public.milestones;
CREATE POLICY "milestones_update_parties" ON public.milestones FOR UPDATE USING (
  EXISTS (SELECT 1 FROM public.contracts c WHERE c.id = contract_id AND (c.client_id = auth.uid() OR c.specialist_id = auth.uid() OR public.is_current_user_admin()))
);

DROP POLICY IF EXISTS "payment_intents_parties" ON public.payment_intents;
CREATE POLICY "payment_intents_parties" ON public.payment_intents FOR ALL USING (client_id = auth.uid() OR public.is_current_user_admin());

DROP POLICY IF EXISTS "ledger_select_own" ON public.ledger_entries;
CREATE POLICY "ledger_select_own" ON public.ledger_entries FOR SELECT USING (user_id = auth.uid() OR public.is_current_user_admin());

DROP POLICY IF EXISTS "withdrawals_own" ON public.withdrawal_requests;
CREATE POLICY "withdrawals_own" ON public.withdrawal_requests FOR ALL USING (specialist_id = auth.uid() OR public.is_current_user_admin());

DROP POLICY IF EXISTS "disputes_parties" ON public.disputes;
CREATE POLICY "disputes_parties" ON public.disputes FOR ALL USING (
  EXISTS (SELECT 1 FROM public.contracts c WHERE c.id = contract_id AND (c.client_id = auth.uid() OR c.specialist_id = auth.uid() OR public.is_current_user_admin()))
);

DROP POLICY IF EXISTS "conversations_parties" ON public.conversations;
CREATE POLICY "conversations_parties" ON public.conversations FOR ALL USING (client_id = auth.uid() OR specialist_id = auth.uid() OR public.is_current_user_admin());

DROP POLICY IF EXISTS "messages_parties" ON public.messages;
CREATE POLICY "messages_parties" ON public.messages FOR ALL USING (
  EXISTS (SELECT 1 FROM public.conversations cv WHERE cv.id = conversation_id AND (cv.client_id = auth.uid() OR cv.specialist_id = auth.uid() OR public.is_current_user_admin()))
);

DROP POLICY IF EXISTS "notifications_own" ON public.notifications;
CREATE POLICY "notifications_own" ON public.notifications FOR ALL USING (user_id = auth.uid() OR public.is_current_user_admin());

DROP POLICY IF EXISTS "reviews_select" ON public.reviews;
CREATE POLICY "reviews_select" ON public.reviews FOR SELECT USING (is_published = TRUE OR reviewer_id = auth.uid() OR public.is_current_user_admin());
DROP POLICY IF EXISTS "reviews_write_own" ON public.reviews;
CREATE POLICY "reviews_write_own" ON public.reviews FOR INSERT WITH CHECK (reviewer_id = auth.uid());
DROP POLICY IF EXISTS "reviews_update_claim" ON public.reviews;
CREATE POLICY "reviews_update_claim" ON public.reviews FOR UPDATE USING (
  public.is_current_user_admin() OR (reviewer_id = auth.uid() AND edit_unlocked_until IS NOT NULL AND edit_unlocked_until > NOW())
);

DROP POLICY IF EXISTS "audit_logs_admin_only" ON public.audit_logs;
CREATE POLICY "audit_logs_admin_only" ON public.audit_logs FOR ALL USING (public.is_current_user_admin());

-- ============================================================================
-- STORAGE BUCKETS + REALTIME
-- ============================================================================
INSERT INTO storage.buckets (id, name, public)
VALUES
  ('avatars', 'avatars', TRUE),
  ('deliverables', 'deliverables', FALSE),
  ('payment-proofs', 'payment-proofs', FALSE),
  ('certificates', 'certificates', FALSE)
ON CONFLICT (id) DO NOTHING;

DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.messages;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.notifications;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
`;

writeFile("supabase/migrations/001_oficio_core.sql", sqlMigration);

// 3. .env.local.example limpio para alura-job-alt
const envExample = `# Credenciales de tu proyecto propio en Supabase (alura-job-alt)
NEXT_PUBLIC_SUPABASE_URL=https://TU-PROJECT-REF.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=TU-ANON-OR-PUBLISHABLE-KEY
SUPABASE_SERVICE_ROLE_KEY=TU-SERVICE-ROLE-OR-SECRET-KEY

# URL base de la aplicación (en Vercel cámbiala a tu dominio https://...)
NEXT_PUBLIC_APP_URL=http://localhost:3000

# Adaptador dual de pagos: activa el pago simulado (mock) junto a QR / transferencia local
NEXT_PUBLIC_ENABLE_MOCK_PAYMENTS=true

# Secreto para el cron de publicación de reseñas ciegas (7 días)
CRON_SECRET=cambia-este-secreto-en-produccion
`;
writeFile(".env.local.example", envExample);

// 4. lib/currencies.ts (9 monedas LATAM + USD + cálculo 6% especialista)
const currenciesTs = `export type OficioCurrency = "USD" | "BOB" | "MXN" | "COP" | "CLP" | "PEN" | "BRL" | "UYU" | "ARS";

export interface CountryCurrencyOption {
  countryCode: string;
  countryName: string;
  currency: OficioCurrency;
  symbol: string;
  decimals: number;
}

export const LATAM_COUNTRIES: CountryCurrencyOption[] = [
  { countryCode: "BO", countryName: "Bolivia", currency: "BOB", symbol: "Bs ", decimals: 2 },
  { countryCode: "MX", countryName: "México", currency: "MXN", symbol: "MX$ ", decimals: 2 },
  { countryCode: "CO", countryName: "Colombia", currency: "COP", symbol: "COP$ ", decimals: 0 },
  { countryCode: "CL", countryName: "Chile", currency: "CLP", symbol: "CLP$ ", decimals: 0 },
  { countryCode: "PE", countryName: "Perú", currency: "PEN", symbol: "S/ ", decimals: 2 },
  { countryCode: "BR", countryName: "Brasil", currency: "BRL", symbol: "R$ ", decimals: 2 },
  { countryCode: "UY", countryName: "Uruguay", currency: "UYU", symbol: "$U ", decimals: 2 },
  { countryCode: "AR", countryName: "Argentina", currency: "ARS", symbol: "ARS$ ", decimals: 0 },
];

export const CURRENCY_META: Record<OficioCurrency, { symbol: string; decimals: number; label: string }> = {
  USD: { symbol: "US$ ", decimals: 2, label: "Dólar estadounidense (USD)" },
  BOB: { symbol: "Bs ", decimals: 2, label: "Boliviano (BOB)" },
  MXN: { symbol: "MX$ ", decimals: 2, label: "Peso mexicano (MXN)" },
  COP: { symbol: "COP$ ", decimals: 0, label: "Peso colombiano (COP)" },
  CLP: { symbol: "CLP$ ", decimals: 0, label: "Peso chileno (CLP)" },
  PEN: { symbol: "S/ ", decimals: 2, label: "Sol peruano (PEN)" },
  BRL: { symbol: "R$ ", decimals: 2, label: "Real brasileño (BRL)" },
  UYU: { symbol: "$U ", decimals: 2, label: "Peso uruguayo (UYU)" },
  ARS: { symbol: "ARS$ ", decimals: 0, label: "Peso argentino (ARS)" },
};

export function getCurrencyForCountry(countryCode: string): OficioCurrency {
  const found = LATAM_COUNTRIES.find((c) => c.countryCode === countryCode.toUpperCase());
  return found ? found.currency : "USD";
}

/**
 * Regla de Oficio:
 * - Si cliente y especialista son del mismo país -> SOLO moneda local.
 * - Si son de países distintos -> USD.
 */
export function resolveContractCurrency(clientCountry: string, specialistCountry: string): OficioCurrency {
  if (clientCountry.toUpperCase() === specialistCountry.toUpperCase()) {
    return getCurrencyForCountry(clientCountry);
  }
  return "USD";
}

/**
 * Comisión fija de Oficio: 0% cliente / 6% (600 bps) descontado al especialista al liberar el hito.
 */
export const SPECIALIST_FEE_BPS = 600;

export function calculateMilestoneBreakdownMinor(grossMinor: number) {
  const feeMinor = Math.round((grossMinor * SPECIALIST_FEE_BPS) / 10000);
  const specialistNetMinor = grossMinor - feeMinor;
  return {
    clientDepositMinor: grossMinor,
    platformFeeMinor: feeMinor,
    specialistNetMinor,
  };
}

export function formatMinorMoney(amountMinor: number, currency: OficioCurrency): string {
  const meta = CURRENCY_META[currency] || CURRENCY_META.USD;
  const major = amountMinor / 100;
  return (
    meta.symbol +
    major.toLocaleString("es-BO", {
      minimumFractionDigits: meta.decimals,
      maximumFractionDigits: meta.decimals,
    })
  );
}
`;
writeFile(path.join(baseRoot, "lib/currencies.ts"), currenciesTs);

// 5. Helpers de Supabase (client, server, middleware)
const supabaseClientTs = `import { createBrowserClient } from "@supabase/ssr";

export function isSupabaseConfigured(): boolean {
  return Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL &&
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY &&
    !process.env.NEXT_PUBLIC_SUPABASE_URL.includes("TU-PROJECT-REF")
  );
}

export function createClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL || "";
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "";
  return createBrowserClient(url, anonKey);
}
`;
writeFile(path.join(baseRoot, "lib/supabase/client.ts"), supabaseClientTs);

const supabaseServerTs = `import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";

export function isSupabaseServerConfigured(): boolean {
  return Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL &&
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY &&
    !process.env.NEXT_PUBLIC_SUPABASE_URL.includes("TU-PROJECT-REF")
  );
}

export async function createServerSupabaseClient() {
  const cookieStore = await cookies();
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL || "";
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "";

  return createServerClient(url, anonKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => {
            cookieStore.set(name, value, options);
          });
        } catch {
          // Server Component read-only cookie context
        }
      },
    },
  });
}
`;
writeFile(path.join(baseRoot, "lib/supabase/server.ts"), supabaseServerTs);

const supabaseMiddlewareTs = `import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

const PROTECTED_PREFIXES = ["/panel", "/admin", "/completar-perfil"];

export async function updateSession(request: NextRequest) {
  let supabaseResponse = NextResponse.next({ request });

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey || url.includes("TU-PROJECT-REF")) {
    return supabaseResponse;
  }

  const supabase = createServerClient(url, anonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        supabaseResponse = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) =>
          supabaseResponse.cookies.set(name, value, options)
        );
      },
    },
  });

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const pathname = request.nextUrl.pathname;
  const isProtected = PROTECTED_PREFIXES.some((prefix) => pathname.startsWith(prefix));

  if (isProtected && !user) {
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = "/acceso";
    loginUrl.searchParams.set("next", pathname);
    return NextResponse.redirect(loginUrl);
  }

  return supabaseResponse;
}
`;
writeFile(path.join(baseRoot, "lib/supabase/middleware.ts"), supabaseMiddlewareTs);

const rootMiddlewareTs = `import type { NextRequest } from "next/server";
import { updateSession } from "${hasSrcApp ? "@/lib/supabase/middleware" : "./lib/supabase/middleware"}";

export async function middleware(request: NextRequest) {
  return updateSession(request);
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|images/|.*\\\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
`;
writeFile(path.join(baseRoot, "middleware.ts"), rootMiddlewareTs);

// 6. Auth callback route (Google OAuth + confirmación de correo — usa cookies de NextRequest)
const authCallbackRouteTs = `import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const next = searchParams.get("next");

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL || "";
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "";

  if (!code || !url || !anonKey) {
    return NextResponse.redirect(\`\${origin}/acceso?error=auth_callback\`);
  }

  let redirectTo = \`\${origin}/completar-perfil\`;
  const cookiesToApply: Array<{ name: string; value: string; options?: Record<string, unknown> }> = [];

  const supabase = createServerClient(url, anonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach((c) => cookiesToApply.push(c));
      },
    },
  });

  const { error } = await supabase.auth.exchangeCodeForSession(code);

  if (!error) {
    const { data: { user } } = await supabase.auth.getUser();
    if (user) {
      const { data: profile } = await supabase
        .from("profiles")
        .select("account_role, is_admin, onboarding_completed")
        .eq("id", user.id)
        .single();

      if (!profile || !profile.onboarding_completed) {
        redirectTo = \`\${origin}/completar-perfil\`;
      } else if (next && next.startsWith("/")) {
        redirectTo = \`\${origin}\${next}\`;
      } else if (profile.is_admin) {
        redirectTo = \`\${origin}/admin\`;
      } else {
        redirectTo = \`\${origin}\${profile.account_role === "client" ? "/panel/cliente" : "/panel/especialista"}\`;
      }
    }
  } else {
    redirectTo = \`\${origin}/acceso?error=auth_callback\`;
  }

  const response = NextResponse.redirect(redirectTo);
  cookiesToApply.forEach(({ name, value, options }) => {
    response.cookies.set(name, value, options);
  });
  return response;
}
`;
writeFile(path.join(appRoot, "auth/callback/route.ts"), authCallbackRouteTs);

// 7. Pantalla /acceso (Correo/Contraseña + Google OAuth + Rol exclusivo + País)
const authPageClientTsx = `"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState, FormEvent } from "react";
import { Header } from "./Header";
import { useOficioThemeAndToast } from "../lib/use-oficio-ui";
import { LATAM_COUNTRIES, getCurrencyForCountry } from "../lib/currencies";
import { createClient, isSupabaseConfigured } from "../lib/supabase/client";

export function AuthPageClient() {
  const { theme, toggleTheme } = useOficioThemeAndToast();
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialTab = searchParams.get("modo") === "registro" ? "register" : "login";

  const [mode, setMode] = useState<"login" | "register">(initialTab);
  const [accountRole, setAccountRole] = useState<"specialist" | "client">("specialist");
  const [fullName, setFullName] = useState("");
  const [countryCode, setCountryCode] = useState("BO");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(
    searchParams.get("error") ? "No se pudo completar el acceso. Intenta nuevamente." : null
  );
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  const configured = isSupabaseConfigured();
  const selectedCurrency = getCurrencyForCountry(countryCode);

  async function handleGoogleAuth() {
    setErrorMsg(null);
    if (!configured) {
      setErrorMsg("Configura NEXT_PUBLIC_SUPABASE_URL y NEXT_PUBLIC_SUPABASE_ANON_KEY en tu archivo .env.local.");
      return;
    }
    setLoading(true);
    const supabase = createClient();
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo: \`\${window.location.origin}/auth/callback\`,
      },
    });
    if (error) {
      setErrorMsg(error.message);
      setLoading(false);
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);

    if (!configured) {
      setErrorMsg("Falta configurar tus credenciales de Supabase en .env.local (revisa .env.local.example).");
      return;
    }

    setLoading(true);
    const supabase = createClient();

    try {
      if (mode === "login") {
        const { data, error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;

        if (data.user) {
          const { data: profile } = await supabase
            .from("profiles")
            .select("account_role, is_admin, onboarding_completed")
            .eq("id", data.user.id)
            .single();

          if (!profile || !profile.onboarding_completed) {
            router.push("/completar-perfil");
          } else if (profile.is_admin) {
            router.push("/admin");
          } else {
            router.push(profile.account_role === "client" ? "/panel/cliente" : "/panel/especialista");
          }
          router.refresh();
        }
      } else {
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            emailRedirectTo: \`\${window.location.origin}/auth/callback\`,
            data: {
              full_name: fullName.trim(),
              account_role: accountRole,
              country_code: countryCode,
            },
          },
        });
        if (error) throw error;

        if (data.session) {
          router.push(accountRole === "client" ? "/panel/cliente" : "/panel/especialista");
          router.refresh();
        } else {
          setInfoMsg("Cuenta creada. Revisa tu correo para confirmar el enlace de Supabase y acceder a tu panel.");
        }
      }
    } catch (err: unknown) {
      setErrorMsg((err as { message?: string })?.message || "Ocurrió un error al autenticar.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      <Header theme={theme} onToggleTheme={toggleTheme} />
      <main id="inicio" className="auth-shell">
        <div className="container auth-grid">
          <section className="auth-intro">
            <h1 className="auth-heading">
              {mode === "login" ? "Ingresa a tu panel en Oficio" : "Crea tu cuenta exclusiva en Oficio"}
            </h1>
            <p className="auth-lead">
              Trabajo por hitos con escrow verificado en moneda local para proyectos de tu país y en USD para proyectos internacionales.
            </p>
            <ul className="auth-bullets">
              <li><strong>Cuenta exclusiva:</strong> eliges Especialista o Cliente al registrarte.</li>
              <li><strong>Comisión transparente:</strong> 0% para clientes y 6% fijo al especialista al liberar cada hito.</li>
              <li><strong>Hitos fondeados uno a uno:</strong> claridad total desde el primer entregable.</li>
            </ul>
            {!configured && (
              <div className="auth-alert auth-alert-warn" role="status">
                Entorno local sin claves de Supabase todavía. Copia <code>.env.local.example</code> a <code>.env.local</code> y pega tus claves del proyecto <strong>alura-job-alt</strong>.
              </div>
            )}
          </section>

          <section className="auth-card" aria-label="Formulario de acceso">
            <div className="auth-tabs" role="tablist">
              <button
                type="button"
                role="tab"
                aria-selected={mode === "login"}
                className={\`auth-tab \${mode === "login" ? "is-active" : ""}\`}
                onClick={() => { setMode("login"); setErrorMsg(null); setInfoMsg(null); }}
              >
                Iniciar sesión
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === "register"}
                className={\`auth-tab \${mode === "register" ? "is-active" : ""}\`}
                onClick={() => { setMode("register"); setErrorMsg(null); setInfoMsg(null); }}
              >
                Crear cuenta
              </button>
            </div>

            <button
              type="button"
              className="btn-google-oauth"
              onClick={handleGoogleAuth}
              disabled={loading}
            >
              <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
                <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
                <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
                <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z"/>
                <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/>
              </svg>
              <span>Continuar con Google</span>
            </button>

            <div className="auth-divider"><span>o con tu correo electrónico</span></div>

            {errorMsg && <div className="auth-alert auth-alert-error" role="alert">{errorMsg}</div>}
            {infoMsg && <div className="auth-alert auth-alert-ok" role="status">{infoMsg}</div>}

            <form onSubmit={handleSubmit} className="auth-form">
              {mode === "register" && (
                <>
                  <div className="auth-field">
                    <span className="auth-label">Tipo de cuenta (exclusivo)</span>
                    <div className="role-selector-grid">
                      <button
                        type="button"
                        className={\`role-option-card \${accountRole === "specialist" ? "is-selected" : ""}\`}
                        onClick={() => setAccountRole("specialist")}
                      >
                        <strong>Especialista</strong>
                        <span>Postula a proyectos, cobra hitos y gestiona tu portafolio.</span>
                      </button>
                      <button
                        type="button"
                        className={\`role-option-card \${accountRole === "client" ? "is-selected" : ""}\`}
                        onClick={() => setAccountRole("client")}
                      >
                        <strong>Cliente</strong>
                        <span>Publica proyectos, compara propuestas y fondea hitos.</span>
                      </button>
                    </div>
                  </div>

                  <div className="auth-field">
                    <label className="auth-label" htmlFor="authFullName">Nombre completo</label>
                    <input
                      id="authFullName"
                      type="text"
                      required
                      className="auth-input"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Ej. Camila Morales"
                    />
                  </div>

                  <div className="auth-field">
                    <label className="auth-label" htmlFor="authCountry">País (asigna tu moneda local)</label>
                    <select
                      id="authCountry"
                      className="auth-input"
                      value={countryCode}
                      onChange={(e) => setCountryCode(e.target.value)}
                    >
                      {LATAM_COUNTRIES.map((c) => (
                        <option key={c.countryCode} value={c.countryCode}>
                          {c.countryName} ({c.currency})
                        </option>
                      ))}
                    </select>
                    <small className="auth-hint">
                      Proyectos dentro de tu país operarán en <strong>{selectedCurrency}</strong>; proyectos con otros países en <strong>USD</strong>.
                    </small>
                  </div>
                </>
              )}

              <div className="auth-field">
                <label className="auth-label" htmlFor="authEmail">Correo electrónico</label>
                <input
                  id="authEmail"
                  type="email"
                  required
                  autoComplete="email"
                  className="auth-input"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="tu@correo.com"
                />
              </div>

              <div className="auth-field">
                <label className="auth-label" htmlFor="authPassword">Contraseña</label>
                <div className="password-input-wrap">
                  <input
                    id="authPassword"
                    type={showPassword ? "text" : "password"}
                    required
                    minLength={6}
                    autoComplete={mode === "login" ? "current-password" : "new-password"}
                    className="auth-input password-input"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Mínimo 6 caracteres"
                  />
                  <button
                    type="button"
                    className="password-toggle-btn"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? "Ocultar contraseña" : "Mostrar contraseña"}
                    aria-pressed={showPassword}
                  >
                    {showPassword ? (
                      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94" />
                        <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19" />
                        <line x1="1" y1="1" x2="23" y2="23" />
                      </svg>
                    ) : (
                      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                        <circle cx="12" cy="12" r="3" />
                      </svg>
                    )}
                  </button>
                </div>
              </div>

              <button type="submit" className="btn btn-primary auth-submit" disabled={loading}>
                {loading
                  ? "Procesando..."
                  : mode === "login"
                  ? "Entrar a mi panel"
                  : "Crear cuenta en Oficio"}
              </button>
            </form>

            <p className="auth-foot-note">
              <Link href="/">← Volver al inicio de Oficio</Link>
            </p>
          </section>
        </div>
      </main>
    </>
  );
}
`;
writeFile(path.join(baseRoot, "components/AuthPageClient.tsx"), authPageClientTsx);

const accesoPageTsx = `import { Suspense } from "react";
import { AuthPageClient } from "${hasSrcApp ? "@/components/AuthPageClient" : "../../components/AuthPageClient"}";

export const metadata = {
  title: "Acceso | Oficio",
  description: "Inicia sesión o crea tu cuenta exclusiva de Especialista o Cliente en Oficio.",
};

export default function AccesoPage() {
  return (
    <Suspense fallback={<div className="container" style={{ padding: "4rem 1rem" }}>Cargando acceso...</div>}>
      <AuthPageClient />
    </Suspense>
  );
}
`;
writeFile(path.join(appRoot, "acceso/page.tsx"), accesoPageTsx);

// 8. Pantalla /completar-perfil (onboarding seguro sin depender de next/headers cookies)
const onboardingClientTsx = `"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, FormEvent } from "react";
import { Header } from "./Header";
import { useOficioThemeAndToast } from "../lib/use-oficio-ui";
import { LATAM_COUNTRIES, getCurrencyForCountry } from "../lib/currencies";
import { createClient, isSupabaseConfigured } from "../lib/supabase/client";

export function OnboardingClient() {
  const { theme, toggleTheme } = useOficioThemeAndToast();
  const router = useRouter();
  const [checking, setChecking] = useState(true);
  const [accountRole, setAccountRole] = useState<"specialist" | "client">("specialist");
  const [fullName, setFullName] = useState("");
  const [countryCode, setCountryCode] = useState("BO");
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    async function load() {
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
      const { data: profile } = await supabase
        .from("profiles")
        .select("full_name, account_role, country_code, onboarding_completed, is_admin")
        .eq("id", user.id)
        .maybeSingle();

      if (!active) return;

      if (profile?.onboarding_completed) {
        if (profile.is_admin) router.replace("/admin");
        else router.replace(profile.account_role === "client" ? "/panel/cliente" : "/panel/especialista");
        return;
      }

      setFullName(profile?.full_name || user.user_metadata?.full_name || user.user_metadata?.name || "");
      if (profile?.account_role === "client" || profile?.account_role === "specialist") {
        setAccountRole(profile.account_role);
      }
      if (profile?.country_code) setCountryCode(profile.country_code);
      setChecking(false);
    }
    load();
    return () => { active = false; };
  }, [router]);

  async function handleComplete(e: FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setLoading(true);
    const supabase = createClient();

    try {
      const { data: userData } = await supabase.auth.getUser();
      if (!userData.user) {
        router.push("/acceso");
        return;
      }

      const localCurrency = getCurrencyForCountry(countryCode);
      const { data: existing } = await supabase
        .from("profiles")
        .select("id")
        .eq("id", userData.user.id)
        .maybeSingle();

      const payload = {
        account_role: accountRole,
        full_name: fullName.trim(),
        country_code: countryCode,
        local_currency: localCurrency,
        onboarding_completed: true,
      };

      const { error } = existing
        ? await supabase.from("profiles").update(payload).eq("id", userData.user.id)
        : await supabase.from("profiles").insert({ id: userData.user.id, ...payload });

      if (error) throw error;

      if (accountRole === "specialist") {
        const slugBase = fullName.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-") || "especialista";
        await supabase.from("specialist_profiles").upsert(
          {
            user_id: userData.user.id,
            public_slug: \`\${slugBase}-\${userData.user.id.slice(0, 6)}\`,
            headline: "Especialista en Oficio",
          },
          { onConflict: "user_id" }
        );
      }

      router.push(accountRole === "client" ? "/panel/cliente" : "/panel/especialista");
      router.refresh();
    } catch (err: unknown) {
      setErrorMsg((err as { message?: string })?.message || "No se pudo guardar tu perfil.");
      setLoading(false);
    }
  }

  return (
    <>
      <Header theme={theme} onToggleTheme={toggleTheme} />
      <main id="inicio" className="auth-shell">
        <div className="container" style={{ maxWidth: "580px" }}>
          <section className="auth-card">
            {checking ? (
              <p className="auth-lead">Verificando tu sesión...</p>
            ) : (
              <>
                <h1 className="auth-heading" style={{ fontSize: "1.6rem", marginBottom: "0.4rem" }}>
                  Completa tu cuenta en Oficio
                </h1>
                <p className="auth-lead" style={{ marginBottom: "1.25rem" }}>
                  Elige tu tipo de cuenta exclusivo y tu país para configurar tu moneda local.
                </p>
                {errorMsg && <div className="auth-alert auth-alert-error" role="alert">{errorMsg}</div>}
                <form onSubmit={handleComplete} className="auth-form">
                  <div className="auth-field">
                    <span className="auth-label">Tipo de cuenta (no intercambiable después)</span>
                    <div className="role-selector-grid">
                      <button
                        type="button"
                        className={\`role-option-card \${accountRole === "specialist" ? "is-selected" : ""}\`}
                        onClick={() => setAccountRole("specialist")}
                      >
                        <strong>Especialista</strong>
                        <span>Ofrece tu trabajo por hitos y cobra de forma segura.</span>
                      </button>
                      <button
                        type="button"
                        className={\`role-option-card \${accountRole === "client" ? "is-selected" : ""}\`}
                        onClick={() => setAccountRole("client")}
                      >
                        <strong>Cliente</strong>
                        <span>Publica proyectos y aprueba entregas hito por hito.</span>
                      </button>
                    </div>
                  </div>

                  <div className="auth-field">
                    <label className="auth-label" htmlFor="onbName">Nombre completo</label>
                    <input
                      id="onbName"
                      type="text"
                      required
                      className="auth-input"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                    />
                  </div>

                  <div className="auth-field">
                    <label className="auth-label" htmlFor="onbCountry">País</label>
                    <select
                      id="onbCountry"
                      className="auth-input"
                      value={countryCode}
                      onChange={(e) => setCountryCode(e.target.value)}
                    >
                      {LATAM_COUNTRIES.map((c) => (
                        <option key={c.countryCode} value={c.countryCode}>
                          {c.countryName} ({c.currency})
                        </option>
                      ))}
                    </select>
                  </div>

                  <button type="submit" className="btn btn-primary auth-submit" disabled={loading}>
                    {loading ? "Guardando..." : "Ir a mi panel"}
                  </button>
                </form>
              </>
            )}
          </section>
        </div>
      </main>
    </>
  );
}
`;
writeFile(path.join(baseRoot, "components/OnboardingClient.tsx"), onboardingClientTsx);

const completarPerfilPageTsx = `import { OnboardingClient } from "${hasSrcApp ? "@/components/OnboardingClient" : "../../components/OnboardingClient"}";

export const dynamic = "force-dynamic";

export default function CompletarPerfilPage() {
  return <OnboardingClient />;
}
`;
writeFile(path.join(appRoot, "completar-perfil/page.tsx"), completarPerfilPageTsx);

// 9. Rutas base protegidas de Fase 5A (usan cliente de navegador sincronizado con middleware, 0 errores requestAsyncStorage)
const signOutBtnTsx = `"use client";

import { useRouter } from "next/navigation";
import { createClient } from "../lib/supabase/client";

export function SignOutButton() {
  const router = useRouter();
  async function handleSignOut() {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.push("/acceso");
    router.refresh();
  }
  return (
    <button type="button" className="btn btn-ghost" onClick={handleSignOut}>
      Cerrar sesión
    </button>
  );
}
`;
writeFile(path.join(baseRoot, "components/SignOutButton.tsx"), signOutBtnTsx);

const panelGuardClientTsx = `"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Header } from "./Header";
import { SignOutButton } from "./SignOutButton";
import { useOficioThemeAndToast } from "../lib/use-oficio-ui";
import { createClient, isSupabaseConfigured } from "../lib/supabase/client";

interface ProfileRow {
  full_name: string;
  account_role: "client" | "specialist";
  country_code: string;
  local_currency: string;
  is_admin: boolean;
  onboarding_completed: boolean;
}

export function PanelGuardClient({ expected }: { expected: "specialist" | "client" | "admin" }) {
  const { theme, toggleTheme } = useOficioThemeAndToast();
  const router = useRouter();
  const [profile, setProfile] = useState<ProfileRow | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    async function check() {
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
      const { data } = await supabase
        .from("profiles")
        .select("full_name, account_role, country_code, local_currency, is_admin, onboarding_completed")
        .eq("id", user.id)
        .maybeSingle();

      if (!active) return;

      if (!data || !data.onboarding_completed) {
        router.replace("/completar-perfil");
        return;
      }
      if (expected === "admin" && !data.is_admin) {
        router.replace(data.account_role === "client" ? "/panel/cliente" : "/panel/especialista");
        return;
      }
      if (expected === "specialist" && data.account_role !== "specialist") {
        router.replace("/panel/cliente");
        return;
      }
      if (expected === "client" && data.account_role !== "client") {
        router.replace("/panel/especialista");
        return;
      }

      setProfile(data as ProfileRow);
      setLoading(false);
    }
    check();
    return () => { active = false; };
  }, [expected, router]);

  const title =
    expected === "admin"
      ? "Consola /admin conectada"
      : expected === "client"
      ? "Panel Cliente conectado"
      : "Panel Especialista conectado";

  const nextNote =
    expected === "admin"
      ? "En la Fase 5D conectaremos aquí los 5 módulos operativos: Pagos QR, Retiros, Disputas y Reseñas, Verificaciones y Auditoría."
      : expected === "client"
      ? "En la Fase 5C activaremos aquí el Dashboard de Cliente, Mis Proyectos (3 pestañas), Propuestas y Escrow."
      : "En la Fase 5B activaremos aquí todas las vistas del Dashboard de Especialista, Mensajes y Portafolio/Cursos.";

  return (
    <>
      <Header theme={theme} onToggleTheme={toggleTheme} />
      <main id="inicio" className="container" style={{ padding: "3rem 1rem", maxWidth: "820px" }}>
        <div className="auth-card">
          {loading || !profile ? (
            <p className="auth-lead">Cargando tu sesión de Oficio...</p>
          ) : (
            <>
              <h1 className="auth-heading" style={{ fontSize: "1.7rem" }}>{title}</h1>
              <p className="auth-lead" style={{ margin: "0.5rem 0 1.25rem" }}>
                Sesión activa en Supabase para <strong>{profile.full_name}</strong> · País: <strong>{profile.country_code}</strong> · Moneda local: <strong>{profile.local_currency}</strong> (y USD internacional).
              </p>
              <p style={{ color: "var(--text-secondary)", marginBottom: "1.5rem" }}>{nextNote}</p>
              <div style={{ display: "flex", gap: "0.75rem", flexWrap: "wrap" }}>
                <Link href="/" className="btn btn-primary">Volver al inicio</Link>
                <SignOutButton />
              </div>
            </>
          )}
        </div>
      </main>
    </>
  );
}
`;
writeFile(path.join(baseRoot, "components/PanelGuardClient.tsx"), panelGuardClientTsx);

const panelEspecialistaPageTsx = `import { PanelGuardClient } from "${hasSrcApp ? "@/components/PanelGuardClient" : "../../../components/PanelGuardClient"}";
export const dynamic = "force-dynamic";
export default function PanelEspecialistaPage() {
  return <PanelGuardClient expected="specialist" />;
}
`;
writeFile(path.join(appRoot, "panel/especialista/page.tsx"), panelEspecialistaPageTsx);

const panelClientePageTsx = `import { PanelGuardClient } from "${hasSrcApp ? "@/components/PanelGuardClient" : "../../../components/PanelGuardClient"}";
export const dynamic = "force-dynamic";
export default function PanelClientePage() {
  return <PanelGuardClient expected="client" />;
}
`;
writeFile(path.join(appRoot, "panel/cliente/page.tsx"), panelClientePageTsx);

const adminPageTsx = `import { PanelGuardClient } from "${hasSrcApp ? "@/components/PanelGuardClient" : "../../components/PanelGuardClient"}";
export const dynamic = "force-dynamic";
export default function AdminPage() {
  return <PanelGuardClient expected="admin" />;
}
`;
writeFile(path.join(appRoot, "admin/page.tsx"), adminPageTsx);

// 10. Actualizar Header.tsx para enlazar "Iniciar sesión" directo a /acceso
const headerPath = path.join(cwd, baseRoot, "components/Header.tsx");
if (fs.existsSync(headerPath)) {
  let headerSrc = fs.readFileSync(headerPath, "utf8");
  const oldDesktopBtn = `{onOpenModal ? (
            <button type="button" className="btn btn-ghost" onClick={() => onOpenModal("login")}>
              Iniciar sesión
            </button>
          ) : (
            <Link href="/#inicio" className="btn btn-ghost">
              Inicio
            </Link>
          )}`;
  const newDesktopBtn = `<Link href="/acceso" className="btn btn-ghost" aria-current={pathname === "/acceso" ? "page" : undefined}>
            Iniciar sesión
          </Link>`;
  if (headerSrc.includes(oldDesktopBtn)) {
    headerSrc = headerSrc.replace(oldDesktopBtn, newDesktopBtn);
  }
  const oldMobileBtn = `{onOpenModal && (
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => {
                  setMenuOpen(false);
                  onOpenModal("login");
                }}
              >
                Iniciar sesión
              </button>
            )}`;
  const newMobileBtn = `<Link href="/acceso" className="btn btn-secondary" onClick={() => setMenuOpen(false)}>
              Iniciar sesión
            </Link>`;
  if (headerSrc.includes(oldMobileBtn)) {
    headerSrc = headerSrc.replace(oldMobileBtn, newMobileBtn);
  }
  fs.writeFileSync(headerPath, headerSrc, "utf8");
  console.log(`  ✓ ${path.join(baseRoot, "components/Header.tsx")} (botón Iniciar sesión enlazado a /acceso)`);
}

// 11. Agregar estilos de Fase 5A en globals.css (sin duplicar)
const globalsPath = path.join(cwd, appRoot, "globals.css");
if (fs.existsSync(globalsPath)) {
  let css = fs.readFileSync(globalsPath, "utf8");
  if (!css.includes(".password-input-wrap")) {
    const pwdCss = `
.password-input-wrap {
  position: relative;
  display: flex;
  align-items: center;
}
.password-input {
  padding-right: 3rem;
}
.password-toggle-btn {
  position: absolute;
  right: 2px;
  width: 44px;
  height: 44px;
  border: none;
  background: transparent;
  color: var(--text-secondary);
  display: grid;
  place-items: center;
  border-radius: 9px;
  cursor: pointer;
}
.password-toggle-btn:hover {
  color: var(--azure-deep);
  background: var(--azure-soft);
}
`;
    css += pwdCss;
    fs.writeFileSync(globalsPath, css, "utf8");
    console.log(`  ✓ ${path.join(appRoot, "globals.css")} (estilos de mostrar/ocultar contraseña añadidos)`);
  }
  if (!css.includes("/* === FASE 5A: AUTH & ONBOARDING === */")) {
    const authCss = `

/* === FASE 5A: AUTH & ONBOARDING === */
.auth-shell {
  padding: clamp(2.5rem, 4vw, 4.5rem) 0;
  min-height: calc(100vh - 80px);
}
.auth-grid {
  display: grid;
  grid-template-columns: 1.05fr 1fr;
  gap: clamp(1.5rem, 3vw, 3rem);
  align-items: start;
}
.auth-heading {
  font-family: var(--font-display, "Bricolage Grotesque", sans-serif);
  font-size: clamp(1.85rem, 1.4rem + 1.5vw, 2.6rem);
  line-height: 1.12;
  letter-spacing: -0.025em;
  color: var(--text-primary);
}
.auth-lead {
  font-size: 1rem;
  color: var(--text-secondary);
  line-height: 1.6;
  margin-top: 0.85rem;
}
.auth-bullets {
  margin-top: 1.5rem;
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  list-style: none;
  padding: 0;
  color: var(--text-secondary);
}
.auth-bullets li {
  padding-left: 1.1rem;
  position: relative;
  line-height: 1.5;
}
.auth-bullets li::before {
  content: "";
  position: absolute;
  left: 0;
  top: 0.55rem;
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--cta-bg, #ff6700);
}
.auth-card {
  background: var(--bg-surface);
  border: 1px solid var(--border-subtle);
  border-radius: 18px;
  padding: clamp(1.4rem, 2.5vw, 2rem);
  box-shadow: 0 12px 30px rgba(11, 31, 58, 0.08);
}
.auth-tabs {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 6px;
  background: var(--bg-subtle);
  padding: 4px;
  border-radius: 12px;
  margin-bottom: 1.25rem;
}
.auth-tab {
  min-height: 44px;
  border: none;
  border-radius: 9px;
  background: transparent;
  color: var(--text-secondary);
  font-weight: 600;
  cursor: pointer;
}
.auth-tab.is-active {
  background: var(--bg-surface);
  color: var(--azure-deep);
  box-shadow: 0 2px 6px rgba(11, 31, 58, 0.08);
}
.btn-google-oauth {
  width: 100%;
  min-height: 46px;
  border-radius: 11px;
  border: 1px solid var(--border-default);
  background: var(--bg-surface);
  color: var(--text-primary);
  font-weight: 600;
  font-size: 0.94rem;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 10px;
  cursor: pointer;
  transition: background-color 150ms ease, border-color 150ms ease;
}
.btn-google-oauth:hover {
  background: var(--azure-soft);
  border-color: var(--azure-mid);
}
.auth-divider {
  display: flex;
  align-items: center;
  gap: 10px;
  margin: 1.15rem 0;
  font-size: 0.8rem;
  color: var(--text-secondary);
}
.auth-divider::before,
.auth-divider::after {
  content: "";
  flex: 1;
  height: 1px;
  background: var(--border-subtle);
}
.auth-form {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}
.auth-field {
  display: flex;
  flex-direction: column;
  gap: 0.4rem;
}
.auth-label {
  font-size: 0.84rem;
  font-weight: 600;
  color: var(--text-secondary);
}
.auth-input {
  width: 100%;
  min-height: 44px;
  padding: 0.6rem 0.85rem;
  border-radius: 10px;
  border: 1px solid var(--border-default);
  background: var(--bg-canvas);
  color: var(--text-primary);
  font-size: 0.94rem;
}
.auth-hint {
  font-size: 0.78rem;
  color: var(--text-secondary);
}
.role-selector-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 10px;
}
.role-option-card {
  text-align: left;
  padding: 0.85rem;
  min-height: 44px;
  border-radius: 12px;
  border: 1.5px solid var(--border-default);
  background: var(--bg-canvas);
  color: var(--text-primary);
  display: flex;
  flex-direction: column;
  gap: 4px;
  cursor: pointer;
}
.role-option-card span {
  font-size: 0.78rem;
  color: var(--text-secondary);
  line-height: 1.35;
}
.role-option-card.is-selected {
  border-color: var(--azure-deep);
  background: var(--azure-soft);
}
.auth-submit {
  width: 100%;
  min-height: 46px;
  margin-top: 0.25rem;
}
.auth-alert {
  padding: 0.85rem 1rem;
  border-radius: 10px;
  font-size: 0.86rem;
  margin-bottom: 1rem;
  line-height: 1.45;
}
.auth-alert-error {
  background: rgba(190, 24, 24, 0.12);
  color: #b91c1c;
  border: 1px solid rgba(190, 24, 24, 0.25);
}
[data-theme="dark"] .auth-alert-error { color: #fca5a5; }
.auth-alert-ok {
  background: rgba(16, 128, 72, 0.12);
  color: #0f6e3f;
  border: 1px solid rgba(16, 128, 72, 0.25);
}
[data-theme="dark"] .auth-alert-ok { color: #6ee7a8; }
.auth-alert-warn {
  margin-top: 1.25rem;
  background: var(--pumpkin-soft);
  color: var(--text-primary);
  border: 1px solid var(--border-subtle);
}
.auth-foot-note {
  margin-top: 1.25rem;
  text-align: center;
  font-size: 0.86rem;
}
.auth-foot-note a {
  color: var(--azure-deep);
  text-decoration: none;
  font-weight: 600;
}
@media (max-width: 860px) {
  .auth-grid { grid-template-columns: 1fr; }
}
@media (max-width: 480px) {
  .role-selector-grid { grid-template-columns: 1fr; }
}
`;
    fs.writeFileSync(globalsPath, css + authCss, "utf8");
    console.log(`  ✓ ${path.join(appRoot, "globals.css")} (estilos de Fase 5A añadidos)`);
  }
}

console.log(`
Fase 5A aplicada con éxito.
Siguientes pasos:
1) Instala las 3 dependencias mínimas:
   npm install @supabase/supabase-js @supabase/ssr zod
2) Copia .env.local.example a .env.local y pega tus 3 claves de Supabase (proyecto alura-job-alt).
3) Abre el SQL Editor en Supabase, pega el contenido de supabase/migrations/001_oficio_core.sql y ejecútalo (Run).
4) Inicia el servidor con: npm run dev y prueba http://localhost:3000/acceso
`);