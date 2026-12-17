'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { AlertCircle, Building2, Landmark, Plus } from 'lucide-react';
import type { Loan, LoanApplication } from '@/types/database';
import { formatRupiah, formatTanggal } from '@/lib/formatters';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { EmptyState } from '@/components/shared/EmptyState';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { cn } from '@/lib/utils';

type FilterTab = 'all' | 'process' | 'active' | 'paid_off' | 'rejected';

const FILTER_TABS: Array<{ id: FilterTab; label: string }> = [
  { id: 'all', label: 'Semua' },
  { id: 'process', label: 'Proses' },
  { id: 'active', label: 'Berjalan' },
  { id: 'paid_off', label: 'Lunas' },
  { id: 'rejected', label: 'Ditolak' },
];

interface UnifiedLoanItem {
  id: string;
  kind: 'loan' | 'application';
  code: string;
  date: string;
  amount: number;
  interestRatePct: number;
  termMonths: number;
  paidInstallments: number;
  monthlyInstallment: number;
  status: Loan['status'] | LoanApplication['status'];
  rejectionReason: string | null;
  bankLabel: string | null;
  sortKey: string;
}

export function MemberLoansClient({
  loans,
  applications,
}: {
  loans: Loan[];
  applications: LoanApplication[];
}) {
  const [filter, setFilter] = useState<FilterTab>('all');

  const activeCount = loans.filter((l) => l.status === 'active').length;
  const activeMonthlyTotal = loans
    .filter((l) => l.status === 'active')
    .reduce((sum, l) => sum + Number(l.monthly_installment), 0);

  const unifiedItems = useMemo<UnifiedLoanItem[]>(() => {
    const applicationMap = new Map(applications.map((app) => [app.id, app]));

    const loanItems: UnifiedLoanItem[] = loans.map((loan) => {
      const linkedApp = loan.application_id ? applicationMap.get(loan.application_id) : undefined;
      return {
        id: `loan-${loan.id}`,
        kind: 'loan',
        code: loan.loan_code,
        date: loan.loan_date,
        amount: Number(loan.principal_amount),
        interestRatePct: Number(loan.interest_rate_pct),
        termMonths: loan.term_months,
        paidInstallments: loan.paid_installments_count,
        monthlyInstallment: Number(loan.monthly_installment),
        status: loan.status,
        rejectionReason: null,
        bankLabel: linkedApp
          ? `${linkedApp.bank_name_snapshot} · ${linkedApp.account_number_snapshot}`
          : null,
        sortKey: loan.created_at,
      };
    });

    const appItems: UnifiedLoanItem[] = applications
      .filter((app) => app.status !== 'transferred')
      .map((app) => ({
        id: `app-${app.id}`,
        kind: 'application',
        code: app.application_code,
        date: app.created_at.slice(0, 10),
        amount: Number(app.requested_amount),
        interestRatePct: Number(app.interest_rate_pct),
        termMonths: app.tenor_months,
        paidInstallments: 0,
        monthlyInstallment: Number(app.monthly_installment),
        status: app.status,
        rejectionReason: app.rejection_reason,
        bankLabel: `${app.bank_name_snapshot} · ${app.account_number_snapshot}`,
        sortKey: app.created_at,
      }));

    return [...appItems, ...loanItems].sort((a, b) => b.sortKey.localeCompare(a.sortKey));
  }, [loans, applications]);

  const filtered = useMemo(() => {
    return unifiedItems.filter((item) => {
      if (filter === 'all') return true;
      if (filter === 'process') return item.status === 'pending' || item.status === 'approved';
      return item.status === filter;
    });
  }, [unifiedItems, filter]);

  return (
    <div className="space-y-4">
      {/* Summary Banner + CTA Ajukan */}
      <section className="rounded-[28px] bg-card border border-border/60 p-5 shadow-2xs flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[11px] font-semibold text-muted-foreground">
            Total Cicilan Aktif / Bulan
          </p>
          <p className="mt-1 text-2xl font-extrabold tracking-tight tabular-nums text-foreground truncate">
            {formatRupiah(activeMonthlyTotal)}
          </p>
          <p className="mt-0.5 text-[11px] text-muted-foreground">
            {activeCount} pinjaman sedang berjalan
          </p>
        </div>

        <Button asChild className="rounded-full px-4 h-10 shrink-0">
          <Link href="/member/loans/new">
            <Plus className="h-4 w-4" />
            <span>Ajukan</span>
          </Link>
        </Button>
      </section>

      {/* Filter Pills */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        {FILTER_TABS.map((tab) => {
          const active = filter === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={cn(
                'shrink-0 rounded-full px-4 py-2 text-xs font-bold transition-all cursor-pointer',
                active
                  ? 'bg-sidebar text-sidebar-foreground shadow-2xs'
                  : 'bg-card border border-border/60 text-muted-foreground hover:text-foreground'
              )}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={Landmark}
          title="Belum Ada Data Pinjaman"
          description={
            filter === 'all'
              ? 'Anda belum memiliki pengajuan atau pinjaman di Koperasi Sunday.'
              : 'Tidak ada data pinjaman untuk filter status ini.'
          }
          className="rounded-[28px]"
          action={
            filter === 'all' ? (
              <Button asChild size="mobile" className="rounded-full px-6">
                <Link href="/member/loans/new">
                  <Plus className="h-4 w-4" />
                  <span>Ajukan Pinjaman</span>
                </Link>
              </Button>
            ) : undefined
          }
        />
      ) : (
        <div className="space-y-3">
          {filtered.map((item) => {
            const remaining = Math.max(0, item.termMonths - item.paidInstallments);
            const progressPct =
              item.termMonths > 0
                ? Math.round((item.paidInstallments / item.termMonths) * 100)
                : 0;

            return (
              <div
                key={item.id}
                className="rounded-[26px] bg-card border border-border/60 p-5 shadow-2xs space-y-3.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-[11px] font-semibold text-muted-foreground">
                      {item.code} · {formatTanggal(item.date)}
                    </p>
                    <p className="mt-1 text-2xl font-extrabold tracking-tight tabular-nums text-foreground">
                      {formatRupiah(item.amount)}
                    </p>
                  </div>
                  <StatusBadge status={item.status} />
                </div>

                <div className="grid grid-cols-3 gap-2 rounded-2xl bg-surface-subtle p-3 text-xs">
                  <div>
                    <p className="text-[10px] font-semibold text-muted-foreground">Cicilan/Bln</p>
                    <p className="mt-0.5 font-extrabold tabular-nums text-foreground">
                      {formatRupiah(item.monthlyInstallment)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] font-semibold text-muted-foreground">Tenor</p>
                    <p className="mt-0.5 font-extrabold tabular-nums text-foreground">
                      {item.termMonths} Bln
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] font-semibold text-muted-foreground">Bunga</p>
                    <p className="mt-0.5 font-extrabold tabular-nums text-foreground">
                      {item.interestRatePct}%
                    </p>
                  </div>
                </div>

                {item.kind === 'loan' && (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-muted-foreground">
                        Terbayar {item.paidInstallments}/{item.termMonths} bulan
                      </span>
                      <span className="font-extrabold tabular-nums text-foreground">
                        Sisa {remaining}x
                      </span>
                    </div>
                    <Progress value={progressPct} className="h-2.5" />
                  </div>
                )}

                {item.bankLabel && (
                  <div className="flex items-center gap-2 text-xs text-muted-foreground">
                    <Building2 className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">Rekening: {item.bankLabel}</span>
                  </div>
                )}

                {item.status === 'rejected' && item.rejectionReason && (
                  <div className="flex items-start gap-2 rounded-2xl border border-status-danger/30 bg-status-danger-soft px-3.5 py-2.5 text-xs text-status-danger">
                    <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                    <div>
                      <span className="font-bold">Alasan ditolak: </span>
                      <span>{item.rejectionReason}</span>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
