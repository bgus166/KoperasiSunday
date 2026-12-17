import Link from 'next/link';
import {
  ArrowUpRight,
  Building2,
  Wallet,
  HandCoins,
  CalendarClock,
  Clock,
  CheckCircle2,
  XCircle,
  AlertCircle,
} from 'lucide-react';
import { getCooperativeSettings, requireMemberSession } from '@/lib/auth/session';
import {
  getMemberBankAccountWithLock,
  getMemberLoansAndApplications,
  getMemberSavingsSummary,
} from '@/features/member/queries';
import { formatRupiah, formatTanggal } from '@/lib/formatters';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { Button } from '@/components/ui/button';

export default async function MemberHomePage() {
  const [{ member }, settings] = await Promise.all([
    requireMemberSession(),
    getCooperativeSettings(),
  ]);

  const [savings, { loans, applications }, { account: bankAccount }] = await Promise.all([
    getMemberSavingsSummary(member.id),
    getMemberLoansAndApplications(member.id),
    getMemberBankAccountWithLock(member.id),
  ]);

  const activeLoans = loans.filter((l) => l.status === 'active');
  const activeLoansTotal = activeLoans.reduce((sum, l) => sum + Number(l.principal_amount), 0);
  const monthlyLoanInstallments = activeLoans.reduce(
    (sum, l) => sum + Number(l.monthly_installment),
    0
  );
  const estimatedMonthlyDeduction = settings.monthly_mandatory_savings + monthlyLoanInstallments;

  const recentActivity = [
    ...applications
      .filter((a) => a.status !== 'transferred')
      .map((a) => ({
        id: `app-${a.id}`,
        code: a.application_code,
        date: a.created_at.slice(0, 10),
        amount: Number(a.requested_amount),
        status: a.status,
        sub: `${a.tenor_months} bln · ${formatRupiah(a.monthly_installment)}/bln`,
        rejectionReason: a.rejection_reason,
        sortKey: a.created_at,
      })),
    ...loans.map((l) => ({
      id: `loan-${l.id}`,
      code: l.loan_code,
      date: l.loan_date,
      amount: Number(l.principal_amount),
      status: l.status,
      sub: `Tenor ${l.paid_installments_count}/${l.term_months} bln`,
      rejectionReason: null,
      sortKey: l.created_at,
    })),
  ]
    .sort((a, b) => b.sortKey.localeCompare(a.sortKey))
    .slice(0, 3);

  return (
    <div className="space-y-4">
      {/* Hero Lime Balance Card */}
      <section className="relative overflow-hidden rounded-[28px] bg-primary p-5 text-primary-foreground shadow-sm">
        <svg
          aria-hidden="true"
          viewBox="0 0 360 220"
          className="pointer-events-none absolute inset-0 h-full w-full opacity-15"
          fill="none"
        >
          <path
            d="M-20 40 C 80 10, 140 160, 260 120 C 310 105, 340 40, 390 60"
            stroke="currentColor"
            strokeWidth="1.5"
          />
          <circle cx="310" cy="30" r="78" stroke="currentColor" strokeWidth="1.2" />
        </svg>

        <div className="relative space-y-5">
          <div className="flex items-center justify-between">
            <div className="w-10" />
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-primary-foreground/85">
                Saldo Simpanan
              </span>
              <span className="rounded-full bg-sidebar px-2 py-0.5 text-[10px] font-bold text-sidebar-foreground">
                {member.member_code}
              </span>
            </div>
            <Link
              href="/member/profile"
              aria-label="Info simpanan"
              className="flex h-10 w-10 items-center justify-center rounded-2xl bg-card/35 backdrop-blur-xs text-primary-foreground transition hover:bg-card/55"
            >
              <Wallet className="h-4 w-4" />
            </Link>
          </div>

          <div className="text-center">
            <p className="text-[34px] font-extrabold leading-none tracking-tight tabular-nums">
              {formatRupiah(savings.totalSavings)}
            </p>
            <p className="mt-2 text-[11px] font-semibold text-primary-foreground/75">
              Pokok {formatRupiah(savings.principalSavings)} · Wajib{' '}
              {formatRupiah(savings.mandatorySavings)}
            </p>
          </div>

          {/* Floating White Dual-Stat Sub-Card */}
          <div className="grid grid-cols-2 items-center rounded-2xl bg-card p-3.5 text-card-foreground shadow-xs">
            <div className="flex items-center gap-2.5 pr-3 border-r border-border">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-status-warning-soft text-status-warning">
                <HandCoins className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <p className="text-[11px] font-medium text-muted-foreground truncate">
                  Pinjaman Aktif
                </p>
                <p className="text-sm font-extrabold tabular-nums text-foreground truncate">
                  {formatRupiah(activeLoansTotal)}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2.5 pl-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-accent text-brand-emphasis">
                <CalendarClock className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <p className="text-[11px] font-medium text-muted-foreground truncate">
                  Potongan/Bln
                </p>
                <p className="text-sm font-extrabold tabular-nums text-foreground truncate">
                  {formatRupiah(estimatedMonthlyDeduction)}
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Single Full-Width Primary CTA: Ajukan Pinjaman */}
      <Link
        href="/member/loans/new"
        className="group flex h-[54px] w-full items-center justify-between rounded-full bg-sidebar pl-5 pr-2 text-sidebar-foreground shadow-sm transition hover:bg-sidebar-elevated"
      >
        <span className="text-sm font-bold tracking-tight">Ajukan Pinjaman</span>
        <span className="flex h-10 w-10 items-center justify-center rounded-full bg-sidebar-primary text-sidebar-primary-foreground transition-transform group-hover:scale-105">
          <ArrowUpRight className="h-4 w-4 stroke-[2.5]" />
        </span>
      </Link>

      {/* Peringatan Halus Jika Rekening Belum Diisi */}
      {!bankAccount && (
        <Link
          href="/member/bank"
          className="flex items-center justify-between gap-3 rounded-2xl border border-status-warning/35 bg-status-warning-soft px-4 py-3 text-xs text-status-warning-text transition hover:opacity-95"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <Building2 className="h-4 w-4 shrink-0 text-status-warning" />
            <span className="font-semibold truncate">
              Lengkapi rekening bank sebelum ajukan pinjaman
            </span>
          </div>
          <span className="shrink-0 font-extrabold underline">Atur</span>
        </Link>
      )}

      {/* Soft Rounded Activity List Card */}
      <section className="rounded-[28px] bg-card border border-border/60 p-5 shadow-2xs space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-extrabold tracking-tight text-foreground">
            Aktivitas Pinjaman
          </h2>
          <Link
            href="/member/loans"
            className="text-xs font-bold text-brand-emphasis hover:underline"
          >
            Lihat semua
          </Link>
        </div>

        {recentActivity.length === 0 ? (
          <div className="rounded-2xl bg-surface-subtle p-5 text-center space-y-3">
            <p className="text-xs font-medium text-muted-foreground">
              Belum ada pengajuan atau pinjaman berjalan.
            </p>
            <Button asChild size="sm" variant="outline" className="rounded-full px-5">
              <Link href="/member/loans/new">Mulai Ajukan Pinjaman</Link>
            </Button>
          </div>
        ) : (
          <div className="space-y-3">
            {recentActivity.map((item) => {
              const Icon =
                item.status === 'rejected'
                  ? XCircle
                  : item.status === 'pending' || item.status === 'approved'
                  ? Clock
                  : CheckCircle2;

              const iconBoxClass =
                item.status === 'rejected'
                  ? 'bg-status-danger-soft text-status-danger'
                  : item.status === 'pending'
                  ? 'bg-status-warning-soft text-status-warning'
                  : item.status === 'approved'
                  ? 'bg-status-info-soft text-status-info'
                  : 'bg-sidebar text-sidebar-foreground';

              return (
                <Link
                  key={item.id}
                  href="/member/loans"
                  className="block rounded-2xl bg-surface-subtle p-3.5 transition hover:bg-accent/60"
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl ${iconBoxClass}`}
                      >
                        <Icon className="h-5 w-5" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-foreground truncate">{item.code}</p>
                        <p className="text-[11px] text-muted-foreground truncate">
                          {formatTanggal(item.date)} · {item.sub}
                        </p>
                      </div>
                    </div>

                    <div className="text-right shrink-0 space-y-1">
                      <p className="text-sm font-extrabold tabular-nums text-foreground">
                        {formatRupiah(item.amount)}
                      </p>
                      <StatusBadge status={item.status} className="text-[10px] px-2 py-0" />
                    </div>
                  </div>

                  {item.status === 'rejected' && item.rejectionReason && (
                    <div className="mt-2.5 flex items-start gap-1.5 rounded-xl bg-status-danger-soft px-2.5 py-2 text-[11px] text-status-danger">
                      <AlertCircle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                      <span className="line-clamp-2">{item.rejectionReason}</span>
                    </div>
                  )}
                </Link>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
