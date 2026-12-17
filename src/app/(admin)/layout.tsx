import { createClient } from '@/lib/supabase/server';
import { getCooperativeSettings } from '@/lib/auth/session';
import { requireAdminSession } from '@/lib/auth/admin';
import { AdminShell } from '@/features/admin/components/AdminShell';

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const [{ admin }, settings, supabase] = await Promise.all([
    requireAdminSession(),
    getCooperativeSettings(),
    createClient(),
  ]);

  const { count: pendingCount } = await supabase
    .from('loan_applications')
    .select('id', { count: 'exact', head: true })
    .in('status', ['pending', 'approved']);

  return (
    <AdminShell
      cooperativeName={settings.cooperative_name}
      adminName={admin.full_name}
      roleName={admin.role.name}
      permissions={admin.role.permissions}
      pendingApplicationsCount={pendingCount ?? 0}
    >
      {children}
    </AdminShell>
  );
}
