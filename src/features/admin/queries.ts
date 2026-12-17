import { createClient } from '@/lib/supabase/server';
import { getCooperativeSettings } from '@/lib/auth/session';
import { formatPeriode } from '@/lib/formatters';
import type {
  AdminRole,
  AdminUser,
  Department,
  Loan,
  LoanApplication,
  Member,
  MemberBankAccount,
} from '@/types/database';

function unwrapRelation<T>(rel: T | T[] | null | undefined): T | null {
  if (!rel) return null;
  return Array.isArray(rel) ? rel[0] ?? null : rel;
}

export interface AdminApplicationRow extends LoanApplication {
  member_name: string;
  member_code: string;
  member_username: string;
  department_name: string;
  reviewer_name: string | null;
  transferrer_name: string | null;
  active_loans_count: number;
  active_loans_monthly_total: number;
}

export interface AdminMemberRow extends Member {
  department_name: string;
  total_savings: number;
  active_loans_count: number;
  active_loans_total: number;
  bank_account: Pick<
    MemberBankAccount,
    'bank_name' | 'account_number' | 'account_holder_name'
  > | null;
}

export interface AdminLoanRow extends Loan {
  member_name: string;
  member_code: string;
  department_name: string;
}

export interface AdminDashboardData {
  kpis: {
    totalSavings: number;
    activeLoansAmount: number;
    activeLoansCount: number;
    estimatedMonthlyDeductions: number;
    activeMembersCount: number;
    pendingApprovalCount: number;
    readyToTransferCount: number;
    readyToTransferAmount: number;
  };
  nearingCompletionLoans: Array<{
    id: string;
    loan_code: string;
    member_name: string;
    department_name: string;
    paid_installments_count: number;
    term_months: number;
    remaining: number;
    monthly_installment: number;
  }>;
  monthlyTrend: Array<{
    period: string;
    label: string;
    simpanan: number;
    cicilan: number;
  }>;
  departmentStats: Array<{
    department: string;
    simpanan: number;
    pinjaman: number;
    anggota: number;
  }>;
}

export async function getAdminDashboardData(): Promise<AdminDashboardData> {
  const [supabase, settings] = await Promise.all([createClient(), getCooperativeSettings()]);

  const [
    { data: members },
    { data: loans },
    { data: applications },
    { data: transactions },
    { data: periods },
  ] = await Promise.all([
    supabase.from('members').select('id, full_name, status, departments(name)'),
    supabase
      .from('loans')
      .select(
        'id, loan_code, member_id, principal_amount, term_months, paid_installments_count, monthly_installment, status'
      ),
    supabase
      .from('loan_applications')
      .select('id, status, requested_amount')
      .in('status', ['pending', 'approved']),
    supabase
      .from('transactions')
      .select('member_id, transaction_type, amount, status')
      .eq('status', 'finalized'),
    supabase
      .from('payroll_periods')
      .select('period_key, total_savings_amount, total_installments_amount, status')
      .order('period_key', { ascending: true })
      .limit(12),
  ]);

  const memberDeptMap = new Map<string, { name: string; dept: string; active: boolean }>();
  const deptMap = new Map<string, { simpanan: number; pinjaman: number; anggota: number }>();

  let activeMembersCount = 0;

  for (const m of members ?? []) {
    const deptName = unwrapRelation(m.departments as { name?: string } | null)?.name ?? 'Lainnya';
    const isActive = m.status === 'active';
    if (isActive) activeMembersCount++;
    memberDeptMap.set(m.id, { name: m.full_name, dept: deptName, active: isActive });

    const bucket = deptMap.get(deptName) ?? { simpanan: 0, pinjaman: 0, anggota: 0 };
    if (isActive) bucket.anggota += 1;
    deptMap.set(deptName, bucket);
  }

  let totalSavings = 0;
  for (const tx of transactions ?? []) {
    if (
      tx.transaction_type === 'principal_savings' ||
      tx.transaction_type === 'mandatory_savings'
    ) {
      const amt = Number(tx.amount) || 0;
      totalSavings += amt;
      const info = memberDeptMap.get(tx.member_id);
      if (info) {
        const bucket = deptMap.get(info.dept) ?? { simpanan: 0, pinjaman: 0, anggota: 0 };
        bucket.simpanan += amt;
        deptMap.set(info.dept, bucket);
      }
    }
  }

  let activeLoansAmount = 0;
  let activeLoansCount = 0;
  let activeMonthlyInstallments = 0;
  const nearingCompletionLoans: AdminDashboardData['nearingCompletionLoans'] = [];

  for (const loan of loans ?? []) {
    if (loan.status === 'active') {
      const principal = Number(loan.principal_amount) || 0;
      const monthly = Number(loan.monthly_installment) || 0;
      activeLoansAmount += principal;
      activeLoansCount += 1;
      activeMonthlyInstallments += monthly;

      const info = memberDeptMap.get(loan.member_id);
      if (info) {
        const bucket = deptMap.get(info.dept) ?? { simpanan: 0, pinjaman: 0, anggota: 0 };
        bucket.pinjaman += principal;
        deptMap.set(info.dept, bucket);
      }

      const remaining = Math.max(0, loan.term_months - loan.paid_installments_count);
      if (remaining > 0 && remaining <= 2) {
        nearingCompletionLoans.push({
          id: loan.id,
          loan_code: loan.loan_code,
          member_name: info?.name ?? '-',
          department_name: info?.dept ?? '-',
          paid_installments_count: loan.paid_installments_count,
          term_months: loan.term_months,
          remaining,
          monthly_installment: monthly,
        });
      }
    }
  }

  const pendingApps = (applications ?? []).filter((a) => a.status === 'pending');
  const approvedApps = (applications ?? []).filter((a) => a.status === 'approved');
  const readyToTransferAmount = approvedApps.reduce(
    (sum, a) => sum + (Number(a.requested_amount) || 0),
    0
  );

  const estimatedMonthlyDeductions =
    activeMembersCount * settings.monthly_mandatory_savings + activeMonthlyInstallments;

  const monthlyTrend = (periods ?? []).map((p) => ({
    period: p.period_key,
    label: formatPeriode(p.period_key).slice(0, 8),
    simpanan: Number(p.total_savings_amount) || 0,
    cicilan: Number(p.total_installments_amount) || 0,
  }));

  const departmentStats = Array.from(deptMap.entries())
    .map(([department, vals]) => ({
      department,
      ...vals,
    }))
    .sort((a, b) => b.simpanan + b.pinjaman - (a.simpanan + a.pinjaman));

  return {
    kpis: {
      totalSavings,
      activeLoansAmount,
      activeLoansCount,
      estimatedMonthlyDeductions,
      activeMembersCount,
      pendingApprovalCount: pendingApps.length,
      readyToTransferCount: approvedApps.length,
      readyToTransferAmount,
    },
    nearingCompletionLoans: nearingCompletionLoans.slice(0, 5),
    monthlyTrend,
    departmentStats,
  };
}

export async function getAdminApplications(): Promise<AdminApplicationRow[]> {
  const supabase = await createClient();

  const [{ data: apps }, { data: activeLoans }, { data: admins }] = await Promise.all([
    supabase
      .from('loan_applications')
      .select('*, members(full_name, member_code, username, departments(name))')
      .order('created_at', { ascending: false }),
    supabase
      .from('loans')
      .select('member_id, monthly_installment')
      .eq('status', 'active'),
    supabase.from('admin_users').select('id, full_name'),
  ]);

  const adminNameMap = new Map((admins ?? []).map((a) => [a.id, a.full_name]));
  const activeLoanSummary = new Map<string, { count: number; monthly: number }>();

  for (const l of activeLoans ?? []) {
    const prev = activeLoanSummary.get(l.member_id) ?? { count: 0, monthly: 0 };
    prev.count += 1;
    prev.monthly += Number(l.monthly_installment) || 0;
    activeLoanSummary.set(l.member_id, prev);
  }

  return (apps ?? []).map((row) => {
    const memberRel = unwrapRelation(
      row.members as {
        full_name?: string;
        member_code?: string;
        username?: string;
        departments?: { name?: string } | Array<{ name?: string }> | null;
      } | null
    );
    const deptRel = unwrapRelation(memberRel?.departments);
    const loanSum = activeLoanSummary.get(row.member_id) ?? { count: 0, monthly: 0 };
    const { members: _ignored, ...appData } = row;

    return {
      ...(appData as LoanApplication),
      member_name: memberRel?.full_name ?? '-',
      member_code: memberRel?.member_code ?? '-',
      member_username: memberRel?.username ?? '-',
      department_name: deptRel?.name ?? '-',
      reviewer_name: row.reviewed_by ? adminNameMap.get(row.reviewed_by) ?? null : null,
      transferrer_name: row.transferred_by ? adminNameMap.get(row.transferred_by) ?? null : null,
      active_loans_count: loanSum.count,
      active_loans_monthly_total: loanSum.monthly,
    };
  });
}

export async function getAdminMembersData(): Promise<{
  members: AdminMemberRow[];
  departments: Department[];
}> {
  const supabase = await createClient();

  const [
    { data: members },
    { data: departments },
    { data: transactions },
    { data: loans },
    { data: bankAccounts },
  ] = await Promise.all([
    supabase
      .from('members')
      .select('*, departments(name)')
      .order('member_code', { ascending: true }),
    supabase.from('departments').select('*').order('name', { ascending: true }),
    supabase
      .from('transactions')
      .select('member_id, transaction_type, amount')
      .eq('status', 'finalized')
      .in('transaction_type', ['principal_savings', 'mandatory_savings']),
    supabase
      .from('loans')
      .select('member_id, principal_amount, status')
      .eq('status', 'active'),
    supabase
      .from('member_bank_accounts')
      .select('member_id, bank_name, account_number, account_holder_name, is_primary')
      .order('is_primary', { ascending: false }),
  ]);

  const savingsMap = new Map<string, number>();
  for (const tx of transactions ?? []) {
    savingsMap.set(tx.member_id, (savingsMap.get(tx.member_id) ?? 0) + (Number(tx.amount) || 0));
  }

  const loanMap = new Map<string, { count: number; total: number }>();
  for (const l of loans ?? []) {
    const prev = loanMap.get(l.member_id) ?? { count: 0, total: 0 };
    prev.count += 1;
    prev.total += Number(l.principal_amount) || 0;
    loanMap.set(l.member_id, prev);
  }

  const bankMap = new Map<
    string,
    Pick<MemberBankAccount, 'bank_name' | 'account_number' | 'account_holder_name'>
  >();
  for (const b of bankAccounts ?? []) {
    if (!bankMap.has(b.member_id)) {
      bankMap.set(b.member_id, {
        bank_name: b.bank_name,
        account_number: b.account_number,
        account_holder_name: b.account_holder_name,
      });
    }
  }

  const mappedMembers: AdminMemberRow[] = (members ?? []).map((m) => {
    const deptRel = unwrapRelation(m.departments as { name?: string } | null);
    const lStat = loanMap.get(m.id) ?? { count: 0, total: 0 };
    const { departments: _ignored, ...memberData } = m;

    return {
      ...(memberData as Member),
      department_name: deptRel?.name ?? '-',
      total_savings: savingsMap.get(m.id) ?? 0,
      active_loans_count: lStat.count,
      active_loans_total: lStat.total,
      bank_account: bankMap.get(m.id) ?? null,
    };
  });

  return {
    members: mappedMembers,
    departments: (departments ?? []) as Department[],
  };
}

export async function getAdminLoansData(): Promise<{
  loans: AdminLoanRow[];
  departments: string[];
}> {
  const supabase = await createClient();
  const { data: loans } = await supabase
    .from('loans')
    .select('*, members(full_name, member_code, departments(name))')
    .order('created_at', { ascending: false });

  const deptSet = new Set<string>();
  const rows: AdminLoanRow[] = (loans ?? []).map((row) => {
    const memberRel = unwrapRelation(
      row.members as {
        full_name?: string;
        member_code?: string;
        departments?: { name?: string } | Array<{ name?: string }> | null;
      } | null
    );
    const deptName = unwrapRelation(memberRel?.departments)?.name ?? '-';
    if (deptName !== '-') deptSet.add(deptName);
    const { members: _ignored, ...loanData } = row;
    return {
      ...(loanData as Loan),
      member_name: memberRel?.full_name ?? '-',
      member_code: memberRel?.member_code ?? '-',
      department_name: deptName,
    };
  });

  return {
    loans: rows,
    departments: Array.from(deptSet).sort(),
  };
}

export interface PayrollMemberLine {
  member_id: string;
  member_code: string;
  member_name: string;
  department_name: string;
  principal_savings: number;
  mandatory_savings: number;
  loan_installments: number;
  total_deduction: number;
  installment_notes: string;
}

export async function getAdminPayrollData(selectedPeriodKey?: string) {
  const supabase = await createClient();

  const { data: periods } = await supabase
    .from('payroll_periods')
    .select('*')
    .order('period_key', { ascending: false });

  const now = new Date();
  const currentMonthKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const periodList = periods ?? [];
  const activeKey =
    selectedPeriodKey && /^\d{4}-\d{2}$/.test(selectedPeriodKey)
      ? selectedPeriodKey
      : periodList[0]?.period_key ?? currentMonthKey;

  const activePeriod = periodList.find((p) => p.period_key === activeKey) ?? null;

  let lines: PayrollMemberLine[] = [];

  if (activePeriod) {
    const { data: txs } = await supabase
      .from('transactions')
      .select(
        'member_id, transaction_type, amount, installment_no, status, loans(loan_code, term_months), members(member_code, full_name, departments(name))'
      )
      .eq('period_id', activePeriod.id)
      .neq('status', 'voided');

    const grouped = new Map<string, PayrollMemberLine>();

    for (const tx of txs ?? []) {
      const memberRel = unwrapRelation(
        tx.members as {
          member_code?: string;
          full_name?: string;
          departments?: { name?: string } | Array<{ name?: string }> | null;
        } | null
      );
      const deptName = unwrapRelation(memberRel?.departments)?.name ?? '-';
      const loanRel = unwrapRelation(
        tx.loans as { loan_code?: string; term_months?: number } | null
      );

      const entry = grouped.get(tx.member_id) ?? {
        member_id: tx.member_id,
        member_code: memberRel?.member_code ?? '-',
        member_name: memberRel?.full_name ?? '-',
        department_name: deptName,
        principal_savings: 0,
        mandatory_savings: 0,
        loan_installments: 0,
        total_deduction: 0,
        installment_notes: '',
      };

      const amt = Number(tx.amount) || 0;
      if (tx.transaction_type === 'principal_savings') {
        entry.principal_savings += amt;
      } else if (tx.transaction_type === 'mandatory_savings') {
        entry.mandatory_savings += amt;
      } else if (tx.transaction_type === 'loan_installment') {
        entry.loan_installments += amt;
        const note = loanRel
          ? `${loanRel.loan_code} (${tx.installment_no ?? '-'}/${loanRel.term_months ?? '-'})`
          : `Cicilan ke-${tx.installment_no ?? '-'}`;
        entry.installment_notes = entry.installment_notes
          ? `${entry.installment_notes}, ${note}`
          : note;
      }

      entry.total_deduction =
        entry.principal_savings + entry.mandatory_savings + entry.loan_installments;
      grouped.set(tx.member_id, entry);
    }

    lines = Array.from(grouped.values()).sort((a, b) =>
      a.member_code.localeCompare(b.member_code)
    );
  }

  return {
    activeKey,
    currentMonthKey,
    activePeriod,
    periods: periodList,
    lines,
  };
}

export async function getAdminSettingsPageData() {
  const [supabase, settings] = await Promise.all([createClient(), getCooperativeSettings()]);

  const [{ data: departments }, { data: roles }, { data: adminUsers }, { data: activityLogs }] =
    await Promise.all([
      supabase.from('departments').select('*').order('name', { ascending: true }),
      supabase.from('admin_roles').select('*').order('created_at', { ascending: true }),
      supabase
        .from('admin_users')
        .select('*, admin_roles(name, code)')
        .order('created_at', { ascending: true }),
      supabase
        .from('activity_logs')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(50),
    ]);

  const mappedAdmins = (adminUsers ?? []).map((u) => {
    const roleRel = unwrapRelation(u.admin_roles as { name?: string; code?: string } | null);
    const { admin_roles: _ignored, ...rest } = u;
    return {
      ...(rest as AdminUser),
      role_name: roleRel?.name ?? '-',
      role_code: roleRel?.code ?? '-',
    };
  });

  return {
    settings,
    departments: (departments ?? []) as Department[],
    roles: (roles ?? []) as AdminRole[],
    adminUsers: mappedAdmins,
    activityLogs: activityLogs ?? [],
  };
}
