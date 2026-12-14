import type {
  ActivityLogEntry,
  BalanceReconciliationStatus,
  CooperativeSettings,
  DatabaseStatus,
  ImportBatch,
  Loan,
  LoanStatus,
  Member,
  MemberStatus,
  PeriodRecord,
  PeriodStatus,
  RepaymentRule,
  SettingRow,
  Transaction,
  TransactionStatus,
  UserAccount,
  UserRole,
} from '../../../shared/types.js';
import { hashPassword } from '../auth/password.js';
import type { RawSheetRow, SpreadsheetAdapter } from './adapter.js';
import { GoogleSheetsAdapter } from './googleSheetsAdapter.js';
import { GSheetsCliAdapter } from './gsheetsCliAdapter.js';
import { LocalXlsxAdapter } from './localXlsxAdapter.js';

export interface StoredUser extends UserAccount {
  password_hash: string;
}

function parseNumber(val: string | undefined, fallback = 0): number {
  if (val === undefined || val === null || val.trim() === '') return fallback;
  const n = Number(val);
  return Number.isFinite(n) ? n : fallback;
}

function parseNullableNumber(val: string | undefined): number | null {
  if (val === undefined || val === null || val.trim() === '') return null;
  const n = Number(val);
  return Number.isFinite(n) ? n : null;
}

function parseBoolean(val: string | undefined): boolean {
  return String(val ?? '').toLowerCase() === 'true';
}

export const DEFAULT_SETTINGS: CooperativeSettings = {
  cooperative_name: 'Koperasi Karyawan Sunday',
  currency_code: 'IDR',
  principal_savings_default: 100000,
  mandatory_savings_default: 50000,
  payroll_departments: [
    'Operations',
    'Finance & Accounting',
    'Production',
    'Sales & Marketing',
    'Human Resources',
    'IT & Engineering',
  ],
  transaction_types: [
    { code: 'principal_savings', label: 'Principal Savings', requires_loan: false },
    { code: 'mandatory_savings', label: 'Mandatory Savings', requires_loan: false },
    { code: 'loan_installment', label: 'Loan Installment', requires_loan: true },
  ],
  period_default_status: 'draft',
  loan_calculation_rule: 'unspecified',
  loan_interest_rate_pct: null,
  loan_admin_fee_flat: null,
  nearing_completion_threshold: 2,
};

/**
 * Single Spreadsheet Database Connection Layer.
 * All application reads and writes route exclusively through this class,
 * backed either by Google Sheets API v4 or a local multi-tab .xlsx workbook.
 */
export class SpreadsheetDatabase {
  private readonly adapter: SpreadsheetAdapter;
  private initialized = false;

  constructor(adapter: SpreadsheetAdapter) {
    this.adapter = adapter;
  }

  get mode() {
    return this.adapter.mode;
  }

  async initialize(options?: { seedDemoData?: boolean }): Promise<void> {
    if (this.initialized) return;
    await this.adapter.ensureSchema();
    await this.ensureDefaultUsers();
    await this.ensureDefaultSettings();
    if (options?.seedDemoData !== false) {
      await this.seedInitialDataIfEmpty();
    }
    this.initialized = true;
  }

  async getStatus(): Promise<DatabaseStatus> {
    return this.adapter.getStatus();
  }

  async ensureSchema(): Promise<void> {
    await this.adapter.ensureSchema();
  }

  async exportWorkbookBuffer(): Promise<Buffer> {
    return this.adapter.exportWorkbookBuffer();
  }

  // ==================== USERS ====================

  private async ensureDefaultUsers(): Promise<void> {
    const existing = await this.getStoredUsers();
    if (existing.length > 0) return;
    const now = new Date().toISOString();
    const defaults: StoredUser[] = [
      {
        user_id: 'USR-001',
        username: 'admin',
        full_name: 'Cooperative Administrator',
        role: 'admin',
        password_hash: hashPassword('admin123'),
        status: 'active',
        created_at: now,
      },
      {
        user_id: 'USR-002',
        username: 'clerk',
        full_name: 'Payroll Clerk',
        role: 'clerk',
        password_hash: hashPassword('clerk123'),
        status: 'active',
        created_at: now,
      },
    ];
    await this.adapter.writeSheet(
      'Users',
      defaults.map((u) => ({
        user_id: u.user_id,
        username: u.username,
        full_name: u.full_name,
        role: u.role,
        password_hash: u.password_hash,
        status: u.status,
        created_at: u.created_at,
      }))
    );
  }

  async getStoredUsers(): Promise<StoredUser[]> {
    const rows = await this.adapter.readSheet('Users');
    return rows.map((r) => ({
      user_id: r.user_id,
      username: r.username,
      full_name: r.full_name,
      role: (r.role === 'admin' ? 'admin' : 'clerk') as UserRole,
      password_hash: r.password_hash,
      status: r.status === 'inactive' ? 'inactive' : 'active',
      created_at: r.created_at,
    }));
  }

  async getUsers(): Promise<UserAccount[]> {
    const stored = await this.getStoredUsers();
    return stored.map(({ password_hash: _pw, ...rest }) => rest);
  }

  async saveUsers(users: StoredUser[]): Promise<void> {
    await this.adapter.writeSheet(
      'Users',
      users.map((u) => ({
        user_id: u.user_id,
        username: u.username,
        full_name: u.full_name,
        role: u.role,
        password_hash: u.password_hash,
        status: u.status,
        created_at: u.created_at,
      }))
    );
  }

  // ==================== SETTINGS ====================

  private async ensureDefaultSettings(): Promise<void> {
    const rows = await this.adapter.readSheet('Settings');
    if (rows.length > 0) return;
    await this.saveSettings(DEFAULT_SETTINGS, 'system');
  }

  async getSettingRows(): Promise<SettingRow[]> {
    const rows = await this.adapter.readSheet('Settings');
    return rows.map((r) => ({
      setting_key: r.setting_key,
      category: r.category,
      value: r.value,
      description: r.description,
      updated_at: r.updated_at,
      updated_by: r.updated_by,
    }));
  }

  async getSettings(): Promise<CooperativeSettings> {
    const rows = await this.getSettingRows();
    const map = new Map(rows.map((r) => [r.setting_key, r.value]));

    const parseJson = <T>(key: string, fallback: T): T => {
      const raw = map.get(key);
      if (!raw) return fallback;
      try {
        return JSON.parse(raw) as T;
      } catch {
        return fallback;
      }
    };

    const ruleRaw = map.get('loan_calculation_rule') || DEFAULT_SETTINGS.loan_calculation_rule;
    const rule: RepaymentRule =
      ruleRaw === 'principal_only' || ruleRaw === 'flat_interest' ? ruleRaw : 'unspecified';

    const statusRaw = map.get('period_default_status') || DEFAULT_SETTINGS.period_default_status;
    const periodStatus: PeriodStatus =
      statusRaw === 'reviewed' || statusRaw === 'finalized' ? statusRaw : 'draft';

    return {
      cooperative_name: map.get('cooperative_name') || DEFAULT_SETTINGS.cooperative_name,
      currency_code: map.get('currency_code') || DEFAULT_SETTINGS.currency_code,
      principal_savings_default: parseNumber(
        map.get('principal_savings_default'),
        DEFAULT_SETTINGS.principal_savings_default
      ),
      mandatory_savings_default: parseNumber(
        map.get('mandatory_savings_default'),
        DEFAULT_SETTINGS.mandatory_savings_default
      ),
      payroll_departments: parseJson('payroll_departments', DEFAULT_SETTINGS.payroll_departments),
      transaction_types: parseJson('transaction_types', DEFAULT_SETTINGS.transaction_types),
      period_default_status: periodStatus,
      loan_calculation_rule: rule,
      loan_interest_rate_pct: parseNullableNumber(map.get('loan_interest_rate_pct')),
      loan_admin_fee_flat: parseNullableNumber(map.get('loan_admin_fee_flat')),
      nearing_completion_threshold: parseNumber(
        map.get('nearing_completion_threshold'),
        DEFAULT_SETTINGS.nearing_completion_threshold
      ),
    };
  }

  async saveSettings(settings: CooperativeSettings, updatedBy: string): Promise<void> {
    const now = new Date().toISOString();
    const rows: RawSheetRow[] = [
      {
        setting_key: 'cooperative_name',
        category: 'general',
        value: settings.cooperative_name,
        description: 'Cooperative display name used in headers and printable reports',
        updated_at: now,
        updated_by: updatedBy,
      },
      {
        setting_key: 'currency_code',
        category: 'general',
        value: settings.currency_code || 'IDR',
        description: 'Primary currency code (Indonesian Rupiah)',
        updated_at: now,
        updated_by: updatedBy,
      },
      {
        setting_key: 'principal_savings_default',
        category: 'savings',
        value: String(settings.principal_savings_default),
        description: 'Configurable default principal savings amount (IDR)',
        updated_at: now,
        updated_by: updatedBy,
      },
      {
        setting_key: 'mandatory_savings_default',
        category: 'savings',
        value: String(settings.mandatory_savings_default),
        description: 'Configurable default monthly mandatory savings amount (IDR)',
        updated_at: now,
        updated_by: updatedBy,
      },
      {
        setting_key: 'payroll_departments',
        category: 'organization',
        value: JSON.stringify(settings.payroll_departments),
        description: 'Configured payroll departments / units',
        updated_at: now,
        updated_by: updatedBy,
      },
      {
        setting_key: 'transaction_types',
        category: 'transactions',
        value: JSON.stringify(settings.transaction_types),
        description: 'Supported deduction and savings transaction types',
        updated_at: now,
        updated_by: updatedBy,
      },
      {
        setting_key: 'period_default_status',
        category: 'periods',
        value: settings.period_default_status,
        description: 'Initial status assigned to newly created payroll periods',
        updated_at: now,
        updated_by: updatedBy,
      },
      {
        setting_key: 'loan_calculation_rule',
        category: 'loans',
        value: settings.loan_calculation_rule,
        description:
          'Loan balance rule: unspecified (flag for review, never guess), principal_only (0% interest), or flat_interest',
        updated_at: now,
        updated_by: updatedBy,
      },
      {
        setting_key: 'loan_interest_rate_pct',
        category: 'loans',
        value: settings.loan_interest_rate_pct === null ? '' : String(settings.loan_interest_rate_pct),
        description: 'Annual flat interest rate (%) when flat_interest rule is active',
        updated_at: now,
        updated_by: updatedBy,
      },
      {
        setting_key: 'loan_admin_fee_flat',
        category: 'loans',
        value: settings.loan_admin_fee_flat === null ? '' : String(settings.loan_admin_fee_flat),
        description: 'Flat administration fee (IDR) when flat_interest rule is active',
        updated_at: now,
        updated_by: updatedBy,
      },
      {
        setting_key: 'nearing_completion_threshold',
        category: 'loans',
        value: String(settings.nearing_completion_threshold),
        description: 'Remaining installments count threshold to mark loans as nearing completion',
        updated_at: now,
        updated_by: updatedBy,
      },
    ];
    await this.adapter.writeSheet('Settings', rows);
  }

  // ==================== MEMBERS ====================

  async getMembers(): Promise<Member[]> {
    const rows = await this.adapter.readSheet('Members');
    return rows.map((r) => ({
      member_id: r.member_id.trim(),
      name: r.name.trim(),
      payroll_department: r.payroll_department.trim(),
      status: (r.status === 'inactive' ? 'inactive' : 'active') as MemberStatus,
      join_date: r.join_date.trim(),
      notes: r.notes || '',
    }));
  }

  async saveMembers(members: Member[]): Promise<void> {
    // Enforce unique stable member_id
    const seen = new Set<string>();
    for (const m of members) {
      if (!m.member_id.trim()) throw new Error('member_id is required');
      if (seen.has(m.member_id)) throw new Error(`Duplicate member_id detected: ${m.member_id}`);
      seen.add(m.member_id);
    }
    await this.adapter.writeSheet(
      'Members',
      members.map((m) => ({
        member_id: m.member_id,
        name: m.name,
        payroll_department: m.payroll_department,
        status: m.status,
        join_date: m.join_date || '',
        notes: m.notes || '',
      }))
    );
  }

  async generateNextMemberId(existing?: Member[]): Promise<string> {
    const list = existing ?? (await this.getMembers());
    let maxNum = 0;
    for (const m of list) {
      const match = m.member_id.match(/^MBR-(\d+)$/);
      if (match) maxNum = Math.max(maxNum, parseInt(match[1], 10));
    }
    return `MBR-${String(maxNum + 1).padStart(4, '0')}`;
  }

  // ==================== LOANS ====================

  async getLoans(): Promise<Loan[]> {
    const rows = await this.adapter.readSheet('Loans');
    return rows.map((r) => {
      const ruleRaw = r.repayment_rule;
      const repayment_rule: RepaymentRule =
        ruleRaw === 'principal_only' || ruleRaw === 'flat_interest' ? ruleRaw : 'unspecified';
      const reconRaw = r.balance_reconciliation_status;
      const balance_reconciliation_status: BalanceReconciliationStatus =
        reconRaw === 'reconciled' || reconRaw === 'mismatch' ? reconRaw : 'needs_review';
      const statusRaw = r.status;
      const status: LoanStatus =
        statusRaw === 'paid_off' ||
        statusRaw === 'nearing_completion' ||
        statusRaw === 'restructured' ||
        statusRaw === 'defaulted'
          ? statusRaw
          : 'active';

      return {
        loan_id: r.loan_id.trim(),
        member_id: r.member_id.trim(),
        loan_date: r.loan_date.trim(),
        loan_amount: parseNumber(r.loan_amount, 0),
        term_months: parseNumber(r.term_months, 0),
        installment_per_period: parseNumber(r.installment_per_period, 0),
        current_installment_no: parseNumber(r.current_installment_no, 0),
        status,
        opening_balance: parseNumber(r.opening_balance, 0),
        outstanding_balance: parseNullableNumber(r.outstanding_balance),
        repayment_rule,
        balance_reconciliation_status,
        source_outstanding_balance: parseNullableNumber(r.source_outstanding_balance),
        notes: r.notes || '',
        last_updated: r.last_updated?.trim() || '',
      };
    });
  }

  async saveLoans(loans: Loan[]): Promise<void> {
    const seen = new Set<string>();
    for (const l of loans) {
      if (!l.loan_id.trim()) throw new Error('loan_id is required');
      if (seen.has(l.loan_id)) throw new Error(`Duplicate loan_id detected: ${l.loan_id}`);
      seen.add(l.loan_id);
    }
    await this.adapter.writeSheet(
      'Loans',
      loans.map((l) => ({
        loan_id: l.loan_id,
        member_id: l.member_id,
        loan_date: l.loan_date || '',
        loan_amount: String(l.loan_amount),
        term_months: String(l.term_months),
        installment_per_period: String(l.installment_per_period),
        current_installment_no: String(l.current_installment_no),
        status: l.status,
        opening_balance: String(l.opening_balance),
        outstanding_balance: l.outstanding_balance === null ? '' : String(l.outstanding_balance),
        repayment_rule: l.repayment_rule,
        balance_reconciliation_status: l.balance_reconciliation_status,
        source_outstanding_balance:
          l.source_outstanding_balance === null ? '' : String(l.source_outstanding_balance),
        notes: l.notes || '',
        last_updated: l.last_updated || '',
      }))
    );
  }

  async generateNextLoanId(existing?: Loan[]): Promise<string> {
    const list = existing ?? (await this.getLoans());
    let maxNum = 0;
    for (const l of list) {
      const match = l.loan_id.match(/^LN-(\d+)$/);
      if (match) maxNum = Math.max(maxNum, parseInt(match[1], 10));
    }
    return `LN-${String(maxNum + 1).padStart(4, '0')}`;
  }

  // ==================== TRANSACTIONS ====================

  async getTransactions(): Promise<Transaction[]> {
    const rows = await this.adapter.readSheet('Transactions');
    return rows.map((r) => {
      const st = r.status;
      const status: TransactionStatus =
        st === 'reviewed' || st === 'finalized' || st === 'voided' ? st : 'draft';
      return {
        transaction_id: r.transaction_id.trim(),
        period: r.period.trim(),
        date: r.date.trim(),
        member_id: r.member_id.trim(),
        loan_id: r.loan_id.trim(),
        transaction_type: r.transaction_type.trim(),
        installment_no: parseNullableNumber(r.installment_no),
        amount: parseNumber(r.amount, 0),
        status,
        is_correction: parseBoolean(r.is_correction),
        correction_of_id: r.correction_of_id.trim(),
        correction_reason: r.correction_reason || '',
        import_batch_id: r.import_batch_id.trim(),
        notes: r.notes || '',
        created_at: r.created_at,
        created_by: r.created_by,
      };
    });
  }

  async saveTransactions(transactions: Transaction[]): Promise<void> {
    const seen = new Set<string>();
    for (const t of transactions) {
      if (!t.transaction_id.trim()) throw new Error('transaction_id is required');
      if (seen.has(t.transaction_id)) {
        throw new Error(`Duplicate transaction_id detected: ${t.transaction_id}`);
      }
      seen.add(t.transaction_id);
    }
    await this.adapter.writeSheet(
      'Transactions',
      transactions.map((t) => ({
        transaction_id: t.transaction_id,
        period: t.period,
        date: t.date,
        member_id: t.member_id,
        loan_id: t.loan_id || '',
        transaction_type: t.transaction_type,
        installment_no: t.installment_no === null ? '' : String(t.installment_no),
        amount: String(t.amount),
        status: t.status,
        is_correction: t.is_correction ? 'true' : 'false',
        correction_of_id: t.correction_of_id || '',
        correction_reason: t.correction_reason || '',
        import_batch_id: t.import_batch_id || '',
        notes: t.notes || '',
        created_at: t.created_at,
        created_by: t.created_by,
      }))
    );
  }

  async generateNextTransactionId(existing?: Transaction[]): Promise<string> {
    const list = existing ?? (await this.getTransactions());
    let maxNum = 0;
    for (const t of list) {
      const match = t.transaction_id.match(/^TXN-(\d+)$/);
      if (match) maxNum = Math.max(maxNum, parseInt(match[1], 10));
    }
    return `TXN-${String(maxNum + 1).padStart(5, '0')}`;
  }

  // ==================== PERIODS ====================

  async getPeriods(): Promise<PeriodRecord[]> {
    const rows = await this.adapter.readSheet('Periods');
    return rows.map((r) => {
      const st = r.status;
      const status: PeriodStatus = st === 'reviewed' || st === 'finalized' ? st : 'draft';
      return {
        period: r.period.trim(),
        status,
        reviewed_by: r.reviewed_by || '',
        reviewed_at: r.reviewed_at || '',
        finalized_by: r.finalized_by || '',
        finalized_at: r.finalized_at || '',
        notes: r.notes || '',
      };
    });
  }

  async savePeriods(periods: PeriodRecord[]): Promise<void> {
    await this.adapter.writeSheet(
      'Periods',
      periods.map((p) => ({
        period: p.period,
        status: p.status,
        reviewed_by: p.reviewed_by || '',
        reviewed_at: p.reviewed_at || '',
        finalized_by: p.finalized_by || '',
        finalized_at: p.finalized_at || '',
        notes: p.notes || '',
      }))
    );
  }

  async getPeriodStatus(period: string): Promise<PeriodStatus> {
    const periods = await this.getPeriods();
    const found = periods.find((p) => p.period === period);
    return found ? found.status : 'draft';
  }

  // ==================== ACTIVITY LOG ====================

  async getActivityLogs(): Promise<ActivityLogEntry[]> {
    const rows = await this.adapter.readSheet('Activity_Log');
    return rows
      .map((r) => ({
        log_id: r.log_id,
        user: r.user,
        role: r.role,
        action: r.action,
        entity: r.entity,
        record_id: r.record_id,
        timestamp: r.timestamp,
        change_summary: r.change_summary,
      }))
      .sort((a, b) => b.timestamp.localeCompare(a.timestamp));
  }

  async logActivity(entry: Omit<ActivityLogEntry, 'log_id' | 'timestamp'>): Promise<ActivityLogEntry> {
    const full: ActivityLogEntry = {
      log_id: `LOG-${Date.now()}-${Math.floor(Math.random() * 1000)
        .toString()
        .padStart(3, '0')}`,
      timestamp: new Date().toISOString(),
      ...entry,
    };
    await this.adapter.appendRows('Activity_Log', [
      {
        log_id: full.log_id,
        user: full.user,
        role: full.role,
        action: full.action,
        entity: full.entity,
        record_id: full.record_id,
        timestamp: full.timestamp,
        change_summary: full.change_summary,
      },
    ]);
    return full;
  }

  // ==================== IMPORT LOGS ====================

  async getImportBatches(): Promise<ImportBatch[]> {
    const rows = await this.adapter.readSheet('Import_Logs');
    return rows
      .map((r) => ({
        batch_id: r.batch_id,
        filename: r.filename,
        sheet_name: r.sheet_name,
        period: r.period,
        imported_at: r.imported_at,
        imported_by: r.imported_by,
        total_rows: parseNumber(r.total_rows, 0),
        imported_count: parseNumber(r.imported_count, 0),
        flagged_count: parseNumber(r.flagged_count, 0),
        status: (r.status === 'partial_flagged' ? 'partial_flagged' : 'committed') as
          | 'committed'
          | 'partial_flagged',
        column_mapping_json: r.column_mapping_json || '{}',
        raw_payload_json: r.raw_payload_json || '[]',
      }))
      .sort((a, b) => b.imported_at.localeCompare(a.imported_at));
  }

  async appendImportBatch(batch: ImportBatch): Promise<void> {
    await this.adapter.appendRows('Import_Logs', [
      {
        batch_id: batch.batch_id,
        filename: batch.filename,
        sheet_name: batch.sheet_name,
        period: batch.period,
        imported_at: batch.imported_at,
        imported_by: batch.imported_by,
        total_rows: String(batch.total_rows),
        imported_count: String(batch.imported_count),
        flagged_count: String(batch.flagged_count),
        status: batch.status,
        column_mapping_json: batch.column_mapping_json,
        raw_payload_json: batch.raw_payload_json,
      },
    ]);
  }

  // ==================== INITIAL SEED DATA ====================

  private async seedInitialDataIfEmpty(): Promise<void> {
    const members = await this.getMembers();
    if (members.length > 0) return;

    const now = new Date().toISOString();

    const seedMembers: Member[] = [
      {
        member_id: 'MBR-0001',
        name: 'Budi Santoso',
        payroll_department: 'Operations',
        status: 'active',
        join_date: '2024-03-01',
        notes: 'Senior Operations Coordinator (holds 2 separate loans linked by member_id)',
      },
      {
        member_id: 'MBR-0002',
        name: 'Siti Rahmawati',
        payroll_department: 'Finance & Accounting',
        status: 'active',
        join_date: '2024-01-15',
        notes: 'Accounting Specialist',
      },
      {
        member_id: 'MBR-0003',
        name: 'Andi Wijaya',
        payroll_department: 'Production',
        status: 'active',
        join_date: '2024-06-10',
        notes: 'Line Supervisor',
      },
      {
        member_id: 'MBR-0004',
        name: 'Dewi Lestari',
        payroll_department: 'Sales & Marketing',
        status: 'active',
        join_date: '2025-02-01',
        notes: 'Account Executive',
      },
      {
        member_id: 'MBR-0005',
        name: 'Hendra Gunawan',
        payroll_department: 'IT & Engineering',
        status: 'active',
        join_date: '2024-08-20',
        notes: 'Systems Engineer',
      },
      {
        member_id: 'MBR-0006',
        name: 'Rina Kusuma',
        payroll_department: 'Human Resources',
        status: 'active',
        join_date: '2024-04-12',
        notes: 'HR Generalist',
      },
      {
        member_id: 'MBR-0007',
        name: 'Fajar Pratama',
        payroll_department: 'Production',
        status: 'active',
        join_date: '2025-09-01',
        notes: 'Quality Control Staff',
      },
      {
        member_id: 'MBR-0008',
        name: 'Lestari Putri',
        payroll_department: 'Operations',
        status: 'active',
        join_date: '2026-11-01',
        notes: 'New cooperative member joined November 2026',
      },
      {
        member_id: 'MBR-0009',
        name: 'Agus Setiawan',
        payroll_department: 'Finance & Accounting',
        status: 'inactive',
        join_date: '2023-05-01',
        notes: 'Resigned October 2026; membership deactivated',
      },
    ];

    const seedLoans: Loan[] = [
      {
        loan_id: 'LN-0001',
        member_id: 'MBR-0001',
        loan_date: '2026-01-10',
        loan_amount: 12000000,
        term_months: 12,
        installment_per_period: 1000000,
        current_installment_no: 11,
        status: 'nearing_completion',
        opening_balance: 12000000,
        outstanding_balance: 1000000,
        repayment_rule: 'principal_only',
        balance_reconciliation_status: 'reconciled',
        source_outstanding_balance: 1000000,
        notes: 'Primary household renovation loan (nearing completion — 1 installment left)',
        last_updated: now,
      },
      {
        loan_id: 'LN-0002',
        member_id: 'MBR-0001',
        loan_date: '2026-08-05',
        loan_amount: 6000000,
        term_months: 12,
        installment_per_period: 500000,
        current_installment_no: 4,
        status: 'active',
        opening_balance: 6000000,
        outstanding_balance: 4000000,
        repayment_rule: 'principal_only',
        balance_reconciliation_status: 'reconciled',
        source_outstanding_balance: 4000000,
        notes: 'Second active loan for Budi Santoso (stored cleanly under separate loan_id)',
        last_updated: now,
      },
      {
        loan_id: 'LN-0003',
        member_id: 'MBR-0002',
        loan_date: '2026-02-15',
        loan_amount: 10000000,
        term_months: 10,
        installment_per_period: 1000000,
        current_installment_no: 9,
        status: 'nearing_completion',
        opening_balance: 10000000,
        outstanding_balance: 1000000,
        repayment_rule: 'principal_only',
        balance_reconciliation_status: 'reconciled',
        source_outstanding_balance: 1000000,
        notes: 'Education loan — 1 month remaining',
        last_updated: now,
      },
      {
        loan_id: 'LN-0004',
        member_id: 'MBR-0003',
        loan_date: '2026-05-01',
        loan_amount: 15000000,
        term_months: 15,
        installment_per_period: 1125000,
        current_installment_no: 7,
        status: 'active',
        opening_balance: 15000000,
        outstanding_balance: 8450000,
        repayment_rule: 'unspecified',
        balance_reconciliation_status: 'needs_review',
        source_outstanding_balance: 8450000,
        notes: 'Imported legacy loan: interest/fee rule not yet specified; source balance preserved for review',
        last_updated: now,
      },
      {
        loan_id: 'LN-0005',
        member_id: 'MBR-0005',
        loan_date: '2026-06-20',
        loan_amount: 9000000,
        term_months: 12,
        installment_per_period: 750000,
        current_installment_no: 6,
        status: 'active',
        opening_balance: 9000000,
        outstanding_balance: 4850000,
        repayment_rule: 'principal_only',
        balance_reconciliation_status: 'mismatch',
        source_outstanding_balance: 4850000,
        notes: 'Source sheet balance (Rp 4.850.000) differs from principal-only schedule — flagged for review',
        last_updated: now,
      },
      {
        loan_id: 'LN-0006',
        member_id: 'MBR-0006',
        loan_date: '2026-09-10',
        loan_amount: 4800000,
        term_months: 8,
        installment_per_period: 600000,
        current_installment_no: 3,
        status: 'active',
        opening_balance: 4800000,
        outstanding_balance: 3000000,
        repayment_rule: 'principal_only',
        balance_reconciliation_status: 'reconciled',
        source_outstanding_balance: 3000000,
        notes: 'Medical emergency loan',
        last_updated: now,
      },
    ];

    const seedPeriods: PeriodRecord[] = [
      {
        period: '2026-09',
        status: 'finalized',
        reviewed_by: 'admin',
        reviewed_at: '2026-09-28T09:00:00.000Z',
        finalized_by: 'admin',
        finalized_at: '2026-09-30T15:30:00.000Z',
        notes: 'September 2026 payroll deductions reconciled and closed',
      },
      {
        period: '2026-10',
        status: 'reviewed',
        reviewed_by: 'admin',
        reviewed_at: '2026-10-29T11:15:00.000Z',
        finalized_by: '',
        finalized_at: '',
        notes: 'October 2026 reviewed, awaiting final sign-off',
      },
      {
        period: '2026-11',
        status: 'draft',
        reviewed_by: '',
        reviewed_at: '',
        finalized_by: '',
        finalized_at: '',
        notes: 'November 2026 Cooperative Payroll Deductions active draft',
      },
    ];

    let txnSeq = 1;
    const mkTxn = (
      period: string,
      date: string,
      member_id: string,
      transaction_type: string,
      amount: number,
      status: TransactionStatus,
      opts?: { loan_id?: string; installment_no?: number | null; notes?: string }
    ): Transaction => ({
      transaction_id: `TXN-${String(txnSeq++).padStart(5, '0')}`,
      period,
      date,
      member_id,
      loan_id: opts?.loan_id || '',
      transaction_type,
      installment_no: opts?.installment_no ?? null,
      amount,
      status,
      is_correction: false,
      correction_of_id: '',
      correction_reason: '',
      import_batch_id: '',
      notes: opts?.notes || '',
      created_at: now,
      created_by: 'admin',
    });

    const seedTransactions: Transaction[] = [];

    // 2026-09 (Finalized)
    for (const id of ['MBR-0001', 'MBR-0002', 'MBR-0003', 'MBR-0004', 'MBR-0005', 'MBR-0006', 'MBR-0007', 'MBR-0009']) {
      seedTransactions.push(mkTxn('2026-09', '2026-09-25', id, 'mandatory_savings', 50000, 'finalized'));
    }
    seedTransactions.push(
      mkTxn('2026-09', '2026-09-25', 'MBR-0001', 'loan_installment', 1000000, 'finalized', {
        loan_id: 'LN-0001',
        installment_no: 9,
      }),
      mkTxn('2026-09', '2026-09-25', 'MBR-0001', 'loan_installment', 500000, 'finalized', {
        loan_id: 'LN-0002',
        installment_no: 2,
      }),
      mkTxn('2026-09', '2026-09-25', 'MBR-0002', 'loan_installment', 1000000, 'finalized', {
        loan_id: 'LN-0003',
        installment_no: 7,
      }),
      mkTxn('2026-09', '2026-09-25', 'MBR-0003', 'loan_installment', 1125000, 'finalized', {
        loan_id: 'LN-0004',
        installment_no: 5,
      }),
      mkTxn('2026-09', '2026-09-25', 'MBR-0005', 'loan_installment', 750000, 'finalized', {
        loan_id: 'LN-0005',
        installment_no: 4,
      }),
      mkTxn('2026-09', '2026-09-25', 'MBR-0006', 'loan_installment', 600000, 'finalized', {
        loan_id: 'LN-0006',
        installment_no: 1,
      })
    );

    // 2026-10 (Reviewed)
    for (const id of ['MBR-0001', 'MBR-0002', 'MBR-0003', 'MBR-0004', 'MBR-0005', 'MBR-0006', 'MBR-0007']) {
      seedTransactions.push(mkTxn('2026-10', '2026-10-25', id, 'mandatory_savings', 50000, 'reviewed'));
    }
    seedTransactions.push(
      mkTxn('2026-10', '2026-10-25', 'MBR-0001', 'loan_installment', 1000000, 'reviewed', {
        loan_id: 'LN-0001',
        installment_no: 10,
      }),
      mkTxn('2026-10', '2026-10-25', 'MBR-0001', 'loan_installment', 500000, 'reviewed', {
        loan_id: 'LN-0002',
        installment_no: 3,
      }),
      mkTxn('2026-10', '2026-10-25', 'MBR-0002', 'loan_installment', 1000000, 'reviewed', {
        loan_id: 'LN-0003',
        installment_no: 8,
      }),
      mkTxn('2026-10', '2026-10-25', 'MBR-0003', 'loan_installment', 1125000, 'reviewed', {
        loan_id: 'LN-0004',
        installment_no: 6,
      }),
      mkTxn('2026-10', '2026-10-25', 'MBR-0005', 'loan_installment', 750000, 'reviewed', {
        loan_id: 'LN-0005',
        installment_no: 5,
      }),
      mkTxn('2026-10', '2026-10-25', 'MBR-0006', 'loan_installment', 600000, 'reviewed', {
        loan_id: 'LN-0006',
        installment_no: 2,
      })
    );

    // 2026-11 (Draft — November 2026 Cooperative Payroll Deductions)
    for (const id of ['MBR-0001', 'MBR-0002', 'MBR-0003', 'MBR-0004', 'MBR-0005', 'MBR-0006', 'MBR-0007', 'MBR-0008']) {
      seedTransactions.push(mkTxn('2026-11', '2026-11-25', id, 'mandatory_savings', 50000, 'draft'));
    }
    seedTransactions.push(
      mkTxn('2026-11', '2026-11-25', 'MBR-0008', 'principal_savings', 100000, 'draft', {
        notes: 'Initial principal savings upon joining cooperative',
      }),
      mkTxn('2026-11', '2026-11-25', 'MBR-0001', 'loan_installment', 1000000, 'draft', {
        loan_id: 'LN-0001',
        installment_no: 11,
      }),
      mkTxn('2026-11', '2026-11-25', 'MBR-0001', 'loan_installment', 500000, 'draft', {
        loan_id: 'LN-0002',
        installment_no: 4,
      }),
      mkTxn('2026-11', '2026-11-25', 'MBR-0002', 'loan_installment', 1000000, 'draft', {
        loan_id: 'LN-0003',
        installment_no: 9,
      }),
      mkTxn('2026-11', '2026-11-25', 'MBR-0003', 'loan_installment', 1125000, 'draft', {
        loan_id: 'LN-0004',
        installment_no: 7,
      }),
      mkTxn('2026-11', '2026-11-25', 'MBR-0005', 'loan_installment', 750000, 'draft', {
        loan_id: 'LN-0005',
        installment_no: 6,
      }),
      mkTxn('2026-11', '2026-11-25', 'MBR-0006', 'loan_installment', 600000, 'draft', {
        loan_id: 'LN-0006',
        installment_no: 3,
      })
    );

    await this.saveMembers(seedMembers);
    await this.saveLoans(seedLoans);
    await this.savePeriods(seedPeriods);
    await this.saveTransactions(seedTransactions);
    await this.logActivity({
      user: 'system',
      role: 'admin',
      action: 'SEED',
      entity: 'Workbook',
      record_id: 'INITIAL',
      change_summary: 'Initialized cooperative spreadsheet schema with sample Sep–Nov 2026 records',
    });
  }
}

export function createSpreadsheetDatabase(): SpreadsheetDatabase {
  const modeEnv = (process.env.DATABASE_MODE || 'auto').toLowerCase();
  const sheetId = process.env.GOOGLE_SPREADSHEET_ID?.trim();
  const saEmail = process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL?.trim();
  const saKey = process.env.GOOGLE_PRIVATE_KEY?.trim();

  const hasServiceAccount = Boolean(sheetId && saEmail && saKey);

  if (modeEnv === 'gsheets_cli' || (modeEnv === 'auto' && sheetId && !hasServiceAccount)) {
    if (!sheetId) {
      throw new Error('DATABASE_MODE=gsheets_cli requires GOOGLE_SPREADSHEET_ID in server .env.');
    }
    return new SpreadsheetDatabase(new GSheetsCliAdapter(sheetId));
  }

  if (modeEnv === 'google_sheets' || (modeEnv === 'auto' && hasServiceAccount)) {
    if (!hasServiceAccount) {
      if (sheetId) {
        return new SpreadsheetDatabase(new GSheetsCliAdapter(sheetId));
      }
      throw new Error(
        'DATABASE_MODE=google_sheets requires GOOGLE_SPREADSHEET_ID (and either authenticated gsheets CLI or Service Account credentials) in server environment.'
      );
    }
    return new SpreadsheetDatabase(
      new GoogleSheetsAdapter({
        spreadsheetId: sheetId!,
        serviceAccountEmail: saEmail!,
        privateKey: saKey!,
      })
    );
  }

  const localPath = process.env.LOCAL_SPREADSHEET_PATH || './data/cooperative_database.xlsx';
  return new SpreadsheetDatabase(new LocalXlsxAdapter(localPath));
}
