'use client';

import { useMemo, useState } from 'react';
import { Download, Landmark, Search, SlidersHorizontal } from 'lucide-react';
import type { AdminLoanRow } from '@/features/admin/queries';
import { formatRupiah, formatTanggal } from '@/lib/formatters';
import { PageHeader } from '@/components/shared/PageHeader';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { EmptyState } from '@/components/shared/EmptyState';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Progress } from '@/components/ui/progress';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { cn } from '@/lib/utils';

export function AdminLoansClient({
  loans,
  departments,
  canExport,
}: {
  loans: AdminLoanRow[];
  departments: string[];
  canExport: boolean;
}) {
  const [tab, setTab] = useState<'active' | 'paid_off'>('active');
  const [query, setQuery] = useState('');
  const [deptFilter, setDeptFilter] = useState('all');

  const activeCount = loans.filter((l) => l.status === 'active').length;
  const paidCount = loans.filter((l) => l.status === 'paid_off').length;

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return loans.filter((l) => {
      if (l.status !== tab) return false;
      if (deptFilter !== 'all' && l.department_name !== deptFilter) return false;
      if (!q) return true;
      return (
        l.loan_code.toLowerCase().includes(q) ||
        l.member_name.toLowerCase().includes(q) ||
        l.member_code.toLowerCase().includes(q) ||
        l.department_name.toLowerCase().includes(q)
      );
    });
  }, [loans, tab, deptFilter, query]);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Pinjaman"
        description="Pantau daftar pinjaman berjalan beserta progres tenor dan arsip pinjaman lunas."
        actions={
          canExport ? (
            <Button asChild variant="outline" size="sm">
              <a href="/api/admin/export/excel?type=loans">
                <Download className="h-4 w-4" />
                <span>Export Excel Pinjaman</span>
              </a>
            </Button>
          ) : undefined
        }
      />

      {/* Quick Status Tabs */}
      <div className="overflow-x-auto pb-0.5">
        <div className="inline-flex min-w-max items-center gap-1 rounded-2xl border border-border bg-card p-1 shadow-2xs">
          {(
            [
              { id: 'active', label: 'Pinjaman Berjalan', count: activeCount },
              { id: 'paid_off', label: 'Sudah Lunas', count: paidCount },
            ] as const
          ).map((item) => {
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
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
                      : 'bg-muted text-muted-foreground'
                  )}
                >
                  {item.count}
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
              {tab === 'active' ? 'Pinjaman Berjalan' : 'Arsip Pinjaman Lunas'}
            </h2>
            <p className="text-xs text-muted-foreground">
              Menampilkan {filtered.length} pinjaman
              {deptFilter !== 'all' ? ` · Departemen: ${deptFilter}` : ''}
            </p>
          </div>

          <div className="flex items-center gap-2.5">
            <div className="relative flex-1 sm:w-64 md:w-72">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Cari anggota atau kode pinjaman..."
                className="h-10 w-full rounded-xl border border-input bg-transparent pl-10 pr-3.5 text-sm text-foreground placeholder:text-muted-foreground transition focus:border-ring focus:outline-none focus:ring-2 focus:ring-ring/15"
              />
            </div>

            <Popover>
              <PopoverTrigger asChild>
                <button
                  type="button"
                  className={cn(
                    'inline-flex h-10 shrink-0 items-center gap-2 rounded-xl border px-4 text-sm font-medium shadow-2xs transition cursor-pointer',
                    deptFilter !== 'all'
                      ? 'border-sidebar bg-sidebar text-sidebar-foreground'
                      : 'border-input bg-card text-foreground hover:bg-surface-subtle'
                  )}
                >
                  <SlidersHorizontal className="h-4 w-4" />
                  <span>Filter</span>
                </button>
              </PopoverTrigger>
              <PopoverContent align="end" className="w-60 space-y-3 p-3.5">
                <div className="space-y-1.5">
                  <Label>Departemen</Label>
                  <Select value={deptFilter} onValueChange={setDeptFilter}>
                    <SelectTrigger className="h-9">
                      <SelectValue placeholder="Semua Departemen" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">Semua Departemen</SelectItem>
                      {departments.map((d) => (
                        <SelectItem key={d} value={d}>
                          {d}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                {deptFilter !== 'all' && (
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    className="w-full"
                    onClick={() => setDeptFilter('all')}
                  >
                    Reset Filter
                  </Button>
                )}
              </PopoverContent>
            </Popover>
          </div>
        </div>

        {filtered.length === 0 ? (
          <div className="border-t border-border/80 p-6">
            <EmptyState
              icon={Landmark}
              title={
                tab === 'active'
                  ? 'Belum Ada Pinjaman Berjalan'
                  : 'Belum Ada Pinjaman Lunas'
              }
              description="Pinjaman otomatis tercatat di sini setelah pengajuan ditandai sudah ditransfer oleh Finance."
              className="border-0 bg-transparent py-6"
            />
          </div>
        ) : (
          <>
            {/* DESKTOP TABLE (md+) */}
            <div className="hidden md:block">
              <Table>
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <TableHead>Kode Pinjaman</TableHead>
                    <TableHead>Anggota</TableHead>
                    <TableHead>Pokok & Bunga</TableHead>
                    <TableHead>Cicilan / Bulan</TableHead>
                    <TableHead className="min-w-[180px]">Progres Tenor</TableHead>
                    <TableHead>Tanggal Cair</TableHead>
                    <TableHead>Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filtered.map((loan) => {
                    const pct =
                      loan.term_months > 0
                        ? Math.round((loan.paid_installments_count / loan.term_months) * 100)
                        : 0;
                    const remaining = Math.max(0, loan.term_months - loan.paid_installments_count);
                    return (
                      <TableRow key={loan.id}>
                        <TableCell className="whitespace-nowrap text-sm font-medium text-foreground tabular-nums">
                          {loan.loan_code}
                        </TableCell>
                        <TableCell className="whitespace-nowrap">
                          <p className="text-sm font-semibold text-foreground">
                            {loan.member_name}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {loan.member_code} · {loan.department_name}
                          </p>
                        </TableCell>
                        <TableCell className="whitespace-nowrap tabular-nums">
                          <p className="text-sm font-semibold text-foreground">
                            {formatRupiah(loan.principal_amount)}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            Bunga {loan.interest_rate_pct}% · Total{' '}
                            {formatRupiah(loan.total_repayment_amount)}
                          </p>
                        </TableCell>
                        <TableCell className="whitespace-nowrap text-sm font-semibold text-foreground tabular-nums">
                          {formatRupiah(loan.monthly_installment)}
                        </TableCell>
                        <TableCell>
                          <div className="space-y-1.5">
                            <div className="flex justify-between text-xs tabular-nums">
                              <span className="font-semibold text-foreground">
                                {loan.paid_installments_count}/{loan.term_months} bln
                              </span>
                              <span className="text-muted-foreground">Sisa {remaining}x</span>
                            </div>
                            <Progress value={pct} />
                          </div>
                        </TableCell>
                        <TableCell className="whitespace-nowrap text-sm text-muted-foreground tabular-nums">
                          {formatTanggal(loan.loan_date)}
                        </TableCell>
                        <TableCell className="whitespace-nowrap">
                          <StatusBadge status={loan.status} />
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>

            {/* MOBILE LIST VIEW (< md) */}
            <div className="divide-y divide-border/70 border-t border-border/80 md:hidden">
              {filtered.map((loan) => {
                const pct =
                  loan.term_months > 0
                    ? Math.round((loan.paid_installments_count / loan.term_months) * 100)
                    : 0;
                const remaining = Math.max(0, loan.term_months - loan.paid_installments_count);
                return (
                  <div key={loan.id} className="p-4 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-foreground truncate">
                          {loan.member_name}
                        </p>
                        <p className="text-xs text-muted-foreground truncate">
                          {loan.loan_code} · {loan.department_name}
                        </p>
                      </div>
                      <StatusBadge status={loan.status} className="shrink-0" />
                    </div>

                    <div className="flex items-center justify-between rounded-xl bg-surface-subtle px-3.5 py-2.5 text-xs tabular-nums">
                      <div>
                        <p className="text-muted-foreground">Pokok ({loan.interest_rate_pct}%)</p>
                        <p className="font-bold text-foreground">
                          {formatRupiah(loan.principal_amount)}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="text-muted-foreground">Cicilan / Bln</p>
                        <p className="font-bold text-brand-emphasis">
                          {formatRupiah(loan.monthly_installment)}
                        </p>
                      </div>
                    </div>

                    <div className="space-y-1">
                      <div className="flex justify-between text-xs tabular-nums">
                        <span className="font-semibold text-muted-foreground">
                          Terbayar {loan.paid_installments_count}/{loan.term_months} bln
                        </span>
                        <span className="font-bold text-foreground">Sisa {remaining}x</span>
                      </div>
                      <Progress value={pct} />
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </section>
    </div>
  );
}
