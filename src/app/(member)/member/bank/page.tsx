import { requireMemberSession } from '@/lib/auth/session';
import { getMemberBankAccountWithLock } from '@/features/member/queries';
import { BankAccountForm } from '@/features/member/components/BankAccountForm';

export default async function MemberBankPage() {
  const { member } = await requireMemberSession();
  const { account, isLocked, lockReason } = await getMemberBankAccountWithLock(member.id);

  return <BankAccountForm account={account} isLocked={isLocked} lockReason={lockReason} />;
}
