import { requireMemberSession } from '@/lib/auth/session';
import { getMemberLoansAndApplications } from '@/features/member/queries';
import { MemberLoansClient } from '@/features/member/components/MemberLoansClient';

export default async function MemberLoansPage() {
  const { member } = await requireMemberSession();
  const { loans, applications } = await getMemberLoansAndApplications(member.id);

  return <MemberLoansClient loans={loans} applications={applications} />;
}
