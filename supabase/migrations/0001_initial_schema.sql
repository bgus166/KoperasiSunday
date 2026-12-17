-- ============================================================================
-- Koperasi Sunday v2 — Initial PostgreSQL Schema
-- Jalankan di Supabase SQL Editor atau via `supabase db push`
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ----------------------------------------------------------------------------
-- 1. Helper Trigger Function: updated_at
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

-- ----------------------------------------------------------------------------
-- 2. Master Departemen
-- ----------------------------------------------------------------------------
CREATE TABLE public.departments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL UNIQUE,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- ----------------------------------------------------------------------------
-- 3. Role & Pengurus (RBAC)
-- ----------------------------------------------------------------------------
CREATE TABLE public.admin_roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL UNIQUE,
  name text NOT NULL,
  description text NOT NULL DEFAULT '',
  permissions text[] NOT NULL DEFAULT '{}',
  is_system boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.admin_users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  auth_user_id uuid UNIQUE REFERENCES auth.users(id) ON DELETE SET NULL,
  username text NOT NULL UNIQUE,
  full_name text NOT NULL,
  role_id uuid NOT NULL REFERENCES public.admin_roles(id) ON DELETE RESTRICT,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_admin_users_role_id ON public.admin_users(role_id);
CREATE INDEX idx_admin_users_auth_user_id ON public.admin_users(auth_user_id);

CREATE TRIGGER trg_admin_users_updated_at
  BEFORE UPDATE ON public.admin_users
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 4. Anggota Koperasi & Rekening Bank
-- ----------------------------------------------------------------------------
CREATE TABLE public.members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  auth_user_id uuid UNIQUE REFERENCES auth.users(id) ON DELETE SET NULL,
  member_code text NOT NULL UNIQUE,
  username text NOT NULL UNIQUE,
  full_name text NOT NULL,
  department_id uuid NOT NULL REFERENCES public.departments(id) ON DELETE RESTRICT,
  join_date date NOT NULL,
  whatsapp_number text,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive')),
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_members_department_id ON public.members(department_id);
CREATE INDEX idx_members_auth_user_id ON public.members(auth_user_id);
CREATE INDEX idx_members_status ON public.members(status);

CREATE TRIGGER trg_members_updated_at
  BEFORE UPDATE ON public.members
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE public.member_bank_accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  member_id uuid NOT NULL REFERENCES public.members(id) ON DELETE CASCADE,
  bank_name text NOT NULL,
  account_number text NOT NULL,
  account_holder_name text NOT NULL,
  is_primary boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_member_bank_accounts_member_id ON public.member_bank_accounts(member_id);

CREATE TRIGGER trg_member_bank_accounts_updated_at
  BEFORE UPDATE ON public.member_bank_accounts
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 5. Pengajuan Pinjaman (User -> Approver -> Finance)
-- ----------------------------------------------------------------------------
CREATE TABLE public.loan_applications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  application_code text NOT NULL UNIQUE,
  member_id uuid NOT NULL REFERENCES public.members(id) ON DELETE RESTRICT,
  bank_account_id uuid NOT NULL REFERENCES public.member_bank_accounts(id) ON DELETE RESTRICT,
  bank_name_snapshot text NOT NULL,
  account_number_snapshot text NOT NULL,
  account_holder_snapshot text NOT NULL,
  requested_amount bigint NOT NULL CHECK (requested_amount > 0),
  tenor_months integer NOT NULL CHECK (tenor_months > 0),
  interest_rate_pct numeric(5, 2) NOT NULL CHECK (interest_rate_pct >= 0),
  total_interest_amount bigint NOT NULL CHECK (total_interest_amount >= 0),
  total_repayment_amount bigint NOT NULL CHECK (total_repayment_amount > 0),
  monthly_installment bigint NOT NULL CHECK (monthly_installment > 0),
  reason text,
  payroll_consent boolean NOT NULL DEFAULT false CHECK (payroll_consent = true),
  has_active_loan_warning boolean NOT NULL DEFAULT false,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'transferred', 'rejected')),
  reviewed_by uuid REFERENCES public.admin_users(id) ON DELETE SET NULL,
  reviewed_at timestamptz,
  rejection_reason text,
  transferred_by uuid REFERENCES public.admin_users(id) ON DELETE SET NULL,
  transferred_at timestamptz,
  transfer_reference text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_loan_applications_member_id ON public.loan_applications(member_id);
CREATE INDEX idx_loan_applications_bank_account_id ON public.loan_applications(bank_account_id);
CREATE INDEX idx_loan_applications_status ON public.loan_applications(status);

CREATE TRIGGER trg_loan_applications_updated_at
  BEFORE UPDATE ON public.loan_applications
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 6. Pinjaman Aktif & Lunas
-- ----------------------------------------------------------------------------
CREATE TABLE public.loans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  loan_code text NOT NULL UNIQUE,
  application_id uuid UNIQUE REFERENCES public.loan_applications(id) ON DELETE SET NULL,
  member_id uuid NOT NULL REFERENCES public.members(id) ON DELETE RESTRICT,
  loan_date date NOT NULL DEFAULT CURRENT_DATE,
  principal_amount bigint NOT NULL CHECK (principal_amount > 0),
  interest_rate_pct numeric(5, 2) NOT NULL CHECK (interest_rate_pct >= 0),
  total_repayment_amount bigint NOT NULL CHECK (total_repayment_amount > 0),
  term_months integer NOT NULL CHECK (term_months > 0),
  paid_installments_count integer NOT NULL DEFAULT 0 CHECK (paid_installments_count >= 0),
  monthly_installment bigint NOT NULL CHECK (monthly_installment > 0),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'paid_off')),
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_loans_member_id ON public.loans(member_id);
CREATE INDEX idx_loans_status ON public.loans(status);

CREATE TRIGGER trg_loans_updated_at
  BEFORE UPDATE ON public.loans
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 7. Periode Potongan Gaji & Transaksi (Simpanan + Cicilan)
-- ----------------------------------------------------------------------------
CREATE TABLE public.payroll_periods (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  period_key text NOT NULL UNIQUE CHECK (period_key ~ '^\d{4}-\d{2}$'),
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'finalized')),
  total_members integer NOT NULL DEFAULT 0,
  total_savings_amount bigint NOT NULL DEFAULT 0,
  total_installments_amount bigint NOT NULL DEFAULT 0,
  finalized_by uuid REFERENCES public.admin_users(id) ON DELETE SET NULL,
  finalized_at timestamptz,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TRIGGER trg_payroll_periods_updated_at
  BEFORE UPDATE ON public.payroll_periods
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE public.transactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  period_id uuid NOT NULL REFERENCES public.payroll_periods(id) ON DELETE CASCADE,
  member_id uuid NOT NULL REFERENCES public.members(id) ON DELETE RESTRICT,
  loan_id uuid REFERENCES public.loans(id) ON DELETE RESTRICT,
  transaction_type text NOT NULL CHECK (transaction_type IN ('principal_savings', 'mandatory_savings', 'loan_installment')),
  installment_no integer,
  amount bigint NOT NULL CHECK (amount >= 0),
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'finalized', 'voided')),
  notes text,
  created_by uuid REFERENCES public.admin_users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_transactions_period_id ON public.transactions(period_id);
CREATE INDEX idx_transactions_member_id ON public.transactions(member_id);
CREATE INDEX idx_transactions_loan_id ON public.transactions(loan_id);
CREATE INDEX idx_transactions_status ON public.transactions(status);

-- ----------------------------------------------------------------------------
-- 8. Pengaturan Koperasi & Audit Log
-- ----------------------------------------------------------------------------
CREATE TABLE public.cooperative_settings (
  key text PRIMARY KEY,
  value jsonb NOT NULL,
  description text NOT NULL DEFAULT '',
  updated_by uuid REFERENCES public.admin_users(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.activity_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_user_id uuid,
  actor_role text NOT NULL,
  action text NOT NULL,
  entity_type text NOT NULL,
  entity_id text NOT NULL,
  summary text NOT NULL,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_activity_logs_created_at ON public.activity_logs(created_at DESC);

-- ----------------------------------------------------------------------------
-- 9. Business Rules Triggers (Bank Lock & Auto-Create Loan on Transfer)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.guard_locked_bank_account()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
DECLARE
  v_bank_id uuid := COALESCE(OLD.id, NEW.id);
  v_is_locked boolean;
BEGIN
  SELECT EXISTS (
    SELECT 1
    FROM public.loan_applications la
    LEFT JOIN public.loans l ON l.application_id = la.id
    WHERE la.bank_account_id = v_bank_id
      AND (
        la.status IN ('pending', 'approved')
        OR (la.status = 'transferred' AND l.status = 'active')
      )
  ) INTO v_is_locked;

  IF v_is_locked THEN
    RAISE EXCEPTION 'Rekening bank tidak dapat diubah atau dihapus karena sedang digunakan pada pengajuan atau pinjaman aktif.';
  END IF;

  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_guard_locked_bank_account
  BEFORE UPDATE OR DELETE ON public.member_bank_accounts
  FOR EACH ROW EXECUTE FUNCTION public.guard_locked_bank_account();

CREATE OR REPLACE FUNCTION public.create_loan_when_transferred()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
DECLARE
  v_loan_code text;
BEGIN
  IF NEW.status = 'transferred' AND OLD.status = 'approved' THEN
    v_loan_code := 'LN-' || to_char(COALESCE(NEW.transferred_at, now()), 'YYYYMM') || '-' || upper(substr(replace(NEW.id::text, '-', ''), 1, 6));

    INSERT INTO public.loans (
      loan_code,
      application_id,
      member_id,
      loan_date,
      principal_amount,
      interest_rate_pct,
      total_repayment_amount,
      term_months,
      paid_installments_count,
      monthly_installment,
      status,
      notes
    ) VALUES (
      v_loan_code,
      NEW.id,
      NEW.member_id,
      COALESCE(NEW.transferred_at::date, CURRENT_DATE),
      NEW.requested_amount,
      NEW.interest_rate_pct,
      NEW.total_repayment_amount,
      NEW.tenor_months,
      0,
      NEW.monthly_installment,
      'active',
      NEW.reason
    )
    ON CONFLICT (application_id) DO NOTHING;
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_create_loan_when_transferred
  AFTER UPDATE OF status ON public.loan_applications
  FOR EACH ROW EXECUTE FUNCTION public.create_loan_when_transferred();

-- ----------------------------------------------------------------------------
-- 10. Seed Initial Data (4 Preset Roles & Default Cooperative Settings)
-- ----------------------------------------------------------------------------
INSERT INTO public.admin_roles (code, name, description, permissions, is_system)
VALUES
  (
    'super_admin',
    'Super Admin',
    'Akses penuh ke seluruh pengaturan, role, anggota, pinjaman, dan potongan gaji.',
    ARRAY[
      'dashboard.view',
      'members.view',
      'members.manage',
      'members.reset_password',
      'applications.view',
      'applications.approve',
      'applications.transfer',
      'loans.view',
      'payroll.view',
      'payroll.finalize',
      'reports.export',
      'settings.manage',
      'roles.manage'
    ],
    true
  ),
  (
    'approver',
    'Approver',
    'Meninjau serta menyetujui atau menolak pengajuan pinjaman anggota.',
    ARRAY[
      'dashboard.view',
      'members.view',
      'applications.view',
      'applications.approve',
      'loans.view',
      'payroll.view',
      'reports.export'
    ],
    true
  ),
  (
    'finance',
    'Finance / Bendahara',
    'Memproses pencairan transfer pengajuan dan finalisasi potongan gaji bulanan.',
    ARRAY[
      'dashboard.view',
      'members.view',
      'applications.view',
      'applications.transfer',
      'loans.view',
      'payroll.view',
      'payroll.finalize',
      'reports.export'
    ],
    true
  ),
  (
    'viewer',
    'Viewer / HRD',
    'Akses baca (view-only) untuk memantau pengajuan, pinjaman berjalan, dan ekspor potongan gaji HRD.',
    ARRAY[
      'dashboard.view',
      'members.view',
      'applications.view',
      'loans.view',
      'payroll.view',
      'reports.export'
    ],
    true
  )
ON CONFLICT (code) DO NOTHING;

INSERT INTO public.cooperative_settings (key, value, description)
VALUES
  ('cooperative_name', '"Koperasi Sunday"'::jsonb, 'Nama koperasi yang tampil di aplikasi dan laporan'),
  ('monthly_mandatory_savings', '20000'::jsonb, 'Nominal iuran simpanan wajib bulanan (IDR)'),
  ('principal_savings_default', '100000'::jsonb, 'Nominal simpanan pokok anggota baru (IDR)'),
  ('loan_interest_rate_pct', '8'::jsonb, 'Persentase bunga flat per pinjaman (%)'),
  ('max_loan_amount', '10000000'::jsonb, 'Batas maksimal pengajuan pinjaman (IDR)'),
  ('available_tenors', '[3, 6, 10, 12]'::jsonb, 'Pilihan tenor cicilan dalam bulan')
ON CONFLICT (key) DO NOTHING;
