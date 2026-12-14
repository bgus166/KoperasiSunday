import React, { useEffect, useState } from 'react';
import { toast } from 'sonner';
import {
  FileUp,
  CheckCircle2,
  AlertTriangle,
  AlertCircle,
  ArrowRight,
  ArrowLeft,
  FileSpreadsheet,
  History,
} from 'lucide-react';
import type {
  ImportBatch,
  ImportColumnMapping,
  ImportValidationResult,
} from '../../../shared/types';
import { formatDateTimeDisplay, formatIDR } from '../../../shared/formatters';
import { apiFetch } from '@/lib/api';
import { useTableSort } from '@/hooks/useTableSort';
import { useI18n } from '@/lib/i18n';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import { Alert, AlertDescription } from '@/components/ui/alert';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { MonthPicker } from '@/components/ui/date-picker';
import { SearchableSelect } from '@/components/ui/searchable-select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  SortableTableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';

interface InspectedSheet {
  name: string;
  row_count: number;
  headers: string[];
  suggested_mapping: ImportColumnMapping;
  sample_rows: Array<Record<string, unknown>>;
}

interface InspectResponse {
  upload_id: string;
  filename: string;
  sheets: InspectedSheet[];
}

const NONE_VAL = '__none__';

const MAPPING_FIELDS: Array<{
  key: keyof ImportColumnMapping;
  labelId: string;
  labelEn: string;
  required?: boolean;
}> = [
  { key: 'name', labelId: 'Nama Anggota', labelEn: 'Member Name', required: true },
  { key: 'member_id', labelId: 'Member ID (opsional)', labelEn: 'Member ID (optional)' },
  { key: 'payroll_department', labelId: 'Unit / Payroll', labelEn: 'Payroll / Department' },
  { key: 'date', labelId: 'Tanggal Potongan', labelEn: 'Deduction Date' },
  { key: 'principal_savings', labelId: 'Simpanan Pokok (IDR)', labelEn: 'Principal Savings (IDR)' },
  { key: 'mandatory_savings', labelId: 'Simpanan Wajib (IDR)', labelEn: 'Mandatory Savings (IDR)' },
  { key: 'loan_installment', labelId: 'Angsuran Pinjaman (IDR)', labelEn: 'Loan Installment (IDR)' },
  { key: 'loan_id', labelId: 'Loan ID (opsional)', labelEn: 'Loan ID (optional)' },
  { key: 'loan_amount', labelId: 'Jumlah Pinjaman', labelEn: 'Loan Principal Amount' },
  { key: 'term_months', labelId: 'Tenor (Bulan)', labelEn: 'Term (Months)' },
  { key: 'installment_no', labelId: 'Angsuran Ke (mis. 7 atau 7/12)', labelEn: 'Installment Number (e.g. 7 or 7/12)' },
  { key: 'outstanding_balance', labelId: 'Sisa Saldo (Sumber)', labelEn: 'Outstanding Balance (Source)' },
  { key: 'notes', labelId: 'Catatan / Keterangan', labelEn: 'Notes / Remarks' },
];

export function ImportPage() {
  const { lang, t } = useI18n();
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [inspected, setInspected] = useState<InspectResponse | null>(null);
  const [selectedSheet, setSelectedSheet] = useState('');
  const [period, setPeriod] = useState('2026-11');
  const [mapping, setMapping] = useState<ImportColumnMapping>({});
  const [excludedRows, setExcludedRows] = useState<number[]>([]);
  const [validation, setValidation] = useState<ImportValidationResult | null>(null);
  const [confirmed, setConfirmed] = useState(false);
  const [commitResult, setCommitResult] = useState<{
    batch_id: string;
    members_created: number;
    loans_created: number;
    transactions_created: number;
    flagged_rows: number;
  } | null>(null);

  const [history, setHistory] = useState<Omit<ImportBatch, 'raw_payload_json'>[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function loadHistory() {
    try {
      const res = await apiFetch<{ batches: Omit<ImportBatch, 'raw_payload_json'>[] }>(
        '/api/imports/history'
      );
      setHistory(res.batches);
    } catch {
      // ignore
    }
  }

  useEffect(() => {
    void loadHistory();
  }, []);

  async function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setLoading(true);
    setError('');
    setCommitResult(null);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await apiFetch<InspectResponse>('/api/imports/inspect', {
        method: 'POST',
        body: fd,
      });
      setInspected(res);
      if (res.sheets.length > 0) {
        setSelectedSheet(res.sheets[0].name);
        setMapping(res.sheets[0].suggested_mapping);
      }
      setExcludedRows([]);
      setValidation(null);
      setConfirmed(false);
      toast.success(
        lang === 'id' ? 'File Excel berhasil dibaca' : 'Excel file parsed successfully',
        { description: `${res.filename} (${res.sheets.length} ${t('sheetsFound')})` }
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to inspect Excel file';
      setError(msg);
      toast.error(lang === 'id' ? 'Gagal membaca file Excel' : 'Failed to read Excel file', {
        description: msg,
      });
    } finally {
      setLoading(false);
    }
  }

  function handleSheetSwitch(sheetName: string) {
    setSelectedSheet(sheetName);
    const sheet = inspected?.sheets.find((s) => s.name === sheetName);
    if (sheet) setMapping(sheet.suggested_mapping);
    setExcludedRows([]);
  }

  async function runValidation(nextExcluded?: number[]) {
    if (!inspected || !selectedSheet) return;
    setLoading(true);
    setError('');
    try {
      const res = await apiFetch<ImportValidationResult>('/api/imports/validate', {
        method: 'POST',
        body: JSON.stringify({
          upload_id: inspected.upload_id,
          sheet_name: selectedSheet,
          period,
          mapping,
          excluded_row_indices: nextExcluded ?? excludedRows,
        }),
      });
      setValidation(res);
      setStep(3);
      setConfirmed(false);
      if (res.error_rows > 0) {
        toast.warning(
          lang === 'id'
            ? `Validasi selesai dengan ${res.error_rows} baris error`
            : `Validation finished with ${res.error_rows} error row(s)`
        );
      } else {
        toast.success(
          lang === 'id' ? 'Validasi selesai — siap dikonfirmasi' : 'Validation ready to confirm',
          { description: `${res.selected_rows} ${t('selectedRowsLabel').toLowerCase()}` }
        );
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Validation failed';
      setError(msg);
      toast.error(lang === 'id' ? 'Validasi impor gagal' : 'Import validation failed', {
        description: msg,
      });
    } finally {
      setLoading(false);
    }
  }

  async function toggleRowSelection(rowIdx: number) {
    const next = excludedRows.includes(rowIdx)
      ? excludedRows.filter((i) => i !== rowIdx)
      : [...excludedRows, rowIdx];
    setExcludedRows(next);
    await runValidation(next);
  }

  async function handleCommit() {
    if (!inspected || !validation || !confirmed) return;
    setLoading(true);
    setError('');
    try {
      const res = await apiFetch<{
        batch_id: string;
        members_created: number;
        loans_created: number;
        transactions_created: number;
        flagged_rows: number;
      }>('/api/imports/commit', {
        method: 'POST',
        body: JSON.stringify({
          upload_id: inspected.upload_id,
          sheet_name: selectedSheet,
          period,
          mapping,
          excluded_row_indices: excludedRows,
          confirmed: true,
        }),
      });
      setCommitResult(res);
      setStep(4);
      toast.success(lang === 'id' ? 'Impor Excel berhasil disimpan' : 'Excel import saved', {
        description: `Batch ${res.batch_id}`,
      });
      await loadHistory();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to save import';
      setError(msg);
      toast.error(lang === 'id' ? 'Gagal menyimpan impor Excel' : 'Failed to save import', {
        description: msg,
      });
    } finally {
      setLoading(false);
    }
  }

  const {
    sortedItems: sortedValidationRows,
    sort: valSort,
    toggleSort: toggleValSort,
  } = useTableSort(validation?.rows ?? [], {
    row_index: (r) => r.row_index,
    name: (r) => r.parsed.name,
    savings: (r) => r.parsed.principal_savings + r.parsed.mandatory_savings,
    installment: (r) => r.parsed.loan_installment,
    balance: (r) => r.parsed.outstanding_balance ?? -1,
    status: (r) => r.validation_status,
  });

  const {
    sortedItems: sortedHistory,
    sort: histSort,
    toggleSort: toggleHistSort,
  } = useTableSort(history, {
    batch_id: (b) => b.batch_id,
    filename: (b) => b.filename,
    period: (b) => b.period,
    imported_count: (b) => b.imported_count,
    flagged_count: (b) => b.flagged_count,
    imported_at: (b) => b.imported_at,
  });

  const activeSheetObj = inspected?.sheets.find((s) => s.name === selectedSheet);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-foreground">{t('importTitle')}</h1>
        <p className="text-sm text-muted-foreground mt-0.5">{t('importDesc')}</p>
      </div>

      {/* Stepper */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {[
          { num: 1, title: t('step1Title') },
          { num: 2, title: t('step2Title') },
          { num: 3, title: t('step3Title') },
          { num: 4, title: t('step4Title') },
        ].map((s) => (
          <div
            key={s.num}
            className={`rounded-2xl px-4 py-3 border text-xs font-bold flex items-center gap-2 ${
              step === s.num
                ? 'bg-[#05110F] text-white border-[#05110F]'
                : step > s.num
                ? 'bg-[#4DCA05]/15 text-[#1F5A00] border-[#4DCA05]/40'
                : 'bg-card text-muted-foreground border-border'
            }`}
          >
            {step > s.num && <CheckCircle2 className="w-4 h-4 text-[#4DCA05] shrink-0" />}
            <span>{s.title}</span>
          </div>
        ))}
      </div>

      {error && (
        <Alert variant="destructive">
          <AlertCircle />
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      {step === 1 && (
        <Card className="p-6 space-y-5">
          <label className="flex flex-col items-center justify-center border-2 border-dashed border-[#C7D1CA] hover:border-foreground rounded-2xl p-8 cursor-pointer bg-[#FAFBF9] transition">
            <div className="w-12 h-12 rounded-2xl bg-[#4DCA05]/20 text-foreground flex items-center justify-center mb-3">
              <FileUp className="w-6 h-6" />
            </div>
            <span className="text-sm font-bold text-foreground">
              {loading ? t('readingWorkbook') : t('chooseExcelPrompt')}
            </span>
            <span className="text-xs text-muted-foreground mt-1">{t('exampleWorkbookHint')}</span>
            <input
              type="file"
              accept=".xlsx,.xls,.csv"
              onChange={handleFileSelect}
              className="hidden"
            />
          </label>

          {inspected && (
            <div className="space-y-4 pt-2 border-t border-border">
              <div className="flex items-center gap-2 text-sm font-bold text-foreground">
                <FileSpreadsheet className="w-4 h-4 text-[#4DCA05]" />
                <span>{inspected.filename}</span>
                <Badge variant="sage">
                  {inspected.sheets.length} {t('sheetsFound')}
                </Badge>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label>{t('selectOnlySheetLabel')}</Label>
                  <Select value={selectedSheet} onValueChange={handleSheetSwitch}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {inspected.sheets.map((s) => (
                        <SelectItem key={s.name} value={s.name}>
                          {s.name} ({s.row_count} {t('dataRowsBadge')})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <p className="text-[11px] text-muted-foreground">{t('unselectedSheetsHint')}</p>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="imp-period">{t('targetPeriodLabel')}</Label>
                  <MonthPicker id="imp-period" value={period} onChange={setPeriod} />
                </div>
              </div>

              <div className="flex justify-end">
                <Button type="button" onClick={() => setStep(2)} disabled={!selectedSheet}>
                  {t('continueMappingBtn')}
                  <ArrowRight className="w-4 h-4" />
                </Button>
              </div>
            </div>
          )}
        </Card>
      )}

      {step === 2 && activeSheetObj && (
        <Card className="p-6 space-y-5">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div>
              <h2 className="text-base font-bold text-foreground">
                {t('mapColumnsTitle')} "{activeSheetObj.name}"
              </h2>
              <p className="text-xs text-muted-foreground">{t('mapColumnsDesc')}</p>
            </div>
            <Badge variant="secondary">
              {activeSheetObj.row_count} {t('dataRowsBadge')}
            </Badge>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {MAPPING_FIELDS.map((f) => (
              <div key={f.key} className="space-y-1.5">
                <Label>
                  {lang === 'id' ? f.labelId : f.labelEn}{' '}
                  {f.required && <span className="text-[#EA1C09]">*</span>}
                </Label>
                <SearchableSelect
                  value={mapping[f.key] || NONE_VAL}
                  onValueChange={(val) =>
                    setMapping((prev) => ({
                      ...prev,
                      [f.key]: val === NONE_VAL ? undefined : val,
                    }))
                  }
                  className="h-9 text-xs"
                  searchPlaceholder={lang === 'id' ? 'Cari nama kolom...' : 'Search column...'}
                  options={[
                    { value: NONE_VAL, label: t('notMapped') },
                    ...activeSheetObj.headers.map((h) => ({ value: h, label: h })),
                  ]}
                />
              </div>
            ))}
          </div>

          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground mb-2">
              {t('rawPreviewTitle')} ({activeSheetObj.sample_rows.length})
            </h3>
            <Card className="overflow-hidden shadow-none">
              <Table className="text-xs">
                <TableHeader>
                  <TableRow>
                    {activeSheetObj.headers.map((h) => (
                      <TableHead key={h}>{h}</TableHead>
                    ))}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {activeSheetObj.sample_rows.map((r, idx) => (
                    <TableRow key={idx}>
                      {activeSheetObj.headers.map((h) => (
                        <TableCell key={h} className="whitespace-nowrap py-2 px-3">
                          {String(r[h] ?? '')}
                        </TableCell>
                      ))}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </Card>
          </div>

          <div className="flex justify-between pt-2">
            <Button type="button" variant="outline" onClick={() => setStep(1)}>
              <ArrowLeft className="w-4 h-4" /> {t('back')}
            </Button>
            <Button type="button" onClick={() => runValidation()} disabled={loading}>
              {loading ? t('validatingBtn') : t('validateInspectBtn')}
              <ArrowRight className="w-4 h-4" />
            </Button>
          </div>
        </Card>
      )}

      {step === 3 && validation && (
        <div className="space-y-5">
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
            <Card className="p-4">
              <div className="text-[11px] font-bold uppercase text-muted-foreground">
                {t('selectedRowsLabel')}
              </div>
              <div className="text-xl font-extrabold mt-1">
                {validation.selected_rows} / {validation.total_rows}
              </div>
            </Card>
            <Card className="p-4">
              <div className="text-[11px] font-bold uppercase text-muted-foreground">
                {t('blockingErrorsLabel')}
              </div>
              <div
                className={`text-xl font-extrabold mt-1 ${
                  validation.error_rows > 0 ? 'text-[#EA1C09]' : 'text-[#4DCA05]'
                }`}
              >
                {validation.error_rows}
              </div>
            </Card>
            <Card className="p-4">
              <div className="text-[11px] font-bold uppercase text-muted-foreground">
                {t('warningsFlagsLabel')}
              </div>
              <div className="text-xl font-extrabold text-amber-700 mt-1">
                {validation.warning_rows}
              </div>
            </Card>
            <Card className="p-4">
              <div className="text-[11px] font-bold uppercase text-muted-foreground">
                {t('navMembers')}
              </div>
              <div className="text-sm font-extrabold mt-1">
                +{validation.new_members_count} • {validation.linked_members_count}
              </div>
            </Card>
            <Card className="p-4">
              <div className="text-[11px] font-bold uppercase text-muted-foreground">
                {t('recordsToWriteLabel')}
              </div>
              <div className="text-sm font-extrabold mt-1">
                +{validation.loans_to_create_count} • +{validation.transactions_to_create_count}
              </div>
            </Card>
          </div>

          <Card className="overflow-hidden">
            <div className="p-4 border-b border-[#ECEFED] flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-[#FAFBF9]">
              <div>
                <h3 className="text-sm font-bold text-foreground">{t('rowValidationTitle')}</h3>
                <p className="text-xs text-muted-foreground">{t('rowValidationDesc')}</p>
              </div>
              {validation.error_rows > 0 && (
                <Badge variant="destructive">
                  {t('fixDeselectAlert')} ({validation.error_rows})
                </Badge>
              )}
            </div>

            <Table className="text-xs">
              <TableHeader>
                <TableRow>
                  <TableHead>{lang === 'id' ? 'Impor' : 'Import'}</TableHead>
                  <SortableTableHead
                    active={valSort.key === 'row_index'}
                    direction={valSort.direction}
                    onSort={() => toggleValSort('row_index')}
                  >
                    {lang === 'id' ? 'Baris' : 'Row'}
                  </SortableTableHead>
                  <SortableTableHead
                    active={valSort.key === 'name'}
                    direction={valSort.direction}
                    onSort={() => toggleValSort('name')}
                  >
                    {t('member')}
                  </SortableTableHead>
                  <SortableTableHead
                    align="right"
                    active={valSort.key === 'savings'}
                    direction={valSort.direction}
                    onSort={() => toggleValSort('savings')}
                  >
                    {lang === 'id' ? 'Simpanan' : 'Savings'}
                  </SortableTableHead>
                  <SortableTableHead
                    align="right"
                    active={valSort.key === 'installment'}
                    direction={valSort.direction}
                    onSort={() => toggleValSort('installment')}
                  >
                    {lang === 'id' ? 'Angsuran' : 'Installment'}
                  </SortableTableHead>
                  <SortableTableHead
                    align="right"
                    active={valSort.key === 'balance'}
                    direction={valSort.direction}
                    onSort={() => toggleValSort('balance')}
                  >
                    {t('colOutstanding')}
                  </SortableTableHead>
                  <SortableTableHead
                    active={valSort.key === 'status'}
                    direction={valSort.direction}
                    onSort={() => toggleValSort('status')}
                  >
                    {t('status')}
                  </SortableTableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {sortedValidationRows.map((r) => (
                  <TableRow
                    key={r.row_index}
                    className={!r.selected ? 'opacity-45 bg-muted/60' : ''}
                  >
                    <TableCell>
                      <Checkbox
                        checked={r.selected}
                        onCheckedChange={() => toggleRowSelection(r.row_index)}
                      />
                    </TableCell>
                    <TableCell className="font-mono font-bold">#{r.row_index}</TableCell>
                    <TableCell>
                      <div className="font-bold">{r.parsed.name || '—'}</div>
                      <div className="text-[11px] text-muted-foreground">
                        {r.parsed.matched_member_id
                          ? `-> ${r.parsed.matched_member_id}`
                          : r.parsed.base_name}
                        {r.parsed.payroll_department ? ` • ${r.parsed.payroll_department}` : ''}
                      </div>
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatIDR(r.parsed.principal_savings + r.parsed.mandatory_savings)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      <div>{formatIDR(r.parsed.loan_installment)}</div>
                      {r.parsed.installment_no !== null && (
                        <div className="text-[11px] text-muted-foreground">
                          #{r.parsed.installment_no}
                          {r.parsed.term_months ? `/${r.parsed.term_months}` : ''}
                        </div>
                      )}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatIDR(r.parsed.outstanding_balance)}
                    </TableCell>
                    <TableCell className="max-w-md">
                      <div className="mb-1">
                        {r.validation_status === 'error' ? (
                          <Badge variant="destructive">Error</Badge>
                        ) : r.validation_status === 'warning' ? (
                          <Badge variant="warning">Warning</Badge>
                        ) : (
                          <Badge variant="success">Valid</Badge>
                        )}
                      </div>
                      {r.issues.map((iss, i) => (
                        <div
                          key={i}
                          className={`text-[11px] mt-0.5 ${
                            iss.severity === 'error'
                              ? 'text-[#EA1C09] font-semibold'
                              : 'text-amber-800'
                          }`}
                        >
                          • {iss.message}
                        </div>
                      ))}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Card>

          <Card className="bg-[#05110F] text-white border-[#05110F] p-6 space-y-4">
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-[#4DCA05] shrink-0 mt-0.5" />
              <div className="text-xs text-white/80 leading-relaxed">
                <strong className="text-white block text-sm mb-1">{t('confirmImportTitle')}</strong>
                {validation.selected_rows} / {validation.total_rows} — "{validation.sheet_name}" (
                {validation.period})
              </div>
            </div>

            <label className="flex items-center gap-2.5 text-xs font-semibold cursor-pointer">
              <Checkbox
                checked={confirmed}
                disabled={!validation.can_commit}
                onCheckedChange={(v) => setConfirmed(Boolean(v))}
              />
              <span>{t('confirmImportCheckbox')}</span>
            </label>

            <div className="flex justify-between pt-2">
              <Button
                type="button"
                variant="ghost"
                onClick={() => setStep(2)}
                className="bg-white/10 text-white hover:bg-white/15 hover:text-white"
              >
                <ArrowLeft className="w-4 h-4" /> {t('editMappingBtn')}
              </Button>
              <Button
                type="button"
                onClick={handleCommit}
                disabled={!validation.can_commit || !confirmed || loading}
              >
                {loading ? t('savingImportBtn') : t('confirmSaveImportBtn')}
              </Button>
            </div>
          </Card>
        </div>
      )}

      {step === 4 && commitResult && (
        <Card className="border-[#4DCA05]/50 p-8 text-center items-center space-y-4">
          <div className="w-14 h-14 rounded-2xl bg-[#4DCA05]/20 text-[#1F5A00] flex items-center justify-center">
            <CheckCircle2 className="w-8 h-8" />
          </div>
          <h2 className="text-xl font-extrabold text-foreground">{t('importSavedTitle')}</h2>
          <div className="flex flex-wrap justify-center gap-3 pt-2">
            <Badge variant="success">+{commitResult.members_created} {t('navMembers')}</Badge>
            <Badge variant="sage">+{commitResult.loans_created} {t('navLoans')}</Badge>
            <Badge variant="dark">+{commitResult.transactions_created} Txns</Badge>
            <Badge variant="warning">{commitResult.flagged_rows} Flagged</Badge>
          </div>
          <div className="pt-4">
            <Button
              type="button"
              variant="dark"
              onClick={() => {
                setStep(1);
                setInspected(null);
                setValidation(null);
                setCommitResult(null);
              }}
            >
              {t('startAnotherImportBtn')}
            </Button>
          </div>
        </Card>
      )}

      {/* Import History */}
      <Card>
        <CardHeader className="flex-row items-center gap-2 space-y-0">
          <History className="w-4 h-4 text-foreground" />
          <div>
            <CardTitle className="text-base">{t('importHistoryTitle')}</CardTitle>
            <CardDescription>{t('importHistoryDesc')}</CardDescription>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          {history.length === 0 ? (
            <p className="text-xs text-muted-foreground p-6 pt-2">{t('noImportsYet')}</p>
          ) : (
            <Table className="text-xs">
              <TableHeader>
                <TableRow>
                  <SortableTableHead
                    active={histSort.key === 'batch_id'}
                    direction={histSort.direction}
                    onSort={() => toggleHistSort('batch_id')}
                  >
                    Batch ID
                  </SortableTableHead>
                  <SortableTableHead
                    active={histSort.key === 'filename'}
                    direction={histSort.direction}
                    onSort={() => toggleHistSort('filename')}
                  >
                    Workbook / Sheet
                  </SortableTableHead>
                  <SortableTableHead
                    active={histSort.key === 'period'}
                    direction={histSort.direction}
                    onSort={() => toggleHistSort('period')}
                  >
                    {t('period')}
                  </SortableTableHead>
                  <SortableTableHead
                    active={histSort.key === 'imported_count'}
                    direction={histSort.direction}
                    onSort={() => toggleHistSort('imported_count')}
                  >
                    {lang === 'id' ? 'Baris Disimpan' : 'Rows Saved'}
                  </SortableTableHead>
                  <SortableTableHead
                    active={histSort.key === 'flagged_count'}
                    direction={histSort.direction}
                    onSort={() => toggleHistSort('flagged_count')}
                  >
                    Flagged
                  </SortableTableHead>
                  <SortableTableHead
                    active={histSort.key === 'imported_at'}
                    direction={histSort.direction}
                    onSort={() => toggleHistSort('imported_at')}
                  >
                    {lang === 'id' ? 'Diimpor Oleh' : 'Imported By'}
                  </SortableTableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {sortedHistory.map((b) => (
                  <TableRow key={b.batch_id}>
                    <TableCell className="font-mono font-bold whitespace-nowrap">
                      {b.batch_id}
                    </TableCell>
                    <TableCell>
                      <div className="font-semibold">{b.filename}</div>
                      <div className="text-muted-foreground">Sheet: {b.sheet_name}</div>
                    </TableCell>
                    <TableCell className="whitespace-nowrap">{b.period}</TableCell>
                    <TableCell className="font-bold whitespace-nowrap">
                      {b.imported_count} / {b.total_rows}
                    </TableCell>
                    <TableCell className="whitespace-nowrap">
                      <Badge variant={b.flagged_count > 0 ? 'warning' : 'success'}>
                        {b.flagged_count} flagged
                      </Badge>
                    </TableCell>
                    <TableCell className="text-muted-foreground whitespace-nowrap">
                      {b.imported_by} • {formatDateTimeDisplay(b.imported_at, lang)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
