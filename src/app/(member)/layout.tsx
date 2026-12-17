import { getCooperativeSettings, requireMemberSession } from '@/lib/auth/session';
import { getMemberLoansAndApplications } from '@/features/member/queries';
import { MemberShell } from '@/features/member/components/MemberShell';

export default async function MemberLayout({ children }: { children: React.ReactNode }) {
  const [{ member }, settings] = await Promise.all([
    requireMemberSession(),
    getCooperativeSettings(),
  ]);

  const { applications } = await getMemberLoansAndApplications(member.id);
  const pendingCount = applications.filter(
    (app) => app.status === 'pending' || app.status === 'approved'
  ).length;

  return (
    <MemberShell
      cooperativeName={settings.cooperative_name}
      memberName={member.full_name}
      pendingCount={pendingCount}
    >
      {children}
    </MemberShell>
  );
}
