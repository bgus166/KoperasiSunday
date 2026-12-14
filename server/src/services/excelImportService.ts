import * as XLSX from 'xlsx';
import type {
  ImportColumnMapping,
  ImportPreviewRow,
  ImportValidationIssue,
  ImportValidationResult,
  Loan,
  Member,
  Transaction,
} from '../../../shared/types.js';
import type { SpreadsheetDatabase } from '../db/spreadsheetDatabase.js';

export interface InspectedWorkbook {
  filename: string;
  sheets: Array<{
    name: string;
    row_count: number;
    headers: string[];
    suggested_mapping: ImportColumnMapping;
    sample_rows: Array<Record<string, unknown>>;
  }>;
}

const HEADER_HINTS: Record<keyof ImportColumnMapping, RegExp[]> = {
  member_id: [/^member[_\s-]*id$/i, /^id[_\s-]*anggota$/i, /^nik$/i, /^nip$/i, /^emp.*id$/i],
  name: [/^name$/i, /^nama/i, /^member[_\s-]*name$/i, /^karyawan$/i, /^employee/i],
  payroll_department: [
    /payroll/i,
    /depart/i,
    /dept/i,
    /divisi/i,
    /unit/i,
    /bagian/i,
    /lokasi/i,
  ],
  date: [/^date$/i, /^tanggal/i, /^tgl/i, /payroll[_\s-]*date/i],
  principal_savings: [/principal/i, /simpanan[_\s-]*pokok/i, /^pokok$/i, /sp$/i],
  mandatory_savings: [/mandatory/i, /simpanan[_\s-]*wajib/i, /^wajib$/i, /sw$/i],
  loan_installment: [
    /installment[_\s-]*amount/i,
    /loan[_\s-]*installment/i,
    /angsuran(?!.*ke)/i,
    /cicilan(?!.*ke)/i,
    /potongan[_\s-]*pinjaman/i,
  ],
  loan_id: [/^loan[_\s-]*id$/i, /id[_\s-]*pinjaman/i, /no[_\s-]*pinjaman/i],
  loan_date: [/loan[_\s-]*date/i, /tgl[_\s-]*pinjam/i, /tanggal[_\s-]*pinjam/i],
  loan_amount: [/loan[_\s-]*amount/i, /plafon/i, /jumlah[_\s-]*pinjaman/i, /pokok[_\s-]*pinjaman/i],
  term_months: [/term/i, /tenor/i, /jangka/i, /bulan/i],
  installment_no: [/installment[_\s-]*(no|num|#)/i, /angsuran[_\s-]*ke/i, /cicilan[_\s-]*ke/i, /^ke$/i],
  outstanding_balance: [
    /outstanding/i,
    /balance/i,
    /sisa[_\s-]*pinjaman/i,
    /^saldo/i,
    /sisa[_\s-]*saldo/i,
  ],
  notes: [/notes?/i, /keterangan/i, /ket$/i, /remark/i, /catatan/i],
};

export function suggestColumnMapping(headers: string[]): ImportColumnMapping {
  const mapping: ImportColumnMapping = {};
  const usedHeaders = new Set<string>();

  for (const [field, patterns] of Object.entries(HEADER_HINTS) as Array<
    [keyof ImportColumnMapping, RegExp[]]
  >) {
    for (const h of headers) {
      if (usedHeaders.has(h)) continue;
      if (patterns.some((p) => p.test(h.trim()))) {
        mapping[field] = h;
        usedHeaders.add(h);
        break;
      }
    }
  }
  return mapping;
}

export function inspectExcelBuffer(buffer: Buffer, filename: string): InspectedWorkbook {
  const wb = XLSX.read(buffer, { type: 'buffer', cellDates: false });
  const sheets = wb.SheetNames.map((name) => {
    const ws = wb.Sheets[name];
    const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(ws, {
      defval: '',
      raw: true,
    });
    const headers =
      rows.length > 0
        ? Object.keys(rows[0]).filter((h) => !h.startsWith('__EMPTY'))
        : ((XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1 })[0] ?? []) as unknown[])
            .map((c) => String(c ?? '').trim())
            .filter(Boolean);

    return {
      name,
      row_count: rows.length,
      headers,
      suggested_mapping: suggestColumnMapping(headers),
      sample_rows: rows.slice(0, 10),
    };
  });

  return { filename, sheets };
}

function parseFlexibleNumber(raw: unknown): { value: number | null; valid: boolean } {
  if (raw === null || raw === undefined || String(raw).trim() === '') {
    return { value: null, valid: true };
  }
  if (typeof raw === 'number') {
    return Number.isFinite(raw) ? { value: Math.round(raw), valid: true } : { value: null, valid: false };
  }
  const str = String(raw)
    .trim()
    .replace(/^Rp\.?\s*/i, '')
    .replace(/\s+/g, '');

  if (str === '-' || str === '') return { value: 0, valid: true };

  // Handle Indonesian formatted thousands e.g. "1.000.000" or "1,000,000"
  let normalized = str;
  if (/^-?\d{1,3}(\.\d{3})+(,\d+)?$/.test(str)) {
    normalized = str.replace(/\./g, '').replace(',', '.');
  } else if (/^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(str)) {
    normalized = str.replace(/,/g, '');
  } else {
    normalized = str.replace(/,/g, '');
  }

  const num = Number(normalized);
  if (!Number.isFinite(num)) return { value: null, valid: false };
  return { value: Math.round(num), valid: true };
}

function parseFlexibleDate(raw: unknown, fallbackPeriod: string): { value: string; valid: boolean; wasEmpty: boolean } {
  if (raw === null || raw === undefined || String(raw).trim() === '') {
    return { value: `${fallbackPeriod}-25`, valid: true, wasEmpty: true };
  }
  // Excel serial date
  if (typeof raw === 'number' && raw > 25000 && raw < 65000) {
    const parsed = XLSX.SSF.parse_date_code(raw);
    if (parsed && parsed.y && parsed.m && parsed.d) {
      return {
        value: `${parsed.y}-${String(parsed.m).padStart(2, '0')}-${String(parsed.d).padStart(2, '0')}`,
        valid: true,
        wasEmpty: false,
      };
    }
  }
  const str = String(raw).trim();
  // YYYY-MM-DD
  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) {
    return { value: str, valid: true, wasEmpty: false };
  }
  // DD/MM/YYYY or DD-MM-YYYY
  const dmy = str.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (dmy) {
    const d = Number(dmy[1]);
    const m = Number(dmy[2]);
    const y = Number(dmy[3]);
    if (m >= 1 && m <= 12 && d >= 1 && d <= 31) {
      return {
        value: `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`,
        valid: true,
        wasEmpty: false,
      };
    }
  }
  return { value: str, valid: false, wasEmpty: false };
}

function parseInstallmentFraction(raw: unknown): {
  installment_no: number | null;
  term_from_fraction: number | null;
  valid: boolean;
} {
  if (raw === null || raw === undefined || String(raw).trim() === '') {
    return { installment_no: null, term_from_fraction: null, valid: true };
  }
  const str = String(raw).trim();
  // Support "7/12" or "7 dari 12"
  const frac = str.match(/^(\d+)\s*(?:\/|dari|of)\s*(\d+)$/i);
  if (frac) {
    return {
      installment_no: parseInt(frac[1], 10),
      term_from_fraction: parseInt(frac[2], 10),
      valid: true,
    };
  }
  const num = Number(str);
  if (Number.isInteger(num)) {
    return { installment_no: num, term_from_fraction: null, valid: true };
  }
  return { installment_no: null, term_from_fraction: null, valid: false };
}

/** Detect name suffixes such as "Budi Santoso (1)" or "Budi Santoso (2)" used in legacy Excel sheets */
export function extractNameLoanSuffix(rawName: string): {
  baseName: string;
  suffix: string | null;
} {
  const match = rawName.trim().match(/^(.+?)\s*\((\d+)\)\s*$/);
  if (match) {
    return { baseName: match[1].trim(), suffix: `(${match[2]})` };
  }
  return { baseName: rawName.trim(), suffix: null };
}

export async function validateImportSheet(
  db: SpreadsheetDatabase,
  buffer: Buffer,
  options: {
    filename: string;
    sheet_name: string;
    period: string;
    mapping: ImportColumnMapping;
    excluded_row_indices?: number[];
  }
): Promise<ImportValidationResult> {
  const wb = XLSX.read(buffer, { type: 'buffer', cellDates: false });
  if (!wb.SheetNames.includes(options.sheet_name)) {
    throw new Error(`Sheet "${options.sheet_name}" not found in workbook.`);
  }

  const ws = wb.Sheets[options.sheet_name];
  const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(ws, {
    defval: '',
    raw: true,
  });

  const [existingMembers, existingLoans, settings] = await Promise.all([
    db.getMembers(),
    db.getLoans(),
    db.getSettings(),
  ]);

  const excludedSet = new Set(options.excluded_row_indices ?? []);
  const memberById = new Map(existingMembers.map((m) => [m.member_id.toLowerCase(), m]));
  const memberByName = new Map(existingMembers.map((m) => [m.name.trim().toLowerCase(), m]));
  const loanById = new Map(existingLoans.map((l) => [l.loan_id.toLowerCase(), l]));

  const seenNamesInFile = new Map<string, number[]>();
  const allIssues: ImportValidationIssue[] = [];
  const previewRows: ImportPreviewRow[] = [];

  // Check required column mappings upfront
  if (!options.mapping.name && !options.mapping.member_id) {
    allIssues.push({
      row_index: 0,
      severity: 'error',
      field: 'mapping',
      code: 'MISSING_REQUIRED_COLUMN',
      message: 'Required mapping missing: map at least Member Name or Member ID.',
    });
  }

  const hasAnyAmountCol = Boolean(
    options.mapping.principal_savings ||
      options.mapping.mandatory_savings ||
      options.mapping.loan_installment
  );
  if (!hasAnyAmountCol) {
    allIssues.push({
      row_index: 0,
      severity: 'error',
      field: 'mapping',
      code: 'MISSING_AMOUNT_COLUMN',
      message:
        'Map at least one amount column (Principal Savings, Mandatory Savings, or Loan Installment).',
    });
  }

  const getCell = (row: Record<string, unknown>, col?: string) =>
    col ? row[col] : undefined;

  for (let i = 0; i < rawRows.length; i++) {
    const excelRowIdx = i + 2; // 1-based header = row 1, first data row = row 2
    const raw = rawRows[i];
    const selected = !excludedSet.has(excelRowIdx);
    const rowIssues: ImportValidationIssue[] = [];

    const rawId = String(getCell(raw, options.mapping.member_id) ?? '').trim();
    const rawName = String(getCell(raw, options.mapping.name) ?? '').trim();
    const rawDept = String(getCell(raw, options.mapping.payroll_department) ?? '').trim();
    const rawLoanId = String(getCell(raw, options.mapping.loan_id) ?? '').trim();
    const rawNotes = String(getCell(raw, options.mapping.notes) ?? '').trim();

    const { baseName, suffix } = extractNameLoanSuffix(rawName);
    const normBaseName = baseName.toLowerCase();

    const dateRes = parseFlexibleDate(getCell(raw, options.mapping.date), options.period);
    const loanDateRes = parseFlexibleDate(getCell(raw, options.mapping.loan_date), options.period);
    const psRes = parseFlexibleNumber(getCell(raw, options.mapping.principal_savings));
    const msRes = parseFlexibleNumber(getCell(raw, options.mapping.mandatory_savings));
    const liRes = parseFlexibleNumber(getCell(raw, options.mapping.loan_installment));
    const loanAmtRes = parseFlexibleNumber(getCell(raw, options.mapping.loan_amount));
    const termRes = parseFlexibleNumber(getCell(raw, options.mapping.term_months));
    const balRes = parseFlexibleNumber(getCell(raw, options.mapping.outstanding_balance));
    const instRes = parseInstallmentFraction(getCell(raw, options.mapping.installment_no));

    const termMonths = termRes.value ?? instRes.term_from_fraction;
    const installmentNo = instRes.installment_no;

    // Match member
    let matchedMemberId: string | null = null;
    let memberMatchType: ImportPreviewRow['parsed']['member_match_type'] = 'new_member';

    if (rawId && memberById.has(rawId.toLowerCase())) {
      matchedMemberId = memberById.get(rawId.toLowerCase())!.member_id;
      memberMatchType = 'existing_id';
    } else if (normBaseName && memberByName.has(normBaseName)) {
      matchedMemberId = memberByName.get(normBaseName)!.member_id;
      memberMatchType = suffix ? 'name_suffix_loan' : 'existing_name';
    } else if (normBaseName && seenNamesInFile.has(normBaseName)) {
      memberMatchType = suffix ? 'name_suffix_loan' : 'duplicate_in_file';
    }

    if (selected) {
      if (normBaseName) {
        const list = seenNamesInFile.get(normBaseName) ?? [];
        list.push(excelRowIdx);
        seenNamesInFile.set(normBaseName, list);
      }

      if (!rawName && !rawId) {
        rowIssues.push({
          row_index: excelRowIdx,
          severity: 'error',
          field: 'name',
          code: 'MISSING_MEMBER',
          message: 'Missing both member name and member ID.',
        });
      }

      if (!rawDept && !matchedMemberId) {
        rowIssues.push({
          row_index: excelRowIdx,
          severity: 'warning',
          field: 'payroll_department',
          code: 'MISSING_DEPARTMENT',
          message: 'Payroll department is missing for new member; will be flagged as Unassigned.',
        });
      }

      if (suffix) {
        rowIssues.push({
          row_index: excelRowIdx,
          severity: 'warning',
          field: 'name',
          code: 'NAME_SUFFIX_LOAN_DETECTED',
          message: `Detected legacy loan suffix "${suffix}" on "${rawName}". Will link to a single Member ID for "${baseName}" and create/link a separate Loan record rather than duplicating the member.`,
        });
      } else if (memberMatchType === 'duplicate_in_file') {
        rowIssues.push({
          row_index: excelRowIdx,
          severity: 'warning',
          field: 'name',
          code: 'DUPLICATE_MEMBER_IN_FILE',
          message: `Duplicate member name "${baseName}" appears multiple times in this sheet. Verify whether this represents a second loan or duplicate entry.`,
        });
      }

      if (!dateRes.valid) {
        rowIssues.push({
          row_index: excelRowIdx,
          severity: 'error',
          field: 'date',
          code: 'INVALID_DATE',
          message: `Unrecognized date format: "${String(getCell(raw, options.mapping.date))}".`,
        });
      }

      const amountChecks: Array<[string, { value: number | null; valid: boolean }]> = [
        ['principal_savings', psRes],
        ['mandatory_savings', msRes],
        ['loan_installment', liRes],
        ['loan_amount', loanAmtRes],
        ['outstanding_balance', balRes],
      ];

      for (const [field, res] of amountChecks) {
        if (!res.valid) {
          rowIssues.push({
            row_index: excelRowIdx,
            severity: 'error',
            field,
            code: 'INVALID_AMOUNT',
            message: `Unrecognized numeric amount in "${field}".`,
          });
        } else if (res.value !== null && res.value < 0) {
          rowIssues.push({
            row_index: excelRowIdx,
            severity: 'error',
            field,
            code: 'NEGATIVE_AMOUNT',
            message: `Negative amount (${res.value}) is not allowed in "${field}".`,
          });
        }
      }

      if (!instRes.valid) {
        rowIssues.push({
          row_index: excelRowIdx,
          severity: 'error',
          field: 'installment_no',
          code: 'INVALID_INSTALLMENT_NO',
          message: `Unrecognized installment number format: "${String(getCell(raw, options.mapping.installment_no))}".`,
        });
      }

      if (installmentNo !== null && installmentNo <= 0) {
        rowIssues.push({
          row_index: excelRowIdx,
          severity: 'error',
          field: 'installment_no',
          code: 'NON_POSITIVE_INSTALLMENT',
          message: `Installment number (${installmentNo}) must be positive.`,
        });
      }

      if (installmentNo !== null && termMonths !== null && termMonths > 0 && installmentNo > termMonths) {
        rowIssues.push({
          row_index: excelRowIdx,
          severity: 'error',
          field: 'installment_no',
          code: 'INSTALLMENT_EXCEEDS_TERM',
          message: `Inconsistent installment number: installment #${installmentNo} exceeds term of ${termMonths} months.`,
        });
      }

      const hasLoanInstallment = (liRes.value ?? 0) > 0;
      if (hasLoanInstallment) {
        if (rawLoanId && !loanById.has(rawLoanId.toLowerCase())) {
          rowIssues.push({
            row_index: excelRowIdx,
            severity: 'warning',
            field: 'loan_id',
            code: 'UNKNOWN_LOAN_ID',
            message: `Loan ID "${rawLoanId}" does not exist yet; a new Loan record will be created on commit.`,
          });
        }

        // Balance reconciliation check without making assumptions
        if (balRes.value !== null) {
          if (settings.loan_calculation_rule === 'unspecified') {
            rowIssues.push({
              row_index: excelRowIdx,
              severity: 'warning',
              field: 'outstanding_balance',
              code: 'BALANCE_NEEDS_REVIEW',
              message: `Repayment rule is unspecified. Source balance (Rp ${balRes.value.toLocaleString('id-ID')}) will be preserved as-is and flagged for review.`,
            });
          } else if (
            settings.loan_calculation_rule === 'principal_only' &&
            loanAmtRes.value !== null &&
            installmentNo !== null &&
            liRes.value !== null
          ) {
            const expected = Math.max(0, loanAmtRes.value - liRes.value * installmentNo);
            if (Math.abs(expected - balRes.value) > 0) {
              rowIssues.push({
                row_index: excelRowIdx,
                severity: 'warning',
                field: 'outstanding_balance',
                code: 'BALANCE_MISMATCH',
                message: `Mismatched balance: source shows Rp ${balRes.value.toLocaleString('id-ID')}, principal-only calculation expects Rp ${expected.toLocaleString('id-ID')}. Source value will be preserved and flagged.`,
              });
            }
          }
        } else {
          rowIssues.push({
            row_index: excelRowIdx,
            severity: 'warning',
            field: 'outstanding_balance',
            code: 'MISSING_OUTSTANDING_BALANCE',
            message: 'Loan installment present without an outstanding balance value; loan will be flagged for review.',
          });
        }
      }

      if ((psRes.value ?? 0) === 0 && (msRes.value ?? 0) === 0 && (liRes.value ?? 0) === 0) {
        rowIssues.push({
          row_index: excelRowIdx,
          severity: 'warning',
          field: 'amount',
          code: 'ZERO_DEDUCTION_ROW',
          message: 'Row has zero deductions across savings and loan installments.',
        });
      }
    }

    const hasError = rowIssues.some((iss) => iss.severity === 'error');
    const hasWarn = rowIssues.some((iss) => iss.severity === 'warning');
    allIssues.push(...rowIssues);

    previewRows.push({
      row_index: excelRowIdx,
      selected,
      raw,
      parsed: {
        member_id: rawId || null,
        matched_member_id: matchedMemberId,
        member_match_type: memberMatchType,
        name: rawName,
        base_name: baseName,
        name_loan_suffix: suffix,
        payroll_department:
          rawDept ||
          (matchedMemberId ? memberById.get(matchedMemberId.toLowerCase())?.payroll_department || '' : ''),
        date: dateRes.value,
        principal_savings: psRes.value ?? 0,
        mandatory_savings: msRes.value ?? 0,
        loan_installment: liRes.value ?? 0,
        loan_id: rawLoanId || null,
        loan_date: loanDateRes.wasEmpty ? dateRes.value : loanDateRes.value,
        loan_amount: loanAmtRes.value,
        term_months: termMonths,
        installment_no: installmentNo,
        outstanding_balance: balRes.value,
        notes: rawNotes,
      },
      validation_status: hasError ? 'error' : hasWarn ? 'warning' : 'valid',
      issues: rowIssues,
    });
  }

  const selectedRows = previewRows.filter((r) => r.selected);
  const errorRows = selectedRows.filter((r) => r.validation_status === 'error');
  const warningRows = selectedRows.filter((r) => r.validation_status === 'warning');
  const validRows = selectedRows.filter((r) => r.validation_status === 'valid');

  // Count distinct new members (grouping by base_name so "(1)" & "(2)" do NOT create duplicate members!)
  const newMemberNames = new Set<string>();
  const linkedMembers = new Set<string>();
  let loansToCreate = 0;
  let txnsToCreate = 0;

  for (const r of selectedRows) {
    if (r.validation_status === 'error') continue;
    if (r.parsed.matched_member_id) {
      linkedMembers.add(r.parsed.matched_member_id);
    } else if (r.parsed.base_name) {
      newMemberNames.add(r.parsed.base_name.toLowerCase());
    }
    if (r.parsed.principal_savings > 0) txnsToCreate++;
    if (r.parsed.mandatory_savings > 0) txnsToCreate++;
    if (r.parsed.loan_installment > 0) {
      txnsToCreate++;
      if (!r.parsed.loan_id || !loanById.has(r.parsed.loan_id.toLowerCase())) {
        loansToCreate++;
      }
    }
  }

  const hasBlockingHeaderError = allIssues.some((i) => i.row_index === 0 && i.severity === 'error');

  return {
    filename: options.filename,
    sheet_name: options.sheet_name,
    period: options.period,
    total_rows: previewRows.length,
    selected_rows: selectedRows.length,
    valid_rows: validRows.length,
    warning_rows: warningRows.length,
    error_rows: errorRows.length,
    new_members_count: newMemberNames.size,
    linked_members_count: linkedMembers.size,
    loans_to_create_count: loansToCreate,
    transactions_to_create_count: txnsToCreate,
    issues: allIssues,
    rows: previewRows,
    can_commit: !hasBlockingHeaderError && selectedRows.length > 0 && errorRows.length === 0,
  };
}

export async function commitImportValidation(
  db: SpreadsheetDatabase,
  validation: ImportValidationResult,
  mapping: ImportColumnMapping,
  actor: { username: string; role: string }
): Promise<{
  batch_id: string;
  members_created: number;
  loans_created: number;
  transactions_created: number;
  flagged_rows: number;
}> {
  if (!validation.can_commit) {
    throw new Error(
      'Cannot commit import while blocking errors exist. Deselect or fix error rows before confirming.'
    );
  }

  // Check if period is already finalized
  const periodStatus = await db.getPeriodStatus(validation.period);
  if (periodStatus === 'finalized') {
    throw new Error(
      `Period ${validation.period} is finalized. Direct imports into finalized periods are blocked; use traceable corrections instead.`
    );
  }

  const [members, loans, transactions, periods, settings] = await Promise.all([
    db.getMembers(),
    db.getLoans(),
    db.getTransactions(),
    db.getPeriods(),
    db.getSettings(),
  ]);

  const batchId = `IMP-${Date.now()}`;
  const now = new Date().toISOString();

  const updatedMembers: Member[] = [...members];
  const updatedLoans: Loan[] = [...loans];
  const updatedTransactions: Transaction[] = [...transactions];

  const memberByName = new Map(updatedMembers.map((m) => [m.name.trim().toLowerCase(), m]));
  const memberById = new Map(updatedMembers.map((m) => [m.member_id.toLowerCase(), m]));
  const loanById = new Map(updatedLoans.map((l) => [l.loan_id.toLowerCase(), l]));

  let membersCreated = 0;
  let loansCreated = 0;
  let txnsCreated = 0;
  let flaggedRows = 0;

  const selectedRows = validation.rows.filter((r) => r.selected);

  for (const row of selectedRows) {
    if (row.validation_status === 'warning') flaggedRows++;
    const p = row.parsed;

    // 1. Resolve or create unique Member (grouping legacy "(1)"/"(2)" names under one member_id!)
    let memberId = p.matched_member_id;
    if (!memberId && p.member_id && memberById.has(p.member_id.toLowerCase())) {
      memberId = memberById.get(p.member_id.toLowerCase())!.member_id;
    }
    if (!memberId && p.base_name && memberByName.has(p.base_name.toLowerCase())) {
      memberId = memberByName.get(p.base_name.toLowerCase())!.member_id;
    }
    if (!memberId) {
      memberId =
        p.member_id && !memberById.has(p.member_id.toLowerCase())
          ? p.member_id
          : await db.generateNextMemberId(updatedMembers);
      const newMember: Member = {
        member_id: memberId,
        name: p.base_name || p.name || memberId,
        payroll_department: p.payroll_department || 'Unassigned',
        status: 'active',
        join_date: p.date || '',
        notes: `Imported from ${validation.filename} [${validation.sheet_name}] (Batch ${batchId})`,
      };
      updatedMembers.push(newMember);
      memberById.set(memberId.toLowerCase(), newMember);
      memberByName.set(newMember.name.toLowerCase(), newMember);
      membersCreated++;
    }

    // 2. Savings transactions
    if (p.principal_savings > 0) {
      const txnId = await db.generateNextTransactionId(updatedTransactions);
      updatedTransactions.push({
        transaction_id: txnId,
        period: validation.period,
        date: p.date,
        member_id: memberId,
        loan_id: '',
        transaction_type: 'principal_savings',
        installment_no: null,
        amount: p.principal_savings,
        status: periodStatus === 'reviewed' ? 'reviewed' : 'draft',
        is_correction: false,
        correction_of_id: '',
        correction_reason: '',
        import_batch_id: batchId,
        notes: p.notes || `Imported from ${validation.sheet_name} row ${row.row_index}`,
        created_at: now,
        created_by: actor.username,
      });
      txnsCreated++;
    }

    if (p.mandatory_savings > 0) {
      const txnId = await db.generateNextTransactionId(updatedTransactions);
      updatedTransactions.push({
        transaction_id: txnId,
        period: validation.period,
        date: p.date,
        member_id: memberId,
        loan_id: '',
        transaction_type: 'mandatory_savings',
        installment_no: null,
        amount: p.mandatory_savings,
        status: periodStatus === 'reviewed' ? 'reviewed' : 'draft',
        is_correction: false,
        correction_of_id: '',
        correction_reason: '',
        import_batch_id: batchId,
        notes: p.notes || `Imported from ${validation.sheet_name} row ${row.row_index}`,
        created_at: now,
        created_by: actor.username,
      });
      txnsCreated++;
    }

    // 3. Loan record & loan installment transaction
    if (p.loan_installment > 0) {
      let loanId = p.loan_id && loanById.has(p.loan_id.toLowerCase()) ? loanById.get(p.loan_id.toLowerCase())!.loan_id : '';

      if (!loanId) {
        loanId =
          p.loan_id && !loanById.has(p.loan_id.toLowerCase())
            ? p.loan_id
            : await db.generateNextLoanId(updatedLoans);

        const hasMismatch = row.issues.some((iss) => iss.code === 'BALANCE_MISMATCH');
        const needsReview =
          settings.loan_calculation_rule === 'unspecified' ||
          p.outstanding_balance === null ||
          row.issues.some((iss) => iss.code === 'BALANCE_NEEDS_REVIEW');

        const newLoan: Loan = {
          loan_id: loanId,
          member_id: memberId,
          loan_date: p.loan_date || p.date,
          loan_amount: p.loan_amount ?? 0,
          term_months: p.term_months ?? 0,
          installment_per_period: p.loan_installment,
          current_installment_no: p.installment_no ?? 0,
          status: 'active',
          opening_balance: p.loan_amount ?? 0,
          // Preserve imported source value without silently calculating assumptions
          outstanding_balance: p.outstanding_balance,
          repayment_rule: settings.loan_calculation_rule,
          balance_reconciliation_status: hasMismatch
            ? 'mismatch'
            : needsReview
            ? 'needs_review'
            : 'reconciled',
          source_outstanding_balance: p.outstanding_balance,
          notes: [
            p.name_loan_suffix ? `Legacy Excel suffix ${p.name_loan_suffix} normalized to separate loan_id.` : '',
            p.notes,
            `Imported batch ${batchId} row ${row.row_index}.`,
          ]
            .filter(Boolean)
            .join(' '),
          last_updated: now,
        };
        updatedLoans.push(newLoan);
        loanById.set(loanId.toLowerCase(), newLoan);
        loansCreated++;
      } else {
        // Update existing loan's current installment & preserve imported source balance if provided
        const existingLoan = updatedLoans.find((l) => l.loan_id === loanId);
        if (existingLoan) {
          if (p.installment_no !== null && p.installment_no > existingLoan.current_installment_no) {
            existingLoan.current_installment_no = p.installment_no;
          }
          if (p.outstanding_balance !== null) {
            existingLoan.source_outstanding_balance = p.outstanding_balance;
            if (existingLoan.repayment_rule === 'unspecified') {
              existingLoan.outstanding_balance = p.outstanding_balance;
              existingLoan.balance_reconciliation_status = 'needs_review';
            }
          }
          existingLoan.last_updated = now;
        }
      }

      const txnId = await db.generateNextTransactionId(updatedTransactions);
      updatedTransactions.push({
        transaction_id: txnId,
        period: validation.period,
        date: p.date,
        member_id: memberId,
        loan_id: loanId,
        transaction_type: 'loan_installment',
        installment_no: p.installment_no,
        amount: p.loan_installment,
        status: periodStatus === 'reviewed' ? 'reviewed' : 'draft',
        is_correction: false,
        correction_of_id: '',
        correction_reason: '',
        import_batch_id: batchId,
        notes: p.notes || `Imported from ${validation.sheet_name} row ${row.row_index}`,
        created_at: now,
        created_by: actor.username,
      });
      txnsCreated++;
    }
  }

  // Ensure Period entry exists
  if (!periods.some((p) => p.period === validation.period)) {
    periods.push({
      period: validation.period,
      status: settings.period_default_status || 'draft',
      reviewed_by: '',
      reviewed_at: '',
      finalized_by: '',
      finalized_at: '',
      notes: `Created via Excel import ${batchId}`,
    });
    await db.savePeriods(periods);
  }

  await db.saveMembers(updatedMembers);
  await db.saveLoans(updatedLoans);
  await db.saveTransactions(updatedTransactions);

  // Preserve raw source rows + validation status in Import_Logs (never silently altered)
  const rawAuditPayload = selectedRows.map((r) => ({
    row_index: r.row_index,
    validation_status: r.validation_status,
    issues: r.issues,
    raw: r.raw,
  }));

  await db.appendImportBatch({
    batch_id: batchId,
    filename: validation.filename,
    sheet_name: validation.sheet_name,
    period: validation.period,
    imported_at: now,
    imported_by: actor.username,
    total_rows: validation.total_rows,
    imported_count: selectedRows.length,
    flagged_count: flaggedRows,
    status: flaggedRows > 0 ? 'partial_flagged' : 'committed',
    column_mapping_json: JSON.stringify(mapping),
    raw_payload_json: JSON.stringify(rawAuditPayload).slice(0, 45000),
  });

  await db.logActivity({
    user: actor.username,
    role: actor.role,
    action: 'EXCEL_IMPORT',
    entity: 'Import_Batch',
    record_id: batchId,
    change_summary: `Imported ${selectedRows.length} rows from "${validation.filename}" [${validation.sheet_name}] for ${validation.period}: +${membersCreated} members, +${loansCreated} loans, +${txnsCreated} transactions (${flaggedRows} flagged for review).`,
  });

  return {
    batch_id: batchId,
    members_created: membersCreated,
    loans_created: loansCreated,
    transactions_created: txnsCreated,
    flagged_rows: flaggedRows,
  };
}
