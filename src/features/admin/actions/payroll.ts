'use server';

import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { getCooperativeSettings } from '@/lib/auth/session';
import { logAdminActivity, verifyAdminActionPermission } from '@/lib/auth/admin';

export interface PayrollActionResult {
  ok: boolean;
  message: string;
}

export async function generatePayrollPeriodAction(
  periodKey: string
): Promise<PayrollActionResult> {
  const perm = await verifyAdminActionPermission('payroll.finalize');
  if (!perm.ok) return perm;

  if (!/^\d{4}-\d{2}$/.test(periodKey)) {
    return { ok: false, message: 'Format periode harus YYYY-MM (contoh: 2026-12).' };
  }

  const [supabase, settings] = await Promise.all([createClient(), getCooperativeSettings()]);

  // Cek apakah periode sudah final
  const { data: existingPeriod } = await supabase
    .from('payroll_periods')
    .select('id, status')
    .eq('period_key', periodKey)
    .maybeSingle();

  if (existingPeriod?.status === 'finalized') {
    return {
      ok: false,
      message: `Periode ${periodKey} sudah difinalisasi dan tidak dapat digenerate ulang.`,
    };
  }

  // Ambil anggota aktif & pinjaman aktif
  const [{ data: activeMembers }, { data: activeLoans }] = await Promise.all([
    supabase.from('members').select('id').eq('status', 'active'),
    supabase
      .from('loans')
      .select('id, member_id, monthly_installment, paid_installments_count, term_months')
      .eq('status', 'active'),
  ]);

  const membersList = activeMembers ?? [];
  if (membersList.length === 0) {
    return { ok: false, message: 'Belum ada anggota berstatus aktif untuk digenerate.' };
  }

  let periodId = existingPeriod?.id;

  if (!periodId) {
    const { data: created, error: createErr } = await supabase
      .from('payroll_periods')
      .insert({
        period_key: periodKey,
        status: 'draft',
      })
      .select('id')
      .single();

    if (createErr || !created) {
      return { ok: false, message: 'Gagal membuat periode potongan gaji.' };
    }
    periodId = created.id;
  } else {
    // Hapus draft lama agar selalu sinkron dengan pinjaman aktif terbaru
    await supabase
      .from('transactions')
      .delete()
      .eq('period_id', periodId)
      .eq('status', 'draft');
  }

  const txRows: Array<{
    period_id: string;
    member_id: string;
    loan_id: string | null;
    transaction_type: 'mandatory_savings' | 'loan_installment';
    installment_no: number | null;
    amount: number;
    status: 'draft';
    notes: string;
    created_by: string;
  }> = [];

  let totalSavings = 0;
  let totalInstallments = 0;

  for (const m of membersList) {
    const mandatoryAmt = settings.monthly_mandatory_savings;
    totalSavings += mandatoryAmt;
    txRows.push({
      period_id: periodId,
      member_id: m.id,
      loan_id: null,
      transaction_type: 'mandatory_savings',
      installment_no: null,
      amount: mandatoryAmt,
      status: 'draft',
      notes: `Iuran wajib periode ${periodKey}`,
      created_by: perm.ctx.admin.id,
    });
  }

  const activeMemberIds = new Set(membersList.map((m) => m.id));
  for (const loan of activeLoans ?? []) {
    if (!activeMemberIds.has(loan.member_id)) continue;
    if (loan.paid_installments_count >= loan.term_months) continue;

    const installmentAmt = Number(loan.monthly_installment) || 0;
    const nextNo = loan.paid_installments_count + 1;
    totalInstallments += installmentAmt;
    txRows.push({
      period_id: periodId,
      member_id: loan.member_id,
      loan_id: loan.id,
      transaction_type: 'loan_installment',
      installment_no: nextNo,
      amount: installmentAmt,
      status: 'draft',
      notes: `Cicilan ke-${nextNo} dari ${loan.term_months}`,
      created_by: perm.ctx.admin.id,
    });
  }

  const { error: txErr } = await supabase.from('transactions').insert(txRows);
  if (txErr) {
    return { ok: false, message: 'Gagal menyusun daftar transaksi potongan gaji.' };
  }

  await supabase
    .from('payroll_periods')
    .update({
      total_members: membersList.length,
      total_savings_amount: totalSavings,
      total_installments_amount: totalInstallments,
    })
    .eq('id', periodId);

  await logAdminActivity(perm.ctx, {
    action: 'GENERATE_PAYROLL_DRAFT',
    entityType: 'payroll_period',
    entityId: periodKey,
    summary: `Generate draft potongan gaji ${periodKey} (${membersList.length} anggota)`,
  });

  revalidatePath('/admin');
  revalidatePath('/admin/payroll');

  return {
    ok: true,
    message: `Draft potongan gaji ${periodKey} berhasil disusun (${membersList.length} anggota).`,
  };
}

export async function finalizePayrollPeriodAction(
  periodId: string
): Promise<PayrollActionResult> {
  const perm = await verifyAdminActionPermission('payroll.finalize');
  if (!perm.ok) return perm;

  const supabase = await createClient();

  const { data: period } = await supabase
    .from('payroll_periods')
    .select('id, period_key, status')
    .eq('id', periodId)
    .maybeSingle();

  if (!period) return { ok: false, message: 'Periode tidak ditemukan.' };
  if (period.status === 'finalized') {
    return { ok: false, message: 'Periode ini sudah difinalisasi sebelumnya.' };
  }

  // Ambil transaksi draft cicilan pinjaman sebelum finalisasi
  const { data: loanTxs } = await supabase
    .from('transactions')
    .select('loan_id')
    .eq('period_id', periodId)
    .eq('transaction_type', 'loan_installment')
    .eq('status', 'draft')
    .not('loan_id', 'is', null);

  // Finalisasi semua transaksi draft di periode ini
  const { error: txUpdateErr } = await supabase
    .from('transactions')
    .update({ status: 'finalized' })
    .eq('period_id', periodId)
    .eq('status', 'draft');

  if (txUpdateErr) {
    return { ok: false, message: 'Gagal memfinalisasi transaksi potongan.' };
  }

  // Naikkan paid_installments_count (+1) untuk setiap pinjaman yang terpotong
  const loanIds = Array.from(
    new Set((loanTxs ?? []).map((t) => t.loan_id).filter((id): id is string => Boolean(id)))
  );

  if (loanIds.length > 0) {
    const { data: loansToUpdate } = await supabase
      .from('loans')
      .select('id, paid_installments_count, term_months')
      .in('id', loanIds)
      .eq('status', 'active');

    for (const loan of loansToUpdate ?? []) {
      const nextPaid = loan.paid_installments_count + 1;
      const nextStatus = nextPaid >= loan.term_months ? 'paid_off' : 'active';
      await supabase
        .from('loans')
        .update({
          paid_installments_count: nextPaid,
          status: nextStatus,
        })
        .eq('id', loan.id);
    }
  }

  // Kunci periode sebagai finalized
  const { error: periodErr } = await supabase
    .from('payroll_periods')
    .update({
      status: 'finalized',
      finalized_by: perm.ctx.admin.id,
      finalized_at: new Date().toISOString(),
    })
    .eq('id', periodId);

  if (periodErr) {
    return { ok: false, message: 'Gagal mengunci status periode.' };
  }

  await logAdminActivity(perm.ctx, {
    action: 'FINALIZE_PAYROLL_PERIOD',
    entityType: 'payroll_period',
    entityId: period.period_key,
    summary: `Memfinalisasi potongan gaji ${period.period_key} (${loanIds.length} pinjaman naik tenor)`,
  });

  revalidatePath('/admin');
  revalidatePath('/admin/payroll');
  revalidatePath('/admin/loans');
  revalidatePath('/admin/members');
  revalidatePath('/member');
  revalidatePath('/member/loans');
  revalidatePath('/member/bank');

  return {
    ok: true,
    message: `Periode ${period.period_key} berhasil difinalisasi. Saldo simpanan dan progres tenor anggota sudah diperbarui otomatis.`,
  };
}
