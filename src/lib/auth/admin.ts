import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { isSupabaseConfigured } from '@/lib/auth/session';
import type { AdminPermission, AdminRole, AdminUser } from '@/types/database';

export interface AdminSessionContext {
  authUserId: string;
  admin: AdminUser & {
    role: Pick<AdminRole, 'id' | 'code' | 'name' | 'permissions'>;
  };
}

export function hasAdminPermission(
  permissions: readonly string[],
  required: AdminPermission
): boolean {
  return permissions.includes(required);
}

/**
 * Verifikasi sesi pengurus aktif & optional permission check.
 * Mengarahkan anggota ke /member, user belum login ke /login,
 * dan pengurus tanpa hak akses ke /admin.
 */
export async function requireAdminSession(
  requiredPermission?: AdminPermission
): Promise<AdminSessionContext> {
  if (!isSupabaseConfigured()) {
    redirect('/login');
  }

  const supabase = await createClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) {
    redirect('/login');
  }

  const { data: adminRow } = await supabase
    .from('admin_users')
    .select('*, admin_roles(id, code, name, permissions)')
    .eq('auth_user_id', user.id)
    .maybeSingle();

  if (!adminRow) {
    const { data: memberRow } = await supabase
      .from('members')
      .select('id')
      .eq('auth_user_id', user.id)
      .eq('status', 'active')
      .maybeSingle();

    if (memberRow) {
      redirect('/member');
    }
    redirect('/login');
  }

  if (adminRow.status !== 'active') {
    await supabase.auth.signOut();
    redirect('/login?error=inactive');
  }

  const roleRel = adminRow.admin_roles as
    | Pick<AdminRole, 'id' | 'code' | 'name' | 'permissions'>
    | Array<Pick<AdminRole, 'id' | 'code' | 'name' | 'permissions'>>
    | null;
  const role = Array.isArray(roleRel) ? roleRel[0] : roleRel;

  if (!role) {
    redirect('/login');
  }

  if (requiredPermission && !hasAdminPermission(role.permissions ?? [], requiredPermission)) {
    redirect('/admin?forbidden=1');
  }

  const { admin_roles: _ignored, ...adminData } = adminRow;

  return {
    authUserId: user.id,
    admin: {
      ...(adminData as AdminUser),
      role: {
        id: role.id,
        code: role.code,
        name: role.name,
        permissions: (role.permissions ?? []) as AdminPermission[],
      },
    },
  };
}

/**
 * Helper khusus Server Action agar mengembalikan pesan error rapi tanpa throw redirect
 * ketika role tidak memiliki izin.
 */
export async function verifyAdminActionPermission(
  requiredPermission: AdminPermission
): Promise<
  | { ok: true; ctx: AdminSessionContext }
  | { ok: false; message: string }
> {
  if (!isSupabaseConfigured()) {
    return { ok: false, message: 'Konfigurasi Supabase belum tersedia.' };
  }

  const supabase = await createClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) {
    return { ok: false, message: 'Sesi login telah berakhir. Silakan login kembali.' };
  }

  const { data: adminRow } = await supabase
    .from('admin_users')
    .select('*, admin_roles(id, code, name, permissions)')
    .eq('auth_user_id', user.id)
    .eq('status', 'active')
    .maybeSingle();

  if (!adminRow) {
    return { ok: false, message: 'Akses ditolak. Akun pengurus tidak aktif.' };
  }

  const roleRel = adminRow.admin_roles as
    | Pick<AdminRole, 'id' | 'code' | 'name' | 'permissions'>
    | Array<Pick<AdminRole, 'id' | 'code' | 'name' | 'permissions'>>
    | null;
  const role = Array.isArray(roleRel) ? roleRel[0] : roleRel;

  if (!role || !hasAdminPermission(role.permissions ?? [], requiredPermission)) {
    return {
      ok: false,
      message: `Akses ditolak. Role "${role?.name ?? 'Anda'}" tidak memiliki izin untuk aksi ini.`,
    };
  }

  const { admin_roles: _ignored, ...adminData } = adminRow;

  return {
    ok: true,
    ctx: {
      authUserId: user.id,
      admin: {
        ...(adminData as AdminUser),
        role: {
          id: role.id,
          code: role.code,
          name: role.name,
          permissions: (role.permissions ?? []) as AdminPermission[],
        },
      },
    },
  };
}

export async function logAdminActivity(
  ctx: AdminSessionContext,
  payload: {
    action: string;
    entityType: string;
    entityId: string;
    summary: string;
    metadata?: Record<string, unknown>;
  }
): Promise<void> {
  const supabase = await createClient();
  await supabase.from('activity_logs').insert({
    actor_user_id: ctx.authUserId,
    actor_role: `${ctx.admin.full_name} (${ctx.admin.role.name})`,
    action: payload.action,
    entity_type: payload.entityType,
    entity_id: payload.entityId,
    summary: payload.summary,
    metadata: payload.metadata ?? {},
  });
}
