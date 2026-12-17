import { createClient } from '@/lib/supabase/server';
import type { Loan, LoanApplication, MemberBankAccount } from '@/types/database';

export interface MemberSavingsSummary {
  principalSavings: number;
  mandatorySavings: number;
  totalSavings: number;
}

export async function getMemberSavingsSummary(memberId: string): Promise<MemberSavingsSummary> {
  const supabase = await createClient();
  const { data: rows } = await supabase
    .from('transactions')
    .select('transaction_type, amount')
    .eq('member_id', memberId)
    .eq('status', 'finalized')
    .in('transaction_type', ['principal_savings', 'mandatory_savings']);

  let principalSavings = 0;
  let mandatorySavings = 0;

  for (const row of rows ?? []) {
    const amt = Number(row.amount) || 0;
    if (row.transaction_type === 'principal_savings') {
      principalSavings += amt;
    } else if (row.transaction_type === 'mandatory_savings') {
      mandatorySavings += amt;
    }
  }

  return {
    principalSavings,
    mandatorySavings,
    totalSavings: principalSavings + mandatorySavings,
  };
}

export async function getMemberBankAccountWithLock(memberId: string): Promise<{
  account: MemberBankAccount | null;
  isLocked: boolean;
  lockReason: string | null;
}> {
  const supabase = await createClient();

  const { data: account } = await supabase
    .from('member_bank_accounts')
    .select('*')
    .eq('member_id', memberId)
    .order('is_primary', { ascending: false })
    .order('created_at', { ascending: true })
    .limit(1)
    .maybeSingle();

  if (!account) {
    return { account: null, isLocked: false, lockReason: null };
  }

  const [{ data: pendingOrApproved }, { data: activeLoans }] = await Promise.all([
    supabase
      .from('loan_applications')
      .select('id, status')
      .eq('bank_account_id', account.id)
      .in('status', ['pending', 'approved'])
      .limit(1),
    supabase
      .from('loans')
      .select('id, loan_applications!inner(bank_account_id)')
      .eq('member_id', memberId)
      .eq('status', 'active')
      .eq('loan_applications.bank_account_id', account.id)
      .limit(1),
  ]);

  if (pendingOrApproved && pendingOrApproved.length > 0) {
    return {
      account: account as MemberBankAccount,
      isLocked: true,
      lockReason:
        'Rekening dikunci sementara karena sedang digunakan pada pengajuan pinjaman yang masih diproses.',
    };
  }

  if (activeLoans && activeLoans.length > 0) {
    return {
      account: account as MemberBankAccount,
      isLocked: true,
      lockReason:
        'Rekening dikunci sementara karena masih ada pinjaman aktif yang terkait dengan rekening ini.',
    };
  }

  return {
    account: account as MemberBankAccount,
    isLocked: false,
    lockReason: null,
  };
}

export async function getMemberLoansAndApplications(memberId: string): Promise<{
  loans: Loan[];
  applications: LoanApplication[];
}> {
  const supabase = await createClient();

  const [{ data: loans }, { data: applications }] = await Promise.all([
    supabase
      .from('loans')
      .select('*')
      .eq('member_id', memberId)
      .order('created_at', { ascending: false }),
    supabase
      .from('loan_applications')
      .select('*')
      .eq('member_id', memberId)
      .order('created_at', { ascending: false }),
  ]);

  return {
    loans: (loans ?? []) as Loan[],
    applications: (applications ?? []) as LoanApplication[],
  };
}
