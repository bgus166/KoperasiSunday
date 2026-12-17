-- ============================================================================
-- Koperasi Sunday v2 — Row Level Security (RLS) & Private Permission Helpers
-- Mengikuti Supabase Security Best Practices:
--   - Tidak pernah mengandalkan user_metadata untuk otorisasi
--   - Helper SECURITY DEFINER diletakkan di schema `private` (tidak terekspos Data API)
--   - Menggunakan `(select auth.uid())` dan `TO authenticated`
-- ============================================================================

CREATE SCHEMA IF NOT EXISTS private;
REVOKE ALL ON SCHEMA private FROM PUBLIC;
GRANT USAGE ON SCHEMA private TO authenticated;

-- Helper: ID member yang sedang login (hanya jika status active)
CREATE OR REPLACE FUNCTION private.current_member_id()
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT id
  FROM public.members
  WHERE auth_user_id = (SELECT auth.uid())
    AND status = 'active'
  LIMIT 1;
$$;

-- Helper: Cek apakah user saat ini adalah pengurus aktif
CREATE OR REPLACE FUNCTION private.is_active_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.admin_users au
    WHERE au.auth_user_id = (SELECT auth.uid())
      AND au.status = 'active'
  );
$$;

-- Helper: Cek permission spesifik pada role pengurus aktif
CREATE OR REPLACE FUNCTION private.has_admin_permission(required_perm text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.admin_users au
    JOIN public.admin_roles ar ON ar.id = au.role_id
    WHERE au.auth_user_id = (SELECT auth.uid())
      AND au.status = 'active'
      AND required_perm = ANY(ar.permissions)
  );
$$;

REVOKE ALL ON FUNCTION private.current_member_id() FROM PUBLIC;
REVOKE ALL ON FUNCTION private.is_active_admin() FROM PUBLIC;
REVOKE ALL ON FUNCTION private.has_admin_permission(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION private.current_member_id() TO authenticated;
GRANT EXECUTE ON FUNCTION private.is_active_admin() TO authenticated;
GRANT EXECUTE ON FUNCTION private.has_admin_permission(text) TO authenticated;

-- ----------------------------------------------------------------------------
-- Cabut akses publik `anon` (Zero Data Exposure)
-- ----------------------------------------------------------------------------
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO authenticated;

-- Aktifkan RLS pada semua tabel
ALTER TABLE public.departments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.member_bank_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.loan_applications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.loans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payroll_periods ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cooperative_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.activity_logs ENABLE ROW LEVEL SECURITY;

-- ----------------------------------------------------------------------------
-- 1. departments
-- ----------------------------------------------------------------------------
CREATE POLICY "departments_select_authenticated"
  ON public.departments FOR SELECT
  TO authenticated
  USING (private.current_member_id() IS NOT NULL OR private.is_active_admin());

CREATE POLICY "departments_manage_admin"
  ON public.departments FOR ALL
  TO authenticated
  USING (private.has_admin_permission('settings.manage'))
  WITH CHECK (private.has_admin_permission('settings.manage'));

-- ----------------------------------------------------------------------------
-- 2. admin_roles & admin_users
-- ----------------------------------------------------------------------------
CREATE POLICY "admin_roles_select_admin"
  ON public.admin_roles FOR SELECT
  TO authenticated
  USING (private.is_active_admin());

CREATE POLICY "admin_roles_manage_super"
  ON public.admin_roles FOR ALL
  TO authenticated
  USING (private.has_admin_permission('roles.manage'))
  WITH CHECK (private.has_admin_permission('roles.manage'));

CREATE POLICY "admin_users_select_self_or_manager"
  ON public.admin_users FOR SELECT
  TO authenticated
  USING (
    auth_user_id = (SELECT auth.uid())
    OR private.has_admin_permission('roles.manage')
    OR private.is_active_admin()
  );

CREATE POLICY "admin_users_manage_super"
  ON public.admin_users FOR ALL
  TO authenticated
  USING (private.has_admin_permission('roles.manage'))
  WITH CHECK (private.has_admin_permission('roles.manage'));

-- ----------------------------------------------------------------------------
-- 3. members
-- ----------------------------------------------------------------------------
CREATE POLICY "members_select_own_or_admin"
  ON public.members FOR SELECT
  TO authenticated
  USING (
    id = private.current_member_id()
    OR private.has_admin_permission('members.view')
  );

CREATE POLICY "members_update_own_whatsapp"
  ON public.members FOR UPDATE
  TO authenticated
  USING (id = private.current_member_id())
  WITH CHECK (id = private.current_member_id());

CREATE POLICY "members_manage_admin"
  ON public.members FOR ALL
  TO authenticated
  USING (private.has_admin_permission('members.manage'))
  WITH CHECK (private.has_admin_permission('members.manage'));

-- ----------------------------------------------------------------------------
-- 4. member_bank_accounts
-- ----------------------------------------------------------------------------
CREATE POLICY "bank_accounts_select_own_or_admin"
  ON public.member_bank_accounts FOR SELECT
  TO authenticated
  USING (
    member_id = private.current_member_id()
    OR private.has_admin_permission('members.view')
    OR private.has_admin_permission('applications.view')
  );

CREATE POLICY "bank_accounts_insert_own"
  ON public.member_bank_accounts FOR INSERT
  TO authenticated
  WITH CHECK (member_id = private.current_member_id());

CREATE POLICY "bank_accounts_update_own"
  ON public.member_bank_accounts FOR UPDATE
  TO authenticated
  USING (member_id = private.current_member_id())
  WITH CHECK (member_id = private.current_member_id());

CREATE POLICY "bank_accounts_delete_own"
  ON public.member_bank_accounts FOR DELETE
  TO authenticated
  USING (member_id = private.current_member_id());

-- ----------------------------------------------------------------------------
-- 5. loan_applications
-- ----------------------------------------------------------------------------
CREATE POLICY "loan_applications_select_own_or_admin"
  ON public.loan_applications FOR SELECT
  TO authenticated
  USING (
    member_id = private.current_member_id()
    OR private.has_admin_permission('applications.view')
  );

CREATE POLICY "loan_applications_insert_own"
  ON public.loan_applications FOR INSERT
  TO authenticated
  WITH CHECK (
    member_id = private.current_member_id()
    AND status = 'pending'
  );

CREATE POLICY "loan_applications_update_approver_or_finance"
  ON public.loan_applications FOR UPDATE
  TO authenticated
  USING (
    private.has_admin_permission('applications.approve')
    OR private.has_admin_permission('applications.transfer')
  )
  WITH CHECK (
    (status IN ('approved', 'rejected', 'pending') AND private.has_admin_permission('applications.approve'))
    OR (status IN ('transferred', 'rejected', 'pending') AND private.has_admin_permission('applications.transfer'))
  );

-- ----------------------------------------------------------------------------
-- 6. loans
-- ----------------------------------------------------------------------------
CREATE POLICY "loans_select_own_or_admin"
  ON public.loans FOR SELECT
  TO authenticated
  USING (
    member_id = private.current_member_id()
    OR private.has_admin_permission('loans.view')
  );

CREATE POLICY "loans_manage_finance"
  ON public.loans FOR ALL
  TO authenticated
  USING (
    private.has_admin_permission('applications.transfer')
    OR private.has_admin_permission('payroll.finalize')
  )
  WITH CHECK (
    private.has_admin_permission('applications.transfer')
    OR private.has_admin_permission('payroll.finalize')
  );

-- ----------------------------------------------------------------------------
-- 7. payroll_periods & transactions
-- ----------------------------------------------------------------------------
CREATE POLICY "payroll_periods_select_admin"
  ON public.payroll_periods FOR SELECT
  TO authenticated
  USING (private.has_admin_permission('payroll.view'));

CREATE POLICY "payroll_periods_manage_finance"
  ON public.payroll_periods FOR ALL
  TO authenticated
  USING (private.has_admin_permission('payroll.finalize'))
  WITH CHECK (private.has_admin_permission('payroll.finalize'));

CREATE POLICY "transactions_select_own_or_admin"
  ON public.transactions FOR SELECT
  TO authenticated
  USING (
    member_id = private.current_member_id()
    OR private.has_admin_permission('payroll.view')
  );

CREATE POLICY "transactions_manage_finance"
  ON public.transactions FOR ALL
  TO authenticated
  USING (private.has_admin_permission('payroll.finalize'))
  WITH CHECK (private.has_admin_permission('payroll.finalize'));

-- ----------------------------------------------------------------------------
-- 8. cooperative_settings & activity_logs
-- ----------------------------------------------------------------------------
CREATE POLICY "settings_select_authenticated"
  ON public.cooperative_settings FOR SELECT
  TO authenticated
  USING (private.current_member_id() IS NOT NULL OR private.is_active_admin());

CREATE POLICY "settings_manage_super"
  ON public.cooperative_settings FOR ALL
  TO authenticated
  USING (private.has_admin_permission('settings.manage'))
  WITH CHECK (private.has_admin_permission('settings.manage'));

CREATE POLICY "activity_logs_select_admin"
  ON public.activity_logs FOR SELECT
  TO authenticated
  USING (private.is_active_admin());

CREATE POLICY "activity_logs_insert_admin"
  ON public.activity_logs FOR INSERT
  TO authenticated
  WITH CHECK (private.is_active_admin());
