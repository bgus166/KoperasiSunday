import { getCooperativeSettings, requireMemberSession } from '@/lib/auth/session';
import {
  getMemberBankAccountWithLock,
  getMemberLoansAndApplications,
} from '@/features/member/queries';
import { LoanApplicationForm } from '@/features/member/components/LoanApplicationForm';

export default async function MemberNewLoanPage() {
  const [{ member }, settings] = await Promise.all([
    requireMemberSession(),
    getCooperativeSettings(),
  ]);

  const [{ account }, { loans }] = await Promise.all([
    getMemberBankAccountWithLock(member.id),
    getMemberLoansAndApplications(member.id),
  ]);

  const hasActiveLoan = loans.some((l) => l.status === 'active');

  return (
    <LoanApplicationForm
      settings={settings}
      bankAccount={account}
      hasActiveLoan={hasActiveLoan}
    />
  );
}
