export type UserRole = 'admin' | 'clerk';

export type MemberStatus = 'active' | 'inactive';

export type LoanStatus = 'active' | 'paid_off' | 'nearing_completion' | 'restructured' | 'defaulted';

export type PeriodStatus = 'draft' | 'reviewed' | 'finalized';

export type TransactionStatus = 'draft' | 'reviewed' | 'finalized' | 'voided';

export type TransactionType = 'principal_savings' | 'mandatory_savings' | 'loan_installment' | string;

export type RepaymentRule = 'unspecified' | 'principal_only' | 'flat_interest';

export type BalanceReconciliationStatus = 'reconciled' | 'needs_review' | 'mismatch';

export interface Member {
  member_id: string;
  name: string;
  payroll_department: string;
  status: MemberStatus;
  join_date: string; // YYYY-MM-DD or ''
  notes: string;
}

export interface Loan {
  loan_id: string;
  member_id: string;
  loan_date: string; // YYYY-MM-DD
  loan_amount: number;
  term_months: number;
  installment_per_period: number;
  current_installment_no: number;
  status: LoanStatus;
  opening_balance: number;
  outstanding_balance: number | null; // null if unspecified & not provided
  repayment_rule: RepaymentRule;
  balance_reconciliation_status: BalanceReconciliationStatus;
  source_outstanding_balance: number | null;
  notes: string;
  last_updated: string; // ISO timestamp
}

export interface LoanWithDetails extends Loan {
  member_name: string;
  payroll_department: string;
  total_paid: number;
  recorded_installments_count: number;
  expected_balance: number | null;
  reconciliation_message: string;
  validation_flags: string[];
  remaining_installments: number | null;
  is_nearing_completion: boolean;
}

export interface Transaction {
  transaction_id: string;
  period: string; // YYYY-MM
  date: string; // YYYY-MM-DD
  member_id: string;
  loan_id: string; // '' when not a loan installment
  transaction_type: TransactionType;
  installment_no: number | null;
  amount: number;
  status: TransactionStatus;
  is_correction: boolean;
  correction_of_id: string;
  correction_reason: string;
  import_batch_id: string;
  notes: string;
  created_at: string;
  created_by: string;
}

export interface TransactionWithDetails extends Transaction {
  member_name: string;
  payroll_department: string;
  loan_label?: string;
}

export interface SettingRow {
  setting_key: string;
  category: string;
  value: string;
  description: string;
  updated_at: string;
  updated_by: string;
}

export interface CooperativeSettings {
  cooperative_name: string;
  currency_code: string;
  principal_savings_default: number;
  mandatory_savings_default: number;
  payroll_departments: string[];
  transaction_types: Array<{ code: string; label: string; requires_loan: boolean }>;
  period_default_status: PeriodStatus;
  loan_calculation_rule: RepaymentRule;
  loan_interest_rate_pct: number | null;
  loan_admin_fee_flat: number | null;
  nearing_completion_threshold: number;
}

export interface PeriodRecord {
  period: string; // YYYY-MM
  status: PeriodStatus;
  reviewed_by: string;
  reviewed_at: string;
  finalized_by: string;
  finalized_at: string;
  notes: string;
}

export interface ActivityLogEntry {
  log_id: string;
  user: string;
  role: string;
  action: string;
  entity: string;
  record_id: string;
  timestamp: string;
  change_summary: string;
}

export interface ImportBatch {
  batch_id: string;
  filename: string;
  sheet_name: string;
  period: string;
  imported_at: string;
  imported_by: string;
  total_rows: number;
  imported_count: number;
  flagged_count: number;
  status: 'committed' | 'partial_flagged';
  column_mapping_json: string;
  raw_payload_json: string;
}

export interface UserAccount {
  user_id: string;
  username: string;
  full_name: string;
  role: UserRole;
  status: 'active' | 'inactive';
  created_at: string;
}

export interface DashboardSummary {
  filters: {
    month: number | null;
    year: number | null;
    period: string | null;
    department: string;
    status: string;
  };
  kpis: {
    total_deductions: number;
    total_principal_savings: number;
    total_mandatory_savings: number;
    total_savings: number;
    total_loan_installments: number;
    total_outstanding_loan_balance: number;
    unreconciled_loan_count: number;
    active_members_count: number;
    active_loans_count: number;
    nearing_completion_loans_count: number;
    transaction_count: number;
  };
  period_status: PeriodStatus | null;
  monthly_trend: Array<{
    period: string;
    label: string;
    principal_savings: number;
    mandatory_savings: number;
    loan_installments: number;
    total: number;
  }>;
  department_comparison: Array<{
    department: string;
    principal_savings: number;
    mandatory_savings: number;
    loan_installments: number;
    total: number;
    member_count: number;
  }>;
  attention_items: Array<{
    id: string;
    severity: 'error' | 'warning' | 'info';
    category: 'unreconciled_balance' | 'balance_mismatch' | 'installment_issue' | 'nearing_completion' | 'missing_data';
    title: string;
    detail: string;
    member_id: string;
    member_name: string;
    loan_id?: string;
    amount?: number | null;
  }>;
  available_periods: string[];
  available_departments: string[];
  has_data: boolean;
}

export interface ImportColumnMapping {
  member_id?: string;
  name?: string;
  payroll_department?: string;
  date?: string;
  principal_savings?: string;
  mandatory_savings?: string;
  loan_installment?: string;
  loan_id?: string;
  loan_date?: string;
  loan_amount?: string;
  term_months?: string;
  installment_no?: string;
  outstanding_balance?: string;
  notes?: string;
}

export interface ImportValidationIssue {
  row_index: number; // 1-based Excel row index
  severity: 'error' | 'warning';
  field: string;
  code: string;
  message: string;
}

export interface ImportPreviewRow {
  row_index: number;
  selected: boolean;
  raw: Record<string, unknown>;
  parsed: {
    member_id: string | null;
    matched_member_id: string | null;
    member_match_type: 'existing_id' | 'existing_name' | 'new_member' | 'duplicate_in_file' | 'name_suffix_loan';
    name: string;
    base_name: string;
    name_loan_suffix: string | null;
    payroll_department: string;
    date: string;
    principal_savings: number;
    mandatory_savings: number;
    loan_installment: number;
    loan_id: string | null;
    loan_date: string;
    loan_amount: number | null;
    term_months: number | null;
    installment_no: number | null;
    outstanding_balance: number | null;
    notes: string;
  };
  validation_status: 'valid' | 'warning' | 'error';
  issues: ImportValidationIssue[];
}

export interface ImportValidationResult {
  filename: string;
  sheet_name: string;
  period: string;
  total_rows: number;
  selected_rows: number;
  valid_rows: number;
  warning_rows: number;
  error_rows: number;
  new_members_count: number;
  linked_members_count: number;
  loans_to_create_count: number;
  transactions_to_create_count: number;
  issues: ImportValidationIssue[];
  rows: ImportPreviewRow[];
  can_commit: boolean;
}

export interface DatabaseStatus {
  mode: 'google_sheets' | 'local_xlsx';
  connected: boolean;
  spreadsheet_id: string | null;
  local_path: string | null;
  tabs_present: string[];
  missing_tabs: string[];
  message: string;
}
