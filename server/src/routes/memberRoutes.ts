import { Router } from 'express';
import { z } from 'zod';
import { requireRole, type AuthenticatedRequest } from '../auth/middleware.js';
import type { SpreadsheetDatabase } from '../db/spreadsheetDatabase.js';

const createMemberSchema = z.object({
  member_id: z.string().trim().optional(),
  name: z.string().trim().min(1, 'Member name is required'),
  payroll_department: z.string().trim().min(1, 'Payroll department is required'),
  status: z.enum(['active', 'inactive']).optional().default('active'),
  join_date: z
    .string()
    .trim()
    .regex(/^(\d{4}-\d{2}-\d{2})?$/, 'join_date must be YYYY-MM-DD or empty')
    .optional()
    .default(''),
  notes: z.string().optional().default(''),
});

const updateMemberSchema = createMemberSchema.partial().omit({ member_id: true });

export function createMemberRouter(db: SpreadsheetDatabase): Router {
  const router = Router();

  router.get('/', async (req, res) => {
    const [members, loans, transactions] = await Promise.all([
      db.getMembers(),
      db.getLoans(),
      db.getTransactions(),
    ]);

    const q = String(req.query.q || '').trim().toLowerCase();
    const dept = String(req.query.department || 'all').trim();
    const status = String(req.query.status || 'all').trim();

    const filtered = members.filter((m) => {
      if (dept !== 'all' && m.payroll_department !== dept) return false;
      if (status !== 'all' && m.status !== status) return false;
      if (q) {
        const hay = `${m.member_id} ${m.name} ${m.payroll_department} ${m.notes}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const enriched = filtered.map((m) => {
      const memberLoans = loans.filter((l) => l.member_id === m.member_id);
      const activeLoans = memberLoans.filter(
        (l) => l.status === 'active' || l.status === 'nearing_completion'
      );
      const memberTxns = transactions.filter(
        (t) => t.member_id === m.member_id && t.status !== 'voided'
      );
      const totalSavings = memberTxns
        .filter((t) => t.transaction_type === 'principal_savings' || t.transaction_type === 'mandatory_savings')
        .reduce((s, t) => s + t.amount, 0);
      const totalOutstanding = activeLoans.reduce((s, l) => s + (l.outstanding_balance ?? 0), 0);

      return {
        ...m,
        active_loans_count: activeLoans.length,
        total_loans_count: memberLoans.length,
        total_savings: totalSavings,
        total_outstanding_loan: totalOutstanding,
      };
    });

    res.json({ members: enriched, total: enriched.length });
  });

  router.post('/', async (req: AuthenticatedRequest, res) => {
    const parsed = createMemberSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid member data' });
      return;
    }

    // Warn/reject legacy loan suffixes in member names like "(1)" or "(2)"
    if (/\(\d+\)\s*$/.test(parsed.data.name)) {
      res.status(400).json({
        error:
          'Do not distinguish loans using name suffixes like "(1)" or "(2)". Store one unique Member record and attach multiple separate Loan records.',
      });
      return;
    }

    const members = await db.getMembers();
    const memberId = parsed.data.member_id
      ? parsed.data.member_id.trim()
      : await db.generateNextMemberId(members);

    if (members.some((m) => m.member_id.toLowerCase() === memberId.toLowerCase())) {
      res.status(409).json({ error: `Duplicate member_id "${memberId}" already exists.` });
      return;
    }

    const newMember = {
      member_id: memberId,
      name: parsed.data.name,
      payroll_department: parsed.data.payroll_department,
      status: parsed.data.status,
      join_date: parsed.data.join_date,
      notes: parsed.data.notes,
    };

    members.push(newMember);
    await db.saveMembers(members);

    await db.logActivity({
      user: req.user!.username,
      role: req.user!.role,
      action: 'CREATE',
      entity: 'Member',
      record_id: newMember.member_id,
      change_summary: `Added member ${newMember.name} (${newMember.payroll_department})`,
    });

    res.status(201).json({ member: newMember });
  });

  router.put('/:id', async (req: AuthenticatedRequest, res) => {
    const parsed = updateMemberSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid update payload' });
      return;
    }

    if (parsed.data.name && /\(\d+\)\s*$/.test(parsed.data.name)) {
      res.status(400).json({
        error: 'Member name must not include loan suffixes like "(1)" or "(2)".',
      });
      return;
    }

    const members = await db.getMembers();
    const idx = members.findIndex((m) => m.member_id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: `Member ${req.params.id} not found.` });
      return;
    }

    const prev = members[idx];
    const updated = {
      ...prev,
      ...parsed.data,
    };
    members[idx] = updated;
    await db.saveMembers(members);

    await db.logActivity({
      user: req.user!.username,
      role: req.user!.role,
      action: 'UPDATE',
      entity: 'Member',
      record_id: updated.member_id,
      change_summary: `Updated member ${updated.name} (${prev.payroll_department} -> ${updated.payroll_department}, status: ${updated.status})`,
    });

    res.json({ member: updated });
  });

  router.post('/:id/deactivate', requireRole('admin'), async (req: AuthenticatedRequest, res) => {
    const members = await db.getMembers();
    const idx = members.findIndex((m) => m.member_id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: `Member ${req.params.id} not found.` });
      return;
    }
    members[idx].status = 'inactive';
    await db.saveMembers(members);

    await db.logActivity({
      user: req.user!.username,
      role: req.user!.role,
      action: 'DEACTIVATE',
      entity: 'Member',
      record_id: members[idx].member_id,
      change_summary: `Deactivated member ${members[idx].name}`,
    });

    res.json({ member: members[idx] });
  });

  router.post('/:id/activate', requireRole('admin'), async (req: AuthenticatedRequest, res) => {
    const members = await db.getMembers();
    const idx = members.findIndex((m) => m.member_id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: `Member ${req.params.id} not found.` });
      return;
    }
    members[idx].status = 'active';
    await db.saveMembers(members);

    await db.logActivity({
      user: req.user!.username,
      role: req.user!.role,
      action: 'ACTIVATE',
      entity: 'Member',
      record_id: members[idx].member_id,
      change_summary: `Reactivated member ${members[idx].name}`,
    });

    res.json({ member: members[idx] });
  });

  return router;
}
