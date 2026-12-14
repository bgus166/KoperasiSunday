import React, { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import {
  Download,
  FileSpreadsheet,
  Printer,
  FileBarChart2,
  Link2,
  AlertCircle,
} from 'lucide-react';
import type { CooperativeSettings, Member } from '../../../shared/types';
import { formatDateTimeDisplay, formatIDR, formatPeriodLabel } from '../../../shared/formatters';
import { apiFetch, buildQuery } from '@/lib/api';
import { compareSortValues, type SortState } from '@/hooks/useTableSort';
import { useI18n, type TranslationKey } from '@/lib/i18n';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { SearchableSelect } from '@/components/ui/searchable-select';
import {
  Table,
  TableBody,
  TableCell,
  TableFooter,
  SortableTableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { EmptyState } from '@/components/EmptyState';

type ReportType =
  | 'monthly_summary'
  | 'member_details'
  | 'savings_summary'
  | 'active_loans'
  | 'loan_history'
  | 'department_summary';

interface ReportPayload {
  type: ReportType;
  title: string;
  cooperative_name: string;
  period_label: string;
  generated_at: string;
  columns: Array<{ key: string; label: string; format?: 'idr' | 'number' | 'text' | 'badge' }>;
  rows: Array<Record<string, unknown>>;
  totals: Record<string, number>;
  source_transaction_count: number;
  source_transaction_ids: string[];
}

const REPORT_TABS: Array<{ id: ReportType; labelKey: TranslationKey }> = [
  { id: 'monthly_summary', labelKey: 'repTabMonthly' },
  { id: 'member_details', labelKey: 'repTabMember' },
  { id: 'savings_summary', labelKey: 'repTabSavings' },
  { id: 'active_loans', labelKey: 'repTabActiveLoans' },
  { id: 'loan_history', labelKey: 'repTabLoanHistory' },
  { id: 'department_summary', labelKey: 'repTabDept' },
];

const ID_COL_LABELS: Record<string, string> = {
  period: 'Periode',
  members_count: 'Anggota',
  principal_savings: 'Simpanan Pokok',
  mandatory_savings: 'Simpanan Wajib',
  loan_installments: 'Angsuran Pinjaman',
  total_deductions: 'Total Potongan',
  transactions_count: 'Jml Transaksi',
  member_id: 'Member ID',
  member_name: 'Nama Anggota',
  payroll_department: 'Unit / Payroll',
  source_txns: 'ID Transaksi Sumber',
  total_savings: 'Total Simpanan',
  entries_count: 'Entri',
  loan_id: 'Loan ID',
  loan_date: 'Tgl Pinjam',
  loan_amount: 'Jumlah Pinjaman',
  installment_progress: 'Angsuran',
  installment_per_period: 'Per Periode',
  outstanding_balance: 'Sisa Saldo',
  reconciliation: 'Rekonsiliasi',
  status: 'Status',
  transaction_id: 'Txn ID',
  date: 'Tanggal',
  created_at: 'Tanggal Dibuat',
  installment_no: 'Ke-',
  amount: 'Nominal',
  correction: 'Catatan Audit',
};

export function ReportsPage({ settings }: { settings: CooperativeSettings | null }) {
  const { lang, t, statusLabel } = useI18n();
  const [reportType, setReportType] = useState<ReportType>('monthly_summary');
  const [period, setPeriod] = useState('2026-11');
  const [department, setDepartment] = useState('all');
  const [memberId, setMemberId] = useState('all');
  const [txnType, setTxnType] = useState('all');

  const [members, setMembers] = useState<Member[]>([]);
  const [periods, setPeriods] = useState<string[]>(['2026-11']);
  const [report, setReport] = useState<ReportPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [sort, setSort] = useState<SortState>({ key: null, direction: 'asc' });

  useEffect(() => {
    setSort({ key: null, direction: 'asc' });
  }, [reportType]);

  function toggleSort(key: string) {
    setSort((prev) => {
      if (prev.key !== key) return { key, direction: 'asc' };
      if (prev.direction === 'asc') return { key, direction: 'desc' };
      return { key: null, direction: 'asc' };
    });
  }

  const sortedReportRows = useMemo(() => {
    if (!report) return [];
    if (!sort.key) return report.rows;
    const key = sort.key;
    return [...report.rows].sort((a, b) =>
      compareSortValues(
        a[key] as string | number | boolean | null | undefined,
        b[key] as string | number | boolean | null | undefined,
        sort.direction
      )
    );
  }, [report, sort]);

  useEffect(() => {
    Promise.all([
      apiFetch<{ members: Member[] }>('/api/members'),
      apiFetch<{ periods: Array<{ period: string }> }>('/api/transactions/periods'),
    ])
      .then(([mRes, pRes]) => {
        setMembers(mRes.members);
        const list = Array.from(
          new Set(['2026-11', ...pRes.periods.map((p) => p.period)])
        ).sort((a, b) => b.localeCompare(a));
        setPeriods(list);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    const qs = buildQuery({
      type: reportType,
      period,
      department,
      member_id: memberId,
      transaction_type: txnType,
    });
    apiFetch<ReportPayload>(`/api/reports${qs}`)
      .then((res) => {
        if (active) setReport(res);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Failed to generate report');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [reportType, period, department, memberId, txnType]);

  const activeReportTitle = t(
    REPORT_TABS.find((x) => x.id === reportType)?.labelKey || 'repTabMonthly'
  );

  function handleExport(format: 'csv' | 'xlsx') {
    const qs = buildQuery({
      type: reportType,
      period,
      department,
      member_id: memberId,
      transaction_type: txnType,
      format,
    });
    toast.success(
      lang === 'id'
        ? `Mengunduh laporan (${format.toUpperCase()})`
        : `Downloading report (${format.toUpperCase()})`,
      { description: activeReportTitle }
    );
    window.location.href = `/api/reports/export${qs}`;
  }

  function formatTxnType(code: string): string {
    if (code === 'principal_savings') return t('seriesPrincipalSavings');
    if (code === 'mandatory_savings') return t('seriesMandatorySavings');
    if (code === 'loan_installment') return t('seriesLoanInstallments');
    return settings?.transaction_types.find((x) => x.code === code)?.label || code;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 no-print">
        <div>
          <h1 className="text-2xl font-extrabold text-foreground">{t('reportsTitle')}</h1>
          <p className="text-sm text-muted-foreground mt-0.5">{t('reportsDesc')}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Button type="button" variant="outline" size="sm" onClick={() => handleExport('csv')}>
            <Download className="w-4 h-4" />
            {t('exportCsvBtn')}
          </Button>
          <Button type="button" size="sm" onClick={() => handleExport('xlsx')}>
            <FileSpreadsheet className="w-4 h-4" />
            {t('exportExcelBtn')}
          </Button>
          <Button type="button" variant="dark" size="sm" onClick={() => window.print()}>
            <Printer className="w-4 h-4 text-[#A9C29D]" />
            {t('printReportBtn')}
          </Button>
        </div>
      </div>

      <Tabs
        value={reportType}
        onValueChange={(v) => setReportType(v as ReportType)}
        className="no-print"
      >
        <TabsList>
          {REPORT_TABS.map((tab) => (
            <TabsTrigger key={tab.id} value={tab.id}>
              {t(tab.labelKey)}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>

      {/* Filter Bar */}
      <Card className="p-3.5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 no-print">
        <div className="space-y-1.5">
          <Label className="text-[11px] uppercase text-muted-foreground">{t('period')}</Label>
          <Select value={period} onValueChange={setPeriod}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{t('allPeriods')}</SelectItem>
              {periods.map((p) => (
                <SelectItem key={p} value={p}>
                  {formatPeriodLabel(p, false, lang)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-1.5">
          <Label className="text-[11px] uppercase text-muted-foreground">{t('department')}</Label>
          <SearchableSelect
            value={department}
            onValueChange={setDepartment}
            searchPlaceholder={lang === 'id' ? 'Cari unit / payroll...' : 'Search department...'}
            options={[
              { value: 'all', label: t('allDepartments') },
              ...(settings?.payroll_departments || []).map((d) => ({ value: d, label: d })),
            ]}
          />
        </div>

        <div className="space-y-1.5">
          <Label className="text-[11px] uppercase text-muted-foreground">{t('member')}</Label>
          <SearchableSelect
            value={memberId}
            onValueChange={setMemberId}
            searchPlaceholder={lang === 'id' ? 'Cari nama atau Member ID...' : 'Search name or Member ID...'}
            options={[
              { value: 'all', label: t('allMembers') },
              ...members.map((m) => ({
                value: m.member_id,
                label: m.name,
                subtitle: `${m.member_id} • ${m.payroll_department}`,
                keywords: `${m.member_id} ${m.name} ${m.payroll_department}`,
              })),
            ]}
          />
        </div>

        <div className="space-y-1.5">
          <Label className="text-[11px] uppercase text-muted-foreground">{t('allTypes')}</Label>
          <Select value={txnType} onValueChange={setTxnType}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{t('allTypes')}</SelectItem>
              {(settings?.transaction_types || []).map((tt) => (
                <SelectItem key={tt.code} value={tt.code}>
                  {formatTxnType(tt.code)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </Card>

      {error && (
        <Alert variant="destructive">
          <AlertCircle />
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      {report && (
        <Card className="overflow-hidden print-card">
          <div className="p-6 border-b border-[#ECEFED] bg-[#FAFBF9] flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div>
              <div className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                {report.cooperative_name}
              </div>
              <h2 className="text-xl font-extrabold text-foreground mt-0.5">{activeReportTitle}</h2>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground mt-1.5">
                <span>
                  {t('period')}:{' '}
                  <strong className="text-foreground">
                    {period === 'all' ? t('allPeriods') : formatPeriodLabel(period, false, lang)}
                  </strong>
                </span>
                <span>
                  {t('generatedLabel')}{' '}
                  <strong className="text-foreground">
                    {formatDateTimeDisplay(report.generated_at, lang)}
                  </strong>
                </span>
              </div>
            </div>
            <Badge variant="sage">
              <Link2 className="w-3.5 h-3.5" />
              {t('tracedPrefix')} {report.source_transaction_count} {t('tracedSuffix')}
            </Badge>
          </div>

          {!loading && report.rows.length === 0 ? (
            <div className="p-8">
              <EmptyState
                icon={<FileBarChart2 className="w-6 h-6" />}
                title={t('emptyReportTitle')}
                description={t('emptyReportDesc')}
              />
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  {report.columns.map((c) => (
                    <SortableTableHead
                      key={c.key}
                      align={c.format === 'idr' || c.format === 'number' ? 'right' : 'left'}
                      active={sort.key === c.key}
                      direction={sort.direction}
                      onSort={() => toggleSort(c.key)}
                    >
                      {lang === 'id' ? ID_COL_LABELS[c.key] || c.label : c.label}
                    </SortableTableHead>
                  ))}
                </TableRow>
              </TableHeader>
              <TableBody>
                {sortedReportRows.map((row, rIdx) => (
                  <TableRow key={rIdx}>
                    {report.columns.map((c) => {
                      const val = row[c.key];
                      return (
                        <TableCell
                          key={c.key}
                          className={
                            c.format === 'idr' || c.format === 'number'
                              ? 'text-right tabular-nums font-semibold whitespace-nowrap'
                              : ''
                          }
                        >
                          {c.format === 'idr' ? (
                            formatIDR(Number(val))
                          ) : c.format === 'badge' ? (
                            <Badge
                              variant={
                                val === 'reconciled' || val === 'finalized'
                                  ? 'success'
                                  : val === 'mismatch' || val === 'defaulted'
                                  ? 'destructive'
                                  : val === 'needs_review'
                                  ? 'warning'
                                  : 'sage'
                              }
                            >
                              {statusLabel(String(val))}
                            </Badge>
                          ) : c.key === 'created_at' ? (
                            <span className="whitespace-nowrap text-xs text-muted-foreground tabular-nums">
                              {formatDateTimeDisplay(String(val ?? ''), lang)}
                            </span>
                          ) : (
                            <span>{String(val ?? '—')}</span>
                          )}
                        </TableCell>
                      );
                    })}
                  </TableRow>
                ))}
              </TableBody>
              <TableFooter>
                <TableRow className="hover:bg-[#05110F]">
                  {report.columns.map((c, idx) => (
                    <TableCell
                      key={c.key}
                      className={
                        c.format === 'idr' || c.format === 'number'
                          ? 'text-right tabular-nums whitespace-nowrap'
                          : ''
                      }
                    >
                      {idx === 0
                        ? t('grandTotal')
                        : report.totals[c.key] !== undefined
                        ? c.format === 'idr'
                          ? formatIDR(report.totals[c.key])
                          : report.totals[c.key]
                        : ''}
                    </TableCell>
                  ))}
                </TableRow>
              </TableFooter>
            </Table>
          )}
        </Card>
      )}
    </div>
  );
}
