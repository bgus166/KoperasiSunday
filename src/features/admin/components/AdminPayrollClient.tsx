'use client';

import { useMemo, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import {
  CheckCircle2,
  Download,
  FileText,
  Loader2,
  ReceiptText,
  RefreshCw,
  Search,
  Users,
  Wallet,
  Landmark,
} from 'lucide-react';
import type { PayrollMemberLine } from '@/features/admin/queries';
import {
  finalizePayrollPeriodAction,
  generatePayrollPeriodAction,
} from '@/features/admin/actions/payroll';
import { formatPeriode, formatRupiah } from '@/lib/formatters';
import { PageHeader } from '@/components/shared/PageHeader';
import { KpiCard } from '@/components/shared/KpiCard';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { EmptyState } from '@/components/shared/EmptyState';
import { MonthPicker } from '@/components/shared/MonthPicker';
import { Button } from '@/components/ui/button';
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

export function AdminPayrollClient({
  activeKey,
  activePeriod,
  lines,
  canFinalize,
  canExport,
}: {
  activeKey: string;
  activePeriod: { id: string; period_key: string; status: string } | null;
  lines: PayrollMemberLine[];
  canFinalize: boolean;
  canExport: boolean;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [selectedMonth, setSelectedMonth] = useState(activeKey);
  const [query, setQuery] = useState('');
  const [confirmFinalizeOpen, setConfirmFinalizeOpen] = useState(false);

  const totals = useMemo(() => {
    const savings = lines.reduce(
      (s, l) => s + l.principal_savings + l.mandatory_savings,
      0
    );
    const loans = lines.reduce((s, l) => s + l.loan_installments, 0);
    return { savings, loans, grand: savings + loans };
  }, [lines]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return lines;
    return lines.filter(
      (l) =>
        l.member_name.toLowerCase().includes(q) ||
        l.member_code.toLowerCase().includes(q) ||
        l.department_name.toLowerCase().includes(q)
    );
  }, [lines, query]);

  function handleMonthChange(nextMonth: string) {
    setSelectedMonth(nextMonth);
    if (/^\d{4}-\d{2}$/.test(nextMonth)) {
      router.push(`/admin/payroll?period=${nextMonth}`);
    }
  }

  function handleGenerateDraft() {
    startTransition(async () => {
      const res = await generatePayrollPeriodAction(selectedMonth);
      if (res.ok) {
        toast.success(res.message);
        router.push(`/admin/payroll?period=${selectedMonth}`);
        router.refresh();
      } else {
        toast.error(res.message);
      }
    });
  }

  function handleFinalize() {
    if (!activePeriod) return;
    startTransition(async () => {
      const res = await finalizePayrollPeriodAction(activePeriod.id);
      if (res.ok) {
        toast.success(res.message);
        setConfirmFinalizeOpen(false);
        router.refresh();
      } else {
        toast.error(res.message);
      }
    });
  }

  const isFinalized = activePeriod?.status === 'finalized';

  return (
    <div className="space-y-6">
      <PageHeader
        title="Potongan Gaji & HRD"
        description="Rekap otomatis iuran wajib dan cicilan aktif per bulan. HRD dapat memantau langsung atau ekspor Excel/PDF."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {canExport && lines.length > 0 && (
              <>
                <Button asChild variant="outline" size="sm">
                  <a href={`/api/admin/export/excel?type=payroll&period=${activeKey}`}>
                    <Download className="h-4 w-4" />
                    <span>Export Excel HRD</span>
                  </a>
                </Button>
                <Button asChild variant="outline" size="sm">
                  <a href={`/api/admin/export/pdf?type=payroll&period=${activeKey}`}>
                    <FileText className="h-4 w-4" />
                    <span>Export PDF</span>
                  </a>
                </Button>
              </>
            )}
            {canFinalize && !isFinalized && (
              <Button
                type="button"
                variant="dark"
                size="sm"
                onClick={handleGenerateDraft}
                disabled={isPending}
              >
                {isPending ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <RefreshCw className="h-4 w-4" />
                )}
                <span>{activePeriod ? 'Perbarui Draft' : 'Generate Draft'}</span>
              </Button>
            )}
            {canFinalize && activePeriod && !isFinalized && lines.length > 0 && (
              <Button
                type="button"
                size="sm"
                onClick={() => setConfirmFinalizeOpen(true)}
                disabled={isPending}
              >
                <CheckCircle2 className="h-4 w-4" />
                <span>Finalisasi Bulan Ini</span>
              </Button>
            )}
          </div>
        }
      />

      {/* KPI Periode */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          label="Total Potongan Gaji"
          value={formatRupiah(totals.grand)}
          subtext={`Periode ${formatPeriode(activeKey)}`}
          icon={ReceiptText}
          tone="primary"
        />
        <KpiCard
          label="Total Simpanan"
          value={formatRupiah(totals.savings)}
          subtext="Simpanan Pokok + Iuran Wajib"
          icon={Wallet}
          tone="dark"
        />
        <KpiCard
          label="Total Cicilan Pinjaman"
          value={formatRupiah(totals.loans)}
          subtext="Angsuran pinjaman berjalan"
          icon={Landmark}
        />
        <KpiCard
          label="Jumlah Anggota Terpotong"
          value={String(lines.length)}
          subtext={isFinalized ? 'Periode sudah dikunci (Final)' : 'Status Draft'}
          icon={Users}
        />
      </div>

      {/* Unified TailAdmin Table 2 Card */}
      <section className="overflow-hidden rounded-2xl border border-border bg-card shadow-xs">
        <div className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div className="flex items-center gap-2.5 flex-wrap">
            <h2 className="text-base font-bold tracking-tight text-foreground">
              Daftar Potongan — {formatPeriode(activeKey)}
            </h2>
            {activePeriod && <StatusBadge status={activePeriod.status} />}
          </div>

          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
            <MonthPicker value={selectedMonth} onChange={handleMonthChange} disabled={isPending} />

            <div className="relative sm:w-64">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Cari anggota, departemen..."
                className="h-10 w-full rounded-xl border border-input bg-transparent pl-10 pr-3.5 text-sm text-foreground placeholder:text-muted-foreground transition focus:border-ring focus:outline-none focus:ring-2 focus:ring-ring/15"
              />
            </div>
          </div>
        </div>

        {filtered.length === 0 ? (
          <div className="border-t border-border/80 p-6">
            <EmptyState
              icon={ReceiptText}
              title={`Belum Ada Data Potongan untuk ${formatPeriode(activeKey)}`}
              description={
                canFinalize
                  ? 'Klik tombol "Generate Draft" untuk menghitung iuran wajib dan cicilan aktif secara otomatis.'
                  : 'Finance belum meng-generate daftar potongan gaji untuk periode ini.'
              }
              className="border-0 bg-transparent py-6"
              action={
                canFinalize && !isFinalized ? (
                  <Button type="button" onClick={handleGenerateDraft} disabled={isPending}>
                    <RefreshCw className="h-4 w-4" />
                    <span>Generate Draft {formatPeriode(activeKey)}</span>
                  </Button>
                ) : undefined
              }
            />
          </div>
        ) : (
          <>
            {/* DESKTOP TABLE (md+) */}
            <div className="hidden md:block">
              <Table>
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <TableHead>ID Anggota</TableHead>
                    <TableHead>Anggota</TableHead>
                    <TableHead>Simpanan Pokok</TableHead>
                    <TableHead>Iuran Wajib</TableHead>
                    <TableHead>Cicilan Pinjaman</TableHead>
                    <TableHead>Total Potongan</TableHead>
                    <TableHead>Keterangan</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filtered.map((line) => (
                    <TableRow key={line.member_id}>
                      <TableCell className="whitespace-nowrap text-sm font-medium text-foreground tabular-nums">
                        {line.member_code}
                      </TableCell>
                      <TableCell className="whitespace-nowrap">
                        <p className="text-sm font-semibold text-foreground">
                          {line.member_name}
                        </p>
                        <p className="text-xs text-muted-foreground">{line.department_name}</p>
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-sm text-muted-foreground tabular-nums">
                        {line.principal_savings > 0 ? formatRupiah(line.principal_savings) : '—'}
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-sm text-foreground tabular-nums">
                        {formatRupiah(line.mandatory_savings)}
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-sm text-foreground tabular-nums">
                        {line.loan_installments > 0 ? formatRupiah(line.loan_installments) : '—'}
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-sm font-bold text-foreground tabular-nums">
                        {formatRupiah(line.total_deduction)}
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {line.installment_notes || '—'}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>

            {/* MOBILE LIST VIEW (< md) */}
            <div className="divide-y divide-border/70 border-t border-border/80 md:hidden">
              {filtered.map((line) => (
                <div key={line.member_id} className="p-4 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-foreground truncate">
                        {line.member_name}
                      </p>
                      <p className="text-xs text-muted-foreground truncate">
                        {line.member_code} · {line.department_name}
                      </p>
                    </div>
                    <p className="text-sm font-extrabold tabular-nums text-foreground shrink-0">
                      {formatRupiah(line.total_deduction)}
                    </p>
                  </div>
                  <div className="flex items-center justify-between rounded-xl bg-surface-subtle px-3.5 py-2 text-xs tabular-nums text-muted-foreground">
                    <span>
                      Simpanan:{' '}
                      <strong className="text-foreground">
                        {formatRupiah(line.principal_savings + line.mandatory_savings)}
                      </strong>
                    </span>
                    <span>
                      Cicilan:{' '}
                      <strong className="text-foreground">
                        {line.loan_installments > 0 ? formatRupiah(line.loan_installments) : '—'}
                      </strong>
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </section>

      {/* Dialog Konfirmasi Finalisasi */}
      <Dialog open={confirmFinalizeOpen} onOpenChange={setConfirmFinalizeOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Finalisasi Potongan Gaji {formatPeriode(activeKey)}?</DialogTitle>
            <DialogDescription>
              Tindakan ini akan mengunci periode <strong>{activeKey}</strong>, menambahkan saldo
              simpanan ke seluruh anggota, serta menaikkan <strong>tenor terbayar (+1)</strong> pada
              semua pinjaman aktif yang terpotong (otomatis Lunas jika mencapai tenor akhir).
            </DialogDescription>
          </DialogHeader>
          <div className="rounded-xl bg-surface-subtle p-3.5 text-xs space-y-1 tabular-nums">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Total Simpanan</span>
              <span className="font-bold">{formatRupiah(totals.savings)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Total Cicilan Pinjaman</span>
              <span className="font-bold">{formatRupiah(totals.loans)}</span>
            </div>
            <div className="flex justify-between border-t border-border pt-1.5 font-extrabold text-foreground">
              <span>Grand Total Potongan</span>
              <span>{formatRupiah(totals.grand)}</span>
            </div>
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setConfirmFinalizeOpen(false)}
              disabled={isPending}
            >
              Batal
            </Button>
            <Button type="button" onClick={handleFinalize} disabled={isPending}>
              {isPending && <Loader2 className="h-4 w-4 animate-spin" />}
              <span>Ya, Finalisasi Periode</span>
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
