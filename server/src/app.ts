import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { requireAuth } from './auth/middleware.js';
import type { SpreadsheetDatabase } from './db/spreadsheetDatabase.js';
import { createAdminRouter } from './routes/adminRoutes.js';
import { createAuthRouter } from './routes/authRoutes.js';
import { createImportRouter } from './routes/importRoutes.js';
import { createLoanRouter } from './routes/loanRoutes.js';
import { createMemberRouter } from './routes/memberRoutes.js';
import { createReportRouter } from './routes/reportRoutes.js';
import { createTransactionRouter } from './routes/transactionRoutes.js';

export function createApp(db: SpreadsheetDatabase): express.Express {
  const app = express();

  app.use(
    cors({
      origin: true,
      credentials: true,
    })
  );
  app.use(express.json({ limit: '5mb' }));
  app.use(cookieParser());

  // Public health endpoint (exposes zero member/financial data)
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, mode: db.mode, timestamp: new Date().toISOString() });
  });

  // Public auth endpoints
  app.use('/api/auth', createAuthRouter(db));

  // Protected API routes — NO member data or personal balances ever exposed publicly
  app.use('/api/members', requireAuth, createMemberRouter(db));
  app.use('/api/loans', requireAuth, createLoanRouter(db));
  app.use('/api/transactions', requireAuth, createTransactionRouter(db));
  app.use('/api/imports', requireAuth, createImportRouter(db));
  app.use('/api', requireAuth, createReportRouter(db));
  app.use('/api', requireAuth, createAdminRouter(db));

  // Serve built frontend in production if present
  const clientDist = path.resolve(process.cwd(), 'dist/client');
  if (fs.existsSync(clientDist)) {
    app.use(express.static(clientDist));
    app.get(/^(?!\/api).*/, (_req, res) => {
      res.sendFile(path.join(clientDist, 'index.html'));
    });
  }

  // Global error handler
  app.use(
    (
      err: unknown,
      _req: express.Request,
      res: express.Response,
      _next: express.NextFunction
    ) => {
      const msg = err instanceof Error ? err.message : 'Internal server error';
      res.status(500).json({ error: msg });
    }
  );

  return app;
}
