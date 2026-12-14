import React, { useEffect, useState } from 'react';
import { toast } from 'sonner';
import {
  Plus,
  Search,
  Lock,
  Unlock,
  RotateCcw,
  CheckCircle2,
  GitCommitHorizontal,
  Trash2,
  AlertCircle,
  Wallet,
} from 'lucide-react';
import type {
  CooperativeSettings,
  LoanWithDetails,
  Member,
  PeriodRecord,
  PeriodStatus,
  TransactionWithDetails,
} from '../../../shared/types';
import { formatDateDisplay, formatDateTimeDisplay, formatIDR, formatPeriodLabel } from '../../../shared/formatters';
import { apiFetch, buildQuery } from '@/lib/api';
import { useTableSort } from '@/hooks/useTableSort';
import { useI18n } from '@/lib/i18n';
import type { AuthUser } from '@/components/LoginView';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Alert, AlertDescription } from '@/components/ui/alert';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { DatePicker, MonthPicker } from '@/components/ui/date-picker';
import { SearchableSelect } from '@/components/ui/searchable-select';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  SortableTableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { EmptyState } from '@/components/EmptyState';

interface PeriodSummary extends PeriodRecord {
  transaction_count: number;
  total_amount: number;
}

export function TransactionsPage({
  user,
  settings,
}: {
  user: AuthUser;
  settings: CooperativeSettings | null;
}) {
  const { lang, t, statusLabel } = useI18n();
  const [transactions, setTransactions] = useState<TransactionWithDetails[]>([]);
  const [periods, setPeriods] = useState<PeriodSummary[]>([]);
  const [members, setMembers] = useState<Member[]>([]);
  const [loans, setLoans] = useState<LoanWithDetails[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [period, setPeriod] = useState('2026-11');
  const [txnType, setTxnType] = useState('all');
  const [department, setDepartment] = useState('all');
  const [q, setQ] = useState('');

  const [addOpen, setAddOpen] = useState(false);
  const [addForm, setAddForm] = useState({
    period: '2026-11',
    date: '2026-11-25',
    member_id: '',
    transaction_type: 'mandatory_savings',
    loan_id: '',
    installment_no: '',
    amount: '',
    notes: '',
  });
  const [addErr, setAddErr] = useState('');
  const [saving, setSaving] = useState(false);

  const [correctTarget, setCorrectTarget] = useState<TransactionWithDetails | null>(null);
  const [correctForm, setCorrectForm] = useState({ new_amount: '', reason: '' });
  const [correctErr, setCorrectErr] = useState('');

  const [reopenOpen, setReopenOpen] = useState(false);
  const [reopenReason, setReopenReason] = useState('');
  const [reopenErr, setReopenErr] = useState('');

  async function loadAll() {
    setLoading(true);
    setError('');
    try {
      const [txnRes, periodRes, memberRes, loanRes] = await Promise.all([
        apiFetch<{ transactions: TransactionWithDetails[] }>(
          `/api/transactions${buildQuery({ period, transaction_type: txnType, department, q })}`
        ),
        apiFetch<{ periods: PeriodSummary[] }>('/api/transactions/periods'),
        apiFetch<{ members: Member[] }>('/api/members'),
        apiFetch<{ loans: LoanWithDetails[] }>('/api/loans'),
      ]);
      setTransactions(txnRes.transactions);
      setPeriods(periodRes.periods);
      setMembers(memberRes.members);
      setLoans(loanRes.loans);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load transactions');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadAll();
  }, [period, txnType, department, q]);

  const activePeriodObj = periods.find((p) => p.period === period);
  const activePeriodStatus: PeriodStatus = activePeriodObj?.status || 'draft';

  function openAddModal() {
    const defaultPeriod = period === 'all' ? '2026-11' : period;
    const defaultMember = members.find((m) => m.status === 'active')?.member_id || '';
    const defaultAmt = settings?.mandatory_savings_default ?? 20000;
    setAddForm({
      period: defaultPeriod,
      date: `${defaultPeriod}-25`,
      member_id: defaultMember,
      transaction_type: 'mandatory_savings',
      loan_id: '',
      installment_no: '',
      amount: String(defaultAmt),
      notes: '',
    });
    setAddErr('');
    setAddOpen(true);
  }

  function handleTypeChange(newType: string) {
    let nextAmt = addForm.amount;
    if (newType === 'principal_savings' && settings) {
      nextAmt = String(settings.principal_savings_default);
    } else if (newType === 'mandatory_savings' && settings) {
      nextAmt = String(settings.mandatory_savings_default);
    }
    setAddForm((prev) => ({
      ...prev,
      transaction_type: newType,
      loan_id: newType === 'loan_installment' ? prev.loan_id : '',
      amount: nextAmt,
    }));
  }

  function handleLoanPick(loanId: string) {
    const picked = loans.find((l) => l.loan_id === loanId);
    setAddForm((prev) => ({
      ...prev,
      loan_id: loanId,
      amount: picked ? String(picked.installment_per_period) : prev.amount,
      installment_no: picked ? String(picked.current_installment_no + 1) : prev.installment_no,
    }));
  }

  async function handleAddSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setAddErr('');
    try {
      await apiFetch('/api/transactions', {
        method: 'POST',
        body: JSON.stringify({
          period: addForm.period,
          date: addForm.date,
          member_id: addForm.member_id,
          transaction_type: addForm.transaction_type,
          loan_id: addForm.transaction_type === 'loan_installment' ? addForm.loan_id : '',
          installment_no:
            addForm.transaction_type === 'loan_installment' && addForm.installment_no
              ? Number(addForm.installment_no)
              : null,
          amount: Number(addForm.amount),
          notes: addForm.notes,
        }),
      });
      setAddOpen(false);
      toast.success(lang === 'id' ? 'Transaksi berhasil dicatat' : 'Transaction recorded', {
        description: `${formatIDR(Number(addForm.amount))} • ${formatPeriodLabel(addForm.period, false, lang)}`,
      });
      await loadAll();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to record transaction';
      setAddErr(msg);
      toast.error(lang === 'id' ? 'Gagal mencatat transaksi' : 'Failed to record transaction', {
        description: msg,
      });
    } finally {
      setSaving(false);
    }
  }

  async function handlePeriodTransition(target: PeriodStatus, reopen_reason?: string) {
    if (period === 'all') return;
    setError('');
    try {
      await apiFetch(`/api/transactions/periods/${encodeURIComponent(period)}/status`, {
        method: 'POST',
        body: JSON.stringify({ status: target, reopen_reason }),
      });
      toast.success(
        lang === 'id'
          ? `Status periode diubah ke ${statusLabel(target).toUpperCase()}`
          : `Period status updated to ${statusLabel(target).toUpperCase()}`,
        { description: formatPeriodLabel(period, false, lang) }
      );
      await loadAll();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to update period status';
      setError(msg);
      toast.error(
        lang === 'id' ? 'Gagal mengubah status periode' : 'Failed to update period status',
        { description: msg }
      );
    }
  }

  async function handleReopenSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (period === 'all') return;
    setSaving(true);
    setReopenErr('');
    try {
      await apiFetch(`/api/transactions/periods/${encodeURIComponent(period)}/status`, {
        method: 'POST',
        body: JSON.stringify({ status: 'draft', reopen_reason: reopenReason }),
      });
      setReopenOpen(false);
      setReopenReason('');
      toast.success(
        lang === 'id' ? 'Periode berhasil dibuka kembali ke DRAF' : 'Period reopened to DRAFT',
        { description: formatPeriodLabel(period, false, lang) }
      );
      await loadAll();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to reopen period';
      setReopenErr(msg);
      toast.error(lang === 'id' ? 'Gagal membuka kembali periode' : 'Failed to reopen period', {
        description: msg,
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleVoid(txnId: string) {
    try {
      await apiFetch(`/api/transactions/${encodeURIComponent(txnId)}/void`, {
        method: 'POST',
      });
      toast.success(lang === 'id' ? 'Transaksi berhasil dibatalkan' : 'Transaction voided', {
        description: txnId,
      });
      await loadAll();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to void transaction';
      setError(msg);
      toast.error(lang === 'id' ? 'Gagal membatalkan transaksi' : 'Failed to void transaction', {
        description: msg,
      });
    }
  }

  async function handleCorrectionSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!correctTarget) return;
    setSaving(true);
    setCorrectErr('');
    try {
      await apiFetch(`/api/transactions/${encodeURIComponent(correctTarget.transaction_id)}/correct`, {
        method: 'POST',
        body: JSON.stringify({
          new_amount: Number(correctForm.new_amount),
          reason: correctForm.reason,
        }),
      });
      toast.success(
        lang === 'id' ? 'Koreksi berjejak berhasil disimpan' : 'Traceable correction saved',
        { description: `${correctTarget.transaction_id}` }
      );
      setCorrectTarget(null);
      await loadAll();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to save correction';
      setCorrectErr(msg);
      toast.error(lang === 'id' ? 'Gagal menyimpan koreksi' : 'Failed to save correction', {
        description: msg,
      });
    } finally {
      setSaving(false);
    }
  }

  const { sortedItems: sortedTransactions, sort, toggleSort } = useTableSort(
    transactions,
    {
      transaction_id: (t) => t.transaction_id,
      date: (t) => `${t.period}|${t.date}`,
      created_at: (t) => t.created_at || '',
      member_name: (t) => t.member_name,
      transaction_type: (t) => `${t.transaction_type}|${t.loan_id}`,
      amount: (t) => t.amount,
      status: (t) => t.status,
    },
    { key: 'created_at', direction: 'desc' }
  );

  const memberLoans = loans.filter(
    (l) => l.member_id === addForm.member_id && l.status !== 'paid_off'
  );

  const visibleTotal = transactions
    .filter((t) => t.status !== 'voided')
    .reduce((sum, t) => sum + t.amount, 0);

  const availablePeriods = Array.from(
    new Set(['2026-11', ...periods.map((p) => p.period)])
  ).sort((a, b) => b.localeCompare(a));

  function formatTxnType(code: string): string {
    if (code === 'principal_savings') return t('seriesPrincipalSavings');
    if (code === 'mandatory_savings') return t('seriesMandatorySavings');
    if (code === 'loan_installment') return t('seriesLoanInstallments');
    return settings?.transaction_types.find((x) => x.code === code)?.label || code;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-foreground">{t('txnsTitle')}</h1>
          <p className="text-sm text-muted-foreground mt-0.5">{t('txnsDesc')}</p>
        </div>
        <Button
          type="button"
          onClick={openAddModal}
          disabled={period !== 'all' && activePeriodStatus === 'finalized'}
        >
          <Plus className="w-4 h-4" />
          {t('recordDeductionBtn')}
        </Button>
      </div>

      {/* Period Status Control Bar */}
      {period !== 'all' && (
        <Card className="bg-[#05110F] text-white border-[#05110F] p-5 flex-col lg:flex-row lg:items-center justify-between gap-4 shadow-md">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-white/10 flex items-center justify-center text-[#4DCA05] shrink-0">
              {activePeriodStatus === 'finalized' ? (
                <Lock className="w-5 h-5" />
              ) : (
                <CheckCircle2 className="w-5 h-5" />
              )}
            </div>
            <div>
              <div className="flex items-center gap-2.5 flex-wrap">
                <span className="text-base font-bold">
                  {formatPeriodLabel(period, false, lang)}
                </span>
                <Badge
                  variant={
                    activePeriodStatus === 'finalized'
                      ? 'success'
                      : activePeriodStatus === 'reviewed'
                      ? 'sage'
                      : 'warning'
                  }
                >
                  {statusLabel(activePeriodStatus).toUpperCase()}
                </Badge>
              </div>
              <p className="text-xs text-white/70 mt-1">
                {activePeriodStatus === 'finalized'
                  ? t('periodFinalizedDesc')
                  : activePeriodStatus === 'reviewed'
                  ? t('periodReviewedDesc')
                  : t('periodDraftDesc')}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="text-right mr-2">
              <div className="text-[11px] uppercase tracking-wider text-[#A9C29D]">
                {t('periodNetTotal')}
              </div>
              <div className="text-lg font-extrabold tabular-nums">{formatIDR(visibleTotal)}</div>
            </div>
            {activePeriodStatus === 'draft' && (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => handlePeriodTransition('reviewed')}
              >
                {t('markReviewedBtn')}
              </Button>
            )}
            {activePeriodStatus === 'reviewed' && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => handlePeriodTransition('draft')}
                className="bg-white/10 text-white hover:bg-white/20 hover:text-white"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                {t('cancelReviewBtn')}
              </Button>
            )}
            {activePeriodStatus !== 'finalized' && user.role === 'admin' && (
              <Button
                type="button"
                size="sm"
                onClick={() => handlePeriodTransition('finalized')}
              >
                {t('finalizeLockBtn')}
              </Button>
            )}
            {activePeriodStatus === 'finalized' && user.role === 'admin' && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => {
                  setReopenReason('');
                  setReopenErr('');
                  setReopenOpen(true);
                }}
                className="bg-white/10 text-white hover:bg-white/20 hover:text-white border border-white/15"
              >
                <Unlock className="w-3.5 h-3.5 text-[#4DCA05]" />
                {t('reopenDraftBtn')}
              </Button>
            )}
          </div>
        </Card>
      )}

      {/* Filter Bar */}
      <Card className="p-3.5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="relative lg:col-span-2">
          <Search className="w-4 h-4 text-muted-foreground absolute left-3.5 top-1/2 -translate-y-1/2" />
          <Input
            type="text"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={t('searchTxnsPlaceholder')}
            className="pl-10"
          />
        </div>
        <Select value={period} onValueChange={setPeriod}>
          <SelectTrigger>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{t('allPeriods')}</SelectItem>
            {availablePeriods.map((p) => (
              <SelectItem key={p} value={p}>
                {formatPeriodLabel(p, false, lang)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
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
        <SearchableSelect
          value={department}
          onValueChange={setDepartment}
          searchPlaceholder={lang === 'id' ? 'Cari unit / payroll...' : 'Search department...'}
          options={[
            { value: 'all', label: t('allDepartments') },
            ...(settings?.payroll_departments || []).map((d) => ({ value: d, label: d })),
          ]}
        />
      </Card>

      {error && (
        <Alert variant="destructive">
          <AlertCircle />
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      {!loading && transactions.length === 0 ? (
        <EmptyState
          icon={<Wallet className="w-6 h-6" />}
          title={t('emptyTxnsTitle')}
          description={t('emptyTxnsDesc')}
        />
      ) : (
        <Card className="overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow>
                <SortableTableHead
                  active={sort.key === 'transaction_id'}
                  direction={sort.direction}
                  onSort={() => toggleSort('transaction_id')}
                >
                  {t('colTxnId')}
                </SortableTableHead>
                <SortableTableHead
                  active={sort.key === 'date'}
                  direction={sort.direction}
                  onSort={() => toggleSort('date')}
                >
                  {t('colPeriodDate')}
                </SortableTableHead>
                <SortableTableHead
                  active={sort.key === 'created_at'}
                  direction={sort.direction}
                  onSort={() => toggleSort('created_at')}
                >
                  {t('createdDate')}
                </SortableTableHead>
                <SortableTableHead
                  active={sort.key === 'member_name'}
                  direction={sort.direction}
                  onSort={() => toggleSort('member_name')}
                >
                  {t('member')}
                </SortableTableHead>
                <SortableTableHead
                  active={sort.key === 'transaction_type'}
                  direction={sort.direction}
                  onSort={() => toggleSort('transaction_type')}
                >
                  {t('colTypeLoan')}
                </SortableTableHead>
                <SortableTableHead
                  align="right"
                  active={sort.key === 'amount'}
                  direction={sort.direction}
                  onSort={() => toggleSort('amount')}
                >
                  {t('amount')}
                </SortableTableHead>
                <SortableTableHead
                  active={sort.key === 'status'}
                  direction={sort.direction}
                  onSort={() => toggleSort('status')}
                >
                  {t('status')}
                </SortableTableHead>
                <TableHead className="text-right">{t('actions')}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {sortedTransactions.map((tr) => (
                <TableRow
                  key={tr.transaction_id}
                  className={tr.status === 'voided' ? 'opacity-50 line-through' : ''}
                >
                  <TableCell className="font-mono text-xs font-bold whitespace-nowrap">
                    <div>{tr.transaction_id}</div>
                    {tr.is_correction && (
                      <Badge variant="warning" className="mt-1">
                        {t('correctionOf')} {tr.correction_of_id}
                      </Badge>
                    )}
                  </TableCell>
                  <TableCell className="whitespace-nowrap">
                    <div className="font-semibold">
                      {formatPeriodLabel(tr.period, true, lang)}
                    </div>
                    <div className="text-xs text-muted-foreground">
                      {formatDateDisplay(tr.date, lang)}
                    </div>
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-xs text-muted-foreground tabular-nums">
                    {formatDateTimeDisplay(tr.created_at, lang)}
                  </TableCell>
                  <TableCell>
                    <div className="font-bold">{tr.member_name}</div>
                    <div className="text-xs text-muted-foreground">
                      {tr.member_id} • {tr.payroll_department}
                    </div>
                  </TableCell>
                  <TableCell>
                    <div className="font-medium">{formatTxnType(tr.transaction_type)}</div>
                    {tr.loan_id && (
                      <div className="text-xs text-muted-foreground">
                        {tr.loan_id}
                        {tr.installment_no ? ` • #${tr.installment_no}` : ''}
                      </div>
                    )}
                    {tr.correction_reason && (
                      <div className="text-xs text-amber-800 mt-0.5">
                        {t('reasonPrefix')} {tr.correction_reason}
                      </div>
                    )}
                  </TableCell>
                  <TableCell
                    className={`text-right font-bold tabular-nums whitespace-nowrap ${
                      tr.amount < 0 ? 'text-[#EA1C09]' : 'text-foreground'
                    }`}
                  >
                    {formatIDR(tr.amount)}
                  </TableCell>
                  <TableCell className="whitespace-nowrap">
                    <Badge
                      variant={
                        tr.status === 'finalized'
                          ? 'dark'
                          : tr.status === 'reviewed'
                          ? 'sage'
                          : tr.status === 'voided'
                          ? 'destructive'
                          : 'warning'
                      }
                    >
                      {statusLabel(tr.status)}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-right whitespace-nowrap">
                    {tr.status === 'finalized' && !tr.is_correction && user.role === 'admin' ? (
                      <Button
                        type="button"
                        variant="dark"
                        size="sm"
                        onClick={() => {
                          setCorrectTarget(tr);
                          setCorrectForm({ new_amount: String(tr.amount), reason: '' });
                          setCorrectErr('');
                        }}
                      >
                        <GitCommitHorizontal className="w-3.5 h-3.5 text-[#4DCA05]" />
                        {t('correctBtn')}
                      </Button>
                    ) : tr.status !== 'finalized' && tr.status !== 'voided' ? (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        onClick={() => handleVoid(tr.transaction_id)}
                        className="hover:bg-[#EA1C09]/10 hover:text-[#EA1C09]"
                        title={t('voidTitle')}
                      >
                        <Trash2 className="w-4 h-4" />
                      </Button>
                    ) : (
                      <span className="text-xs text-muted-foreground">—</span>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
      )}

      {/* Record Deduction Dialog */}
      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('addTxnTitle')}</DialogTitle>
            <DialogDescription>{t('addTxnDesc')}</DialogDescription>
          </DialogHeader>

          <form onSubmit={handleAddSubmit} className="space-y-4">
            {addErr && (
              <Alert variant="destructive">
                <AlertCircle />
                <AlertDescription>{addErr}</AlertDescription>
              </Alert>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="space-y-1.5">
                <Label htmlFor="t-period">{t('payrollPeriodLabel')}</Label>
                <MonthPicker
                  id="t-period"
                  value={addForm.period}
                  onChange={(p) => setAddForm({ ...addForm, period: p, date: `${p}-25` })}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="t-date">{t('txnDateLabel')}</Label>
                <DatePicker
                  id="t-date"
                  value={addForm.date}
                  onChange={(iso) => setAddForm({ ...addForm, date: iso })}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label>{t('member')} *</Label>
              <SearchableSelect
                value={addForm.member_id}
                onValueChange={(val) => setAddForm({ ...addForm, member_id: val, loan_id: '' })}
                placeholder={lang === 'id' ? 'Pilih anggota...' : 'Select member...'}
                searchPlaceholder={lang === 'id' ? 'Cari nama, Member ID, atau unit...' : 'Search name, Member ID, or dept...'}
                options={members.map((m) => ({
                  value: m.member_id,
                  label: `${m.name}`,
                  subtitle: `${m.member_id} • ${m.payroll_department}`,
                  keywords: `${m.member_id} ${m.name} ${m.payroll_department}`,
                }))}
              />
            </div>

            <div className="space-y-1.5">
              <Label>{t('txnTypeLabel')}</Label>
              <Select value={addForm.transaction_type} onValueChange={handleTypeChange}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {(settings?.transaction_types || []).map((tt) => (
                    <SelectItem key={tt.code} value={tt.code}>
                      {formatTxnType(tt.code)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {addForm.transaction_type === 'loan_installment' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="space-y-1.5">
                  <Label>{t('linkLoanLabel')}</Label>
                  <SearchableSelect
                    value={addForm.loan_id}
                    onValueChange={handleLoanPick}
                    placeholder={lang === 'id' ? 'Pilih pinjaman...' : 'Select loan...'}
                    searchPlaceholder={lang === 'id' ? 'Cari Loan ID...' : 'Search Loan ID...'}
                    options={memberLoans.map((l) => ({
                      value: l.loan_id,
                      label: `${l.loan_id} — ${formatIDR(l.installment_per_period)}`,
                      subtitle: `${l.current_installment_no}/${l.term_months} • ${formatIDR(l.outstanding_balance)}`,
                      keywords: `${l.loan_id} ${l.notes}`,
                    }))}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="t-inst">{t('instNoLabel')}</Label>
                  <Input
                    id="t-inst"
                    type="number"
                    min={1}
                    value={addForm.installment_no}
                    onChange={(e) => setAddForm({ ...addForm, installment_no: e.target.value })}
                  />
                </div>
              </div>
            )}

            <div className="space-y-1.5">
              <Label htmlFor="t-amount">{t('amountIdrLabel')}</Label>
              <Input
                id="t-amount"
                type="number"
                required
                min={1}
                value={addForm.amount}
                onChange={(e) => setAddForm({ ...addForm, amount: e.target.value })}
                className="tabular-nums"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="t-notes">{t('notes')}</Label>
              <Input
                id="t-notes"
                type="text"
                value={addForm.notes}
                onChange={(e) => setAddForm({ ...addForm, notes: e.target.value })}
                placeholder={t('txnNotesPlaceholder')}
              />
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setAddOpen(false)}>
                {t('cancel')}
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? t('recordingBtn') : t('saveTxnBtn')}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Reopen Finalized Period Dialog */}
      <Dialog open={reopenOpen} onOpenChange={setReopenOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {t('reopenTitle')} ({formatPeriodLabel(period, false, lang)})
            </DialogTitle>
            <DialogDescription>{t('reopenDesc')}</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleReopenSubmit} className="space-y-4">
            {reopenErr && (
              <Alert variant="destructive">
                <AlertCircle />
                <AlertDescription>{reopenErr}</AlertDescription>
              </Alert>
            )}
            <div className="space-y-1.5">
              <Label htmlFor="reopen-reason">{t('reopenReasonLabel')}</Label>
              <Textarea
                id="reopen-reason"
                required
                minLength={5}
                rows={3}
                value={reopenReason}
                onChange={(e) => setReopenReason(e.target.value)}
                placeholder={t('reopenReasonPlaceholder')}
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setReopenOpen(false)}>
                {t('cancel')}
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? t('reopeningBtn') : t('confirmReopenBtn')}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Traceable Correction Dialog */}
      <Dialog open={Boolean(correctTarget)} onOpenChange={(o) => !o && setCorrectTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {t('correctModalTitle')} {correctTarget?.transaction_id || ''}
            </DialogTitle>
            <DialogDescription>{t('correctModalDesc')}</DialogDescription>
          </DialogHeader>

          {correctTarget && (
            <form onSubmit={handleCorrectionSubmit} className="space-y-4">
              {correctErr && (
                <Alert variant="destructive">
                  <AlertCircle />
                  <AlertDescription>{correctErr}</AlertDescription>
                </Alert>
              )}

              <div className="rounded-xl bg-muted border border-border p-3.5 text-xs space-y-1">
                <div className="font-bold text-foreground">
                  {t('originalEntryLabel')} {correctTarget.member_name} (
                  {formatPeriodLabel(correctTarget.period, false, lang)})
                </div>
                <div className="text-muted-foreground">
                  {t('originalAmountLabel')}{' '}
                  <span className="font-bold text-foreground tabular-nums">
                    {formatIDR(correctTarget.amount)}
                  </span>
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="c-amt">{t('correctedAmountLabel')}</Label>
                <Input
                  id="c-amt"
                  type="number"
                  required
                  min={0}
                  value={correctForm.new_amount}
                  onChange={(e) => setCorrectForm({ ...correctForm, new_amount: e.target.value })}
                  className="tabular-nums"
                />
                {correctForm.new_amount !== '' && (
                  <p className="text-xs text-muted-foreground">
                    {t('adjustmentDeltaLabel')}{' '}
                    <strong className="text-foreground">
                      {formatIDR(Number(correctForm.new_amount) - correctTarget.amount)}
                    </strong>
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="c-reason">{t('correctionReasonLabel')}</Label>
                <Textarea
                  id="c-reason"
                  required
                  minLength={5}
                  rows={3}
                  value={correctForm.reason}
                  onChange={(e) => setCorrectForm({ ...correctForm, reason: e.target.value })}
                  placeholder={t('correctionReasonPlaceholder')}
                />
              </div>

              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setCorrectTarget(null)}>
                  {t('cancel')}
                </Button>
                <Button type="submit" variant="dark" disabled={saving}>
                  {saving ? t('recordingBtn') : t('recordCorrectionBtn')}
                </Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
