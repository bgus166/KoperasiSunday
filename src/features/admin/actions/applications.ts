'use server';

import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { logAdminActivity, verifyAdminActionPermission } from '@/lib/auth/admin';

export interface AdminActionResult {
  ok: boolean;
  message: string;
}

export async function approveApplicationAction(
  applicationId: string
): Promise<AdminActionResult> {
  const perm = await verifyAdminActionPermission('applications.approve');
  if (!perm.ok) return perm;

  const supabase = await createClient();
  const { data: app } = await supabase
    .from('loan_applications')
    .select('id, application_code, status')
    .eq('id', applicationId)
    .maybeSingle();

  if (!app) {
    return { ok: false, message: 'Data pengajuan tidak ditemukan.' };
  }
  if (app.status !== 'pending') {
    return { ok: false, message: 'Pengajuan ini sudah tidak berstatus menunggu approval.' };
  }

  const { error } = await supabase
    .from('loan_applications')
    .update({
      status: 'approved',
      reviewed_by: perm.ctx.admin.id,
      reviewed_at: new Date().toISOString(),
      rejection_reason: null,
    })
    .eq('id', applicationId)
    .eq('status', 'pending');

  if (error) {
    return { ok: false, message: 'Gagal menyetujui pengajuan. Coba lagi.' };
  }

  await logAdminActivity(perm.ctx, {
    action: 'APPROVE_LOAN_APPLICATION',
    entityType: 'loan_application',
    entityId: app.id,
    summary: `Menyetujui pengajuan ${app.application_code}`,
  });

  revalidatePath('/admin');
  revalidatePath('/admin/applications');
  revalidatePath('/member');
  revalidatePath('/member/loans');

  return {
    ok: true,
    message: `Pengajuan ${app.application_code} disetujui dan masuk ke antrean Siap Transfer.`,
  };
}

export async function bulkApproveApplicationsAction(
  applicationIds: string[]
): Promise<AdminActionResult> {
  const perm = await verifyAdminActionPermission('applications.approve');
  if (!perm.ok) return perm;

  const uniqueIds = Array.from(new Set(applicationIds.filter(Boolean)));
  if (uniqueIds.length === 0) {
    return { ok: false, message: 'Pilih minimal 1 pengajuan terlebih dahulu.' };
  }

  const supabase = await createClient();
  const { data: updated, error } = await supabase
    .from('loan_applications')
    .update({
      status: 'approved',
      reviewed_by: perm.ctx.admin.id,
      reviewed_at: new Date().toISOString(),
      rejection_reason: null,
    })
    .in('id', uniqueIds)
    .eq('status', 'pending')
    .select('id, application_code');

  if (error) {
    return { ok: false, message: 'Gagal memproses approval massal. Coba lagi.' };
  }

  const count = updated?.length ?? 0;
  if (count === 0) {
    return { ok: false, message: 'Tidak ada pengajuan berstatus Menunggu Approve yang terpilih.' };
  }

  await logAdminActivity(perm.ctx, {
    action: 'BULK_APPROVE_LOAN_APPLICATIONS',
    entityType: 'loan_application',
    entityId: `${count}_items`,
    summary: `Menyetujui ${count} pengajuan pinjaman sekaligus`,
    metadata: { application_codes: updated.map((u) => u.application_code) },
  });

  revalidatePath('/admin');
  revalidatePath('/admin/applications');
  revalidatePath('/member');
  revalidatePath('/member/loans');

  return {
    ok: true,
    message: `${count} pengajuan berhasil disetujui sekaligus dan masuk ke tab Siap Transfer.`,
  };
}

export async function rejectApplicationAction(
  applicationId: string,
  rejectionReason: string
): Promise<AdminActionResult> {
  const perm = await verifyAdminActionPermission('applications.approve');
  if (!perm.ok) return perm;

  const trimmedReason = rejectionReason.trim();
  if (trimmedReason.length < 3) {
    return { ok: false, message: 'Alasan penolakan wajib diisi minimal 3 karakter.' };
  }

  const supabase = await createClient();
  const { data: app } = await supabase
    .from('loan_applications')
    .select('id, application_code, status')
    .eq('id', applicationId)
    .maybeSingle();

  if (!app) {
    return { ok: false, message: 'Data pengajuan tidak ditemukan.' };
  }
  if (app.status !== 'pending') {
    return { ok: false, message: 'Hanya pengajuan berstatus Menunggu Approve yang dapat ditolak.' };
  }

  const { error } = await supabase
    .from('loan_applications')
    .update({
      status: 'rejected',
      reviewed_by: perm.ctx.admin.id,
      reviewed_at: new Date().toISOString(),
      rejection_reason: trimmedReason,
    })
    .eq('id', applicationId)
    .eq('status', 'pending');

  if (error) {
    return { ok: false, message: 'Gagal menolak pengajuan. Coba lagi.' };
  }

  await logAdminActivity(perm.ctx, {
    action: 'REJECT_LOAN_APPLICATION',
    entityType: 'loan_application',
    entityId: app.id,
    summary: `Menolak pengajuan ${app.application_code}: ${trimmedReason}`,
  });

  revalidatePath('/admin');
  revalidatePath('/admin/applications');
  revalidatePath('/member');
  revalidatePath('/member/loans');
  revalidatePath('/member/bank');

  return { ok: true, message: `Pengajuan ${app.application_code} telah ditolak.` };
}

export async function markApplicationTransferredAction(
  applicationId: string,
  transferReference?: string
): Promise<AdminActionResult> {
  const perm = await verifyAdminActionPermission('applications.transfer');
  if (!perm.ok) return perm;

  const supabase = await createClient();
  const { data: app } = await supabase
    .from('loan_applications')
    .select('id, application_code, status')
    .eq('id', applicationId)
    .maybeSingle();

  if (!app) {
    return { ok: false, message: 'Data pengajuan tidak ditemukan.' };
  }
  if (app.status !== 'approved') {
    return { ok: false, message: 'Pengajuan harus berstatus Siap Transfer terlebih dahulu.' };
  }

  const { error } = await supabase
    .from('loan_applications')
    .update({
      status: 'transferred',
      transferred_by: perm.ctx.admin.id,
      transferred_at: new Date().toISOString(),
      transfer_reference: transferReference?.trim() || null,
    })
    .eq('id', applicationId)
    .eq('status', 'approved');

  if (error) {
    return { ok: false, message: 'Gagal menandai transfer selesai. Coba lagi.' };
  }

  await logAdminActivity(perm.ctx, {
    action: 'MARK_LOAN_TRANSFERRED',
    entityType: 'loan_application',
    entityId: app.id,
    summary: `Menandai pengajuan ${app.application_code} sudah ditransfer (pinjaman aktif dibuat otomatis)`,
    metadata: transferReference?.trim() ? { transfer_reference: transferReference.trim() } : {},
  });

  revalidatePath('/admin');
  revalidatePath('/admin/applications');
  revalidatePath('/admin/loans');
  revalidatePath('/member');
  revalidatePath('/member/loans');

  return {
    ok: true,
    message: `Pengajuan ${app.application_code} ditandai sudah ditransfer dan otomatis masuk ke daftar Pinjaman Berjalan.`,
  };
}

export async function bulkMarkApplicationsTransferredAction(
  applicationIds: string[],
  transferReference?: string
): Promise<AdminActionResult> {
  const perm = await verifyAdminActionPermission('applications.transfer');
  if (!perm.ok) return perm;

  const uniqueIds = Array.from(new Set(applicationIds.filter(Boolean)));
  if (uniqueIds.length === 0) {
    return { ok: false, message: 'Pilih minimal 1 pengajuan terlebih dahulu.' };
  }

  const supabase = await createClient();
  const { data: updated, error } = await supabase
    .from('loan_applications')
    .update({
      status: 'transferred',
      transferred_by: perm.ctx.admin.id,
      transferred_at: new Date().toISOString(),
      transfer_reference: transferReference?.trim() || null,
    })
    .in('id', uniqueIds)
    .eq('status', 'approved')
    .select('id, application_code');

  if (error) {
    return { ok: false, message: 'Gagal menandai transfer massal. Coba lagi.' };
  }

  const count = updated?.length ?? 0;
  if (count === 0) {
    return { ok: false, message: 'Tidak ada pengajuan berstatus Siap Transfer yang terpilih.' };
  }

  await logAdminActivity(perm.ctx, {
    action: 'BULK_MARK_LOANS_TRANSFERRED',
    entityType: 'loan_application',
    entityId: `${count}_items`,
    summary: `Menandai ${count} pengajuan sudah ditransfer sekaligus (pinjaman aktif dibuat otomatis)`,
    metadata: {
      application_codes: updated.map((u) => u.application_code),
      ...(transferReference?.trim() ? { transfer_reference: transferReference.trim() } : {}),
    },
  });

  revalidatePath('/admin');
  revalidatePath('/admin/applications');
  revalidatePath('/admin/loans');
  revalidatePath('/member');
  revalidatePath('/member/loans');

  return {
    ok: true,
    message: `${count} pengajuan berhasil ditandai sudah ditransfer dan otomatis masuk ke Pinjaman Berjalan.`,
  };
}

export async function cancelApprovedApplicationAction(
  applicationId: string,
  mode: 'reject' | 'revert_pending',
  reason: string
): Promise<AdminActionResult> {
  // Boleh dilakukan oleh Finance (applications.transfer) maupun Approver/Super Admin
  let perm = await verifyAdminActionPermission('applications.transfer');
  if (!perm.ok) {
    perm = await verifyAdminActionPermission('applications.approve');
  }
  if (!perm.ok) return perm;

  const trimmedReason = reason.trim();
  if (mode === 'reject' && trimmedReason.length < 3) {
    return { ok: false, message: 'Alasan pembatalan wajib diisi minimal 3 karakter.' };
  }

  const adminClient = createAdminClient();
  const { data: app } = await adminClient
    .from('loan_applications')
    .select('id, application_code, status')
    .eq('id', applicationId)
    .maybeSingle();

  if (!app) {
    return { ok: false, message: 'Data pengajuan tidak ditemukan.' };
  }
  if (app.status !== 'approved') {
    return {
      ok: false,
      message: 'Hanya pengajuan berstatus Siap Transfer yang dapat dibatalkan.',
    };
  }

  const updatePayload =
    mode === 'revert_pending'
      ? {
          status: 'pending',
          reviewed_by: null,
          reviewed_at: null,
          rejection_reason: null,
        }
      : {
          status: 'rejected',
          reviewed_by: perm.ctx.admin.id,
          reviewed_at: new Date().toISOString(),
          rejection_reason: trimmedReason,
        };

  const { error } = await adminClient
    .from('loan_applications')
    .update(updatePayload)
    .eq('id', applicationId)
    .eq('status', 'approved');

  if (error) {
    return { ok: false, message: 'Gagal membatalkan pengajuan transfer. Coba lagi.' };
  }

  await logAdminActivity(perm.ctx, {
    action: mode === 'revert_pending' ? 'REVERT_APPROVED_TO_PENDING' : 'CANCEL_APPROVED_TRANSFER',
    entityType: 'loan_application',
    entityId: app.id,
    summary:
      mode === 'revert_pending'
        ? `Mengembalikan pengajuan ${app.application_code} ke Butuh Approve${
            trimmedReason ? `: ${trimmedReason}` : ''
          }`
        : `Membatalkan transfer pengajuan ${app.application_code}: ${trimmedReason}`,
  });

  revalidatePath('/admin');
  revalidatePath('/admin/applications');
  revalidatePath('/member');
  revalidatePath('/member/loans');
  revalidatePath('/member/bank');

  return {
    ok: true,
    message:
      mode === 'revert_pending'
        ? `Pengajuan ${app.application_code} dikembalikan ke tab Butuh Approve.`
        : `Pengajuan transfer ${app.application_code} berhasil dibatalkan.`,
  };
}
