import { Router } from 'express';
import { z } from 'zod';
import { requireRole, type AuthenticatedRequest } from '../auth/middleware.js';
import { hashPassword } from '../auth/password.js';
import type { SpreadsheetDatabase } from '../db/spreadsheetDatabase.js';

const updateSettingsSchema = z.object({
  cooperative_name: z.string().trim().min(1),
  currency_code: z.string().trim().min(1).default('IDR'),
  principal_savings_default: z.number().nonnegative(),
  mandatory_savings_default: z.number().nonnegative(),
  payroll_departments: z.array(z.string().trim().min(1)).min(1),
  transaction_types: z
    .array(
      z.object({
        code: z.string().trim().min(1),
        label: z.string().trim().min(1),
        requires_loan: z.boolean(),
      })
    )
    .min(1),
  period_default_status: z.enum(['draft', 'reviewed', 'finalized']),
  loan_calculation_rule: z.enum(['unspecified', 'principal_only', 'flat_interest']),
  loan_interest_rate_pct: z.number().nonnegative().nullable(),
  loan_admin_fee_flat: z.number().nonnegative().nullable(),
  nearing_completion_threshold: z.number().int().min(1).max(24),
});

const createUserSchema = z.object({
  username: z.string().trim().min(3),
  full_name: z.string().trim().min(1),
  role: z.enum(['admin', 'clerk']),
  password: z.string().min(6),
});

export function createAdminRouter(db: SpreadsheetDatabase): Router {
  const router = Router();

  // Settings readable by authenticated users (needed for defaults & dropdowns), editable by Admin only
  router.get('/settings', async (_req, res) => {
    const settings = await db.getSettings();
    res.json({ settings });
  });

  router.put('/settings', requireRole('admin'), async (req: AuthenticatedRequest, res) => {
    const parsed = updateSettingsSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid settings payload' });
      return;
    }

    await db.saveSettings(parsed.data, req.user!.username);

    await db.logActivity({
      user: req.user!.username,
      role: req.user!.role,
      action: 'UPDATE_SETTINGS',
      entity: 'Settings',
      record_id: 'COOPERATIVE_SETTINGS',
      change_summary: `Updated cooperative settings (principal: Rp ${parsed.data.principal_savings_default.toLocaleString('id-ID')}, mandatory: Rp ${parsed.data.mandatory_savings_default.toLocaleString('id-ID')}, loan rule: ${parsed.data.loan_calculation_rule})`,
    });

    res.json({ settings: parsed.data });
  });

  router.get('/activity-log', async (req, res) => {
    const logs = await db.getActivityLogs();
    const limit = Math.min(500, Math.max(10, Number(req.query.limit || 200)));
    const entity = String(req.query.entity || 'all').trim();
    const q = String(req.query.q || '').trim().toLowerCase();

    const filtered = logs
      .filter((l) => {
        if (entity !== 'all' && l.entity !== entity) return false;
        if (q) {
          const hay = `${l.user} ${l.action} ${l.entity} ${l.record_id} ${l.change_summary}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .slice(0, limit);

    res.json({ logs: filtered, total: filtered.length });
  });

  // User management (Admin only)
  router.get('/users', requireRole('admin'), async (_req, res) => {
    const users = await db.getUsers();
    res.json({ users });
  });

  router.post('/users', requireRole('admin'), async (req: AuthenticatedRequest, res) => {
    const parsed = createUserSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid user data' });
      return;
    }

    const users = await db.getStoredUsers();
    if (users.some((u) => u.username.toLowerCase() === parsed.data.username.toLowerCase())) {
      res.status(409).json({ error: `Username "${parsed.data.username}" already exists.` });
      return;
    }

    const nextNum = users.length + 1;
    const newUser = {
      user_id: `USR-${String(nextNum).padStart(3, '0')}`,
      username: parsed.data.username,
      full_name: parsed.data.full_name,
      role: parsed.data.role,
      password_hash: hashPassword(parsed.data.password),
      status: 'active' as const,
      created_at: new Date().toISOString(),
    };

    users.push(newUser);
    await db.saveUsers(users);

    await db.logActivity({
      user: req.user!.username,
      role: req.user!.role,
      action: 'CREATE_USER',
      entity: 'User',
      record_id: newUser.user_id,
      change_summary: `Created ${newUser.role} account "${newUser.username}" (${newUser.full_name})`,
    });

    const { password_hash: _pw, ...safeUser } = newUser;
    res.status(201).json({ user: safeUser });
  });

  router.put('/users/:id', requireRole('admin'), async (req: AuthenticatedRequest, res) => {
    const users = await db.getStoredUsers();
    const idx = users.findIndex((u) => u.user_id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: `User ${req.params.id} not found.` });
      return;
    }

    if (req.body.role === 'admin' || req.body.role === 'clerk') {
      users[idx].role = req.body.role;
    }
    if (req.body.status === 'active' || req.body.status === 'inactive') {
      if (users[idx].user_id === req.user!.user_id && req.body.status === 'inactive') {
        res.status(400).json({ error: 'You cannot deactivate your own active admin account.' });
        return;
      }
      users[idx].status = req.body.status;
    }
    if (req.body.full_name && String(req.body.full_name).trim()) {
      users[idx].full_name = String(req.body.full_name).trim();
    }
    if (req.body.password && String(req.body.password).length >= 6) {
      users[idx].password_hash = hashPassword(String(req.body.password));
    }

    await db.saveUsers(users);

    await db.logActivity({
      user: req.user!.username,
      role: req.user!.role,
      action: 'UPDATE_USER',
      entity: 'User',
      record_id: users[idx].user_id,
      change_summary: `Updated user ${users[idx].username} (role: ${users[idx].role}, status: ${users[idx].status})`,
    });

    const { password_hash: _pw, ...safeUser } = users[idx];
    res.json({ user: safeUser });
  });

  // Spreadsheet Database Status & Actions
  router.get('/database/status', async (_req, res) => {
    const status = await db.getStatus();
    res.json({ status });
  });

  router.post('/database/init', requireRole('admin'), async (req: AuthenticatedRequest, res) => {
    await db.ensureSchema();
    const status = await db.getStatus();
    await db.logActivity({
      user: req.user!.username,
      role: req.user!.role,
      action: 'VERIFY_SCHEMA',
      entity: 'Database',
      record_id: status.mode,
      change_summary: `Verified/initialized spreadsheet tabs (${status.tabs_present.join(', ')})`,
    });
    res.json({ status });
  });

  router.get('/database/download', requireRole('admin'), async (_req, res) => {
    const buf = await db.exportWorkbookBuffer();
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    res.setHeader(
      'Content-Disposition',
      'attachment; filename="cooperative_spreadsheet_database.xlsx"'
    );
    res.send(buf);
  });

  return router;
}
