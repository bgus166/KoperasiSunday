import type {
  BalanceReconciliationStatus,
  CooperativeSettings,
  Loan,
  LoanWithDetails,
  Member,
  RepaymentRule,
  Transaction,
} from '../../../shared/types.js';

export function resolveEffectiveRule(
  loan: Loan,
  settings: CooperativeSettings
): RepaymentRule {
  if (loan.repayment_rule && loan.repayment_rule !== 'unspecified') {
    return loan.repayment_rule;
  }
  return settings.loan_calculation_rule || 'unspecified';
}

export function evaluateLoan(
  loan: Loan,
  member: Member | undefined,
  allTransactions: Transaction[],
  settings: CooperativeSettings
): LoanWithDetails {
  const loanTxns = allTransactions.filter(
    (t) =>
      t.loan_id === loan.loan_id &&
      t.transaction_type === 'loan_installment' &&
      t.status !== 'voided'
  );

  const totalPaidFromTxns = loanTxns.reduce((sum, t) => sum + t.amount, 0);
  const installmentNos = loanTxns
    .map((t) => t.installment_no)
    .filter((n): n is number => n !== null && Number.isFinite(n));

  const maxRecordedInstNo =
    installmentNos.length > 0 ? Math.max(...installmentNos) : loan.current_installment_no;
  const effectiveInstallmentNo = Math.max(loan.current_installment_no, maxRecordedInstNo);

  const validationFlags: string[] = [];

  // Validate term & installment reasonableness
  if (loan.term_months <= 0) {
    validationFlags.push('Loan term (months) must be greater than 0.');
  } else if (loan.term_months > 120) {
    validationFlags.push(`Loan term (${loan.term_months} months) exceeds 120-month reasonableness check.`);
  }

  if (loan.loan_amount <= 0) {
    validationFlags.push('Loan principal amount must be greater than Rp 0.');
  }

  if (loan.installment_per_period <= 0) {
    validationFlags.push('Installment amount per period must be greater than Rp 0.');
  }

  if (effectiveInstallmentNo < 0) {
    validationFlags.push('Installment number cannot be negative.');
  } else if (loan.term_months > 0 && effectiveInstallmentNo > loan.term_months) {
    validationFlags.push(
      `Installment #${effectiveInstallmentNo} exceeds configured term of ${loan.term_months} months.`
    );
  }

  // Check for duplicate installment numbers among non-correction transactions
  const seenInst = new Set<number>();
  for (const txn of loanTxns) {
    if (!txn.is_correction && txn.installment_no !== null) {
      if (seenInst.has(txn.installment_no)) {
        validationFlags.push(`Duplicate installment #${txn.installment_no} recorded for this loan.`);
      }
      seenInst.add(txn.installment_no);
    }
  }

  // Balance reconciliation — NEVER guess when rule is unspecified!
  const effectiveRule = resolveEffectiveRule(loan, settings);
  let expectedBalance: number | null = null;
  let reconciliationStatus: BalanceReconciliationStatus = loan.balance_reconciliation_status;
  let reconciliationMessage = '';

  const installmentsCompleted = Math.max(effectiveInstallmentNo, 0);

  if (effectiveRule === 'unspecified') {
    expectedBalance = null;
    reconciliationStatus = 'needs_review';
    reconciliationMessage =
      'Interest, fee, or repayment method is not specified. Preserved source balance without making calculation assumptions; flagged for review.';
  } else if (effectiveRule === 'principal_only') {
    // Under principal_only (0% interest, Rp 0 fee):
    // If all historical installments are recorded in Transactions, prefer opening_balance - totalPaidFromTxns;
    // otherwise when opening_balance matches loan_amount and prior installments predate system, compare with installment_per_period * effectiveInstallmentNo.
    const basePrincipal = loan.opening_balance > 0 ? loan.opening_balance : loan.loan_amount;
    const paidBySchedule = loan.installment_per_period * installmentsCompleted;
    const paidEstimate =
      loanTxns.length >= installmentsCompleted && installmentsCompleted > 0
        ? totalPaidFromTxns
        : Math.max(totalPaidFromTxns, paidBySchedule);
    expectedBalance = Math.max(0, Math.round(basePrincipal - paidEstimate));

    if (loan.source_outstanding_balance !== null) {
      const diff = Math.abs(Math.round(loan.source_outstanding_balance - expectedBalance));
      if (diff > 0) {
        reconciliationStatus = 'mismatch';
        reconciliationMessage = `Preserved source balance (Rp ${loan.source_outstanding_balance.toLocaleString('id-ID')}) differs from principal-only expected balance (Rp ${expectedBalance.toLocaleString('id-ID')}) by Rp ${diff.toLocaleString('id-ID')}.`;
      } else {
        reconciliationStatus = 'reconciled';
        reconciliationMessage = 'Reconciled under Principal-Only (0% interest) rule.';
      }
    } else if (loan.outstanding_balance !== null) {
      const diff = Math.abs(Math.round(loan.outstanding_balance - expectedBalance));
      if (diff > 0) {
        reconciliationStatus = 'mismatch';
        reconciliationMessage = `Recorded outstanding balance differs from principal-only expected balance by Rp ${diff.toLocaleString('id-ID')}.`;
      } else {
        reconciliationStatus = 'reconciled';
        reconciliationMessage = 'Reconciled under Principal-Only (0% interest) rule.';
      }
    } else {
      reconciliationStatus = 'reconciled';
      reconciliationMessage = 'Calculated under Principal-Only (0% interest) rule.';
    }
  } else if (effectiveRule === 'flat_interest') {
    if (settings.loan_interest_rate_pct === null) {
      expectedBalance = null;
      reconciliationStatus = 'needs_review';
      reconciliationMessage =
        'Flat interest rule selected, but annual interest rate (%) is not configured in Settings. Flagged for review.';
    } else {
      const rate = settings.loan_interest_rate_pct;
      const fee = settings.loan_admin_fee_flat ?? 0;
      const totalInterest = loan.loan_amount * (rate / 100) * (loan.term_months / 12);
      const totalObligation = Math.round(loan.loan_amount + totalInterest + fee);
      const paidBySchedule = loan.installment_per_period * installmentsCompleted;
      const paidEstimate =
        loanTxns.length >= installmentsCompleted && installmentsCompleted > 0
          ? totalPaidFromTxns
          : Math.max(totalPaidFromTxns, paidBySchedule);
      expectedBalance = Math.max(0, Math.round(totalObligation - paidEstimate));

      const referenceBalance = loan.source_outstanding_balance ?? loan.outstanding_balance;
      if (referenceBalance !== null && Math.abs(Math.round(referenceBalance - expectedBalance)) > 0) {
        reconciliationStatus = 'mismatch';
        reconciliationMessage = `Source/recorded balance differs from Flat Interest (${rate}% p.a. + Rp ${fee.toLocaleString('id-ID')} fee) expected balance (Rp ${expectedBalance.toLocaleString('id-ID')}).`;
      } else {
        reconciliationStatus = 'reconciled';
        reconciliationMessage = `Reconciled under Flat Interest (${rate}% p.a.) rule.`;
      }
    }
  }

  const remainingInstallments =
    loan.term_months > 0 ? Math.max(0, loan.term_months - effectiveInstallmentNo) : null;

  const isNearingCompletion =
    loan.status !== 'paid_off' &&
    remainingInstallments !== null &&
    remainingInstallments > 0 &&
    remainingInstallments <= settings.nearing_completion_threshold;

  // Never overwrite source balance if unspecified or mismatch; only use expectedBalance if outstanding_balance was blank & reconciled
  const displayOutstanding =
    loan.outstanding_balance !== null
      ? loan.outstanding_balance
      : reconciliationStatus === 'reconciled'
      ? expectedBalance
      : null;

  return {
    ...loan,
    current_installment_no: effectiveInstallmentNo,
    outstanding_balance: displayOutstanding,
    balance_reconciliation_status: reconciliationStatus,
    member_name: member?.name || `Unknown (${loan.member_id})`,
    payroll_department: member?.payroll_department || 'Unassigned',
    total_paid: totalPaidFromTxns,
    recorded_installments_count: loanTxns.length,
    expected_balance: expectedBalance,
    reconciliation_message: reconciliationMessage,
    validation_flags: validationFlags,
    remaining_installments: remainingInstallments,
    is_nearing_completion: isNearingCompletion,
  };
}
