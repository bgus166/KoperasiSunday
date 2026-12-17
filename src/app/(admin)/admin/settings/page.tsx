import { redirect } from 'next/navigation';
import { hasAdminPermission, requireAdminSession } from '@/lib/auth/admin';
import { getAdminSettingsPageData } from '@/features/admin/queries';
import { AdminSettingsClient } from '@/features/admin/components/AdminSettingsClient';

export default async function AdminSettingsPage() {
  const { admin } = await requireAdminSession();

  const canManageSettings = hasAdminPermission(admin.role.permissions, 'settings.manage');
  const canManageRoles = hasAdminPermission(admin.role.permissions, 'roles.manage');

  if (!canManageSettings && !canManageRoles) {
    redirect('/admin?forbidden=1');
  }

  const data = await getAdminSettingsPageData();

  return (
    <AdminSettingsClient
      settings={data.settings}
      departments={data.departments}
      roles={data.roles}
      adminUsers={data.adminUsers}
      activityLogs={data.activityLogs}
      canManageSettings={canManageSettings}
      canManageRoles={canManageRoles}
    />
  );
}
