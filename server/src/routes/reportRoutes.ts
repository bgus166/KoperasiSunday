import { Router } from 'express';
import type { SpreadsheetDatabase } from '../db/spreadsheetDatabase.js';
import { buildDashboardSummary } from '../services/dashboardService.js';
import {
  generateReport,
  reportToCsv,
  reportToExcelBuffer,
  type ReportType,
} from '../services/reportService.js';

const VALID_REPORT_TYPES: ReportType[] = [
  'monthly_summary',
  'member_details',
  'savings_summary',
  'active_loans',
  'loan_history',
  'department_summary',
];

export function createReportRouter(db: SpreadsheetDatabase): Router {
  const router = Router();

  router.get('/dashboard', async (req, res) => {
    const monthRaw = req.query.month ? Number(req.query.month) : null;
    const yearRaw = req.query.year ? Number(req.query.year) : null;
    const department = String(req.query.department || 'all');
    const status = String(req.query.status || 'all');

    const summary = await buildDashboardSummary(db, {
      month: monthRaw && Number.isFinite(monthRaw) ? monthRaw : null,
      year: yearRaw && Number.isFinite(yearRaw) ? yearRaw : null,
      department,
      status,
    });

    res.json(summary);
  });

  router.get('/reports', async (req, res) => {
    const typeRaw = String(req.query.type || 'monthly_summary') as ReportType;
    const type: ReportType = VALID_REPORT_TYPES.includes(typeRaw) ? typeRaw : 'monthly_summary';

    const report = await generateReport(db, {
      type,
      period: String(req.query.period || 'all'),
      member_id: String(req.query.member_id || 'all'),
      department: String(req.query.department || 'all'),
      transaction_type: String(req.query.transaction_type || 'all'),
      loan_id: String(req.query.loan_id || 'all'),
    });

    res.json(report);
  });

  router.get('/reports/export', async (req, res) => {
    const typeRaw = String(req.query.type || 'monthly_summary') as ReportType;
    const type: ReportType = VALID_REPORT_TYPES.includes(typeRaw) ? typeRaw : 'monthly_summary';
    const format = String(req.query.format || 'csv').toLowerCase();

    const report = await generateReport(db, {
      type,
      period: String(req.query.period || 'all'),
      member_id: String(req.query.member_id || 'all'),
      department: String(req.query.department || 'all'),
      transaction_type: String(req.query.transaction_type || 'all'),
      loan_id: String(req.query.loan_id || 'all'),
    });

    const safePeriod = (req.query.period ? String(req.query.period) : 'all').replace(/[^a-zA-Z0-9_-]/g, '');
    const baseName = `cooperative_${type}_${safePeriod}`;

    if (format === 'xlsx' || format === 'excel') {
      const buf = reportToExcelBuffer(report);
      res.setHeader(
        'Content-Type',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
      );
      res.setHeader('Content-Disposition', `attachment; filename="${baseName}.xlsx"`);
      res.send(buf);
      return;
    }

    const csv = reportToCsv(report);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${baseName}.csv"`);
    res.send(csv);
  });

  return router;
}
