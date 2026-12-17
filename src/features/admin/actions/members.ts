'use server';

import crypto from 'node:crypto';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { logAdminActivity, verifyAdminActionPermission } from '@/lib/auth/admin';

export interface MemberCredentialPayload {
  memberCode: string;
  username: string;
  tempPassword: string;
}

export interface MemberActionResult {
  ok: boolean;
  message: string;
  credentials?: MemberCredentialPayload;
}

function generateTempPassword(): string {
  // Password sementara 8 karakter yang mudah dibaca (tanpa karakter ambigu 0/O/l/1)
  const chars = 'abcdefghjkmnpqrstuvwxyz23456789';
  const bytes = crypto.randomBytes(8);
  let out = '';
  for (let i = 0; i < 8; i++) {
    out += chars[bytes[i] % chars.length];
  }
  return out;
}

function slugFirstName(fullName: string): string {
  const first = fullName.trim().split(/\s+/)[0] ?? 'anggota';
  const cleaned = first.toLowerCase().replace(/[^a-z0-9]/g, '');
  return cleaned || 'anggota';
}

export async function createMemberAction(input: {
  fullName: string;
  departmentId: string;
  joinDate: string;
  whatsappNumber?: string;
  initialSavings?: number;
  notes?: string;
}): Promise<MemberActionResult> {
  const perm = await verifyAdminActionPermission('members.manage');
  if (!perm.ok) return perm;

  const schema = z.object({
    fullName: z.string().trim().min(2, 'Nama lengkap minimal 2 karakter.'),
    departmentId: z.string().uuid('Departemen wajib dipilih.'),
    joinDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Tanggal bergabung wajib diisi.'),
    whatsappNumber: z.string().trim().max(25).optional(),
    initialSavings: z.number().int().min(0).optional(),
    notes: z.string().trim().max(300).optional(),
  });

  const parsed = schema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, message: parsed.error.issues[0]?.message ?? 'Data anggota tidak valid.' };
  }

  const adminClient = createAdminClient();

  // Hitung nomor urut bergabung berikutnya dari member_code / total members
  const { data: existingMembers } = await adminClient
    .from('members')
    .select('member_code, username');

  let maxSeq = 0;
  const existingUsernames = new Set<string>();
  for (const row of existingMembers ?? []) {
    existingUsernames.add(row.username.toLowerCase());
    const m = row.member_code.match(/(\d+)$/);
    if (m) {
      const n = Number.parseInt(m[1], 10);
      if (n > maxSeq) maxSeq = n;
    }
  }

  let nextSeq = maxSeq + 1;
  const baseSlug = slugFirstName(parsed.data.fullName);
  let seqStr = String(nextSeq).padStart(3, '0');
  let username = `${baseSlug}${seqStr}`;
  while (existingUsernames.has(username)) {
    nextSeq += 1;
    seqStr = String(nextSeq).padStart(3, '0');
    username = `${baseSlug}${seqStr}`;
  }

  const memberCode = `KS-${seqStr}`;
  const tempPassword = generateTempPassword();
  const authEmail = `${username}@member.koperasisunday.local`;

  const { data: authCreated, error: authErr } = await adminClient.auth.admin.createUser({
    email: authEmail,
    password: tempPassword,
    email_confirm: true,
  });

  if (authErr || !authCreated.user) {
    return {
      ok: false,
      message: authErr?.message ?? 'Gagal membuat akun login anggota di Supabase Auth.',
    };
  }

  const { data: createdMember, error: insertErr } = await adminClient
    .from('members')
    .insert({
      auth_user_id: authCreated.user.id,
      member_code: memberCode,
      username,
      full_name: parsed.data.fullName,
      department_id: parsed.data.departmentId,
      join_date: parsed.data.joinDate,
      whatsapp_number: parsed.data.whatsappNumber || null,
      status: 'active',
      notes: parsed.data.notes || null,
    })
    .select('id')
    .single();

  if (insertErr || !createdMember) {
    // Rollback auth user jika insert members gagal
    await adminClient.auth.admin.deleteUser(authCreated.user.id).catch(() => {});
    return { ok: false, message: 'Gagal menyimpan data anggota baru.' };
  }

  // Jika ada simpanan pokok / saldo awal, catat di periode bulan berjalan
  const initialSavings = parsed.data.initialSavings ?? 0;
  if (initialSavings > 0) {
    const periodKey = parsed.data.joinDate.slice(0, 7);
    const { data: period } = await adminClient
      .from('payroll_periods')
      .upsert(
        { period_key: periodKey, status: 'finalized', finalized_at: new Date().toISOString() },
        { onConflict: 'period_key' }
      )
      .select('id')
      .single();

    if (period) {
      await adminClient.from('transactions').insert({
        period_id: period.id,
        member_id: createdMember.id,
        transaction_type: 'principal_savings',
        amount: initialSavings,
        status: 'finalized',
        notes: 'Simpanan pokok / saldo awal pendaftaran',
        created_by: perm.ctx.admin.id,
      });
    }
  }

  await logAdminActivity(perm.ctx, {
    action: 'CREATE_MEMBER',
    entityType: 'member',
    entityId: createdMember.id,
    summary: `Menambahkan anggota baru ${parsed.data.fullName} (${username})`,
  });

  revalidatePath('/admin');
  revalidatePath('/admin/members');

  return {
    ok: true,
    message: `Anggota ${parsed.data.fullName} berhasil ditambahkan.`,
    credentials: { memberCode, username, tempPassword },
  };
}

export async function updateMemberAction(input: {
  id: string;
  fullName: string;
  departmentId: string;
  joinDate: string;
  whatsappNumber?: string;
  notes?: string;
}): Promise<MemberActionResult> {
  const perm = await verifyAdminActionPermission('members.manage');
  if (!perm.ok) return perm;

  const supabase = await createClient();
  const { error } = await supabase
    .from('members')
    .update({
      full_name: input.fullName.trim(),
      department_id: input.departmentId,
      join_date: input.joinDate,
      whatsapp_number: input.whatsappNumber?.trim() || null,
      notes: input.notes?.trim() || null,
    })
    .eq('id', input.id);

  if (error) {
    return { ok: false, message: 'Gagal memperbarui data anggota.' };
  }

  await logAdminActivity(perm.ctx, {
    action: 'UPDATE_MEMBER',
    entityType: 'member',
    entityId: input.id,
    summary: `Memperbarui profil anggota ${input.fullName.trim()}`,
  });

  revalidatePath('/admin/members');
  return { ok: true, message: 'Data anggota berhasil diperbarui.' };
}

export async function toggleMemberStatusAction(
  memberId: string,
  nextStatus: 'active' | 'inactive'
): Promise<MemberActionResult> {
  const perm = await verifyAdminActionPermission('members.manage');
  if (!perm.ok) return perm;

  const supabase = await createClient();
  const { data: member } = await supabase
    .from('members')
    .select('id, full_name, username')
    .eq('id', memberId)
    .maybeSingle();

  if (!member) return { ok: false, message: 'Anggota tidak ditemukan.' };

  const { error } = await supabase
    .from('members')
    .update({ status: nextStatus })
    .eq('id', memberId);

  if (error) return { ok: false, message: 'Gagal mengubah status anggota.' };

  await logAdminActivity(perm.ctx, {
    action: 'TOGGLE_MEMBER_STATUS',
    entityType: 'member',
    entityId: member.id,
    summary: `Mengubah status ${member.full_name} (${member.username}) menjadi ${nextStatus}`,
  });

  revalidatePath('/admin');
  revalidatePath('/admin/members');
  return {
    ok: true,
    message: `Status ${member.full_name} berhasil diubah menjadi ${
      nextStatus === 'active' ? 'Aktif' : 'Non-Aktif'
    }.`,
  };
}

export async function resetMemberPasswordAction(memberId: string): Promise<MemberActionResult> {
  const perm = await verifyAdminActionPermission('members.reset_password');
  if (!perm.ok) return perm;

  const adminClient = createAdminClient();
  const { data: member } = await adminClient
    .from('members')
    .select('id, auth_user_id, member_code, username, full_name')
    .eq('id', memberId)
    .maybeSingle();

  if (!member) {
    return { ok: false, message: 'Anggota tidak ditemukan.' };
  }

  const tempPassword = generateTempPassword();

  if (member.auth_user_id) {
    const { error } = await adminClient.auth.admin.updateUserById(member.auth_user_id, {
      password: tempPassword,
    });
    if (error) {
      return { ok: false, message: 'Gagal mereset password di Supabase Auth.' };
    }
  } else {
    const authEmail = `${member.username}@member.koperasisunday.local`;
    const { data: created, error } = await adminClient.auth.admin.createUser({
      email: authEmail,
      password: tempPassword,
      email_confirm: true,
    });
    if (error || !created.user) {
      return { ok: false, message: 'Gagal membuat akun autentikasi untuk anggota ini.' };
    }
    await adminClient
      .from('members')
      .update({ auth_user_id: created.user.id })
      .eq('id', member.id);
  }

  await logAdminActivity(perm.ctx, {
    action: 'RESET_MEMBER_PASSWORD',
    entityType: 'member',
    entityId: member.id,
    summary: `Mereset password portal anggota ${member.full_name} (${member.username})`,
  });

  return {
    ok: true,
    message: `Password baru untuk ${member.full_name} berhasil dibuat.`,
    credentials: {
      memberCode: member.member_code,
      username: member.username,
      tempPassword,
    },
  };
}
