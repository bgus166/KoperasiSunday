import { hasAdminPermission, requireAdminSession } from '@/lib/auth/admin';
import { getAdminApplications } from '@/features/admin/queries';
import { AdminApplicationsClient } from '@/features/admin/components/AdminApplicationsClient';

export default async function AdminApplicationsPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  const [{ admin }, params, applications] = await Promise.all([
    requireAdminSession('applications.view'),
    searchParams,
    getAdminApplications(),
  ]);

  return (
    <AdminApplicationsClient
      applications={applications}
      initialTab={params.tab}
      canApprove={hasAdminPermission(admin.role.permissions, 'applications.approve')}
      canTransfer={hasAdminPermission(admin.role.permissions, 'applications.transfer')}
      canExport={hasAdminPermission(admin.role.permissions, 'reports.export')}
    />
  );
}
