import React, { useEffect, useState } from 'react';
import { toast } from 'sonner';
import {
  Plus,
  Search,
  Landmark,
  AlertTriangle,
  History,
  CheckCircle2,
  Edit3,
  AlertCircle,
} from 'lucide-react';
import type {
  CooperativeSettings,
  LoanWithDetails,
  Member,
  RepaymentRule,
  Transaction,
} from '../../../shared/types';
import { formatDateDisplay, formatDateTimeDisplay, formatIDR, formatPeriodLabel } from '../../../shared/formatters';
import { apiFetch, buildQuery } from '@/lib/api';
import { useTableSort } from '@/hooks/useTableSort';
import { useI18n } from '@/lib/i18n';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Progress } from '@/components/ui/progress';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { DatePicker } from '@/components/ui/date-picker';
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

export function LoansPage({
  initialMemberId,
  settings,
}: {
  initialMemberId?: string;
  settings: CooperativeSettings | null;
}) {
  const { lang, t, statusLabel } = useI18n();
  const [loans, setLoans] = useState<LoanWithDetails[]>([]);
  const [members, setMembers] = useState<Member[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [q, setQ] = useState('');
  const [memberFilter, setMemberFilter] = useState(initialMemberId || 'all');
  const [reconFilter, setReconFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');

  const [detailLoan, setDetailLoan] = useState<LoanWithDetails | null>(null);
  const [detailPayments, setDetailPayments] = useState<Transaction[]>([]);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<LoanWithDetails | null>(null);
  const [form, setForm] = useState({
    member_id: '',
    loan_date: new Date().toISOString().slice(0, 10),
    loan_amount: '',
    term_months: '12',
    installment_per_period: '',
    current_installment_no: '0',
    outstanding_balance: '',
    repayment_rule: 'unspecified' as RepaymentRule,
    status: 'active',
    notes: '',
  });
  const [formErr, setFormErr] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (initialMemberId) setMemberFilter(initialMemberId);
  }, [initialMemberId]);

  async function loadData() {
    setLoading(true);
    setError('');
    try {
      const [loanRes, memRes] = await Promise.all([
        apiFetch<{ loans: LoanWithDetails[] }>(
          `/api/loans${buildQuery({
            q,
            member_id: memberFilter,
            reconciliation: reconFilter,
            status: statusFilter,
          })}`
        ),
        apiFetch<{ members: Member[] }>('/api/members'),
      ]);
      setLoans(loanRes.loans);
      setMembers(memRes.members);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load loans');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadData();
  }, [q, memberFilter, reconFilter, statusFilter]);

  async function openHistory(loan: LoanWithDetails) {
    try {
      const res = await apiFetch<{ loan: LoanWithDetails; payments: Transaction[] }>(
        `/api/loans/${encodeURIComponent(loan.loan_id)}`
      );
      setDetailLoan(res.loan);
      setDetailPayments(res.payments);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load loan history');
    }
  }

  function openAdd() {
    setEditing(null);
    setForm({
      member_id: memberFilter !== 'all' ? memberFilter : members[0]?.member_id || '',
      loan_date: new Date().toISOString().slice(0, 10),
      loan_amount: '',
      term_months: '12',
      installment_per_period: '',
      current_installment_no: '0',
      outstanding_balance: '',
      repayment_rule: settings?.loan_calculation_rule || 'unspecified',
      status: 'active',
      notes: '',
    });
    setFormErr('');
    setModalOpen(true);
  }

  function openEdit(l: LoanWithDetails) {
    setEditing(l);
    setForm({
      member_id: l.member_id,
      loan_date: l.loan_date,
      loan_amount: String(l.loan_amount),
      term_months: String(l.term_months),
      installment_per_period: String(l.installment_per_period),
      current_installment_no: String(l.current_installment_no),
      outstanding_balance: l.outstanding_balance !== null ? String(l.outstanding_balance) : '',
      repayment_rule: l.repayment_rule,
      status: l.status,
      notes: l.notes || '',
    });
    setFormErr('');
    setModalOpen(true);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setFormErr('');
    try {
      const payload = {
        member_id: form.member_id,
        loan_date: form.loan_date,
        loan_amount: Number(form.loan_amount),
        term_months: Number(form.term_months),
        installment_per_period: Number(form.installment_per_period),
        current_installment_no: Number(form.current_installment_no || 0),
        outstanding_balance:
          form.outstanding_balance.trim() === '' ? null : Number(form.outstanding_balance),
        repayment_rule: form.repayment_rule,
        status: form.status,
        notes: form.notes,
      };
      if (editing) {
        await apiFetch(`/api/loans/${encodeURIComponent(editing.loan_id)}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        toast.success(
          lang === 'id' ? 'Data pinjaman berhasil diperbarui' : 'Loan updated successfully',
          { description: `${editing.loan_id} • ${editing.member_name}` }
        );
      } else {
        const res = await apiFetch<{ loan: LoanWithDetails }>('/api/loans', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        toast.success(
          lang === 'id' ? 'Pinjaman baru berhasil dibuat' : 'New loan created successfully',
          { description: `${res.loan.loan_id} • ${formatIDR(res.loan.loan_amount)}` }
        );
      }
      setModalOpen(false);
      await loadData();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to save loan';
      setFormErr(msg);
      toast.error(lang === 'id' ? 'Gagal menyimpan data pinjaman' : 'Failed to save loan', {
        description: msg,
      });
    } finally {
      setSaving(false);
    }
  }

  const { sortedItems: sortedLoans, sort, toggleSort } = useTableSort(
    loans,
    {
      loan_id: (l) => l.loan_id,
      member_name: (l) => l.member_name,
      loan_amount: (l) => l.loan_amount,
      progress: (l) => (l.term_months > 0 ? l.current_installment_no / l.term_months : -1),
      outstanding_balance: (l) => l.outstanding_balance ?? -1,
      reconciliation: (l) => l.balance_reconciliation_status,
      last_updated: (l) => l.last_updated || '',
    },
    { key: 'last_updated', direction: 'desc' }
  );

  const {
    sortedItems: sortedPayments,
    sort: paySort,
    toggleSort: togglePaySort,
  } = useTableSort(
    detailPayments,
    {
      transaction_id: (p) => p.transaction_id,
      period: (p) => p.period,
      date: (p) => p.date,
      created_at: (p) => p.created_at || '',
      installment_no: (p) => p.installment_no ?? -1,
      amount: (p) => p.amount,
      status: (p) => p.status,
    },
    { key: 'created_at', direction: 'desc' }
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-foreground">{t('loansTitle')}</h1>
          <p className="text-sm text-muted-foreground mt-0.5">{t('loansDesc')}</p>
        </div>
        <Button type="button" onClick={openAdd}>
          <Plus className="w-4 h-4" />
          {t('newLoanBtn')}
        </Button>
      </div>

      {/* Filters */}
      <Card className="p-3.5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="relative lg:col-span-2">
          <Search className="w-4 h-4 text-muted-foreground absolute left-3.5 top-1/2 -translate-y-1/2" />
          <Input
            type="text"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={t('searchLoansPlaceholder')}
            className="pl-10"
          />
        </div>
        <SearchableSelect
          value={memberFilter}
          onValueChange={setMemberFilter}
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
        <Select value={reconFilter} onValueChange={setReconFilter}>
          <SelectTrigger>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{t('allReconciliation')}</SelectItem>
            <SelectItem value="reconciled">{t('reconciled')}</SelectItem>
            <SelectItem value="needs_review">{t('needsReview')}</SelectItem>
            <SelectItem value="mismatch">{t('mismatch')}</SelectItem>
          </SelectContent>
        </Select>
        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{t('allStatuses')}</SelectItem>
            <SelectItem value="active">{t('active')}</SelectItem>
            <SelectItem value="nearing_completion">{t('nearingEnd')}</SelectItem>
            <SelectItem value="paid_off">{t('paidOff')}</SelectItem>
            <SelectItem value="defaulted">{t('defaulted')}</SelectItem>
          </SelectContent>
        </Select>
      </Card>

      {error && (
        <Alert variant="destructive">
          <AlertCircle />
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      {!loading && loans.length === 0 ? (
        <EmptyState
          icon={<Landmark className="w-6 h-6" />}
          title={t('emptyLoansTitle')}
          description={t('emptyLoansDesc')}
        />
      ) : (
        <Card className="overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow>
                <SortableTableHead
                  className="px-2.5"
                  active={sort.key === 'loan_id'}
                  direction={sort.direction}
                  onSort={() => toggleSort('loan_id')}
                >
                  {t('colLoanId')}
                </SortableTableHead>
                <SortableTableHead
                  className="px-2.5"
                  active={sort.key === 'member_name'}
                  direction={sort.direction}
                  onSort={() => toggleSort('member_name')}
                >
                  {t('member')}
                </SortableTableHead>
                <SortableTableHead
                  className="px-2.5"
                  align="right"
                  active={sort.key === 'loan_amount'}
                  direction={sort.direction}
                  onSort={() => toggleSort('loan_amount')}
                >
                  {t('colPrincipal')}
                </SortableTableHead>
                <SortableTableHead
                  className="px-2.5"
                  active={sort.key === 'progress'}
                  direction={sort.direction}
                  onSort={() => toggleSort('progress')}
                >
                  {t('colProgress')}
                </SortableTableHead>
                <SortableTableHead
                  className="px-2.5"
                  align="right"
                  active={sort.key === 'outstanding_balance'}
                  direction={sort.direction}
                  onSort={() => toggleSort('outstanding_balance')}
                >
                  {t('colOutstanding')}
                </SortableTableHead>
                <SortableTableHead
                  className="px-2.5"
                  active={sort.key === 'reconciliation'}
                  direction={sort.direction}
                  onSort={() => toggleSort('reconciliation')}
                >
                  {t('colStatus')}
                </SortableTableHead>
                <SortableTableHead
                  className="px-2.5"
                  active={sort.key === 'last_updated'}
                  direction={sort.direction}
                  onSort={() => toggleSort('last_updated')}
                >
                  {t('lastUpdated')}
                </SortableTableHead>
                <TableHead className="px-2.5 text-right">{t('actions')}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {sortedLoans.map((l) => {
                const pct =
                  l.term_months > 0
                    ? Math.min(100, Math.round((l.current_installment_no / l.term_months) * 100))
                    : 0;
                return (
                  <TableRow key={l.loan_id}>
                    <TableCell className="px-2.5 whitespace-nowrap">
                      <div className="font-mono text-xs font-bold">{l.loan_id}</div>
                      <div className="text-[11px] text-muted-foreground">
                        {formatDateDisplay(l.loan_date, lang)}
                      </div>
                    </TableCell>
                    <TableCell className="px-2.5 max-w-[165px]">
                      <div className="font-bold truncate">{l.member_name}</div>
                      <div className="text-[11px] text-muted-foreground truncate">
                        {l.member_id} • {l.payroll_department}
                      </div>
                    </TableCell>
                    <TableCell className="px-2.5 text-right tabular-nums whitespace-nowrap">
                      <div className="font-bold text-xs sm:text-sm">{formatIDR(l.loan_amount)}</div>
                      <div className="text-[11px] text-muted-foreground">
                        {formatIDR(l.installment_per_period)} / {lang === 'id' ? 'bln' : 'mo'}
                      </div>
                    </TableCell>
                    <TableCell className="px-2.5 whitespace-nowrap">
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-bold tabular-nums">
                          {l.current_installment_no}/{l.term_months}
                        </span>
                        {l.is_nearing_completion && (
                          <Badge variant="success">{t('nearingEnd')}</Badge>
                        )}
                        {l.status === 'paid_off' && <Badge variant="dark">{t('paidOff')}</Badge>}
                        {l.status === 'defaulted' && (
                          <Badge variant="destructive">{t('defaulted')}</Badge>
                        )}
                      </div>
                      <Progress value={pct} className="w-16 h-1.5 mt-1.5" />
                    </TableCell>
                    <TableCell className="px-2.5 text-right tabular-nums whitespace-nowrap">
                      <div className="font-extrabold text-xs sm:text-sm">
                        {formatIDR(l.outstanding_balance)}
                      </div>
                      {l.expected_balance !== null &&
                        l.balance_reconciliation_status === 'mismatch' && (
                          <div className="text-[11px] text-[#EA1C09]">
                            Exp: {formatIDR(l.expected_balance)}
                          </div>
                        )}
                    </TableCell>
                    <TableCell className="px-2.5 max-w-[130px]">
                      {l.balance_reconciliation_status === 'reconciled' ? (
                        <Badge variant="success">
                          <CheckCircle2 className="w-3 h-3" />
                          {t('reconciled')}
                        </Badge>
                      ) : l.balance_reconciliation_status === 'mismatch' ? (
                        <Badge variant="destructive">
                          <AlertTriangle className="w-3 h-3" />
                          {t('mismatch')}
                        </Badge>
                      ) : (
                        <Badge variant="warning">
                          <AlertTriangle className="w-3 h-3" />
                          {t('needsReview')}
                        </Badge>
                      )}
                      {l.validation_flags.length > 0 && (
                        <div
                          className="text-[11px] text-[#EA1C09] mt-1 truncate"
                          title={l.validation_flags[0]}
                        >
                          {l.validation_flags[0]}
                        </div>
                      )}
                    </TableCell>
                    <TableCell className="px-2.5 text-xs text-muted-foreground whitespace-nowrap tabular-nums">
                      {formatDateTimeDisplay(l.last_updated, lang)}
                    </TableCell>
                    <TableCell className="px-2.5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => openHistory(l)}
                        >
                          <History className="w-3.5 h-3.5" />
                          {t('historyBtn')}
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          onClick={() => openEdit(l)}
                          title={t('editLoanTitle')}
                        >
                          <Edit3 className="w-4 h-4" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </Card>
      )}

      {/* Payment History Dialog */}
      <Dialog open={Boolean(detailLoan)} onOpenChange={(o) => !o && setDetailLoan(null)}>
        <DialogContent className="max-w-3xl">
          <DialogHeader>
            <DialogTitle>
              {detailLoan?.loan_id || ''} — {detailLoan?.member_name || ''}
            </DialogTitle>
            <DialogDescription>
              {detailLoan?.member_id || ''} • {detailLoan?.payroll_department || ''} •{' '}
              {t('lastUpdated')}: {formatDateTimeDisplay(detailLoan?.last_updated, lang)}
            </DialogDescription>
          </DialogHeader>

          {detailLoan && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="rounded-xl bg-muted p-3 border border-border">
                  <div className="text-[11px] text-muted-foreground">{t('loanPrincipalLabel')}</div>
                  <div className="text-sm font-extrabold tabular-nums mt-0.5">
                    {formatIDR(detailLoan.loan_amount)}
                  </div>
                </div>
                <div className="rounded-xl bg-muted p-3 border border-border">
                  <div className="text-[11px] text-muted-foreground">{t('colProgress')}</div>
                  <div className="text-sm font-extrabold tabular-nums mt-0.5">
                    {detailLoan.current_installment_no} / {detailLoan.term_months}{' '}
                    {lang === 'id' ? 'bln' : 'mo'}
                  </div>
                </div>
                <div className="rounded-xl bg-muted p-3 border border-border">
                  <div className="text-[11px] text-muted-foreground">{t('preservedBalLabel')}</div>
                  <div className="text-sm font-extrabold tabular-nums mt-0.5">
                    {formatIDR(detailLoan.outstanding_balance)}
                  </div>
                </div>
                <div className="rounded-xl bg-muted p-3 border border-border">
                  <div className="text-[11px] text-muted-foreground">{t('ruleExpectedLabel')}</div>
                  <div className="text-sm font-extrabold tabular-nums mt-0.5">
                    {detailLoan.expected_balance !== null
                      ? formatIDR(detailLoan.expected_balance)
                      : t('notAssumed')}
                  </div>
                </div>
              </div>

              <Alert
                variant={
                  detailLoan.balance_reconciliation_status === 'reconciled'
                    ? 'success'
                    : detailLoan.balance_reconciliation_status === 'mismatch'
                    ? 'destructive'
                    : 'warning'
                }
              >
                <AlertTriangle />
                <div>
                  <AlertTitle className="uppercase tracking-wider text-[11px]">
                    {t('reconHeader')} {statusLabel(detailLoan.balance_reconciliation_status)} (
                    {t('ruleLabel')} {detailLoan.repayment_rule})
                  </AlertTitle>
                  <AlertDescription>{detailLoan.reconciliation_message}</AlertDescription>
                </div>
              </Alert>

              {detailLoan.notes && (
                <div className="rounded-xl bg-muted/70 border border-border px-3.5 py-2.5 text-xs text-foreground">
                  <span className="font-bold">{t('notes')}: </span>
                  {detailLoan.notes}
                </div>
              )}

              <div>
                <h4 className="text-sm font-bold text-foreground mb-2.5">
                  {t('recordedPaymentsTitle')} ({detailPayments.length})
                </h4>
                {detailPayments.length === 0 ? (
                  <p className="text-xs text-muted-foreground bg-muted rounded-xl p-4 border border-border">
                    {t('noPaymentsMsg')}
                  </p>
                ) : (
                  <Card className="overflow-hidden shadow-none">
                    <Table className="text-xs">
                      <TableHeader>
                        <TableRow>
                          <SortableTableHead
                            active={paySort.key === 'transaction_id'}
                            direction={paySort.direction}
                            onSort={() => togglePaySort('transaction_id')}
                          >
                            {t('colTxnId')}
                          </SortableTableHead>
                          <SortableTableHead
                            active={paySort.key === 'period'}
                            direction={paySort.direction}
                            onSort={() => togglePaySort('period')}
                          >
                            {t('period')}
                          </SortableTableHead>
                          <SortableTableHead
                            active={paySort.key === 'date'}
                            direction={paySort.direction}
                            onSort={() => togglePaySort('date')}
                          >
                            {t('date')}
                          </SortableTableHead>
                          <SortableTableHead
                            active={paySort.key === 'created_at'}
                            direction={paySort.direction}
                            onSort={() => togglePaySort('created_at')}
                          >
                            {t('createdDate')}
                          </SortableTableHead>
                          <SortableTableHead
                            active={paySort.key === 'installment_no'}
                            direction={paySort.direction}
                            onSort={() => togglePaySort('installment_no')}
                          >
                            #
                          </SortableTableHead>
                          <SortableTableHead
                            align="right"
                            active={paySort.key === 'amount'}
                            direction={paySort.direction}
                            onSort={() => togglePaySort('amount')}
                          >
                            {t('amount')}
                          </SortableTableHead>
                          <SortableTableHead
                            active={paySort.key === 'status'}
                            direction={paySort.direction}
                            onSort={() => togglePaySort('status')}
                          >
                            {t('status')}
                          </SortableTableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {sortedPayments.map((p) => (
                          <TableRow key={p.transaction_id}>
                            <TableCell className="font-mono font-bold whitespace-nowrap">
                              {p.transaction_id}
                            </TableCell>
                            <TableCell className="whitespace-nowrap">
                              {formatPeriodLabel(p.period, true, lang)}
                            </TableCell>
                            <TableCell className="whitespace-nowrap">
                              {formatDateDisplay(p.date, lang)}
                            </TableCell>
                            <TableCell className="whitespace-nowrap text-muted-foreground tabular-nums">
                              {formatDateTimeDisplay(p.created_at, lang)}
                            </TableCell>
                            <TableCell>{p.installment_no ?? '—'}</TableCell>
                            <TableCell className="text-right font-bold tabular-nums whitespace-nowrap">
                              {formatIDR(p.amount)}
                            </TableCell>
                            <TableCell>
                              <Badge variant={p.status === 'finalized' ? 'dark' : 'sage'}>
                                {statusLabel(p.status)}
                              </Badge>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </Card>
                )}
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Add / Edit Loan Dialog */}
      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {editing ? `${t('editLoanTitle')} ${editing.loan_id}` : t('createLoanTitle')}
            </DialogTitle>
            <DialogDescription>{t('loanModalDesc')}</DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSave} className="space-y-4">
            {formErr && (
              <Alert variant="destructive">
                <AlertCircle />
                <AlertDescription>{formErr}</AlertDescription>
              </Alert>
            )}

            <div className="space-y-1.5">
              <Label>{t('member')} *</Label>
              <SearchableSelect
                disabled={Boolean(editing)}
                value={form.member_id}
                onValueChange={(val) => setForm({ ...form, member_id: val })}
                placeholder={lang === 'id' ? 'Pilih anggota...' : 'Select member...'}
                searchPlaceholder={lang === 'id' ? 'Cari nama, Member ID, atau unit...' : 'Search name, Member ID, or dept...'}
                options={members.map((m) => ({
                  value: m.member_id,
                  label: m.name,
                  subtitle: `${m.member_id} • ${m.payroll_department}`,
                  keywords: `${m.member_id} ${m.name} ${m.payroll_department}`,
                }))}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="space-y-1.5">
                <Label htmlFor="l-date">{t('loanDateLabel')}</Label>
                <DatePicker
                  id="l-date"
                  value={form.loan_date}
                  onChange={(iso) => setForm({ ...form, loan_date: iso })}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="l-amt">{t('loanAmountLabel')}</Label>
                <Input
                  id="l-amt"
                  type="number"
                  required
                  min={1}
                  value={form.loan_amount}
                  onChange={(e) => setForm({ ...form, loan_amount: e.target.value })}
                  className="tabular-nums"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
              <div className="space-y-1.5">
                <Label htmlFor="l-term">{t('termMonthsLabel')}</Label>
                <Input
                  id="l-term"
                  type="number"
                  required
                  min={1}
                  max={120}
                  value={form.term_months}
                  onChange={(e) => setForm({ ...form, term_months: e.target.value })}
                  className="tabular-nums"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="l-inst">{t('instPerPeriodLabel')}</Label>
                <Input
                  id="l-inst"
                  type="number"
                  required
                  min={1}
                  value={form.installment_per_period}
                  onChange={(e) => setForm({ ...form, installment_per_period: e.target.value })}
                  className="tabular-nums"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="l-cur">{t('currentInstLabel')}</Label>
                <Input
                  id="l-cur"
                  type="number"
                  min={0}
                  value={form.current_installment_no}
                  onChange={(e) => setForm({ ...form, current_installment_no: e.target.value })}
                  className="tabular-nums"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="space-y-1.5">
                <Label>{t('repaymentRuleLabel')}</Label>
                <Select
                  value={form.repayment_rule}
                  onValueChange={(val) =>
                    setForm({ ...form, repayment_rule: val as RepaymentRule })
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="unspecified">{t('ruleUnspecified')}</SelectItem>
                    <SelectItem value="principal_only">{t('rulePrincipalOnly')}</SelectItem>
                    <SelectItem value="flat_interest">{t('ruleFlatInterest')}</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="l-bal">{t('outstandingBalLabel')}</Label>
                <Input
                  id="l-bal"
                  type="number"
                  min={0}
                  value={form.outstanding_balance}
                  onChange={(e) => setForm({ ...form, outstanding_balance: e.target.value })}
                  placeholder={t('outstandingBalPlaceholder')}
                  className="tabular-nums"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="l-notes">{t('notes')}</Label>
              <Textarea
                id="l-notes"
                rows={2}
                value={form.notes}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
              />
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
                {t('cancel')}
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? t('saving') : editing ? t('updateLoanBtn') : t('createLoanBtn')}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
