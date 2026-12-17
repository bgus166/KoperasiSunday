import { getCooperativeSettings, requireMemberSession } from '@/lib/auth/session';
import { MemberProfileClient } from '@/features/member/components/MemberProfileClient';

export default async function MemberProfilePage() {
  const [{ member }, settings] = await Promise.all([
    requireMemberSession(),
    getCooperativeSettings(),
  ]);

  return <MemberProfileClient member={member} settings={settings} />;
}
