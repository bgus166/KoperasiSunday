import type { DashboardSummary } from '../../../shared/types.js';
import { formatPeriodLabel } from '../../../shared/formatters.js';
import type { SpreadsheetDatabase } from '../db/spreadsheetDatabase.js';
import { evaluateLoan } from './loanReconciliation.js';

export interface DashboardFilterParams {
  month?: number | null;
  year?: number | null;
  department?: string;
  status?: string;
}

export async function buildDashboardSummary(
  db: SpreadsheetDatabase,
  params: DashboardFilterParams
): Promise<DashboardSummary> {
  const [members, loans, transactions, periods, settings] = await Promise.all([
    db.getMembers(),
    db.getLoans(),
    db.getTransactions(),
    db.getPeriods(),
    db.getSettings(),
  ]);

  const memberMap = new Map(members.map((m) => [m.member_id, m]));
  const evaluatedLoans = loans.map((l) =>
    evaluateLoan(l, memberMap.get(l.member_id), transactions, settings)
  );

  // Collect available periods & departments
  const periodSet = new Set<string>([
    ...periods.map((p) => p.period),
    ...transactions.map((t) => t.period),
  ]);
  const availablePeriods = [...periodSet].filter(Boolean).sort();

  const deptSet = new Set<string>([
    ...settings.payroll_departments,
    ...members.map((m) => m.payroll_department),
  ]);
  const availableDepartments = [...deptSet].filter(Boolean).sort();

  const department = params.department?.trim() || 'all';
  const statusFilter = params.status?.trim() || 'all';

  let selectedPeriod: string | null = null;
  if (params.year && params.month) {
    selectedPeriod = `${params.year}-${String(params.month).padStart(2, '0')}`;
  }

  // Filter non-voided transactions
  const validTxns = transactions.filter((t) => t.status !== 'voided');

  // Helper to check department & status filter on a transaction
  const matchesDeptAndStatus = (t: (typeof validTxns)[number]) => {
    const member = memberMap.get(t.member_id);
    if (department !== 'all' && member?.payroll_department !== department) return false;
    if (statusFilter !== 'all' && t.status !== statusFilter) return false;
    return true;
  };

  // Period-filtered transactions for KPIs & Department comparison
  const filteredTxns = validTxns.filter((t) => {
    if (!matchesDeptAndStatus(t)) return false;
    if (selectedPeriod) return t.period === selectedPeriod;
    if (params.year && !params.month) return t.period.startsWith(`${params.year}-`);
    return true;
  });

  // KPI calculations
  let totalPrincipal = 0;
  let totalMandatory = 0;
  let totalLoanInstallments = 0;
  let totalOther = 0;

  for (const t of filteredTxns) {
    if (t.transaction_type === 'principal_savings') totalPrincipal += t.amount;
    else if (t.transaction_type === 'mandatory_savings') totalMandatory += t.amount;
    else if (t.transaction_type === 'loan_installment') totalLoanInstallments += t.amount;
    else totalOther += t.amount;
  }

  const totalDeductions = totalPrincipal + totalMandatory + totalLoanInstallments + totalOther;
  const totalSavings = totalPrincipal + totalMandatory;

  // Filtered members & loans by department
  const filteredMembers = members.filter(
    (m) => department === 'all' || m.payroll_department === department
  );
  const activeMembersCount = filteredMembers.filter((m) => m.status === 'active').length;

  const filteredLoans = evaluatedLoans.filter(
    (l) => department === 'all' || l.payroll_department === department
  );
  const activeLoans = filteredLoans.filter(
    (l) => l.status === 'active' || l.status === 'nearing_completion'
  );
  const nearingCompletionLoans = activeLoans.filter(
    (l) => l.is_nearing_completion || l.status === 'nearing_completion'
  );

  const totalOutstandingLoanBalance = activeLoans.reduce(
    (sum, l) => sum + (l.outstanding_balance ?? 0),
    0
  );
  const unreconciledLoanCount = activeLoans.filter(
    (l) => l.balance_reconciliation_status !== 'reconciled'
  ).length;

  // Monthly deduction trend (filtered by year, department, status — shows all months in year or all available)
  const trendTxns = validTxns.filter((t) => {
    if (!matchesDeptAndStatus(t)) return false;
    if (params.year) return t.period.startsWith(`${params.year}-`);
    return true;
  });

  const trendMap = new Map<
    string,
    { principal_savings: number; mandatory_savings: number; loan_installments: number; total: number }
  >();
  for (const t of trendTxns) {
    const entry = trendMap.get(t.period) || {
      principal_savings: 0,
      mandatory_savings: 0,
      loan_installments: 0,
      total: 0,
    };
    if (t.transaction_type === 'principal_savings') entry.principal_savings += t.amount;
    else if (t.transaction_type === 'mandatory_savings') entry.mandatory_savings += t.amount;
    else if (t.transaction_type === 'loan_installment') entry.loan_installments += t.amount;
    entry.total += t.amount;
    trendMap.set(t.period, entry);
  }

  const monthlyTrend = [...trendMap.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([period, vals]) => ({
      period,
      label: formatPeriodLabel(period, true),
      ...vals,
    }));

  // Department comparison for the selected filters
  const deptMap = new Map<
    string,
    {
      principal_savings: number;
      mandatory_savings: number;
      loan_installments: number;
      total: number;
      members: Set<string>;
    }
  >();

  for (const t of filteredTxns) {
    const dept = memberMap.get(t.member_id)?.payroll_department || 'Unassigned';
    const entry = deptMap.get(dept) || {
      principal_savings: 0,
      mandatory_savings: 0,
      loan_installments: 0,
      total: 0,
      members: new Set<string>(),
    };
    if (t.transaction_type === 'principal_savings') entry.principal_savings += t.amount;
    else if (t.transaction_type === 'mandatory_savings') entry.mandatory_savings += t.amount;
    else if (t.transaction_type === 'loan_installment') entry.loan_installments += t.amount;
    entry.total += t.amount;
    entry.members.add(t.member_id);
    deptMap.set(dept, entry);
  }

  const departmentComparison = [...deptMap.entries()]
    .map(([dept, v]) => ({
      department: dept,
      principal_savings: v.principal_savings,
      mandatory_savings: v.mandatory_savings,
      loan_installments: v.loan_installments,
      total: v.total,
      member_count: v.members.size,
    }))
    .sort((a, b) => b.total - a.total);

  // Attention items: unreconciled balances, mismatches, validation flags, loans nearing completion
  const attentionItems: DashboardSummary['attention_items'] = [];

  for (const l of filteredLoans) {
    if (l.balance_reconciliation_status === 'mismatch') {
      attentionItems.push({
        id: `att-mismatch-${l.loan_id}`,
        severity: 'error',
        category: 'balance_mismatch',
        title: `Balance mismatch on ${l.loan_id}`,
        detail: l.reconciliation_message,
        member_id: l.member_id,
        member_name: l.member_name,
        loan_id: l.loan_id,
        amount: l.outstanding_balance,
      });
    } else if (l.balance_reconciliation_status === 'needs_review') {
      attentionItems.push({
        id: `att-review-${l.loan_id}`,
        severity: 'warning',
        category: 'unreconciled_balance',
        title: `Unreconciled loan rule on ${l.loan_id}`,
        detail: l.reconciliation_message,
        member_id: l.member_id,
        member_name: l.member_name,
        loan_id: l.loan_id,
        amount: l.outstanding_balance,
      });
    }

    for (let idx = 0; idx < l.validation_flags.length; idx++) {
      attentionItems.push({
        id: `att-flag-${l.loan_id}-${idx}`,
        severity: 'error',
        category: 'installment_issue',
        title: `Installment validation issue on ${l.loan_id}`,
        detail: l.validation_flags[idx],
        member_id: l.member_id,
        member_name: l.member_name,
        loan_id: l.loan_id,
        amount: l.installment_per_period,
      });
    }

    if (l.is_nearing_completion) {
      attentionItems.push({
        id: `att-near-${l.loan_id}`,
        severity: 'info',
        category: 'nearing_completion',
        title: `${l.loan_id} nearing completion`,
        detail: `Installment ${l.current_installment_no}/${l.term_months} — ${l.remaining_installments} period(s) remaining.`,
        member_id: l.member_id,
        member_name: l.member_name,
        loan_id: l.loan_id,
        amount: l.outstanding_balance,
      });
    }
  }

  // Sort attention items: error -> warning -> info
  const sevOrder = { error: 0, warning: 1, info: 2 };
  attentionItems.sort((a, b) => sevOrder[a.severity] - sevOrder[b.severity]);

  const periodRecord = selectedPeriod
    ? periods.find((p) => p.period === selectedPeriod)
    : undefined;

  return {
    filters: {
      month: params.month ?? null,
      year: params.year ?? null,
      period: selectedPeriod,
      department,
      status: statusFilter,
    },
    kpis: {
      total_deductions: totalDeductions,
      total_principal_savings: totalPrincipal,
      total_mandatory_savings: totalMandatory,
      total_savings: totalSavings,
      total_loan_installments: totalLoanInstallments,
      total_outstanding_loan_balance: totalOutstandingLoanBalance,
      unreconciled_loan_count: unreconciledLoanCount,
      active_members_count: activeMembersCount,
      active_loans_count: activeLoans.length,
      nearing_completion_loans_count: nearingCompletionLoans.length,
      transaction_count: filteredTxns.length,
    },
    period_status: periodRecord?.status ?? (selectedPeriod && filteredTxns.length > 0 ? 'draft' : null),
    monthly_trend: monthlyTrend,
    department_comparison: departmentComparison,
    attention_items: attentionItems,
    available_periods: availablePeriods,
    available_departments: availableDepartments,
    has_data: filteredTxns.length > 0,
  };
}
