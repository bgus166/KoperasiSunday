import { getCooperativeSettings } from '@/lib/auth/session';
import { hasAdminPermission, requireAdminSession } from '@/lib/auth/admin';
import { getAdminMembersData } from '@/features/admin/queries';
import { AdminMembersClient } from '@/features/admin/components/AdminMembersClient';

export default async function AdminMembersPage() {
  const [{ admin }, settings, { members, departments }] = await Promise.all([
    requireAdminSession('members.view'),
    getCooperativeSettings(),
    getAdminMembersData(),
  ]);

  return (
    <AdminMembersClient
      members={members}
      departments={departments}
      defaultPrincipalSavings={settings.principal_savings_default}
      canManage={hasAdminPermission(admin.role.permissions, 'members.manage')}
      canResetPassword={hasAdminPermission(admin.role.permissions, 'members.reset_password')}
    />
  );
}
