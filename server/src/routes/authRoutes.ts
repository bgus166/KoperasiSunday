import { Router } from 'express';
import { z } from 'zod';
import { SESSION_COOKIE_NAME, requireAuth, type AuthenticatedRequest } from '../auth/middleware.js';
import { signSessionToken, verifyPassword } from '../auth/password.js';
import type { SpreadsheetDatabase } from '../db/spreadsheetDatabase.js';

const loginSchema = z.object({
  username: z.string().min(1),
  password: z.string().min(1),
});

export function createAuthRouter(db: SpreadsheetDatabase): Router {
  const router = Router();

  router.post('/login', async (req, res) => {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Username and password are required.' });
      return;
    }

    const { username, password } = parsed.data;
    const users = await db.getStoredUsers();
    const user = users.find(
      (u) => u.username.toLowerCase() === username.trim().toLowerCase() && u.status === 'active'
    );

    if (!user || !verifyPassword(password, user.password_hash)) {
      res.status(401).json({ error: 'Invalid username or password.' });
      return;
    }

    const token = signSessionToken({
      user_id: user.user_id,
      username: user.username,
      full_name: user.full_name,
      role: user.role,
    });

    res.cookie(SESSION_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      maxAge: 12 * 60 * 60 * 1000,
    });

    await db.logActivity({
      user: user.username,
      role: user.role,
      action: 'LOGIN',
      entity: 'Session',
      record_id: user.user_id,
      change_summary: `${user.full_name} (${user.role}) signed in`,
    });

    res.json({
      user: {
        user_id: user.user_id,
        username: user.username,
        full_name: user.full_name,
        role: user.role,
      },
    });
  });

  router.post('/logout', (req: AuthenticatedRequest, res) => {
    res.clearCookie(SESSION_COOKIE_NAME);
    res.json({ ok: true });
  });

  router.get('/me', requireAuth, (req: AuthenticatedRequest, res) => {
    res.json({ user: req.user });
  });

  return router;
}
