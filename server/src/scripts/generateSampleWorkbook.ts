import fs from 'node:fs';
import path from 'node:path';
import * as XLSX from 'xlsx';

/**
 * Generates a realistic sample workbook matching the structure of
 * "November 2026 Cooperative Payroll Deductions" for testing the 6-step Excel migration wizard.
 * Includes edge cases:
 *  - Multiple loans for one member using legacy "(1)" and "(2)" name suffixes
 *  - Missing department / missing balance
 *  - Inconsistent installment number (14/12)
 *  - Mismatched balance
 *  - An extra non-selected summary sheet to verify only the selected sheet is imported
 */
function main() {
  const wb = XLSX.utils.book_new();

  const payrollRows = [
    {
      'Member ID': 'MBR-0001',
      'Employee Name': 'Budi Santoso (1)',
      'Payroll / Department': 'Operations',
      'Date': '2026-11-25',
      'Principal Savings': 0,
      'Mandatory Savings': 50000,
      'Loan Installment': 1000000,
      'Loan Amount': 12000000,
      'Term (Months)': 12,
      'Installment No': '11/12',
      'Outstanding Balance': 1000000,
      'Notes': 'Renovation loan installment',
    },
    {
      'Member ID': 'MBR-0001',
      'Employee Name': 'Budi Santoso (2)',
      'Payroll / Department': 'Operations',
      'Date': '2026-11-25',
      'Principal Savings': 0,
      'Mandatory Savings': 0,
      'Loan Installment': 500000,
      'Loan Amount': 6000000,
      'Term (Months)': 12,
      'Installment No': '4/12',
      'Outstanding Balance': 4000000,
      'Notes': 'Second loan — legacy (2) suffix should normalize under one Member ID',
    },
    {
      'Member ID': '',
      'Employee Name': 'Kartika Sari',
      'Payroll / Department': 'Sales & Marketing',
      'Date': '2026-11-25',
      'Principal Savings': 100000,
      'Mandatory Savings': 50000,
      'Loan Installment': 800000,
      'Loan Amount': 8000000,
      'Term (Months)': 10,
      'Installment No': '2/10',
      'Outstanding Balance': 6650000,
      'Notes': 'New member with legacy balance needing reconciliation review',
    },
    {
      'Member ID': '',
      'Employee Name': 'Dimas Nugroho',
      'Payroll / Department': 'Production',
      'Date': '2026-11-25',
      'Principal Savings': 0,
      'Mandatory Savings': 50000,
      'Loan Installment': 600000,
      'Loan Amount': 7200000,
      'Term (Months)': 12,
      'Installment No': '14/12',
      'Outstanding Balance': 0,
      'Notes': 'Inconsistent installment number (14/12) — should be flagged as blocking error',
    },
    {
      'Member ID': '',
      'Employee Name': 'Nadia Permata',
      'Payroll / Department': '',
      'Date': '2026-11-25',
      'Principal Savings': 100000,
      'Mandatory Savings': 50000,
      'Loan Installment': 0,
      'Loan Amount': '',
      'Term (Months)': '',
      'Installment No': '',
      'Outstanding Balance': '',
      'Notes': 'Missing department warning test',
    },
  ];

  const wsPayroll = XLSX.utils.json_to_sheet(payrollRows);
  XLSX.utils.book_append_sheet(wb, wsPayroll, 'Nov 2026 Payroll Deductions');

  // Second sheet that should NOT be imported unless explicitly chosen
  const wsSummary = XLSX.utils.aoa_to_sheet([
    ['Internal Scratchpad — Do Not Import'],
    ['Note', 'This sheet is intentionally separate to test selective sheet import'],
  ]);
  XLSX.utils.book_append_sheet(wb, wsSummary, 'Notes_DoNotImport');

  const outDir = path.resolve(process.cwd(), 'samples');
  fs.mkdirSync(outDir, { recursive: true });
  const outPath = path.join(outDir, 'November_2026_Cooperative_Payroll_Deductions.xlsx');
  XLSX.writeFile(wb, outPath);
  console.log('Sample workbook generated at:', outPath);
}

main();
