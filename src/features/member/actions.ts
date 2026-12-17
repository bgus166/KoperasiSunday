'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { getCooperativeSettings, requireMemberSession } from '@/lib/auth/session';
import { calculateFlatLoanSimulation, formatRupiah } from '@/lib/formatters';
import { getMemberBankAccountWithLock } from '@/features/member/queries';

export interface ActionResult {
  ok: boolean;
  message: string;
}

async function generateShortApplicationCode(): Promise<string> {
  try {
    const adminClient = createAdminClient();
    const { data: rows } = await adminClient
      .from('loan_applications')
      .select('application_code');

    let maxSeq = 0;
    for (const row of rows ?? []) {
      const match = row.application_code.match(/^PJ-(\d+)$/);
      if (match) {
        const n = Number.parseInt(match[1], 10);
        if (n > maxSeq) maxSeq = n;
      }
    }
    const nextNum = Math.max(maxSeq + 1, (rows?.length ?? 0) + 1);
    return `PJ-${String(nextNum).padStart(4, '0')}`;
  } catch {
    const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
    return `PJ-${rand}`;
  }
}

export async function submitLoanApplicationAction(input: {
  requestedAmount: number;
  tenorMonths: number;
  bankAccountId: string;
  reason?: string;
  payrollConsent: boolean;
}): Promise<ActionResult> {
  const [{ member }, settings] = await Promise.all([
    requireMemberSession(),
    getCooperativeSettings(),
  ]);

  const schema = z.object({
    requestedAmount: z
      .number()
      .int('Nominal harus berupa angka bulat.')
      .positive('Nominal pinjaman wajib lebih dari Rp0.')
      .max(
        settings.max_loan_amount,
        `Nominal pinjaman melebihi batas maksimal (${formatRupiah(settings.max_loan_amount)}).`
      ),
    tenorMonths: z
      .number()
      .int()
      .refine(
        (val) => settings.available_tenors.includes(val),
        'Pilihan tenor tidak sesuai pengaturan koperasi.'
      ),
    bankAccountId: z.string().uuid('Rekening bank tujuan tidak valid.'),
    reason: z.string().trim().max(500, 'Alasan maksimal 500 karakter.').optional(),
    payrollConsent: z.literal(true, {
      errorMap: () => ({ message: 'Anda wajib menyetujui pemotongan gaji bulanan.' }),
    }),
  });

  const parsed = schema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      message: parsed.error.issues[0]?.message ?? 'Data pengajuan tidak valid.',
    };
  }

  const supabase = await createClient();

  // Pastikan rekening milik anggota yang sedang login
  const { data: bankAccount } = await supabase
    .from('member_bank_accounts')
    .select('*')
    .eq('id', parsed.data.bankAccountId)
    .eq('member_id', member.id)
    .maybeSingle();

  if (!bankAccount) {
    return {
      ok: false,
      message: 'Rekening bank tujuan tidak ditemukan. Silakan isi Data Bank terlebih dahulu.',
    };
  }

  // Cek apakah anggota masih punya pinjaman aktif (untuk flag warning ke pengurus)
  const { count: activeLoansCount } = await supabase
    .from('loans')
    .select('id', { count: 'exact', head: true })
    .eq('member_id', member.id)
    .eq('status', 'active');

  const simulation = calculateFlatLoanSimulation(
    parsed.data.requestedAmount,
    parsed.data.tenorMonths,
    settings.loan_interest_rate_pct
  );

  const applicationCode = await generateShortApplicationCode();

  const { error: insertError } = await supabase.from('loan_applications').insert({
    application_code: applicationCode,
    member_id: member.id,
    bank_account_id: bankAccount.id,
    bank_name_snapshot: bankAccount.bank_name,
    account_number_snapshot: bankAccount.account_number,
    account_holder_snapshot: bankAccount.account_holder_name,
    requested_amount: parsed.data.requestedAmount,
    tenor_months: parsed.data.tenorMonths,
    interest_rate_pct: settings.loan_interest_rate_pct,
    total_interest_amount: simulation.totalInterest,
    total_repayment_amount: simulation.totalRepayment,
    monthly_installment: simulation.monthlyInstallment,
    reason: parsed.data.reason || null,
    payroll_consent: true,
    has_active_loan_warning: (activeLoansCount ?? 0) > 0,
    status: 'pending',
  });

  if (insertError) {
    return {
      ok: false,
      message: 'Gagal menyimpan pengajuan pinjaman. Silakan coba lagi.',
    };
  }

  revalidatePath('/member');
  revalidatePath('/member/loans');

  return {
    ok: true,
    message: 'Pengajuan pinjaman berhasil dikirim dan menunggu persetujuan pengurus.',
  };
}

export async function upsertBankAccountAction(input: {
  bankName: string;
  accountNumber: string;
  accountHolderName: string;
}): Promise<ActionResult> {
  const { member } = await requireMemberSession();

  const schema = z.object({
    bankName: z.string().trim().min(2, 'Nama bank wajib dipilih atau diisi.'),
    accountNumber: z
      .string()
      .trim()
      .regex(/^\d{5,25}$/, 'Nomor rekening harus berupa 5–25 digit angka.'),
    accountHolderName: z
      .string()
      .trim()
      .min(2, 'Nama pemilik rekening wajib diisi.')
      .max(120, 'Nama pemilik rekening terlalu panjang.'),
  });

  const parsed = schema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      message: parsed.error.issues[0]?.message ?? 'Data rekening bank tidak valid.',
    };
  }

  const { account, isLocked, lockReason } = await getMemberBankAccountWithLock(member.id);
  if (isLocked) {
    return {
      ok: false,
      message: lockReason ?? 'Rekening bank sedang dikunci karena terkait pinjaman aktif.',
    };
  }

  const supabase = await createClient();

  if (account) {
    const { error } = await supabase
      .from('member_bank_accounts')
      .update({
        bank_name: parsed.data.bankName,
        account_number: parsed.data.accountNumber,
        account_holder_name: parsed.data.accountHolderName,
      })
      .eq('id', account.id)
      .eq('member_id', member.id);

    if (error) {
      return {
        ok: false,
        message: error.message || 'Gagal memperbarui data rekening bank.',
      };
    }
  } else {
    const { error } = await supabase.from('member_bank_accounts').insert({
      member_id: member.id,
      bank_name: parsed.data.bankName,
      account_number: parsed.data.accountNumber,
      account_holder_name: parsed.data.accountHolderName,
      is_primary: true,
    });

    if (error) {
      return {
        ok: false,
        message: 'Gagal menyimpan rekening bank.',
      };
    }
  }

  revalidatePath('/member');
  revalidatePath('/member/bank');
  revalidatePath('/member/loans/new');

  return { ok: true, message: 'Rekening bank pencairan berhasil disimpan.' };
}

export async function updateMemberWhatsappAction(whatsappNumber: string): Promise<ActionResult> {
  const { member } = await requireMemberSession();
  const trimmed = whatsappNumber.trim();

  if (trimmed.length > 0 && !/^[0-9+\-\s]{8,20}$/.test(trimmed)) {
    return {
      ok: false,
      message: 'Format nomor WhatsApp tidak valid (contoh: 081234567890).',
    };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from('members')
    .update({ whatsapp_number: trimmed || null })
    .eq('id', member.id);

  if (error) {
    return { ok: false, message: 'Gagal memperbarui nomor WhatsApp.' };
  }

  revalidatePath('/member/profile');
  return { ok: true, message: 'Nomor WhatsApp berhasil diperbarui.' };
}

export async function changeMemberPasswordAction(input: {
  currentPassword: string;
  newPassword: string;
  confirmPassword: string;
}): Promise<ActionResult> {
  await requireMemberSession();

  const schema = z
    .object({
      currentPassword: z.string().min(1, 'Password lama wajib diisi.'),
      newPassword: z.string().min(6, 'Password baru minimal 6 karakter.'),
      confirmPassword: z.string().min(1, 'Konfirmasi password wajib diisi.'),
    })
    .refine((data) => data.newPassword === data.confirmPassword, {
      message: 'Konfirmasi password baru tidak cocok.',
      path: ['confirmPassword'],
    });

  const parsed = schema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      message: parsed.error.issues[0]?.message ?? 'Periksa kembali input password Anda.',
    };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user?.email) {
    return { ok: false, message: 'Sesi akun tidak ditemukan.' };
  }

  // Verifikasi password lama terlebih dahulu
  const { error: verifyError } = await supabase.auth.signInWithPassword({
    email: user.email,
    password: parsed.data.currentPassword,
  });

  if (verifyError) {
    return { ok: false, message: 'Password lama tidak sesuai.' };
  }

  const { error: updateError } = await supabase.auth.updateUser({
    password: parsed.data.newPassword,
  });

  if (updateError) {
    return { ok: false, message: 'Gagal mengganti password. Coba lagi nanti.' };
  }

  return { ok: true, message: 'Password berhasil diperbarui.' };
}
