import { hasAdminPermission, requireAdminSession } from '@/lib/auth/admin';
import { getAdminPayrollData } from '@/features/admin/queries';
import { AdminPayrollClient } from '@/features/admin/components/AdminPayrollClient';

export default async function AdminPayrollPage({
  searchParams,
}: {
  searchParams: Promise<{ period?: string }>;
}) {
  const [{ admin }, params] = await Promise.all([
    requireAdminSession('payroll.view'),
    searchParams,
  ]);

  const data = await getAdminPayrollData(params.period);

  return (
    <AdminPayrollClient
      activeKey={data.activeKey}
      activePeriod={data.activePeriod}
      lines={data.lines}
      canFinalize={hasAdminPermission(admin.role.permissions, 'payroll.finalize')}
      canExport={hasAdminPermission(admin.role.permissions, 'reports.export')}
    />
  );
}
