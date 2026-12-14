import * as XLSX from 'xlsx';
import { formatPeriodLabel } from '../../../shared/formatters.js';
import type { SpreadsheetDatabase } from '../db/spreadsheetDatabase.js';
import { evaluateLoan } from './loanReconciliation.js';

export type ReportType =
  | 'monthly_summary'
  | 'member_details'
  | 'savings_summary'
  | 'active_loans'
  | 'loan_history'
  | 'department_summary';

export interface ReportFilters {
  type: ReportType;
  period?: string;
  member_id?: string;
  department?: string;
  transaction_type?: string;
  loan_id?: string;
}

export interface GeneratedReport {
  type: ReportType;
  title: string;
  cooperative_name: string;
  period_label: string;
  generated_at: string;
  filters: ReportFilters;
  columns: Array<{ key: string; label: string; format?: 'idr' | 'number' | 'text' | 'badge' }>;
  rows: Array<Record<string, unknown>>;
  totals: Record<string, number>;
  source_transaction_count: number;
  source_transaction_ids: string[];
}

export async function generateReport(
  db: SpreadsheetDatabase,
  filters: ReportFilters
): Promise<GeneratedReport> {
  const [members, loans, transactions, settings] = await Promise.all([
    db.getMembers(),
    db.getLoans(),
    db.getTransactions(),
    db.getSettings(),
  ]);

  const memberMap = new Map(members.map((m) => [m.member_id, m]));
  const periodFilter = filters.period && filters.period !== 'all' ? filters.period : '';
  const deptFilter = filters.department && filters.department !== 'all' ? filters.department : '';
  const memberFilter = filters.member_id && filters.member_id !== 'all' ? filters.member_id : '';
  const typeFilter =
    filters.transaction_type && filters.transaction_type !== 'all' ? filters.transaction_type : '';

  const filteredTxns = transactions.filter((t) => {
    if (t.status === 'voided') return false;
    if (periodFilter && t.period !== periodFilter) return false;
    if (memberFilter && t.member_id !== memberFilter) return false;
    if (deptFilter && memberMap.get(t.member_id)?.payroll_department !== deptFilter) return false;
    if (typeFilter && t.transaction_type !== typeFilter) return false;
    if (filters.loan_id && filters.loan_id !== 'all' && t.loan_id !== filters.loan_id) return false;
    return true;
  });

  const periodLabel = periodFilter ? formatPeriodLabel(periodFilter) : 'All Periods';
  const generatedAt = new Date().toISOString();
  const baseMeta = {
    type: filters.type,
    cooperative_name: settings.cooperative_name,
    period_label: periodLabel,
    generated_at: generatedAt,
    filters,
    source_transaction_count: filteredTxns.length,
    source_transaction_ids: filteredTxns.map((t) => t.transaction_id),
  };

  if (filters.type === 'monthly_summary') {
    const byPeriod = new Map<
      string,
      {
        period: string;
        period_label: string;
        member_ids: Set<string>;
        principal_savings: number;
        mandatory_savings: number;
        loan_installments: number;
        total_deductions: number;
        txn_ids: string[];
      }
    >();

    for (const t of filteredTxns) {
      const entry = byPeriod.get(t.period) || {
        period: t.period,
        period_label: formatPeriodLabel(t.period),
        member_ids: new Set<string>(),
        principal_savings: 0,
        mandatory_savings: 0,
        loan_installments: 0,
        total_deductions: 0,
        txn_ids: [],
      };
      entry.member_ids.add(t.member_id);
      if (t.transaction_type === 'principal_savings') entry.principal_savings += t.amount;
      else if (t.transaction_type === 'mandatory_savings') entry.mandatory_savings += t.amount;
      else if (t.transaction_type === 'loan_installment') entry.loan_installments += t.amount;
      entry.total_deductions += t.amount;
      entry.txn_ids.push(t.transaction_id);
      byPeriod.set(t.period, entry);
    }

    const rows = [...byPeriod.values()]
      .sort((a, b) => a.period.localeCompare(b.period))
      .map((r) => ({
        period: r.period_label,
        members_count: r.member_ids.size,
        principal_savings: r.principal_savings,
        mandatory_savings: r.mandatory_savings,
        loan_installments: r.loan_installments,
        total_deductions: r.total_deductions,
        transactions_count: r.txn_ids.length,
      }));

    return {
      ...baseMeta,
      title: 'Monthly Payroll Deduction Summary',
      columns: [
        { key: 'period', label: 'Period', format: 'text' },
        { key: 'members_count', label: 'Members', format: 'number' },
        { key: 'principal_savings', label: 'Principal Savings', format: 'idr' },
        { key: 'mandatory_savings', label: 'Mandatory Savings', format: 'idr' },
        { key: 'loan_installments', label: 'Loan Installments', format: 'idr' },
        { key: 'total_deductions', label: 'Total Deductions', format: 'idr' },
        { key: 'transactions_count', label: 'Source Txns', format: 'number' },
      ],
      rows,
      totals: {
        principal_savings: rows.reduce((s, r) => s + r.principal_savings, 0),
        mandatory_savings: rows.reduce((s, r) => s + r.mandatory_savings, 0),
        loan_installments: rows.reduce((s, r) => s + r.loan_installments, 0),
        total_deductions: rows.reduce((s, r) => s + r.total_deductions, 0),
        transactions_count: rows.reduce((s, r) => s + r.transactions_count, 0),
      },
    };
  }

  if (filters.type === 'member_details') {
    const byMember = new Map<
      string,
      {
        member_id: string;
        member_name: string;
        payroll_department: string;
        principal_savings: number;
        mandatory_savings: number;
        loan_installments: number;
        total_deductions: number;
        source_txns: string[];
      }
    >();

    for (const t of filteredTxns) {
      const m = memberMap.get(t.member_id);
      const entry = byMember.get(t.member_id) || {
        member_id: t.member_id,
        member_name: m?.name || t.member_id,
        payroll_department: m?.payroll_department || 'Unassigned',
        principal_savings: 0,
        mandatory_savings: 0,
        loan_installments: 0,
        total_deductions: 0,
        source_txns: [],
      };
      if (t.transaction_type === 'principal_savings') entry.principal_savings += t.amount;
      else if (t.transaction_type === 'mandatory_savings') entry.mandatory_savings += t.amount;
      else if (t.transaction_type === 'loan_installment') entry.loan_installments += t.amount;
      entry.total_deductions += t.amount;
      entry.source_txns.push(t.transaction_id);
      byMember.set(t.member_id, entry);
    }

    const rows = [...byMember.values()]
      .sort((a, b) => a.member_name.localeCompare(b.member_name))
      .map((r) => ({
        member_id: r.member_id,
        member_name: r.member_name,
        payroll_department: r.payroll_department,
        principal_savings: r.principal_savings,
        mandatory_savings: r.mandatory_savings,
        loan_installments: r.loan_installments,
        total_deductions: r.total_deductions,
        source_txns: r.source_txns.join(', '),
      }));

    return {
      ...baseMeta,
      title: 'Deduction Details by Member',
      columns: [
        { key: 'member_id', label: 'Member ID', format: 'text' },
        { key: 'member_name', label: 'Member Name', format: 'text' },
        { key: 'payroll_department', label: 'Department / Payroll', format: 'text' },
        { key: 'principal_savings', label: 'Principal Savings', format: 'idr' },
        { key: 'mandatory_savings', label: 'Mandatory Savings', format: 'idr' },
        { key: 'loan_installments', label: 'Loan Installments', format: 'idr' },
        { key: 'total_deductions', label: 'Total Deductions', format: 'idr' },
        { key: 'source_txns', label: 'Source Transaction IDs', format: 'text' },
      ],
      rows,
      totals: {
        principal_savings: rows.reduce((s, r) => s + r.principal_savings, 0),
        mandatory_savings: rows.reduce((s, r) => s + r.mandatory_savings, 0),
        loan_installments: rows.reduce((s, r) => s + r.loan_installments, 0),
        total_deductions: rows.reduce((s, r) => s + r.total_deductions, 0),
      },
    };
  }

  if (filters.type === 'savings_summary') {
    const savingsTxns = filteredTxns.filter(
      (t) => t.transaction_type === 'principal_savings' || t.transaction_type === 'mandatory_savings'
    );
    const byMember = new Map<
      string,
      {
        member_id: string;
        member_name: string;
        payroll_department: string;
        principal_savings: number;
        mandatory_savings: number;
        total_savings: number;
        entries_count: number;
      }
    >();

    for (const t of savingsTxns) {
      const m = memberMap.get(t.member_id);
      const entry = byMember.get(t.member_id) || {
        member_id: t.member_id,
        member_name: m?.name || t.member_id,
        payroll_department: m?.payroll_department || 'Unassigned',
        principal_savings: 0,
        mandatory_savings: 0,
        total_savings: 0,
        entries_count: 0,
      };
      if (t.transaction_type === 'principal_savings') entry.principal_savings += t.amount;
      if (t.transaction_type === 'mandatory_savings') entry.mandatory_savings += t.amount;
      entry.total_savings += t.amount;
      entry.entries_count++;
      byMember.set(t.member_id, entry);
    }

    const rows = [...byMember.values()].sort((a, b) => b.total_savings - a.total_savings);

    return {
      ...baseMeta,
      source_transaction_count: savingsTxns.length,
      source_transaction_ids: savingsTxns.map((t) => t.transaction_id),
      title: 'Member Savings Summary',
      columns: [
        { key: 'member_id', label: 'Member ID', format: 'text' },
        { key: 'member_name', label: 'Member Name', format: 'text' },
        { key: 'payroll_department', label: 'Department / Payroll', format: 'text' },
        { key: 'principal_savings', label: 'Principal Savings', format: 'idr' },
        { key: 'mandatory_savings', label: 'Mandatory Savings', format: 'idr' },
        { key: 'total_savings', label: 'Total Savings', format: 'idr' },
        { key: 'entries_count', label: 'Entries', format: 'number' },
      ],
      rows,
      totals: {
        principal_savings: rows.reduce((s, r) => s + r.principal_savings, 0),
        mandatory_savings: rows.reduce((s, r) => s + r.mandatory_savings, 0),
        total_savings: rows.reduce((s, r) => s + r.total_savings, 0),
      },
    };
  }

  if (filters.type === 'active_loans') {
    const evaluated = loans
      .map((l) => evaluateLoan(l, memberMap.get(l.member_id), transactions, settings))
      .filter((l) => {
        if (memberFilter && l.member_id !== memberFilter) return false;
        if (deptFilter && l.payroll_department !== deptFilter) return false;
        return l.status !== 'paid_off';
      });

    const rows = evaluated.map((l) => ({
      loan_id: l.loan_id,
      member_id: l.member_id,
      member_name: l.member_name,
      payroll_department: l.payroll_department,
      loan_date: l.loan_date,
      loan_amount: l.loan_amount,
      installment_progress: `${l.current_installment_no} / ${l.term_months}`,
      installment_per_period: l.installment_per_period,
      outstanding_balance: l.outstanding_balance ?? 0,
      reconciliation: l.balance_reconciliation_status,
      status: l.status,
    }));

    return {
      ...baseMeta,
      title: 'Active Loans & Outstanding Balances',
      columns: [
        { key: 'loan_id', label: 'Loan ID', format: 'text' },
        { key: 'member_id', label: 'Member ID', format: 'text' },
        { key: 'member_name', label: 'Member Name', format: 'text' },
        { key: 'payroll_department', label: 'Department', format: 'text' },
        { key: 'loan_date', label: 'Loan Date', format: 'text' },
        { key: 'loan_amount', label: 'Loan Amount', format: 'idr' },
        { key: 'installment_progress', label: 'Installment', format: 'text' },
        { key: 'installment_per_period', label: 'Per Period', format: 'idr' },
        { key: 'outstanding_balance', label: 'Outstanding Balance', format: 'idr' },
        { key: 'reconciliation', label: 'Reconciliation', format: 'badge' },
        { key: 'status', label: 'Status', format: 'badge' },
      ],
      rows,
      totals: {
        loan_amount: rows.reduce((s, r) => s + r.loan_amount, 0),
        installment_per_period: rows.reduce((s, r) => s + r.installment_per_period, 0),
        outstanding_balance: rows.reduce((s, r) => s + r.outstanding_balance, 0),
      },
    };
  }

  if (filters.type === 'loan_history') {
    const loanTxns = filteredTxns
      .filter((t) => t.transaction_type === 'loan_installment')
      .sort((a, b) => (b.created_at || '').localeCompare(a.created_at || '') || b.date.localeCompare(a.date));

    const rows = loanTxns.map((t) => {
      const m = memberMap.get(t.member_id);
      return {
        transaction_id: t.transaction_id,
        loan_id: t.loan_id || '—',
        member_id: t.member_id,
        member_name: m?.name || t.member_id,
        payroll_department: m?.payroll_department || 'Unassigned',
        period: formatPeriodLabel(t.period),
        date: t.date,
        created_at: t.created_at,
        installment_no: t.installment_no ?? '—',
        amount: t.amount,
        status: t.status,
        correction: t.is_correction ? `Correction of ${t.correction_of_id}` : '',
      };
    });

    return {
      ...baseMeta,
      source_transaction_count: loanTxns.length,
      source_transaction_ids: loanTxns.map((t) => t.transaction_id),
      title: 'Installment History by Loan',
      columns: [
        { key: 'transaction_id', label: 'Transaction ID', format: 'text' },
        { key: 'loan_id', label: 'Loan ID', format: 'text' },
        { key: 'member_name', label: 'Member Name', format: 'text' },
        { key: 'payroll_department', label: 'Department', format: 'text' },
        { key: 'period', label: 'Period', format: 'text' },
        { key: 'date', label: 'Date', format: 'text' },
        { key: 'created_at', label: 'Created Date', format: 'text' },
        { key: 'installment_no', label: 'Inst #', format: 'text' },
        { key: 'amount', label: 'Amount', format: 'idr' },
        { key: 'status', label: 'Status', format: 'badge' },
        { key: 'correction', label: 'Audit Note', format: 'text' },
      ],
      rows,
      totals: {
        amount: rows.reduce((s, r) => s + r.amount, 0),
      },
    };
  }

  // department_summary
  const byDept = new Map<
    string,
    {
      payroll_department: string;
      members: Set<string>;
      principal_savings: number;
      mandatory_savings: number;
      loan_installments: number;
      total_deductions: number;
      transactions_count: number;
    }
  >();

  for (const t of filteredTxns) {
    const dept = memberMap.get(t.member_id)?.payroll_department || 'Unassigned';
    const entry = byDept.get(dept) || {
      payroll_department: dept,
      members: new Set<string>(),
      principal_savings: 0,
      mandatory_savings: 0,
      loan_installments: 0,
      total_deductions: 0,
      transactions_count: 0,
    };
    entry.members.add(t.member_id);
    if (t.transaction_type === 'principal_savings') entry.principal_savings += t.amount;
    else if (t.transaction_type === 'mandatory_savings') entry.mandatory_savings += t.amount;
    else if (t.transaction_type === 'loan_installment') entry.loan_installments += t.amount;
    entry.total_deductions += t.amount;
    entry.transactions_count++;
    byDept.set(dept, entry);
  }

  const rows = [...byDept.values()]
    .sort((a, b) => b.total_deductions - a.total_deductions)
    .map((r) => ({
      payroll_department: r.payroll_department,
      members_count: r.members.size,
      principal_savings: r.principal_savings,
      mandatory_savings: r.mandatory_savings,
      loan_installments: r.loan_installments,
      total_deductions: r.total_deductions,
      transactions_count: r.transactions_count,
    }));

  return {
    ...baseMeta,
    title: 'Payroll Deduction Summary by Department',
    columns: [
      { key: 'payroll_department', label: 'Department / Payroll', format: 'text' },
      { key: 'members_count', label: 'Members', format: 'number' },
      { key: 'principal_savings', label: 'Principal Savings', format: 'idr' },
      { key: 'mandatory_savings', label: 'Mandatory Savings', format: 'idr' },
      { key: 'loan_installments', label: 'Loan Installments', format: 'idr' },
      { key: 'total_deductions', label: 'Total Deductions', format: 'idr' },
      { key: 'transactions_count', label: 'Source Txns', format: 'number' },
    ],
    rows,
    totals: {
      principal_savings: rows.reduce((s, r) => s + r.principal_savings, 0),
      mandatory_savings: rows.reduce((s, r) => s + r.mandatory_savings, 0),
      loan_installments: rows.reduce((s, r) => s + r.loan_installments, 0),
      total_deductions: rows.reduce((s, r) => s + r.total_deductions, 0),
      transactions_count: rows.reduce((s, r) => s + r.transactions_count, 0),
    },
  };
}

function escapeCsvCell(val: unknown): string {
  const s = val === null || val === undefined ? '' : String(val);
  if (/[",\r\n]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function reportToCsv(report: GeneratedReport): string {
  const lines: string[] = [];
  lines.push(`"${report.cooperative_name} — ${report.title}"`);
  lines.push(`"Period: ${report.period_label}","Generated: ${report.generated_at}"`);
  lines.push('');

  lines.push(report.columns.map((c) => escapeCsvCell(c.label)).join(','));
  for (const row of report.rows) {
    lines.push(report.columns.map((c) => escapeCsvCell(row[c.key])).join(','));
  }

  // Totals row
  const totalsRow = report.columns.map((c, idx) => {
    if (idx === 0) return escapeCsvCell('TOTAL');
    if (report.totals[c.key] !== undefined) return escapeCsvCell(report.totals[c.key]);
    return '';
  });
  lines.push(totalsRow.join(','));

  return '\uFEFF' + lines.join('\r\n');
}

export function reportToExcelBuffer(report: GeneratedReport): Buffer {
  const wb = XLSX.utils.book_new();
  const aoa: unknown[][] = [
    [report.cooperative_name],
    [report.title],
    ['Period', report.period_label, 'Generated At', report.generated_at],
    ['Source Transactions Count', report.source_transaction_count],
    [],
    report.columns.map((c) => c.label),
    ...report.rows.map((r) => report.columns.map((c) => r[c.key] ?? '')),
    report.columns.map((c, idx) =>
      idx === 0 ? 'TOTAL' : report.totals[c.key] !== undefined ? report.totals[c.key] : ''
    ),
  ];

  const ws = XLSX.utils.aoa_to_sheet(aoa);
  ws['!cols'] = report.columns.map((c) => ({ wch: Math.max(16, c.label.length + 4) }));
  XLSX.utils.book_append_sheet(wb, ws, 'Report');

  // Include traceability sheet listing source transaction IDs
  const traceAoa: unknown[][] = [
    ['Source Transaction ID'],
    ...report.source_transaction_ids.map((id) => [id]),
  ];
  const traceWs = XLSX.utils.aoa_to_sheet(traceAoa);
  XLSX.utils.book_append_sheet(wb, traceWs, 'Audit_Traceability');

  return XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
}
