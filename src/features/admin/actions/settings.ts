'use server';

import crypto from 'node:crypto';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { logAdminActivity, verifyAdminActionPermission } from '@/lib/auth/admin';
import type { AdminPermission } from '@/types/database';

export interface SettingsActionResult {
  ok: boolean;
  message: string;
  credentials?: { username: string; tempPassword: string };
}

function generateTempPassword(): string {
  const chars = 'abcdefghjkmnpqrstuvwxyz23456789';
  const bytes = crypto.randomBytes(8);
  let out = '';
  for (let i = 0; i < 8; i++) out += chars[bytes[i] % chars.length];
  return out;
}

export async function updateCooperativeSettingsAction(input: {
  cooperativeName: string;
  loanInterestRatePct: number;
  monthlyMandatorySavings: number;
  principalSavingsDefault: number;
  maxLoanAmount: number;
  availableTenorsText: string;
}): Promise<SettingsActionResult> {
  const perm = await verifyAdminActionPermission('settings.manage');
  if (!perm.ok) return perm;

  const tenors = input.availableTenorsText
    .split(',')
    .map((s) => Number.parseInt(s.trim(), 10))
    .filter((n) => Number.isInteger(n) && n > 0 && n <= 60);

  const uniqueTenors = Array.from(new Set(tenors)).sort((a, b) => a - b);

  const schema = z.object({
    cooperativeName: z.string().trim().min(2, 'Nama koperasi wajib diisi.'),
    loanInterestRatePct: z.number().min(0, 'Bunga tidak boleh negatif.').max(100),
    monthlyMandatorySavings: z.number().int().min(0),
    principalSavingsDefault: z.number().int().min(0),
    maxLoanAmount: z.number().int().positive('Maksimal pinjaman harus lebih dari Rp0.'),
  });

  const parsed = schema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, message: parsed.error.issues[0]?.message ?? 'Pengaturan tidak valid.' };
  }
  if (uniqueTenors.length === 0) {
    return { ok: false, message: 'Masukkan minimal 1 pilihan tenor valid (contoh: 3, 6, 10, 12).' };
  }

  const supabase = await createClient();
  const now = new Date().toISOString();

  const upserts = [
    { key: 'cooperative_name', value: parsed.data.cooperativeName },
    { key: 'loan_interest_rate_pct', value: parsed.data.loanInterestRatePct },
    { key: 'monthly_mandatory_savings', value: parsed.data.monthlyMandatorySavings },
    { key: 'principal_savings_default', value: parsed.data.principalSavingsDefault },
    { key: 'max_loan_amount', value: parsed.data.maxLoanAmount },
    { key: 'available_tenors', value: uniqueTenors },
  ].map((item) => ({
    ...item,
    updated_by: perm.ctx.admin.id,
    updated_at: now,
  }));

  const { error } = await supabase
    .from('cooperative_settings')
    .upsert(upserts, { onConflict: 'key' });

  if (error) {
    return { ok: false, message: 'Gagal menyimpan pengaturan koperasi.' };
  }

  await logAdminActivity(perm.ctx, {
    action: 'UPDATE_COOPERATIVE_SETTINGS',
    entityType: 'cooperative_settings',
    entityId: 'global',
    summary: `Memperbarui pengaturan (bunga ${parsed.data.loanInterestRatePct}%, iuran Rp${parsed.data.monthlyMandatorySavings.toLocaleString('id-ID')}, maks pinjaman Rp${parsed.data.maxLoanAmount.toLocaleString('id-ID')})`,
  });

  revalidatePath('/admin');
  revalidatePath('/admin/settings');
  revalidatePath('/member');
  revalidatePath('/member/loans/new');
  revalidatePath('/member/profile');

  return { ok: true, message: 'Pengaturan koperasi berhasil diperbarui.' };
}

export async function createDepartmentAction(name: string): Promise<SettingsActionResult> {
  const perm = await verifyAdminActionPermission('settings.manage');
  if (!perm.ok) return perm;

  const trimmed = name.trim();
  if (trimmed.length < 2) {
    return { ok: false, message: 'Nama departemen minimal 2 karakter.' };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from('departments')
    .insert({ name: trimmed, is_active: true });

  if (error) {
    return { ok: false, message: 'Departemen sudah ada atau gagal disimpan.' };
  }

  await logAdminActivity(perm.ctx, {
    action: 'CREATE_DEPARTMENT',
    entityType: 'department',
    entityId: trimmed,
    summary: `Menambahkan departemen baru: ${trimmed}`,
  });

  revalidatePath('/admin/settings');
  revalidatePath('/admin/members');
  return { ok: true, message: `Departemen "${trimmed}" berhasil ditambahkan.` };
}

export async function toggleDepartmentAction(
  id: string,
  isActive: boolean
): Promise<SettingsActionResult> {
  const perm = await verifyAdminActionPermission('settings.manage');
  if (!perm.ok) return perm;

  const supabase = await createClient();
  const { error } = await supabase
    .from('departments')
    .update({ is_active: isActive })
    .eq('id', id);

  if (error) return { ok: false, message: 'Gagal mengubah status departemen.' };

  revalidatePath('/admin/settings');
  revalidatePath('/admin/members');
  return { ok: true, message: 'Status departemen diperbarui.' };
}

export async function createAdminUserAction(input: {
  username: string;
  fullName: string;
  roleId: string;
}): Promise<SettingsActionResult> {
  const perm = await verifyAdminActionPermission('roles.manage');
  if (!perm.ok) return perm;

  const schema = z.object({
    username: z
      .string()
      .trim()
      .toLowerCase()
      .regex(/^[a-z0-9._-]{3,30}$/, 'Username hanya boleh huruf kecil, angka, titik, atau strip.'),
    fullName: z.string().trim().min(2, 'Nama lengkap minimal 2 karakter.'),
    roleId: z.string().uuid('Role pengurus wajib dipilih.'),
  });

  const parsed = schema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, message: parsed.error.issues[0]?.message ?? 'Data pengurus tidak valid.' };
  }

  const adminClient = createAdminClient();
  const tempPassword = generateTempPassword();
  const authEmail = `${parsed.data.username}@admin.koperasisunday.local`;

  const { data: authCreated, error: authErr } = await adminClient.auth.admin.createUser({
    email: authEmail,
    password: tempPassword,
    email_confirm: true,
  });

  if (authErr || !authCreated.user) {
    return {
      ok: false,
      message: authErr?.message ?? 'Gagal membuat akun login pengurus (username mungkin sudah dipakai).',
    };
  }

  const { data: inserted, error: insertErr } = await adminClient
    .from('admin_users')
    .insert({
      auth_user_id: authCreated.user.id,
      username: parsed.data.username,
      full_name: parsed.data.fullName,
      role_id: parsed.data.roleId,
      status: 'active',
    })
    .select('id')
    .single();

  if (insertErr || !inserted) {
    await adminClient.auth.admin.deleteUser(authCreated.user.id).catch(() => {});
    return { ok: false, message: 'Gagal menyimpan akun pengurus baru.' };
  }

  await logAdminActivity(perm.ctx, {
    action: 'CREATE_ADMIN_USER',
    entityType: 'admin_user',
    entityId: inserted.id,
    summary: `Menambahkan akun pengurus ${parsed.data.fullName} (${parsed.data.username})`,
  });

  revalidatePath('/admin/settings');
  return {
    ok: true,
    message: `Akun pengurus ${parsed.data.fullName} berhasil dibuat.`,
    credentials: { username: parsed.data.username, tempPassword },
  };
}

export async function updateAdminUserAction(input: {
  id: string;
  roleId: string;
  status: 'active' | 'inactive';
}): Promise<SettingsActionResult> {
  const perm = await verifyAdminActionPermission('roles.manage');
  if (!perm.ok) return perm;

  if (input.id === perm.ctx.admin.id && input.status === 'inactive') {
    return { ok: false, message: 'Anda tidak dapat menonaktifkan akun Anda sendiri.' };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from('admin_users')
    .update({ role_id: input.roleId, status: input.status })
    .eq('id', input.id);

  if (error) return { ok: false, message: 'Gagal memperbarui akun pengurus.' };

  await logAdminActivity(perm.ctx, {
    action: 'UPDATE_ADMIN_USER',
    entityType: 'admin_user',
    entityId: input.id,
    summary: `Memperbarui role/status akun pengurus (${input.status})`,
  });

  revalidatePath('/admin/settings');
  return { ok: true, message: 'Akun pengurus berhasil diperbarui.' };
}

export async function resetAdminPasswordAction(adminId: string): Promise<SettingsActionResult> {
  const perm = await verifyAdminActionPermission('roles.manage');
  if (!perm.ok) return perm;

  const adminClient = createAdminClient();
  const { data: target } = await adminClient
    .from('admin_users')
    .select('id, auth_user_id, username, full_name')
    .eq('id', adminId)
    .maybeSingle();

  if (!target || !target.auth_user_id) {
    return { ok: false, message: 'Akun pengurus tidak ditemukan.' };
  }

  const tempPassword = generateTempPassword();
  const { error } = await adminClient.auth.admin.updateUserById(target.auth_user_id, {
    password: tempPassword,
  });

  if (error) return { ok: false, message: 'Gagal mereset password pengurus.' };

  await logAdminActivity(perm.ctx, {
    action: 'RESET_ADMIN_PASSWORD',
    entityType: 'admin_user',
    entityId: target.id,
    summary: `Mereset password akun pengurus ${target.full_name} (${target.username})`,
  });

  return {
    ok: true,
    message: `Password baru untuk ${target.full_name} berhasil dibuat.`,
    credentials: { username: target.username, tempPassword },
  };
}

export async function updateRolePermissionsAction(
  roleId: string,
  permissions: AdminPermission[]
): Promise<SettingsActionResult> {
  const perm = await verifyAdminActionPermission('roles.manage');
  if (!perm.ok) return perm;

  const supabase = await createClient();
  const { data: role } = await supabase
    .from('admin_roles')
    .select('id, code, name')
    .eq('id', roleId)
    .maybeSingle();

  if (!role) return { ok: false, message: 'Role tidak ditemukan.' };

  // Lindungi super_admin agar tidak kehilangan izin kelola role secara tidak sengaja
  const finalPermissions =
    role.code === 'super_admin'
      ? Array.from(new Set([...permissions, 'roles.manage', 'settings.manage', 'dashboard.view']))
      : Array.from(new Set(permissions));

  const { error } = await supabase
    .from('admin_roles')
    .update({ permissions: finalPermissions })
    .eq('id', roleId);

  if (error) return { ok: false, message: 'Gagal menyimpan perubahan hak akses role.' };

  await logAdminActivity(perm.ctx, {
    action: 'UPDATE_ROLE_PERMISSIONS',
    entityType: 'admin_role',
    entityId: role.code,
    summary: `Memperbarui izin role ${role.name} (${finalPermissions.length} izin aktif)`,
  });

  revalidatePath('/admin/settings');
  return { ok: true, message: `Hak akses untuk role "${role.name}" berhasil disimpan.` };
}

export async function createCustomRoleAction(input: {
  name: string;
  description: string;
  permissions: AdminPermission[];
}): Promise<SettingsActionResult> {
  const perm = await verifyAdminActionPermission('roles.manage');
  if (!perm.ok) return perm;

  const trimmed = input.name.trim();
  if (trimmed.length < 2) {
    return { ok: false, message: 'Nama role minimal 2 karakter.' };
  }

  const code = trimmed
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '');

  const supabase = await createClient();
  const { error } = await supabase.from('admin_roles').insert({
    code: code || `role_${Date.now()}`,
    name: trimmed,
    description: input.description.trim(),
    permissions: input.permissions.length > 0 ? input.permissions : ['dashboard.view'],
    is_system: false,
  });

  if (error) {
    return { ok: false, message: 'Gagal membuat role baru (nama/kode mungkin sudah ada).' };
  }

  await logAdminActivity(perm.ctx, {
    action: 'CREATE_CUSTOM_ROLE',
    entityType: 'admin_role',
    entityId: code,
    summary: `Membuat role custom baru: ${trimmed}`,
  });

  revalidatePath('/admin/settings');
  return { ok: true, message: `Role "${trimmed}" berhasil ditambahkan.` };
}
