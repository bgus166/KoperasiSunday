import { hasAdminPermission, requireAdminSession } from '@/lib/auth/admin';
import { getAdminLoansData } from '@/features/admin/queries';
import { AdminLoansClient } from '@/features/admin/components/AdminLoansClient';

export default async function AdminLoansPage() {
  const [{ admin }, { loans, departments }] = await Promise.all([
    requireAdminSession('loans.view'),
    getAdminLoansData(),
  ]);

  return (
    <AdminLoansClient
      loans={loans}
      departments={departments}
      canExport={hasAdminPermission(admin.role.permissions, 'reports.export')}
    />
  );
}
