import React, { useEffect, useState } from 'react';
import {
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from 'recharts';
import {
  Wallet,
  PiggyBank,
  CreditCard,
  Landmark,
  Users,
  AlertTriangle,
  ArrowUpRight,
  Calendar,
  Filter,
  CheckCircle2,
  Clock,
  FileSearch,
  AlertCircle,
} from 'lucide-react';
import type { DashboardSummary } from '../../../shared/types';
import { formatIDR, formatIDRCompact, formatPeriodLabel, getMonthOptions } from '../../../shared/formatters';
import { apiFetch, buildQuery } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { SearchableSelect } from '@/components/ui/searchable-select';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Skeleton } from '@/components/ui/skeleton';
import { EmptyState } from '@/components/EmptyState';
import type { NavTab } from '@/components/AppShell';

export function DashboardPage({ onNavigate }: { onNavigate: (tab: NavTab) => void }) {
  const { lang, t, statusLabel } = useI18n();
  const [month, setMonth] = useState<string>('11');
  const [year, setYear] = useState<string>('2026');
  const [department, setDepartment] = useState<string>('all');
  const [status, setStatus] = useState<string>('all');
  const [data, setData] = useState<DashboardSummary | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string>('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    const qs = buildQuery({
      month: month === 'all' ? null : Number(month),
      year: year === 'all' ? null : Number(year),
      department,
      status,
    });
    apiFetch<DashboardSummary>(`/api/dashboard${qs}`)
      .then((res) => {
        if (active) setData(res);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Failed to load dashboard');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [month, year, department, status]);

  const months = getMonthOptions(lang);
  const years = Array.from(
    new Set([
      '2025',
      '2026',
      '2027',
      ...(data?.available_periods.map((p) => p.slice(0, 4)) || []),
    ])
  ).sort();

  const periodTitle =
    month !== 'all' && year !== 'all'
      ? formatPeriodLabel(`${year}-${String(month).padStart(2, '0')}`, false, lang)
      : year !== 'all'
      ? `${t('yearLabel')} ${year}`
      : t('allPeriods');

  const localizedTrend = (data?.monthly_trend || []).map((item) => ({
    ...item,
    label: formatPeriodLabel(item.period, true, lang),
  }));

  return (
    <div className="space-y-6">
      {/* Header & Filter Bar */}
      <div className="flex flex-col xl:flex-row xl:items-end justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-foreground">
              {t('dashTitle')}
            </h1>
            {data?.period_status && (
              <Badge
                variant={
                  data.period_status === 'finalized'
                    ? 'dark'
                    : data.period_status === 'reviewed'
                    ? 'sage'
                    : 'warning'
                }
              >
                {data.period_status === 'finalized' && (
                  <CheckCircle2 className="w-3 h-3 text-[#4DCA05]" />
                )}
                {data.period_status === 'reviewed' && <Clock className="w-3 h-3" />}
                {t('period')}: {statusLabel(data.period_status).toUpperCase()}
              </Badge>
            )}
          </div>
          <p className="text-sm text-muted-foreground mt-1">
            {t('dashSubtitlePrefix')}{' '}
            <span className="font-semibold text-foreground">{periodTitle}</span>.
          </p>
        </div>

        <Card className="p-2 flex-row flex-wrap xl:flex-nowrap items-center gap-2 shrink-0">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground px-1.5">
            <Filter className="w-3.5 h-3.5" />
            <span>{t('filters')}</span>
          </div>

          <Select value={month} onValueChange={setMonth}>
            <SelectTrigger aria-label="Filter month" className="w-[120px] h-9 text-xs font-semibold">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{t('allMonths')}</SelectItem>
              {months.map((m) => (
                <SelectItem key={m.value} value={String(m.value)}>
                  {m.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select value={year} onValueChange={setYear}>
            <SelectTrigger aria-label="Filter year" className="w-[92px] h-9 text-xs font-semibold">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{t('allYears')}</SelectItem>
              {years.map((y) => (
                <SelectItem key={y} value={y}>
                  {y}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <SearchableSelect
            ariaLabel="Filter payroll department"
            value={department}
            onValueChange={setDepartment}
            className="w-[162px] h-9 text-xs font-semibold"
            popoverWidthClass="w-[230px]"
            searchPlaceholder={lang === 'id' ? 'Cari unit / payroll...' : 'Search department...'}
            options={[
              { value: 'all', label: t('allDepartments') },
              ...(data?.available_departments || []).map((d) => ({ value: d, label: d })),
            ]}
          />

          <Select value={status} onValueChange={setStatus}>
            <SelectTrigger
              aria-label="Filter transaction status"
              className="w-[124px] h-9 text-xs font-semibold"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{t('allStatuses')}</SelectItem>
              <SelectItem value="draft">{t('draft')}</SelectItem>
              <SelectItem value="reviewed">{t('reviewed')}</SelectItem>
              <SelectItem value="finalized">{t('finalized')}</SelectItem>
            </SelectContent>
          </Select>
        </Card>
      </div>

      {error && (
        <Alert variant="destructive">
          <AlertCircle />
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      {loading && !data ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <Skeleton key={i} className="h-36" />
          ))}
        </div>
      ) : data ? (
        <>
          {/* KPI Summary Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
            <Card className="bg-[#05110F] text-white border-[#05110F] shadow-lg p-6 justify-between relative overflow-hidden">
              <div
                className="absolute -right-12 -top-12 w-40 h-40 rounded-full opacity-20 pointer-events-none"
                style={{ background: 'radial-gradient(circle, #4DCA05 0%, transparent 70%)' }}
              />
              <div className="flex items-center justify-between relative z-10">
                <span className="text-xs font-semibold uppercase tracking-wider text-[#A9C29D]">
                  {t('kpiTotalDeductions')}
                </span>
                <div className="w-9 h-9 rounded-xl bg-[#4DCA05]/20 text-[#4DCA05] flex items-center justify-center">
                  <Wallet className="w-4 h-4" />
                </div>
              </div>
              <div className="mt-4 relative z-10">
                <div className="text-2xl sm:text-3xl font-extrabold tabular-nums tracking-tight">
                  {formatIDR(data.kpis.total_deductions)}
                </div>
                <div className="mt-2 flex items-center justify-between text-xs text-white/70">
                  <span>
                    {data.kpis.transaction_count} {t('kpiDeductionEntries')}
                  </span>
                  <button
                    type="button"
                    onClick={() => onNavigate('transactions')}
                    className="inline-flex items-center gap-1 text-[#4DCA05] font-semibold hover:underline cursor-pointer"
                  >
                    {t('kpiLedgerLink')} <ArrowUpRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </Card>

            <Card className="p-6 justify-between">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  {t('kpiSavings')}
                </span>
                <div className="w-9 h-9 rounded-xl bg-[#A9C29D]/25 text-foreground flex items-center justify-center">
                  <PiggyBank className="w-4 h-4" />
                </div>
              </div>
              <div className="mt-4">
                <div className="text-2xl font-extrabold text-foreground tabular-nums">
                  {formatIDR(data.kpis.total_savings)}
                </div>
                <div className="mt-2 flex items-center gap-3 text-xs text-muted-foreground tabular-nums">
                  <span>
                    {t('kpiPrincipal')}: {formatIDR(data.kpis.total_principal_savings)}
                  </span>
                  <span className="text-[#C8D0CB]">•</span>
                  <span>
                    {t('kpiMandatory')}: {formatIDR(data.kpis.total_mandatory_savings)}
                  </span>
                </div>
              </div>
            </Card>

            <Card className="p-6 justify-between">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  {t('kpiLoanInstallments')}
                </span>
                <div className="w-9 h-9 rounded-xl bg-[#4DCA05]/15 text-[#1F5A00] flex items-center justify-center">
                  <CreditCard className="w-4 h-4" />
                </div>
              </div>
              <div className="mt-4">
                <div className="text-2xl font-extrabold text-foreground tabular-nums">
                  {formatIDR(data.kpis.total_loan_installments)}
                </div>
                <div className="mt-2 text-xs text-muted-foreground">
                  {data.kpis.total_deductions > 0
                    ? `${Math.round(
                        (data.kpis.total_loan_installments / data.kpis.total_deductions) * 100
                      )}${t('kpiPctOfTotal')}`
                    : t('kpiNoInstallments')}
                </div>
              </div>
            </Card>

            <Card className="p-6 justify-between">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  {t('kpiOutstandingBalance')}
                </span>
                <div className="w-9 h-9 rounded-xl bg-[#05110F]/8 text-foreground flex items-center justify-center">
                  <Landmark className="w-4 h-4" />
                </div>
              </div>
              <div className="mt-4">
                <div className="text-2xl font-extrabold text-foreground tabular-nums">
                  {formatIDR(data.kpis.total_outstanding_loan_balance)}
                </div>
                <div className="mt-2 flex items-center gap-2 text-xs">
                  {data.kpis.unreconciled_loan_count > 0 ? (
                    <Badge variant="destructive">
                      {data.kpis.unreconciled_loan_count} {t('kpiLoansFlagged')}
                    </Badge>
                  ) : (
                    <span className="text-muted-foreground">{t('kpiAllReconciled')}</span>
                  )}
                </div>
              </div>
            </Card>

            <Card className="p-6 justify-between">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  {t('kpiActiveMembers')}
                </span>
                <div className="w-9 h-9 rounded-xl bg-[#A9C29D]/25 text-foreground flex items-center justify-center">
                  <Users className="w-4 h-4" />
                </div>
              </div>
              <div className="mt-4">
                <div className="text-2xl font-extrabold text-foreground tabular-nums">
                  {data.kpis.active_members_count}
                </div>
                <div className="mt-2 flex items-center justify-between text-xs text-muted-foreground">
                  <span>
                    {department === 'all' ? t('kpiAcrossDepts') : `${t('kpiInDept')} ${department}`}
                  </span>
                  <button
                    type="button"
                    onClick={() => onNavigate('members')}
                    className="font-semibold text-foreground hover:text-[#4DCA05] cursor-pointer"
                  >
                    {t('kpiManageLink')}
                  </button>
                </div>
              </div>
            </Card>

            <Card className="p-6 justify-between">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  {t('kpiActiveLoans')}
                </span>
                <div className="w-9 h-9 rounded-xl bg-[#4DCA05]/15 text-[#1F5A00] flex items-center justify-center">
                  <Calendar className="w-4 h-4" />
                </div>
              </div>
              <div className="mt-4">
                <div className="flex items-baseline gap-2.5">
                  <span className="text-2xl font-extrabold text-foreground tabular-nums">
                    {data.kpis.active_loans_count}
                  </span>
                  <Badge variant="success">
                    {data.kpis.nearing_completion_loans_count} {t('kpiNearingCount')}
                  </Badge>
                </div>
                <div className="mt-2 flex items-center justify-between text-xs text-muted-foreground">
                  <span>{t('kpiTrackedById')}</span>
                  <button
                    type="button"
                    onClick={() => onNavigate('loans')}
                    className="font-semibold text-foreground hover:text-[#4DCA05] cursor-pointer"
                  >
                    {t('kpiViewLoansLink')}
                  </button>
                </div>
              </div>
            </Card>
          </div>

          {!data.has_data ? (
            <EmptyState
              icon={<FileSearch className="w-6 h-6" />}
              title={`${t('emptyPeriodTitle')} ${periodTitle}`}
              description={t('emptyPeriodDesc')}
              action={
                <div className="flex flex-wrap justify-center gap-2.5">
                  <Button
                    type="button"
                    variant="dark"
                    size="sm"
                    onClick={() => {
                      setMonth('11');
                      setYear('2026');
                      setDepartment('all');
                      setStatus('all');
                    }}
                  >
                    {t('resetNov2026')}
                  </Button>
                  <Button type="button" size="sm" onClick={() => onNavigate('transactions')}>
                    {t('recordTransactionsBtn')}
                  </Button>
                </div>
              }
            />
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              <Card className="lg:col-span-7">
                <CardHeader className="flex-row items-center justify-between space-y-0">
                  <div>
                    <CardTitle className="text-base">{t('chartTrendTitle')}</CardTitle>
                    <CardDescription className="mt-1">{t('chartTrendDesc')}</CardDescription>
                  </div>
                  <Badge variant="sage">IDR</Badge>
                </CardHeader>
                <CardContent>
                  <div className="h-72 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={localizedTrend} margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
                        <defs>
                          <linearGradient id="gradLoan" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#05110F" stopOpacity={0.28} />
                            <stop offset="95%" stopColor="#05110F" stopOpacity={0.02} />
                          </linearGradient>
                          <linearGradient id="gradSavings" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#4DCA05" stopOpacity={0.35} />
                            <stop offset="95%" stopColor="#4DCA05" stopOpacity={0.03} />
                          </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" stroke="#EAECEB" vertical={false} />
                        <XAxis dataKey="label" tick={{ fontSize: 12, fill: '#505A57' }} axisLine={false} tickLine={false} />
                        <YAxis
                          tickFormatter={(v) => formatIDRCompact(Number(v))}
                          tick={{ fontSize: 11, fill: '#505A57' }}
                          axisLine={false}
                          tickLine={false}
                          width={76}
                        />
                        <Tooltip
                          formatter={(val: number, name: string) => [formatIDR(val), name]}
                          contentStyle={{
                            borderRadius: '12px',
                            border: '1px solid #DCE2DE',
                            fontSize: '12px',
                          }}
                        />
                        <Legend wrapperStyle={{ fontSize: '12px' }} />
                        <Area
                          type="monotone"
                          dataKey="loan_installments"
                          name={t('seriesLoanInstallments')}
                          stroke="#05110F"
                          strokeWidth={2.5}
                          fill="url(#gradLoan)"
                        />
                        <Area
                          type="monotone"
                          dataKey="mandatory_savings"
                          name={t('seriesMandatorySavings')}
                          stroke="#4DCA05"
                          strokeWidth={2.5}
                          fill="url(#gradSavings)"
                        />
                        <Area
                          type="monotone"
                          dataKey="principal_savings"
                          name={t('seriesPrincipalSavings')}
                          stroke="#A9C29D"
                          strokeWidth={2}
                          fill="transparent"
                        />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                </CardContent>
              </Card>

              <Card className="lg:col-span-5">
                <CardHeader className="flex-row items-center justify-between space-y-0">
                  <div>
                    <CardTitle className="text-base">{t('chartDeptTitle')}</CardTitle>
                    <CardDescription className="mt-1">
                      {t('chartDeptDesc')} ({periodTitle})
                    </CardDescription>
                  </div>
                  <Badge variant="secondary">
                    {data.department_comparison.length} {t('units')}
                  </Badge>
                </CardHeader>
                <CardContent>
                  <div className="h-72 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={data.department_comparison}
                        layout="vertical"
                        margin={{ top: 4, right: 16, left: 4, bottom: 4 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" stroke="#EAECEB" horizontal={false} />
                        <XAxis
                          type="number"
                          tickFormatter={(v) => formatIDRCompact(Number(v))}
                          tick={{ fontSize: 11, fill: '#505A57' }}
                          axisLine={false}
                          tickLine={false}
                        />
                        <YAxis
                          type="category"
                          dataKey="department"
                          width={118}
                          tick={{ fontSize: 11, fill: '#05110F', fontWeight: 600 }}
                          axisLine={false}
                          tickLine={false}
                        />
                        <Tooltip
                          formatter={(val: number, name: string) => [formatIDR(val), name]}
                          contentStyle={{
                            borderRadius: '12px',
                            border: '1px solid #DCE2DE',
                            fontSize: '12px',
                          }}
                        />
                        <Bar
                          dataKey="loan_installments"
                          name={t('seriesLoanInstallments')}
                          stackId="a"
                          fill="#05110F"
                          barSize={18}
                        />
                        <Bar
                          dataKey="mandatory_savings"
                          name={t('seriesMandatorySavings')}
                          stackId="a"
                          fill="#4DCA05"
                          barSize={18}
                        />
                        <Bar
                          dataKey="principal_savings"
                          name={t('seriesPrincipalSavings')}
                          stackId="a"
                          fill="#A9C29D"
                          radius={[0, 6, 6, 0]}
                          barSize={18}
                        />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </CardContent>
              </Card>
            </div>
          )}

          {/* Attention Needed Panel */}
          <Card>
            <CardHeader className="flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-[#EA1C09]/10 text-[#EA1C09] flex items-center justify-center shrink-0">
                  <AlertTriangle className="w-4 h-4" />
                </div>
                <div>
                  <CardTitle className="text-base">{t('attentionTitle')}</CardTitle>
                  <CardDescription className="mt-0.5">{t('attentionDesc')}</CardDescription>
                </div>
              </div>
              <Button variant="ghost" size="sm" onClick={() => onNavigate('loans')}>
                {t('openLoansLink')}
              </Button>
            </CardHeader>
            <CardContent>
              {data.attention_items.length === 0 ? (
                <Alert variant="success">
                  <CheckCircle2 />
                  <AlertDescription>{t('noAttentionMsg')}</AlertDescription>
                </Alert>
              ) : (
                <div className="divide-y divide-[#ECEFED] max-h-[420px] overflow-y-auto pr-1">
                  {data.attention_items.map((item) => (
                    <div
                      key={item.id}
                      className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="flex items-start gap-3">
                        <Badge
                          variant={
                            item.severity === 'error'
                              ? 'destructive'
                              : item.severity === 'warning'
                              ? 'warning'
                              : 'success'
                          }
                          className="mt-0.5"
                        >
                          {item.category === 'balance_mismatch'
                            ? t('catMismatch')
                            : item.category === 'unreconciled_balance'
                            ? t('catNeedsReview')
                            : item.category === 'installment_issue'
                            ? t('catValidation')
                            : t('catNearingEnd')}
                        </Badge>
                        <div>
                          <div className="text-sm font-bold text-foreground">
                            {item.title}{' '}
                            <span className="font-normal text-muted-foreground">
                              — {item.member_name} ({item.member_id})
                            </span>
                          </div>
                          <p className="text-xs text-muted-foreground mt-0.5">{item.detail}</p>
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="text-sm font-bold text-foreground tabular-nums">
                          {formatIDR(item.amount)}
                        </div>
                        <div className="text-[11px] text-muted-foreground">
                          {t('preservedBalance')}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </>
      ) : null}
    </div>
  );
}
