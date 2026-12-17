'use client';

import { useMemo, useState, useTransition } from 'react';
import { toast } from 'sonner';
import {
  AlertTriangle,
  Banknote,
  Check,
  CheckCheck,
  Download,
  FileText,
  Loader2,
  Search,
  SlidersHorizontal,
  Undo2,
  X,
} from 'lucide-react';
import type { AdminApplicationRow } from '@/features/admin/queries';
import {
  approveApplicationAction,
  bulkApproveApplicationsAction,
  bulkMarkApplicationsTransferredAction,
  cancelApprovedApplicationAction,
  markApplicationTransferredAction,
  rejectApplicationAction,
} from '@/features/admin/actions/applications';
import { formatRupiah, formatTanggal } from '@/lib/formatters';
import { PageHeader } from '@/components/shared/PageHeader';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { EmptyState } from '@/components/shared/EmptyState';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Checkbox } from '@/components/ui/checkbox';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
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
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { cn } from '@/lib/utils';

type AppTab = 'pending' | 'approved' | 'transferred' | 'rejected';

const TAB_ITEMS: Array<{ id: AppTab; label: string }> = [
  { id: 'pending', label: 'Butuh Approve' },
  { id: 'approved', label: 'Siap Transfer' },
  { id: 'transferred', label: 'Ditransfer' },
  { id: 'rejected', label: 'Ditolak' },
];

export function AdminApplicationsClient({
  applications,
  initialTab = 'pending',
  canApprove,
  canTransfer,
  canExport,
}: {
  applications: AdminApplicationRow[];
  initialTab?: string;
  canApprove: boolean;
  canTransfer: boolean;
  canExport: boolean;
}) {
  const validInitial: AppTab =
    initialTab === 'approved' || initialTab === 'transferred' || initialTab === 'rejected'
      ? initialTab
      : 'pending';

  const [tab, setTab] = useState<AppTab>(validInitial);
  const [query, setQuery] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [isPending, startTransition] = useTransition();

  // Single Reject Modal (pending)
  const [rejectTarget, setRejectTarget] = useState<AdminApplicationRow | null>(null);
  const [rejectReason, setRejectReason] = useState('');

  // Single Transfer Modal (approved)
  const [transferTarget, setTransferTarget] = useState<AdminApplicationRow | null>(null);
  const [transferRef, setTransferRef] = useState('');

  // Cancel Transfer Modal (approved -> reject or revert_pending)
  const [cancelTarget, setCancelTarget] = useState<AdminApplicationRow | null>(null);
  const [cancelMode, setCancelMode] = useState<'reject' | 'revert_pending'>('reject');
  const [cancelReason, setCancelReason] = useState('');

  // Bulk Confirmation Modals
  const [bulkApproveOpen, setBulkApproveOpen] = useState(false);
  const [bulkTransferOpen, setBulkTransferOpen] = useState(false);
  const [bulkTransferRef, setBulkTransferRef] = useState('');

  const counts = useMemo(
    () => ({
      pending: applications.filter((a) => a.status === 'pending').length,
      approved: applications.filter((a) => a.status === 'approved').length,
      transferred: applications.filter((a) => a.status === 'transferred').length,
      rejected: applications.filter((a) => a.status === 'rejected').length,
    }),
    [applications]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return applications.filter((app) => {
      if (app.status !== tab) return false;
      if (!q) return true;
      return (
        app.application_code.toLowerCase().includes(q) ||
        app.member_name.toLowerCase().includes(q) ||
        app.member_code.toLowerCase().includes(q) ||
        app.department_name.toLowerCase().includes(q) ||
        app.bank_name_snapshot.toLowerCase().includes(q) ||
        (app.reason ?? '').toLowerCase().includes(q)
      );
    });
  }, [applications, tab, query]);

  const supportsSelection =
    (tab === 'pending' && canApprove) || (tab === 'approved' && canTransfer);

  const visibleIdSet = useMemo(() => new Set(filtered.map((a) => a.id)), [filtered]);
  const validSelectedIds = useMemo(
    () => selectedIds.filter((id) => visibleIdSet.has(id)),
    [selectedIds, visibleIdSet]
  );

  const allSelected = filtered.length > 0 && validSelectedIds.length === filtered.length;
  const someSelected = validSelectedIds.length > 0 && !allSelected;

  const selectedRows = useMemo(
    () => filtered.filter((a) => validSelectedIds.includes(a.id)),
    [filtered, validSelectedIds]
  );
  const selectedTotalAmount = useMemo(
    () => selectedRows.reduce((sum, a) => sum + Number(a.requested_amount), 0),
    [selectedRows]
  );
  const selectedWarningCount = useMemo(
    () =>
      selectedRows.filter((a) => a.has_active_loan_warning || a.active_loans_count > 0).length,
    [selectedRows]
  );

  function handleTabChange(nextTab: AppTab) {
    setTab(nextTab);
    setSelectedIds([]);
  }

  function toggleSelectAll(checked: boolean) {
    setSelectedIds(checked ? filtered.map((a) => a.id) : []);
  }

  function toggleRow(id: string, checked: boolean) {
    setSelectedIds((prev) =>
      checked ? (prev.includes(id) ? prev : [...prev, id]) : prev.filter((item) => item !== id)
    );
  }

  function handleApprove(app: AdminApplicationRow) {
    startTransition(async () => {
      const res = await approveApplicationAction(app.id);
      if (res.ok) {
        toast.success(res.message);
        setSelectedIds((prev) => prev.filter((id) => id !== app.id));
      } else {
        toast.error(res.message);
      }
    });
  }

  function handleBulkApproveConfirm() {
    startTransition(async () => {
      const res = await bulkApproveApplicationsAction(validSelectedIds);
      if (res.ok) {
        toast.success(res.message);
        setBulkApproveOpen(false);
        setSelectedIds([]);
      } else {
        toast.error(res.message);
      }
    });
  }

  function handleRejectSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!rejectTarget) return;
    startTransition(async () => {
      const res = await rejectApplicationAction(rejectTarget.id, rejectReason);
      if (res.ok) {
        toast.success(res.message);
        setRejectTarget(null);
        setRejectReason('');
        setSelectedIds((prev) => prev.filter((id) => id !== rejectTarget.id));
      } else {
        toast.error(res.message);
      }
    });
  }

  function handleTransferSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!transferTarget) return;
    startTransition(async () => {
      const res = await markApplicationTransferredAction(transferTarget.id, transferRef);
      if (res.ok) {
        toast.success(res.message);
        setTransferTarget(null);
        setTransferRef('');
        setSelectedIds((prev) => prev.filter((id) => id !== transferTarget.id));
      } else {
        toast.error(res.message);
      }
    });
  }

  function handleCancelTransferSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!cancelTarget) return;
    startTransition(async () => {
      const res = await cancelApprovedApplicationAction(
        cancelTarget.id,
        cancelMode,
        cancelReason
      );
      if (res.ok) {
        toast.success(res.message);
        setCancelTarget(null);
        setCancelReason('');
        setSelectedIds((prev) => prev.filter((id) => id !== cancelTarget.id));
      } else {
        toast.error(res.message);
      }
    });
  }

  function handleBulkTransferSubmit(e: React.FormEvent) {
    e.preventDefault();
    startTransition(async () => {
      const res = await bulkMarkApplicationsTransferredAction(validSelectedIds, bulkTransferRef);
      if (res.ok) {
        toast.success(res.message);
        setBulkTransferOpen(false);
        setBulkTransferRef('');
        setSelectedIds([]);
      } else {
        toast.error(res.message);
      }
    });
  }

  const activeTabLabel = TAB_ITEMS.find((t) => t.id === tab)?.label ?? 'Pengajuan';

  return (
    <div className="space-y-5">
      <PageHeader
        title="Pengajuan Pinjaman"
        description="Tinjau pengajuan anggota, proses persetujuan massal atau satuan, dan tandai pencairan transfer."
        actions={
          canExport ? (
            <>
              <Button asChild variant="outline" size="sm">
                <a href="/api/admin/export/excel?type=transfers">
                  <Download className="h-4 w-4" />
                  <span>Excel Siap Transfer</span>
                </a>
              </Button>
              <Button asChild variant="outline" size="sm">
                <a href="/api/admin/export/pdf?type=transfers">
                  <FileText className="h-4 w-4" />
                  <span>PDF Siap Transfer</span>
                </a>
              </Button>
            </>
          ) : undefined
        }
      />

      {/* Quick Status Tabs (1 baris scrollable) */}
      <div className="overflow-x-auto pb-0.5">
        <div
          role="tablist"
          aria-label="Status pengajuan pinjaman"
          className="inline-flex min-w-max items-center gap-1 rounded-2xl border border-border bg-card p-1 shadow-2xs"
        >
          {TAB_ITEMS.map((item) => {
            const active = tab === item.id;
            const count = counts[item.id];
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => handleTabChange(item.id)}
                className={cn(
                  'inline-flex items-center gap-2 whitespace-nowrap rounded-xl px-3.5 py-2 text-xs font-bold transition-all cursor-pointer',
                  active
                    ? 'bg-sidebar text-sidebar-foreground shadow-xs'
                    : 'text-muted-foreground hover:bg-surface-subtle hover:text-foreground'
                )}
              >
                <span>{item.label}</span>
                <span
                  className={cn(
                    'inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-[10px] font-extrabold tabular-nums',
                    active
                      ? 'bg-sidebar-primary text-sidebar-primary-foreground'
                      : item.id === 'pending' && count > 0
                      ? 'bg-status-warning-soft text-status-warning-text'
                      : item.id === 'approved' && count > 0
                      ? 'bg-status-info-soft text-status-info-text'
                      : 'bg-muted text-muted-foreground'
                  )}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Unified TailAdmin Table 2 Card */}
      <section className="overflow-hidden rounded-2xl border border-border bg-card shadow-xs">
        <div className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div>
            <h2 className="text-base font-bold tracking-tight text-foreground">
              {activeTabLabel}
            </h2>
            <p className="text-xs text-muted-foreground">
              Menampilkan {filtered.length} pengajuan
            </p>
          </div>

          <div className="flex items-center gap-2.5">
            <div className="relative flex-1 sm:w-64 md:w-72">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Cari nama, kode, catatan..."
                className="h-10 w-full rounded-xl border border-input bg-transparent pl-10 pr-3.5 text-sm text-foreground placeholder:text-muted-foreground transition focus:border-ring focus:outline-none focus:ring-2 focus:ring-ring/15"
              />
            </div>

            <Popover>
              <PopoverTrigger asChild>
                <button
                  type="button"
                  className="inline-flex h-10 shrink-0 items-center gap-2 rounded-xl border border-input bg-card px-4 text-sm font-medium text-foreground shadow-2xs transition hover:bg-surface-subtle cursor-pointer"
                >
                  <SlidersHorizontal className="h-4 w-4" />
                  <span>Filter</span>
                </button>
              </PopoverTrigger>
              <PopoverContent align="end" className="w-52 p-2">
                <p className="px-2.5 py-1.5 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                  Status Pengajuan
                </p>
                <div className="space-y-1">
                  {TAB_ITEMS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => handleTabChange(opt.id)}
                      className={cn(
                        'flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-xs font-semibold transition cursor-pointer',
                        tab === opt.id
                          ? 'bg-accent text-foreground font-bold'
                          : 'text-muted-foreground hover:bg-surface-subtle hover:text-foreground'
                      )}
                    >
                      <span>{opt.label}</span>
                      <span className="tabular-nums text-[11px]">{counts[opt.id]}</span>
                    </button>
                  ))}
                </div>
              </PopoverContent>
            </Popover>
          </div>
        </div>

        {/* Bulk Action Bar */}
        {supportsSelection && validSelectedIds.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border bg-accent/70 px-5 py-2.5 sm:px-6">
            <div className="flex items-center gap-2 flex-wrap text-xs">
              <span className="font-bold text-foreground">
                {validSelectedIds.length} pengajuan dipilih · Total{' '}
                <span className="tabular-nums">{formatRupiah(selectedTotalAmount)}</span>
              </span>
              {tab === 'pending' && selectedWarningCount > 0 && (
                <span className="inline-flex items-center gap-1 rounded-lg bg-status-warning-soft px-2 py-0.5 font-bold text-status-warning-text">
                  <AlertTriangle className="h-3 w-3 text-status-warning" />
                  {selectedWarningCount} punya pinjaman aktif
                </span>
              )}
            </div>

            <div className="flex items-center gap-2">
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => setSelectedIds([])}
                disabled={isPending}
              >
                Batal
              </Button>
              {tab === 'pending' && canApprove && (
                <Button
                  type="button"
                  size="sm"
                  onClick={() => setBulkApproveOpen(true)}
                  disabled={isPending}
                >
                  <CheckCheck className="h-3.5 w-3.5" />
                  <span>Approve ({validSelectedIds.length})</span>
                </Button>
              )}
              {tab === 'approved' && canTransfer && (
                <Button
                  type="button"
                  size="sm"
                  variant="dark"
                  onClick={() => {
                    setBulkTransferRef('');
                    setBulkTransferOpen(true);
                  }}
                  disabled={isPending}
                >
                  <Banknote className="h-3.5 w-3.5" />
                  <span>Tandai Ditransfer ({validSelectedIds.length})</span>
                </Button>
              )}
            </div>
          </div>
        )}

        {filtered.length === 0 ? (
          <div className="border-t border-border/80 p-6">
            <EmptyState
              icon={Banknote}
              title="Tidak Ada Pengajuan di Status Ini"
              description="Antrean pada status ini kosong atau tidak cocok dengan kata kunci pencarian."
              className="border-0 bg-transparent py-6"
            />
          </div>
        ) : (
          <>
            {/* DESKTOP TABLE (md+) dengan kolom Catatan terpisah & kolom Aksi Sticky Kanan */}
            <div className="hidden md:block">
              <Table>
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <TableHead>
                      {supportsSelection ? (
                        <label className="inline-flex items-center gap-3 cursor-pointer">
                          <Checkbox
                            aria-label="Pilih semua pengajuan"
                            checked={allSelected ? true : someSelected ? 'indeterminate' : false}
                            onCheckedChange={(v) => toggleSelectAll(v === true)}
                          />
                          <span>Kode</span>
                        </label>
                      ) : (
                        <span>Kode</span>
                      )}
                    </TableHead>
                    <TableHead>Anggota</TableHead>
                    <TableHead>Rekening Tujuan</TableHead>
                    <TableHead>Nominal & Tenor</TableHead>
                    <TableHead>Tanggal</TableHead>
                    <TableHead>Catatan</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="sticky right-0 z-10 bg-surface-subtle text-center border-l border-border/70">
                      Aksi
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filtered.map((app) => {
                    const checked = validSelectedIds.includes(app.id);
                    const showWarning =
                      app.has_active_loan_warning || app.active_loans_count > 0;

                    return (
                      <TableRow key={app.id} data-state={checked ? 'selected' : undefined}>
                        <TableCell className="whitespace-nowrap">
                          {supportsSelection ? (
                            <label className="inline-flex items-center gap-3 cursor-pointer">
                              <Checkbox
                                aria-label={`Pilih ${app.application_code}`}
                                checked={checked}
                                onCheckedChange={(v) => toggleRow(app.id, v === true)}
                              />
                              <span className="text-sm font-semibold text-foreground tabular-nums">
                                {app.application_code}
                              </span>
                            </label>
                          ) : (
                            <span className="text-sm font-semibold text-foreground tabular-nums">
                              {app.application_code}
                            </span>
                          )}
                        </TableCell>

                        <TableCell className="whitespace-nowrap">
                          <div className="flex items-center gap-1.5">
                            <span className="text-sm font-semibold text-foreground">
                              {app.member_name}
                            </span>
                            {showWarning && tab === 'pending' && (
                              <span
                                title={`Masih punya ${Math.max(1, app.active_loans_count)} pinjaman aktif`}
                                className="inline-flex items-center gap-0.5 rounded-md bg-status-warning-soft px-1.5 py-0.5 text-[10px] font-bold text-status-warning-text"
                              >
                                <AlertTriangle className="h-3 w-3 text-status-warning" />
                                Aktif
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-muted-foreground">
                            {app.member_code} · {app.department_name}
                          </p>
                        </TableCell>

                        <TableCell className="whitespace-nowrap">
                          <p className="text-sm font-medium text-foreground">
                            {app.bank_name_snapshot}
                          </p>
                          <p className="text-xs text-muted-foreground tabular-nums">
                            {app.account_number_snapshot} · {app.account_holder_snapshot}
                          </p>
                        </TableCell>

                        <TableCell className="whitespace-nowrap tabular-nums">
                          <p className="text-sm font-semibold text-foreground">
                            {formatRupiah(app.requested_amount)}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {app.tenor_months} bln ({app.interest_rate_pct}%) ·{' '}
                            {formatRupiah(app.monthly_installment)}/bln
                          </p>
                        </TableCell>

                        <TableCell className="whitespace-nowrap text-sm text-muted-foreground tabular-nums">
                          {formatTanggal(app.created_at.slice(0, 10))}
                        </TableCell>

                        <TableCell className="max-w-[220px]">
                          <div className="space-y-0.5 text-xs">
                            {app.reason ? (
                              <p title={app.reason} className="text-foreground line-clamp-2">
                                {app.reason}
                              </p>
                            ) : (
                              <span className="text-muted-foreground">—</span>
                            )}
                            {app.status === 'rejected' && app.rejection_reason && (
                              <p
                                title={app.rejection_reason}
                                className="font-semibold text-status-danger line-clamp-2"
                              >
                                Ditolak: {app.rejection_reason}
                              </p>
                            )}
                            {app.status === 'transferred' && app.transfer_reference && (
                              <p className="text-muted-foreground truncate">
                                Ref: {app.transfer_reference}
                              </p>
                            )}
                          </div>
                        </TableCell>

                        <TableCell className="whitespace-nowrap">
                          <StatusBadge status={app.status} />
                        </TableCell>

                        {/* Kolom Aksi Sticky Kanan (tidak perlu scroll horizontal) */}
                        <TableCell className="sticky right-0 z-10 border-l border-border/70 bg-card text-center whitespace-nowrap transition-colors group-hover:bg-surface-subtle group-data-[state=selected]:bg-accent">
                          {tab === 'pending' && canApprove ? (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                title="Approve pengajuan"
                                onClick={() => handleApprove(app)}
                                disabled={isPending}
                                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground transition hover:bg-status-success-soft hover:text-brand-emphasis disabled:opacity-50 cursor-pointer"
                              >
                                <Check className="h-4 w-4" />
                              </button>
                              <button
                                type="button"
                                title="Tolak pengajuan"
                                onClick={() => {
                                  setRejectTarget(app);
                                  setRejectReason('');
                                }}
                                disabled={isPending}
                                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground transition hover:bg-status-danger-soft hover:text-status-danger disabled:opacity-50 cursor-pointer"
                              >
                                <X className="h-4 w-4" />
                              </button>
                            </div>
                          ) : tab === 'approved' && (canTransfer || canApprove) ? (
                            <div className="inline-flex items-center gap-1.5">
                              {canTransfer && (
                                <button
                                  type="button"
                                  title="Tandai sudah ditransfer"
                                  onClick={() => {
                                    setTransferTarget(app);
                                    setTransferRef('');
                                  }}
                                  disabled={isPending}
                                  className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-sidebar px-3 text-xs font-bold text-sidebar-foreground transition hover:bg-sidebar-elevated disabled:opacity-50 cursor-pointer"
                                >
                                  <Banknote className="h-3.5 w-3.5" />
                                  <span>Transfer</span>
                                </button>
                              )}
                              <button
                                type="button"
                                title="Batalkan pengajuan transfer"
                                onClick={() => {
                                  setCancelTarget(app);
                                  setCancelMode('reject');
                                  setCancelReason('');
                                }}
                                disabled={isPending}
                                className="inline-flex h-8 items-center gap-1 rounded-lg border border-status-danger/30 bg-status-danger-soft px-2.5 text-xs font-bold text-status-danger transition hover:opacity-85 disabled:opacity-50 cursor-pointer"
                              >
                                <Undo2 className="h-3.5 w-3.5" />
                                <span>Batal</span>
                              </button>
                            </div>
                          ) : (
                            <span className="text-xs text-muted-foreground">—</span>
                          )}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>

            {/* MOBILE LIST VIEW (< md) */}
            <div className="divide-y divide-border/70 border-t border-border/80 md:hidden">
              {supportsSelection && (
                <div className="flex items-center justify-between bg-surface-subtle px-4 py-2.5 text-xs">
                  <label className="inline-flex items-center gap-2.5 font-semibold text-foreground cursor-pointer">
                    <Checkbox
                      checked={allSelected ? true : someSelected ? 'indeterminate' : false}
                      onCheckedChange={(v) => toggleSelectAll(v === true)}
                    />
                    <span>Pilih Semua ({filtered.length})</span>
                  </label>
                  <span className="text-muted-foreground">{validSelectedIds.length} dipilih</span>
                </div>
              )}

              {filtered.map((app) => {
                const checked = validSelectedIds.includes(app.id);
                const showWarning =
                  app.has_active_loan_warning || app.active_loans_count > 0;

                return (
                  <div key={app.id} className={cn('p-4 space-y-3', checked && 'bg-accent/35')}>
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-start gap-2.5 min-w-0">
                        {supportsSelection && (
                          <Checkbox
                            checked={checked}
                            onCheckedChange={(v) => toggleRow(app.id, v === true)}
                            className="mt-0.5"
                          />
                        )}
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-foreground truncate">
                            {app.member_name}{' '}
                            <span className="text-xs font-normal text-muted-foreground">
                              ({app.member_code})
                            </span>
                          </p>
                          <p className="text-xs text-muted-foreground truncate">
                            {app.application_code} · {app.department_name} ·{' '}
                            {formatTanggal(app.created_at.slice(0, 10))}
                          </p>
                        </div>
                      </div>
                      <StatusBadge status={app.status} className="shrink-0" />
                    </div>

                    {showWarning && tab === 'pending' && (
                      <div className="inline-flex items-center gap-1.5 rounded-lg bg-status-warning-soft px-2.5 py-1 text-[11px] font-bold text-status-warning-text">
                        <AlertTriangle className="h-3.5 w-3.5 text-status-warning" />
                        <span>Masih memiliki {Math.max(1, app.active_loans_count)} pinjaman aktif</span>
                      </div>
                    )}

                    <div className="flex items-center justify-between rounded-xl bg-surface-subtle px-3.5 py-2.5 text-xs tabular-nums">
                      <div>
                        <p className="font-medium text-foreground">{app.bank_name_snapshot}</p>
                        <p className="text-[11px] text-muted-foreground">
                          {app.account_number_snapshot}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="text-sm font-bold text-foreground">
                          {formatRupiah(app.requested_amount)}
                        </p>
                        <p className="text-[11px] text-muted-foreground">
                          {app.tenor_months} bln · {formatRupiah(app.monthly_installment)}/bln
                        </p>
                      </div>
                    </div>

                    {app.reason && (
                      <p className="text-xs text-foreground">
                        <span className="font-semibold text-muted-foreground">Catatan: </span>
                        {app.reason}
                      </p>
                    )}

                    {app.status === 'rejected' && app.rejection_reason && (
                      <p className="text-xs font-semibold text-status-danger">
                        Alasan ditolak: {app.rejection_reason}
                      </p>
                    )}

                    {tab === 'pending' && canApprove && (
                      <div className="grid grid-cols-2 gap-2">
                        <Button
                          type="button"
                          size="sm"
                          onClick={() => handleApprove(app)}
                          disabled={isPending}
                          className="w-full"
                        >
                          <Check className="h-3.5 w-3.5" />
                          <span>Approve</span>
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="destructive"
                          onClick={() => {
                            setRejectTarget(app);
                            setRejectReason('');
                          }}
                          disabled={isPending}
                          className="w-full"
                        >
                          <X className="h-3.5 w-3.5" />
                          <span>Reject</span>
                        </Button>
                      </div>
                    )}

                    {tab === 'approved' && (canTransfer || canApprove) && (
                      <div className="grid grid-cols-2 gap-2">
                        {canTransfer && (
                          <Button
                            type="button"
                            size="sm"
                            variant="dark"
                            onClick={() => {
                              setTransferTarget(app);
                              setTransferRef('');
                            }}
                            disabled={isPending}
                            className="w-full"
                          >
                            <Banknote className="h-3.5 w-3.5" />
                            <span>Transfer</span>
                          </Button>
                        )}
                        <Button
                          type="button"
                          size="sm"
                          variant="destructive"
                          onClick={() => {
                            setCancelTarget(app);
                            setCancelMode('reject');
                            setCancelReason('');
                          }}
                          disabled={isPending}
                          className="w-full"
                        >
                          <Undo2 className="h-3.5 w-3.5" />
                          <span>Batal</span>
                        </Button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </>
        )}
      </section>

      {/* Dialog Batalkan Pengajuan Transfer */}
      <Dialog open={Boolean(cancelTarget)} onOpenChange={(o) => !o && setCancelTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Batalkan Pengajuan Transfer</DialogTitle>
            <DialogDescription>
              Pilih tindak lanjut untuk pengajuan <strong>{cancelTarget?.application_code}</strong>{' '}
              ({cancelTarget?.member_name}).
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCancelTransferSubmit} className="space-y-4">
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setCancelMode('reject')}
                className={cn(
                  'rounded-xl border p-3 text-left text-xs transition cursor-pointer',
                  cancelMode === 'reject'
                    ? 'border-status-danger bg-status-danger-soft text-status-danger'
                    : 'border-border bg-surface-subtle text-foreground hover:bg-accent/50'
                )}
              >
                <p className="font-bold">Batalkan & Tolak</p>
                <p className="mt-0.5 opacity-80">Pindah ke tab Ditolak & buka kunci bank user.</p>
              </button>
              <button
                type="button"
                onClick={() => setCancelMode('revert_pending')}
                className={cn(
                  'rounded-xl border p-3 text-left text-xs transition cursor-pointer',
                  cancelMode === 'revert_pending'
                    ? 'border-sidebar bg-sidebar text-sidebar-foreground'
                    : 'border-border bg-surface-subtle text-foreground hover:bg-accent/50'
                )}
              >
                <p className="font-bold">Kembalikan ke Pending</p>
                <p className="mt-0.5 opacity-80">Masuk ulang ke tab Butuh Approve.</p>
              </button>
            </div>

            <div className="space-y-2">
              <Label htmlFor="cancel-reason">
                {cancelMode === 'reject' ? 'Alasan Pembatalan (Wajib)' : 'Catatan (Opsional)'}
              </Label>
              <Textarea
                id="cancel-reason"
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                placeholder={
                  cancelMode === 'reject'
                    ? 'Contoh: Karyawan membatalkan pengajuan / nomor rekening tidak valid.'
                    : 'Contoh: Perlu review ulang oleh Approver.'
                }
                required={cancelMode === 'reject'}
                disabled={isPending}
              />
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setCancelTarget(null)}
                disabled={isPending}
              >
                Tutup
              </Button>
              <Button
                type="submit"
                variant={cancelMode === 'reject' ? 'destructive' : 'dark'}
                disabled={isPending}
              >
                {isPending && <Loader2 className="h-4 w-4 animate-spin" />}
                <span>
                  {cancelMode === 'reject' ? 'Batalkan & Tolak' : 'Kembalikan ke Pending'}
                </span>
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Dialog Konfirmasi Bulk Approve */}
      <Dialog open={bulkApproveOpen} onOpenChange={setBulkApproveOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Approve {validSelectedIds.length} Pengajuan Sekaligus?</DialogTitle>
            <DialogDescription>
              Seluruh pengajuan terpilih akan disetujui dan langsung berpindah ke tab Siap Transfer.
            </DialogDescription>
          </DialogHeader>
          <div className="rounded-xl bg-surface-subtle p-3.5 text-xs space-y-1.5 tabular-nums">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Jumlah Pengajuan</span>
              <span className="font-bold">{validSelectedIds.length} pengajuan</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Total Nominal</span>
              <span className="font-extrabold text-foreground">
                {formatRupiah(selectedTotalAmount)}
              </span>
            </div>
            {selectedWarningCount > 0 && (
              <p className="pt-1 font-semibold text-status-warning-text">
                Perhatian: {selectedWarningCount} pemohon di antaranya masih memiliki pinjaman aktif.
              </p>
            )}
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setBulkApproveOpen(false)}
              disabled={isPending}
            >
              Batal
            </Button>
            <Button type="button" onClick={handleBulkApproveConfirm} disabled={isPending}>
              {isPending && <Loader2 className="h-4 w-4 animate-spin" />}
              <span>Ya, Approve Semua</span>
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Dialog Konfirmasi Bulk Transfer */}
      <Dialog open={bulkTransferOpen} onOpenChange={setBulkTransferOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Tandai {validSelectedIds.length} Pengajuan Sudah Ditransfer?</DialogTitle>
            <DialogDescription>
              Seluruh pengajuan terpilih otomatis akan dicatat ke daftar Pinjaman Berjalan.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleBulkTransferSubmit} className="space-y-4">
            <div className="rounded-xl bg-surface-subtle p-3.5 text-xs space-y-1 tabular-nums">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Jumlah Pencairan</span>
                <span className="font-bold">{validSelectedIds.length} pengajuan</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Total Dana Transfer</span>
                <span className="font-extrabold text-foreground">
                  {formatRupiah(selectedTotalAmount)}
                </span>
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="bulk-transfer-ref">Nomor Referensi Batch Transfer (Opsional)</Label>
              <Input
                id="bulk-transfer-ref"
                value={bulkTransferRef}
                onChange={(e) => setBulkTransferRef(e.target.value)}
                placeholder="Contoh: BATCH-TRF-20261217"
                disabled={isPending}
              />
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setBulkTransferOpen(false)}
                disabled={isPending}
              >
                Batal
              </Button>
              <Button type="submit" variant="dark" disabled={isPending}>
                {isPending && <Loader2 className="h-4 w-4 animate-spin" />}
                <span>Ya, Tandai Semua Ditransfer</span>
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Dialog Tolak Satuan */}
      <Dialog open={Boolean(rejectTarget)} onOpenChange={(o) => !o && setRejectTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Tolak Pengajuan Pinjaman</DialogTitle>
            <DialogDescription>
              Alasan penolakan akan ditampilkan langsung kepada anggota ({rejectTarget?.member_name}).
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleRejectSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="reject-reason">Alasan Penolakan</Label>
              <Textarea
                id="reject-reason"
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                placeholder="Contoh: Masih memiliki pinjaman aktif yang belum lunas."
                required
                disabled={isPending}
              />
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setRejectTarget(null)}
                disabled={isPending}
              >
                Batal
              </Button>
              <Button type="submit" variant="destructive" disabled={isPending}>
                {isPending && <Loader2 className="h-4 w-4 animate-spin" />}
                <span>Konfirmasi Tolak</span>
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Dialog Transfer Satuan */}
      <Dialog open={Boolean(transferTarget)} onOpenChange={(o) => !o && setTransferTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Konfirmasi Pencairan Transfer</DialogTitle>
            <DialogDescription>
              Setelah ditandai sudah ditransfer, pinjaman otomatis masuk ke daftar Pinjaman Berjalan.
            </DialogDescription>
          </DialogHeader>
          {transferTarget && (
            <form onSubmit={handleTransferSubmit} className="space-y-4">
              <div className="rounded-xl bg-surface-subtle p-3.5 text-xs space-y-1">
                <p className="font-bold text-foreground">
                  {transferTarget.member_name} — {formatRupiah(transferTarget.requested_amount)}
                </p>
                <p className="text-muted-foreground tabular-nums">
                  {transferTarget.bank_name_snapshot} · {transferTarget.account_number_snapshot} ·
                  a.n. {transferTarget.account_holder_snapshot}
                </p>
              </div>
              <div className="space-y-2">
                <Label htmlFor="transfer-ref">Nomor Referensi Transfer (Opsional)</Label>
                <Input
                  id="transfer-ref"
                  value={transferRef}
                  onChange={(e) => setTransferRef(e.target.value)}
                  placeholder="Contoh: TRF-BCA-20261217-01"
                  disabled={isPending}
                />
              </div>
              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setTransferTarget(null)}
                  disabled={isPending}
                >
                  Batal
                </Button>
                <Button type="submit" variant="dark" disabled={isPending}>
                  {isPending && <Loader2 className="h-4 w-4 animate-spin" />}
                  <span>Tandai Sudah Ditransfer</span>
                </Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
