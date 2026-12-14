import { Router } from 'express';
import { z } from 'zod';
import type { PeriodRecord, PeriodStatus, Transaction } from '../../../shared/types.js';
import { requireRole, type AuthenticatedRequest } from '../auth/middleware.js';
import type { SpreadsheetDatabase } from '../db/spreadsheetDatabase.js';

const createTxnSchema = z.object({
  period: z.string().regex(/^\d{4}-\d{2}$/, 'Period must be YYYY-MM'),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be YYYY-MM-DD'),
  member_id: z.string().trim().min(1, 'member_id is required'),
  loan_id: z.string().trim().optional().default(''),
  transaction_type: z.string().trim().min(1, 'transaction_type is required'),
  installment_no: z.number().int().positive().nullable().optional().default(null),
  amount: z.number().positive('Amount must be greater than Rp 0'),
  notes: z.string().optional().default(''),
});

const correctionSchema = z.object({
  new_amount: z.number().nonnegative('Corrected amount must be >= 0'),
  reason: z.string().trim().min(5, 'A clear correction reason (min 5 chars) is required for auditability'),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
});

const periodStatusSchema = z.object({
  status: z.enum(['draft', 'reviewed', 'finalized']),
  notes: z.string().optional(),
  reopen_reason: z.string().trim().optional(),
});

export function createTransactionRouter(db: SpreadsheetDatabase): Router {
  const router = Router();

  router.get('/', async (req, res) => {
    const [members, loans, transactions] = await Promise.all([
      db.getMembers(),
      db.getLoans(),
      db.getTransactions(),
    ]);

    const memberMap = new Map(members.map((m) => [m.member_id, m]));
    const loanMap = new Map(loans.map((l) => [l.loan_id, l]));

    const period = String(req.query.period || 'all').trim();
    const memberId = String(req.query.member_id || 'all').trim();
    const dept = String(req.query.department || 'all').trim();
    const type = String(req.query.transaction_type || 'all').trim();
    const status = String(req.query.status || 'all').trim();
    const q = String(req.query.q || '').trim().toLowerCase();

    const filtered = transactions
      .filter((t) => {
        const m = memberMap.get(t.member_id);
        if (period !== 'all' && t.period !== period) return false;
        if (memberId !== 'all' && t.member_id !== memberId) return false;
        if (dept !== 'all' && m?.payroll_department !== dept) return false;
        if (type !== 'all' && t.transaction_type !== type) return false;
        if (status !== 'all' && t.status !== status) return false;
        if (q) {
          const hay = `${t.transaction_id} ${t.member_id} ${m?.name || ''} ${t.loan_id} ${t.notes} ${t.correction_reason}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => (b.created_at || '').localeCompare(a.created_at || '') || b.date.localeCompare(a.date));

    const enriched = filtered.map((t) => {
      const m = memberMap.get(t.member_id);
      const l = t.loan_id ? loanMap.get(t.loan_id) : undefined;
      return {
        ...t,
        member_name: m?.name || t.member_id,
        payroll_department: m?.payroll_department || 'Unassigned',
        loan_label: l ? `${l.loan_id} (${l.term_months}m)` : '',
      };
    });

    res.json({ transactions: enriched, total: enriched.length });
  });

  router.post('/', async (req: AuthenticatedRequest, res) => {
    const parsed = createTxnSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid transaction data' });
      return;
    }

    const data = parsed.data;
    const periodStatus = await db.getPeriodStatus(data.period);
    if (periodStatus === 'finalized') {
      res.status(409).json({
        error: `Period ${data.period} is finalized. New direct entries are locked — an Admin must record a traceable correction instead.`,
      });
      return;
    }

    const [members, loans, transactions, periods] = await Promise.all([
      db.getMembers(),
      db.getLoans(),
      db.getTransactions(),
      db.getPeriods(),
    ]);

    const member = members.find((m) => m.member_id === data.member_id);
    if (!member) {
      res.status(400).json({ error: `Member "${data.member_id}" not found.` });
      return;
    }

    if (data.transaction_type === 'loan_installment') {
      if (!data.loan_id) {
        res.status(400).json({ error: 'Loan ID is required for loan installment transactions.' });
        return;
      }
      const loan = loans.find((l) => l.loan_id === data.loan_id);
      if (!loan) {
        res.status(400).json({ error: `Loan "${data.loan_id}" not found.` });
        return;
      }
      if (loan.member_id !== data.member_id) {
        res.status(400).json({
          error: `Loan "${data.loan_id}" belongs to ${loan.member_id}, not ${data.member_id}.`,
        });
        return;
      }
      if (data.installment_no !== null && loan.term_months > 0 && data.installment_no > loan.term_months) {
        res.status(400).json({
          error: `Installment #${data.installment_no} exceeds loan term of ${loan.term_months} months.`,
        });
        return;
      }

      // Advance current_installment_no & update principal-only balance only if rule is explicitly principal_only
      if (data.installment_no !== null && data.installment_no > loan.current_installment_no) {
        loan.current_installment_no = data.installment_no;
      }
      if (loan.repayment_rule === 'principal_only' && loan.outstanding_balance !== null) {
        loan.outstanding_balance = Math.max(0, loan.outstanding_balance - data.amount);
        if (loan.outstanding_balance === 0) {
          loan.status = 'paid_off';
        }
      }
      loan.last_updated = new Date().toISOString();
      await db.saveLoans(loans);
    }

    const txnId = await db.generateNextTransactionId(transactions);
    const now = new Date().toISOString();

    const newTxn: Transaction = {
      transaction_id: txnId,
      period: data.period,
      date: data.date,
      member_id: data.member_id,
      loan_id: data.loan_id,
      transaction_type: data.transaction_type,
      installment_no: data.installment_no,
      amount: data.amount,
      status: periodStatus === 'reviewed' ? 'reviewed' : 'draft',
      is_correction: false,
      correction_of_id: '',
      correction_reason: '',
      import_batch_id: '',
      notes: data.notes,
      created_at: now,
      created_by: req.user!.username,
    };

    transactions.push(newTxn);
    await db.saveTransactions(transactions);

    if (!periods.some((p) => p.period === data.period)) {
      periods.push({
        period: data.period,
        status: 'draft',
        reviewed_by: '',
        reviewed_at: '',
        finalized_by: '',
        finalized_at: '',
        notes: '',
      });
      await db.savePeriods(periods);
    }

    await db.logActivity({
      user: req.user!.username,
      role: req.user!.role,
      action: 'CREATE',
      entity: 'Transaction',
      record_id: newTxn.transaction_id,
      change_summary: `Recorded ${newTxn.transaction_type} of Rp ${newTxn.amount.toLocaleString('id-ID')} for ${member.name} (${newTxn.period})`,
    });

    res.status(201).json({ transaction: newTxn });
  });

  router.put('/:id', async (req: AuthenticatedRequest, res) => {
    const transactions = await db.getTransactions();
    const idx = transactions.findIndex((t) => t.transaction_id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: `Transaction ${req.params.id} not found.` });
      return;
    }

    const existing = transactions[idx];
    const periodStatus = await db.getPeriodStatus(existing.period);
    if (periodStatus === 'finalized' || existing.status === 'finalized') {
      res.status(409).json({
        error:
          'Cannot edit a transaction in a finalized period. Use the traceable Correction workflow so report history remains auditable.',
      });
      return;
    }

    const amount = req.body.amount !== undefined ? Number(req.body.amount) : existing.amount;
    if (!Number.isFinite(amount) || amount <= 0) {
      res.status(400).json({ error: 'Amount must be a positive number.' });
      return;
    }

    const updated: Transaction = {
      ...existing,
      amount,
      date: req.body.date || existing.date,
      installment_no:
        req.body.installment_no !== undefined ? req.body.installment_no : existing.installment_no,
      notes: req.body.notes !== undefined ? String(req.body.notes) : existing.notes,
    };

    transactions[idx] = updated;
    await db.saveTransactions(transactions);

    await db.logActivity({
      user: req.user!.username,
      role: req.user!.role,
      action: 'UPDATE',
      entity: 'Transaction',
      record_id: updated.transaction_id,
      change_summary: `Updated transaction ${updated.transaction_id}: Rp ${existing.amount.toLocaleString('id-ID')} -> Rp ${updated.amount.toLocaleString('id-ID')}`,
    });

    res.json({ transaction: updated });
  });

  router.post('/:id/void', async (req: AuthenticatedRequest, res) => {
    const transactions = await db.getTransactions();
    const idx = transactions.findIndex((t) => t.transaction_id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: `Transaction ${req.params.id} not found.` });
      return;
    }

    const existing = transactions[idx];
    const periodStatus = await db.getPeriodStatus(existing.period);
    if (periodStatus === 'finalized' || existing.status === 'finalized') {
      res.status(409).json({
        error:
          'Cannot directly void a finalized transaction. Admins must issue a traceable Correction entry.',
      });
      return;
    }

    transactions[idx].status = 'voided';
    await db.saveTransactions(transactions);

    await db.logActivity({
      user: req.user!.username,
      role: req.user!.role,
      action: 'VOID',
      entity: 'Transaction',
      record_id: existing.transaction_id,
      change_summary: `Voided draft/reviewed transaction ${existing.transaction_id} (Rp ${existing.amount.toLocaleString('id-ID')})`,
    });

    res.json({ transaction: transactions[idx] });
  });

  /**
   * Traceable Correction Workflow for Finalized Periods (Admin Only).
   * Preserves the original finalized transaction untouched and creates an immutable adjustment entry
   * linked via `correction_of_id` with an explicit audit reason.
   */
  router.post('/:id/correct', requireRole('admin'), async (req: AuthenticatedRequest, res) => {
    const parsed = correctionSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid correction payload' });
      return;
    }

    const transactions = await db.getTransactions();
    const original = transactions.find((t) => t.transaction_id === req.params.id);
    if (!original) {
      res.status(404).json({ error: `Original transaction ${req.params.id} not found.` });
      return;
    }

    const delta = Math.round(parsed.data.new_amount - original.amount);
    if (delta === 0) {
      res.status(400).json({ error: 'New amount is identical to original amount; no correction needed.' });
      return;
    }

    const txnId = await db.generateNextTransactionId(transactions);
    const now = new Date().toISOString();

    const correctionTxn: Transaction = {
      transaction_id: txnId,
      period: original.period,
      date: parsed.data.date || now.slice(0, 10),
      member_id: original.member_id,
      loan_id: original.loan_id,
      transaction_type: original.transaction_type,
      installment_no: original.installment_no,
      amount: delta,
      status: 'finalized',
      is_correction: true,
      correction_of_id: original.transaction_id,
      correction_reason: parsed.data.reason,
      import_batch_id: '',
      notes: `Traceable adjustment of ${original.transaction_id}: Rp ${original.amount.toLocaleString('id-ID')} -> Rp ${parsed.data.new_amount.toLocaleString('id-ID')}`,
      created_at: now,
      created_by: req.user!.username,
    };

    transactions.push(correctionTxn);
    await db.saveTransactions(transactions);

    await db.logActivity({
      user: req.user!.username,
      role: req.user!.role,
      action: 'CORRECTION',
      entity: 'Transaction',
      record_id: correctionTxn.transaction_id,
      change_summary: `Created traceable correction ${correctionTxn.transaction_id} (delta ${delta >= 0 ? '+' : ''}Rp ${delta.toLocaleString('id-ID')}) for finalized ${original.transaction_id}. Reason: ${parsed.data.reason}`,
    });

    res.status(201).json({ correction: correctionTxn });
  });

  // ==================== PERIOD STATUSES ====================

  router.get('/periods', async (_req, res) => {
    const [periods, transactions] = await Promise.all([
      db.getPeriods(),
      db.getTransactions(),
    ]);

    const periodMap = new Map<string, PeriodRecord>(periods.map((p) => [p.period, p]));
    for (const t of transactions) {
      if (t.period && !periodMap.has(t.period)) {
        periodMap.set(t.period, {
          period: t.period,
          status: 'draft',
          reviewed_by: '',
          reviewed_at: '',
          finalized_by: '',
          finalized_at: '',
          notes: '',
        });
      }
    }

    const list = [...periodMap.values()]
      .sort((a, b) => b.period.localeCompare(a.period))
      .map((p) => {
        const txns = transactions.filter((t) => t.period === p.period && t.status !== 'voided');
        return {
          ...p,
          transaction_count: txns.length,
          total_amount: txns.reduce((s, t) => s + t.amount, 0),
        };
      });

    res.json({ periods: list });
  });

  router.post('/periods/:period/status', async (req: AuthenticatedRequest, res) => {
    const periodParam = String(req.params.period || '').trim();
    if (!/^\d{4}-\d{2}$/.test(periodParam)) {
      res.status(400).json({ error: 'Period must be YYYY-MM.' });
      return;
    }
    const parsed = periodStatusSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid status. Must be draft, reviewed, or finalized.' });
      return;
    }

    const targetStatus: PeriodStatus = parsed.data.status;

    // Only Admin can finalize or reopen a finalized period
    const periods = await db.getPeriods();
    const existingIdx = periods.findIndex((p) => p.period === periodParam);
    const currentStatus: PeriodStatus = existingIdx >= 0 ? periods[existingIdx].status : 'draft';

    if (currentStatus === 'finalized' && targetStatus !== 'finalized') {
      if (req.user!.role !== 'admin') {
        res.status(403).json({
          error: 'Only Admins can reopen a finalized period.',
        });
        return;
      }
      const reason = (parsed.data.reopen_reason || '').trim();
      if (reason.length < 5) {
        res.status(400).json({
          error: 'Please provide an audit reason (min 5 characters) to reopen a finalized period.',
        });
        return;
      }
    }

    if (targetStatus === 'finalized' && req.user!.role !== 'admin') {
      res.status(403).json({ error: 'Only Admins can finalize a payroll period.' });
      return;
    }

    const now = new Date().toISOString();
    const updatedPeriod: PeriodRecord =
      existingIdx >= 0
        ? { ...periods[existingIdx] }
        : {
            period: periodParam,
            status: 'draft',
            reviewed_by: '',
            reviewed_at: '',
            finalized_by: '',
            finalized_at: '',
            notes: '',
          };

    updatedPeriod.status = targetStatus;
    if (parsed.data.notes !== undefined) updatedPeriod.notes = parsed.data.notes;
    if (targetStatus === 'draft') {
      updatedPeriod.reviewed_by = '';
      updatedPeriod.reviewed_at = '';
      updatedPeriod.finalized_by = '';
      updatedPeriod.finalized_at = '';
    } else if (targetStatus === 'reviewed') {
      updatedPeriod.reviewed_by = req.user!.username;
      updatedPeriod.reviewed_at = now;
      updatedPeriod.finalized_by = '';
      updatedPeriod.finalized_at = '';
    } else if (targetStatus === 'finalized') {
      updatedPeriod.finalized_by = req.user!.username;
      updatedPeriod.finalized_at = now;
    }

    if (existingIdx >= 0) periods[existingIdx] = updatedPeriod;
    else periods.push(updatedPeriod);

    // Sync non-voided transactions in this period to the new status (preserve finalized correction entries as finalized)
    const transactions = await db.getTransactions();
    for (const t of transactions) {
      if (t.period === periodParam && t.status !== 'voided' && !t.is_correction) {
        t.status = targetStatus;
      }
    }

    await db.savePeriods(periods);
    await db.saveTransactions(transactions);

    const isReopen = currentStatus === 'finalized' && targetStatus !== 'finalized';
    await db.logActivity({
      user: req.user!.username,
      role: req.user!.role,
      action: isReopen ? 'REOPEN_PERIOD' : 'PERIOD_STATUS',
      entity: 'Period',
      record_id: periodParam,
      change_summary: isReopen
        ? `Reopened finalized period ${periodParam} to ${targetStatus}. Reason: ${parsed.data.reopen_reason}`
        : `Changed period ${periodParam} status from ${currentStatus} to ${targetStatus}`,
    });

    res.json({ period: updatedPeriod });
  });

  return router;
}
