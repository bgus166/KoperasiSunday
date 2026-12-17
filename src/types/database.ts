export type MemberStatus = 'active' | 'inactive';

export type LoanApplicationStatus = 'pending' | 'approved' | 'transferred' | 'rejected';

export type LoanStatus = 'active' | 'paid_off';

export type PayrollPeriodStatus = 'draft' | 'finalized';

export type TransactionType = 'principal_savings' | 'mandatory_savings' | 'loan_installment';

export type TransactionStatus = 'draft' | 'finalized' | 'voided';

export type AdminRoleCode = 'super_admin' | 'approver' | 'finance' | 'viewer' | string;

export type AdminPermission =
  | 'dashboard.view'
  | 'members.view'
  | 'members.manage'
  | 'members.reset_password'
  | 'applications.view'
  | 'applications.approve'
  | 'applications.transfer'
  | 'loans.view'
  | 'payroll.view'
  | 'payroll.finalize'
  | 'reports.export'
  | 'settings.manage'
  | 'roles.manage';

export interface Department {
  id: string;
  name: string;
  is_active: boolean;
  created_at: string;
}

export interface Member {
  id: string;
  auth_user_id: string | null;
  member_code: string;
  username: string;
  full_name: string;
  department_id: string;
  join_date: string;
  whatsapp_number: string | null;
  status: MemberStatus;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface MemberBankAccount {
  id: string;
  member_id: string;
  bank_name: string;
  account_number: string;
  account_holder_name: string;
  is_primary: boolean;
  created_at: string;
  updated_at: string;
}

export interface LoanApplication {
  id: string;
  application_code: string;
  member_id: string;
  bank_account_id: string;
  bank_name_snapshot: string;
  account_number_snapshot: string;
  account_holder_snapshot: string;
  requested_amount: number;
  tenor_months: number;
  interest_rate_pct: number;
  total_interest_amount: number;
  total_repayment_amount: number;
  monthly_installment: number;
  reason: string | null;
  payroll_consent: boolean;
  has_active_loan_warning: boolean;
  status: LoanApplicationStatus;
  reviewed_by: string | null;
  reviewed_at: string | null;
  rejection_reason: string | null;
  transferred_by: string | null;
  transferred_at: string | null;
  transfer_reference: string | null;
  created_at: string;
  updated_at: string;
}

export interface Loan {
  id: string;
  loan_code: string;
  application_id: string | null;
  member_id: string;
  loan_date: string;
  principal_amount: number;
  interest_rate_pct: number;
  total_repayment_amount: number;
  term_months: number;
  paid_installments_count: number;
  monthly_installment: number;
  status: LoanStatus;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface AdminRole {
  id: string;
  code: AdminRoleCode;
  name: string;
  permissions: AdminPermission[];
  is_system: boolean;
  created_at: string;
}

export interface AdminUser {
  id: string;
  auth_user_id: string | null;
  username: string;
  full_name: string;
  role_id: string;
  status: MemberStatus;
  created_at: string;
}

export interface CooperativeSettingsMap {
  cooperative_name: string;
  monthly_mandatory_savings: number;
  principal_savings_default: number;
  loan_interest_rate_pct: number;
  max_loan_amount: number;
  available_tenors: number[];
}
