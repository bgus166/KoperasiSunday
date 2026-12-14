import { Router } from 'express';
import { z } from 'zod';
import type { Loan } from '../../../shared/types.js';
import type { AuthenticatedRequest } from '../auth/middleware.js';
import type { SpreadsheetDatabase } from '../db/spreadsheetDatabase.js';
import { evaluateLoan } from '../services/loanReconciliation.js';

const createLoanSchema = z.object({
  loan_id: z.string().trim().optional(),
  member_id: z.string().trim().min(1, 'member_id is required'),
  loan_date: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/, 'loan_date must be YYYY-MM-DD'),
  loan_amount: z.number().positive('Loan amount must be positive'),
  term_months: z.number().int().min(1, 'Term must be at least 1 month').max(120, 'Term cannot exceed 120 months'),
  installment_per_period: z.number().positive('Installment amount must be positive'),
  current_installment_no: z.number().int().min(0).optional().default(0),
  status: z
    .enum(['active', 'paid_off', 'nearing_completion', 'restructured', 'defaulted'])
    .optional()
    .default('active'),
  opening_balance: z.number().nonnegative().optional(),
  outstanding_balance: z.number().nonnegative().nullable().optional(),
  repayment_rule: z.enum(['unspecified', 'principal_only', 'flat_interest']).optional(),
  notes: z.string().optional().default(''),
});

const updateLoanSchema = createLoanSchema.partial().omit({ loan_id: true });

export function createLoanRouter(db: SpreadsheetDatabase): Router {
  const router = Router();

  router.get('/', async (req, res) => {
    const [members, loans, transactions, settings] = await Promise.all([
      db.getMembers(),
      db.getLoans(),
      db.getTransactions(),
      db.getSettings(),
    ]);

    const memberMap = new Map(members.map((m) => [m.member_id, m]));
    const q = String(req.query.q || '').trim().toLowerCase();
    const memberId = String(req.query.member_id || 'all').trim();
    const status = String(req.query.status || 'all').trim();
    const reconciliation = String(req.query.reconciliation || 'all').trim();
    const dept = String(req.query.department || 'all').trim();

    let evaluated = loans.map((l) =>
      evaluateLoan(l, memberMap.get(l.member_id), transactions, settings)
    );

    evaluated = evaluated
      .filter((l) => {
        if (memberId !== 'all' && l.member_id !== memberId) return false;
        if (status !== 'all' && l.status !== status) return false;
        if (reconciliation !== 'all' && l.balance_reconciliation_status !== reconciliation) return false;
        if (dept !== 'all' && l.payroll_department !== dept) return false;
        if (q) {
          const hay = `${l.loan_id} ${l.member_id} ${l.member_name} ${l.payroll_department} ${l.notes}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => (b.last_updated || '').localeCompare(a.last_updated || '') || b.loan_id.localeCompare(a.loan_id));

    res.json({ loans: evaluated, total: evaluated.length });
  });

  router.get('/:id', async (req, res) => {
    const [members, loans, transactions, settings] = await Promise.all([
      db.getMembers(),
      db.getLoans(),
      db.getTransactions(),
      db.getSettings(),
    ]);
    const loan = loans.find((l) => l.loan_id === req.params.id);
    if (!loan) {
      res.status(404).json({ error: `Loan ${req.params.id} not found.` });
      return;
    }
    const member = members.find((m) => m.member_id === loan.member_id);
    const evaluated = evaluateLoan(loan, member, transactions, settings);
    const payments = transactions
      .filter((t) => t.loan_id === loan.loan_id && t.transaction_type === 'loan_installment')
      .sort((a, b) => (b.created_at || '').localeCompare(a.created_at || '') || b.date.localeCompare(a.date));

    res.json({ loan: evaluated, payments });
  });

  router.post('/', async (req: AuthenticatedRequest, res) => {
    const parsed = createLoanSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid loan payload' });
      return;
    }

    const data = parsed.data;
    if (data.current_installment_no > data.term_months) {
      res.status(400).json({
        error: `Current installment #${data.current_installment_no} cannot exceed term of ${data.term_months} months.`,
      });
      return;
    }

    const [members, loans, transactions, settings] = await Promise.all([
      db.getMembers(),
      db.getLoans(),
      db.getTransactions(),
      db.getSettings(),
    ]);

    const member = members.find((m) => m.member_id === data.member_id);
    if (!member) {
      res.status(400).json({ error: `Member ID "${data.member_id}" does not exist.` });
      return;
    }

    const loanId = data.loan_id?.trim() || (await db.generateNextLoanId(loans));
    if (loans.some((l) => l.loan_id.toLowerCase() === loanId.toLowerCase())) {
      res.status(409).json({ error: `Duplicate loan_id "${loanId}" already exists.` });
      return;
    }

    const effectiveRule = data.repayment_rule ?? settings.loan_calculation_rule;
    const openingBal = data.opening_balance ?? data.loan_amount;

    // Only auto-compute outstanding_balance if a clear rule is configured and user omitted it
    let initialOutstanding: number | null =
      data.outstanding_balance !== undefined ? data.outstanding_balance : null;
    if (initialOutstanding === null && effectiveRule === 'principal_only') {
      initialOutstanding = Math.max(0, openingBal - data.installment_per_period * data.current_installment_no);
    }

    const newLoan: Loan = {
      loan_id: loanId,
      member_id: data.member_id,
      loan_date: data.loan_date,
      loan_amount: data.loan_amount,
      term_months: data.term_months,
      installment_per_period: data.installment_per_period,
      current_installment_no: data.current_installment_no,
      status: data.status,
      opening_balance: openingBal,
      outstanding_balance: initialOutstanding,
      repayment_rule: effectiveRule,
      balance_reconciliation_status: effectiveRule === 'unspecified' ? 'needs_review' : 'reconciled',
      source_outstanding_balance: data.outstanding_balance ?? null,
      notes: data.notes,
      last_updated: new Date().toISOString(),
    };

    const evaluated = evaluateLoan(newLoan, member, transactions, settings);
    newLoan.balance_reconciliation_status = evaluated.balance_reconciliation_status;

    loans.push(newLoan);
    await db.saveLoans(loans);

    await db.logActivity({
      user: req.user!.username,
      role: req.user!.role,
      action: 'CREATE',
      entity: 'Loan',
      record_id: newLoan.loan_id,
      change_summary: `Created loan ${newLoan.loan_id} for ${member.name} (${member.member_id}): Rp ${newLoan.loan_amount.toLocaleString('id-ID')} / ${newLoan.term_months} months`,
    });

    res.status(201).json({ loan: evaluated });
  });

  router.put('/:id', async (req: AuthenticatedRequest, res) => {
    const parsed = updateLoanSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid loan update' });
      return;
    }

    const [members, loans, transactions, settings] = await Promise.all([
      db.getMembers(),
      db.getLoans(),
      db.getTransactions(),
      db.getSettings(),
    ]);

    const idx = loans.findIndex((l) => l.loan_id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: `Loan ${req.params.id} not found.` });
      return;
    }

    const merged: Loan = {
      ...loans[idx],
      ...parsed.data,
      last_updated: new Date().toISOString(),
    };

    if (merged.current_installment_no > merged.term_months && merged.term_months > 0) {
      res.status(400).json({
        error: `Installment #${merged.current_installment_no} cannot exceed term of ${merged.term_months} months.`,
      });
      return;
    }

    const member = members.find((m) => m.member_id === merged.member_id);
    const evaluated = evaluateLoan(merged, member, transactions, settings);
    merged.balance_reconciliation_status = evaluated.balance_reconciliation_status;

    loans[idx] = merged;
    await db.saveLoans(loans);

    await db.logActivity({
      user: req.user!.username,
      role: req.user!.role,
      action: 'UPDATE',
      entity: 'Loan',
      record_id: merged.loan_id,
      change_summary: `Updated loan ${merged.loan_id} (status: ${merged.status}, rule: ${merged.repayment_rule}, reconciliation: ${merged.balance_reconciliation_status})`,
    });

    res.json({ loan: evaluated });
  });

  return router;
}
