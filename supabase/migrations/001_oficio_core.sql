-- ============================================================================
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
