import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import * as XLSX from 'xlsx';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import { LocalXlsxAdapter } from '../db/localXlsxAdapter.js';
import { SpreadsheetDatabase } from '../db/spreadsheetDatabase.js';
import { evaluateLoan } from '../services/loanReconciliation.js';
import { inspectExcelBuffer, validateImportSheet, commitImportValidation } from '../services/excelImportService.js';

describe('Koperasi Sunday Cooperative Platform — End-to-End Verification', () => {
  let tmpDir: string;
  let db: SpreadsheetDatabase;
  let baseUrl: string;
  let server: ReturnType<ReturnType<typeof createApp>['listen']>;

  async function loginAs(username: string, password: string): Promise<string> {
    const res = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password }),
    });
    expect(res.status).toBe(200);
    const cookie = res.headers.get('set-cookie');
    expect(cookie).toBeTruthy();
    return cookie!.split(';')[0];
  }

  beforeAll(async () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'koperasi-test-'));
    const xlsxPath = path.join(tmpDir, 'test_db.xlsx');
    db = new SpreadsheetDatabase(new LocalXlsxAdapter(xlsxPath));
    await db.initialize({ seedDemoData: true });

    const app = createApp(db);
    await new Promise<void>((resolve) => {
      server = app.listen(0, () => {
        const addr = server.address() as AddressInfo;
        baseUrl = `http://127.0.0.1:${addr.port}`;
        resolve();
      });
    });
  });

  afterAll(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('blocks unauthenticated access to member data, balances, and dashboard', async () => {
    for (const endpoint of ['/api/dashboard', '/api/members', '/api/loans', '/api/transactions', '/api/reports']) {
      const res = await fetch(`${baseUrl}${endpoint}`);
      expect(res.status).toBe(401);
    }
  });

  it('enforces Admin vs Clerk role-based access control', async () => {
    const clerkCookie = await loginAs('clerk', 'clerk123');

    // Clerk CAN read dashboard and reports
    const dashRes = await fetch(`${baseUrl}/api/dashboard?month=11&year=2026`, {
      headers: { Cookie: clerkCookie },
    });
    expect(dashRes.status).toBe(200);

    // Clerk CANNOT finalize a period or manage users
    const finalizeRes = await fetch(`${baseUrl}/api/transactions/periods/2026-11/status`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: clerkCookie },
      body: JSON.stringify({ status: 'finalized' }),
    });
    expect(finalizeRes.status).toBe(403);

    const usersRes = await fetch(`${baseUrl}/api/users`, {
      headers: { Cookie: clerkCookie },
    });
    expect(usersRes.status).toBe(403);
  });

  it('prevents duplicate member IDs and rejects legacy "(1)" name suffixes', async () => {
    const adminCookie = await loginAs('admin', 'admin123');

    const dupRes = await fetch(`${baseUrl}/api/members`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({
        member_id: 'MBR-0001',
        name: 'Duplicate Test',
        payroll_department: 'Operations',
      }),
    });
    expect(dupRes.status).toBe(409);

    const suffixRes = await fetch(`${baseUrl}/api/members`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({
        name: 'Budi Santoso (2)',
        payroll_department: 'Operations',
      }),
    });
    expect(suffixRes.status).toBe(400);
  });

  it('never guesses loan balance when repayment rule is unspecified and flags mismatches', async () => {
    const [members, loans, transactions, settings] = await Promise.all([
      db.getMembers(),
      db.getLoans(),
      db.getTransactions(),
      db.getSettings(),
    ]);

    const unspecifiedLoan = loans.find((l) => l.loan_id === 'LN-0004')!;
    const evalUnspec = evaluateLoan(
      unspecifiedLoan,
      members.find((m) => m.member_id === unspecifiedLoan.member_id),
      transactions,
      settings
    );
    expect(evalUnspec.expected_balance).toBeNull();
    expect(evalUnspec.balance_reconciliation_status).toBe('needs_review');
    expect(evalUnspec.outstanding_balance).toBe(8450000); // Preserved source value

    const mismatchLoan = loans.find((l) => l.loan_id === 'LN-0005')!;
    const evalMismatch = evaluateLoan(
      mismatchLoan,
      members.find((m) => m.member_id === mismatchLoan.member_id),
      transactions,
      settings
    );
    expect(evalMismatch.balance_reconciliation_status).toBe('mismatch');
    expect(evalMismatch.outstanding_balance).toBe(4850000); // Preserved source value
    expect(evalMismatch.expected_balance).toBe(4500000);
  });

  it('locks finalized periods and enforces traceable corrections logged to Activity_Log', async () => {
    const adminCookie = await loginAs('admin', 'admin123');

    // Period 2026-09 is seeded as finalized — direct edit must fail
    const txnsRes = await fetch(`${baseUrl}/api/transactions?period=2026-09`, {
      headers: { Cookie: adminCookie },
    });
    const txnsBody = (await txnsRes.json()) as { transactions: Array<{ transaction_id: string; amount: number }> };
    const target = txnsBody.transactions[0];

    const editRes = await fetch(`${baseUrl}/api/transactions/${target.transaction_id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({ amount: target.amount + 25000 }),
    });
    expect(editRes.status).toBe(409);

    // Traceable correction succeeds and creates a linked adjustment
    const corrRes = await fetch(`${baseUrl}/api/transactions/${target.transaction_id}/correct`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({
        new_amount: target.amount + 25000,
        reason: 'Payroll slip reconciliation adjustment verified by HR',
      }),
    });
    expect(corrRes.status).toBe(201);
    const corrBody = (await corrRes.json()) as { correction: { is_correction: boolean; correction_of_id: string; amount: number } };
    expect(corrBody.correction.is_correction).toBe(true);
    expect(corrBody.correction.correction_of_id).toBe(target.transaction_id);
    expect(corrBody.correction.amount).toBe(25000);

    const logs = await db.getActivityLogs();
    expect(logs.some((l) => l.action === 'CORRECTION')).toBe(true);
  });

  it('validates selective Excel import, normalizes "(1)"/"(2)" loans, flags errors, and preserves raw rows', async () => {
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.json_to_sheet([
      {
        'Employee Name': 'Tono Prakoso (1)',
        'Payroll / Department': 'Operations',
        'Date': '2026-12-25',
        'Mandatory Savings': 50000,
        'Loan Installment': 400000,
        'Loan Amount': 4000000,
        'Term (Months)': 10,
        'Installment No': '3/10',
        'Outstanding Balance': 2900000,
      },
      {
        'Employee Name': 'Tono Prakoso (2)',
        'Payroll / Department': 'Operations',
        'Date': '2026-12-25',
        'Mandatory Savings': 0,
        'Loan Installment': 300000,
        'Loan Amount': 3000000,
        'Term (Months)': 10,
        'Installment No': '1/10',
        'Outstanding Balance': 2700000,
      },
      {
        'Employee Name': 'Error Case',
        'Payroll / Department': 'Production',
        'Date': '2026-12-25',
        'Mandatory Savings': 50000,
        'Loan Installment': 500000,
        'Loan Amount': 5000000,
        'Term (Months)': 10,
        'Installment No': '15/10', // Inconsistent installment # > term
        'Outstanding Balance': 0,
      },
    ]);
    XLSX.utils.book_append_sheet(wb, ws, 'Dec 2026 Deductions');
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['Ignored Sheet']]), 'IgnoreMe');
    const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer;

    const inspected = inspectExcelBuffer(buf, 'dec_2026.xlsx');
    expect(inspected.sheets.map((s) => s.name)).toEqual(['Dec 2026 Deductions', 'IgnoreMe']);

    const mapping = inspected.sheets[0].suggested_mapping;

    // First validation includes row 4 (error row) -> cannot commit
    const v1 = await validateImportSheet(db, buf, {
      filename: 'dec_2026.xlsx',
      sheet_name: 'Dec 2026 Deductions',
      period: '2026-12',
      mapping,
    });
    expect(v1.error_rows).toBe(1);
    expect(v1.can_commit).toBe(false);

    // Exclude row 4 (Excel row index 4) -> can commit cleanly; Tono Prakoso (1) & (2) create ONLY 1 member + 2 separate loans!
    const v2 = await validateImportSheet(db, buf, {
      filename: 'dec_2026.xlsx',
      sheet_name: 'Dec 2026 Deductions',
      period: '2026-12',
      mapping,
      excluded_row_indices: [4],
    });
    expect(v2.error_rows).toBe(0);
    expect(v2.new_members_count).toBe(1);
    expect(v2.loans_to_create_count).toBe(2);
    expect(v2.can_commit).toBe(true);

    const committed = await commitImportValidation(db, v2, mapping, {
      username: 'admin',
      role: 'admin',
    });
    expect(committed.members_created).toBe(1);
    expect(committed.loans_created).toBe(2);

    const batches = await db.getImportBatches();
    expect(batches[0].batch_id).toBe(committed.batch_id);
    expect(batches[0].sheet_name).toBe('Dec 2026 Deductions');
    expect(batches[0].imported_count).toBe(2);
  });

  it('filters dashboard accurately, handles empty periods, and exports matching CSV/Excel reports', async () => {
    const adminCookie = await loginAs('admin', 'admin123');

    // Empty period returns has_data: false
    const emptyDash = await fetch(`${baseUrl}/api/dashboard?month=1&year=2025`, {
      headers: { Cookie: adminCookie },
    });
    const emptyBody = (await emptyDash.json()) as { has_data: boolean; kpis: { total_deductions: number } };
    expect(emptyBody.has_data).toBe(false);
    expect(emptyBody.kpis.total_deductions).toBe(0);

    // November 2026 report traceability & exports
    const repRes = await fetch(`${baseUrl}/api/reports?type=department_summary&period=2026-11`, {
      headers: { Cookie: adminCookie },
    });
    expect(repRes.status).toBe(200);
    const rep = (await repRes.json()) as {
      totals: { total_deductions: number };
      source_transaction_count: number;
    };
    expect(rep.source_transaction_count).toBeGreaterThan(0);
    expect(rep.totals.total_deductions).toBeGreaterThan(0);

    const csvRes = await fetch(
      `${baseUrl}/api/reports/export?type=department_summary&period=2026-11&format=csv`,
      { headers: { Cookie: adminCookie } }
    );
    expect(csvRes.status).toBe(200);
    const csvText = await csvRes.text();
    expect(csvText).toContain('TOTAL');
    expect(csvText).toContain(String(rep.totals.total_deductions));

    const xlsxRes = await fetch(
      `${baseUrl}/api/reports/export?type=department_summary&period=2026-11&format=xlsx`,
      { headers: { Cookie: adminCookie } }
    );
    expect(xlsxRes.status).toBe(200);
    const xlsxBuf = Buffer.from(await xlsxRes.arrayBuffer());
    const exportedWb = XLSX.read(xlsxBuf, { type: 'buffer' });
    expect(exportedWb.SheetNames).toContain('Report');
    expect(exportedWb.SheetNames).toContain('Audit_Traceability');
  });
});
