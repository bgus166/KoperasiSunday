'use client';

import { useMemo, useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { ArrowLeft, Building2, Info, Loader2 } from 'lucide-react';
import type { CooperativeSettingsMap, MemberBankAccount } from '@/types/database';
import { calculateFlatLoanSimulation, formatRupiah } from '@/lib/formatters';
import { submitLoanApplicationAction } from '@/features/member/actions';
import { CurrencyInput } from '@/components/shared/CurrencyInput';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Checkbox } from '@/components/ui/checkbox';
import { Button } from '@/components/ui/button';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { cn } from '@/lib/utils';

const PRESET_NOMINALS = [
  { label: '500rb', amount: 500000 },
  { label: '1 jt', amount: 1000000 },
  { label: '2 jt', amount: 2000000 },
  { label: '5 jt', amount: 5000000 },
];

export function LoanApplicationForm({
  settings,
  bankAccount,
  hasActiveLoan,
}: {
  settings: CooperativeSettingsMap;
  bankAccount: MemberBankAccount | null;
  hasActiveLoan: boolean;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const [amount, setAmount] = useState<number>(0);
  const [tenor, setTenor] = useState<number>(settings.available_tenors[0] ?? 6);
  const [reason, setReason] = useState<string>('');
  const [consent, setConsent] = useState<boolean>(false);
  const [formError, setFormError] = useState<string>('');

  const availablePresets = useMemo(
    () => PRESET_NOMINALS.filter((p) => p.amount <= settings.max_loan_amount),
    [settings.max_loan_amount]
  );

  const simulation = calculateFlatLoanSimulation(
    amount,
    tenor,
    settings.loan_interest_rate_pct
  );

  const isOverLimit = amount > settings.max_loan_amount;

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFormError('');

    if (!bankAccount) {
      setFormError('Silakan lengkapi data rekening bank terlebih dahulu.');
      return;
    }
    if (amount <= 0) {
      setFormError('Masukkan nominal pinjaman terlebih dahulu.');
      return;
    }
    if (isOverLimit) {
      setFormError(
        `Nominal melebihi batas maksimal ${formatRupiah(settings.max_loan_amount)}.`
      );
      return;
    }
    if (!consent) {
      setFormError('Centang persetujuan pemotongan gaji bulanan untuk melanjutkan.');
      return;
    }

    startTransition(async () => {
      const res = await submitLoanApplicationAction({
        requestedAmount: amount,
        tenorMonths: tenor,
        bankAccountId: bankAccount.id,
        reason,
        payrollConsent: true,
      });

      if (!res.ok) {
        setFormError(res.message);
        toast.error(res.message);
        return;
      }

      toast.success(res.message);
      router.push('/member/loans');
      router.refresh();
    });
  }

  return (
    <div className="space-y-4">
      {/* Sub-page Header: Circular Back + Centered Title + Rate Pill */}
      <header className="flex items-center justify-between pt-1 pb-1">
        <Link
          href="/member/loans"
          aria-label="Kembali ke daftar pinjaman"
          className="flex h-11 w-11 items-center justify-center rounded-full bg-card border border-border/70 shadow-2xs text-foreground transition hover:bg-accent"
        >
          <ArrowLeft className="h-4 w-4" />
        </Link>
        <h1 className="text-base font-extrabold tracking-tight text-foreground">
          Ajukan Pinjaman
        </h1>
        <span className="flex h-11 min-w-11 items-center justify-center rounded-full bg-card border border-border/70 px-3 text-xs font-extrabold text-brand-emphasis shadow-2xs tabular-nums">
          {settings.loan_interest_rate_pct}%
        </span>
      </header>

      {!bankAccount && (
        <Alert variant="warning" className="rounded-2xl">
          <Building2 className="h-4 w-4" />
          <div className="flex-1 space-y-2">
            <AlertTitle className="text-xs">Rekening Bank Belum Tersedia</AlertTitle>
            <AlertDescription>
              Anda wajib mengisi rekening tujuan pencairan sebelum mengajukan pinjaman.
            </AlertDescription>
            <Button asChild size="sm" variant="dark" className="h-8 rounded-full px-4">
              <Link href="/member/bank">Isi Data Bank</Link>
            </Button>
          </div>
        </Alert>
      )}

      {hasActiveLoan && (
        <Alert variant="info" className="rounded-2xl">
          <Info className="h-4 w-4" />
          <AlertDescription>
            Anda masih memiliki pinjaman aktif. Pengajuan tetap dapat dikirim dan akan ditinjau pengurus.
          </AlertDescription>
        </Alert>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        {formError && (
          <Alert variant="destructive" className="rounded-2xl">
            <AlertDescription>{formError}</AlertDescription>
          </Alert>
        )}

        {/* LANGKAH 1 & 2: Input Nominal dulu -> lalu Pilih Tenor */}
        <section className="rounded-[28px] bg-card border border-border/60 p-5 shadow-2xs space-y-5">
          {/* 1. Nominal Pinjaman */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <Label htmlFor="loan-amount">Nominal Pinjaman</Label>
              <span className="text-[11px] font-semibold text-muted-foreground tabular-nums">
                Maks. {formatRupiah(settings.max_loan_amount)}
              </span>
            </div>

            <CurrencyInput
              id="loan-amount"
              mobileTouch
              value={amount}
              onValueChange={setAmount}
              disabled={!bankAccount || isPending}
              placeholder="2.000.000"
            />

            {isOverLimit && (
              <p className="text-xs font-semibold text-status-danger">
                Melebihi batas maksimal {formatRupiah(settings.max_loan_amount)}
              </p>
            )}

            {availablePresets.length > 0 && (
              <div className="grid grid-cols-4 gap-2">
                {availablePresets.map((preset) => {
                  const selected = amount === preset.amount;
                  return (
                    <button
                      key={preset.amount}
                      type="button"
                      disabled={!bankAccount || isPending}
                      onClick={() => setAmount(preset.amount)}
                      className={cn(
                        'h-9 rounded-full text-xs font-bold transition-all cursor-pointer tabular-nums',
                        selected
                          ? 'bg-primary text-primary-foreground shadow-2xs'
                          : 'bg-surface-subtle text-foreground hover:bg-accent'
                      )}
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* 2. Pilih Tenor */}
          <div className="space-y-2.5">
            <Label>Pilih Tenor Cicilan</Label>
            <div
              className="grid gap-1 rounded-full bg-surface-subtle p-1 border border-border/60"
              style={{
                gridTemplateColumns: `repeat(${settings.available_tenors.length}, minmax(0, 1fr))`,
              }}
            >
              {settings.available_tenors.map((option) => {
                const selected = tenor === option;
                return (
                  <button
                    key={option}
                    type="button"
                    disabled={!bankAccount || isPending}
                    onClick={() => setTenor(option)}
                    className={cn(
                      'h-10 rounded-full text-xs font-bold transition-all cursor-pointer tabular-nums',
                      selected
                        ? 'bg-sidebar text-sidebar-foreground shadow-xs'
                        : 'text-muted-foreground hover:text-foreground'
                    )}
                  >
                    {option} Bln
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {/* LANGKAH 3: Hero Lime Live Simulation Result Card */}
        <section className="relative overflow-hidden rounded-[28px] bg-primary p-5 text-primary-foreground shadow-sm">
          <svg
            aria-hidden="true"
            viewBox="0 0 360 180"
            className="pointer-events-none absolute inset-0 h-full w-full opacity-15"
            fill="none"
          >
            <circle cx="320" cy="25" r="72" stroke="currentColor" strokeWidth="1.2" />
            <path
              d="M-10 140 C 90 100, 170 175, 370 115"
              stroke="currentColor"
              strokeWidth="1.4"
            />
          </svg>

          <div className="relative space-y-4">
            <div className="text-center">
              <p className="text-xs font-bold text-primary-foreground/80">
                Estimasi Cicilan / Bulan ({tenor} Bulan)
              </p>
              <p className="mt-1.5 text-[32px] font-extrabold leading-none tracking-tight tabular-nums">
                {formatRupiah(simulation.monthlyInstallment)}
              </p>
            </div>

            {/* Sub-kartu putih 3 rincian (konsisten dengan gaya Hero Card Beranda) */}
            <div className="grid grid-cols-3 gap-2 rounded-2xl bg-card p-3 text-center text-card-foreground shadow-xs">
              <div>
                <p className="text-[10px] font-semibold text-muted-foreground">Pokok</p>
                <p className="mt-0.5 text-xs font-extrabold tabular-nums text-foreground truncate">
                  {formatRupiah(amount)}
                </p>
              </div>
              <div className="border-x border-border px-1">
                <p className="text-[10px] font-semibold text-muted-foreground">
                  Bunga {settings.loan_interest_rate_pct}%
                </p>
                <p className="mt-0.5 text-xs font-extrabold tabular-nums text-foreground truncate">
                  {formatRupiah(simulation.totalInterest)}
                </p>
              </div>
              <div>
                <p className="text-[10px] font-semibold text-muted-foreground">Total Bayar</p>
                <p className="mt-0.5 text-xs font-extrabold tabular-nums text-brand-emphasis truncate">
                  {formatRupiah(simulation.totalRepayment)}
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* LANGKAH 4: Rekening, Alasan & Persetujuan */}
        <section className="rounded-[28px] bg-card border border-border/60 p-5 shadow-2xs space-y-4">
          {bankAccount && (
            <div className="space-y-1.5">
              <Label>Rekening Tujuan Pencairan</Label>
              <div className="flex items-center gap-3 rounded-2xl bg-surface-subtle px-3.5 py-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-sidebar text-sidebar-foreground">
                  <Building2 className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-bold text-foreground truncate">
                    {bankAccount.bank_name}
                  </p>
                  <p className="text-xs text-muted-foreground tabular-nums truncate">
                    {bankAccount.account_number} · {bankAccount.account_holder_name}
                  </p>
                </div>
              </div>
            </div>
          )}

          <div className="space-y-2">
            <Label htmlFor="loan-reason">Alasan Pinjam (Opsional)</Label>
            <Textarea
              id="loan-reason"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              disabled={!bankAccount || isPending}
              placeholder="Contoh: Biaya pendidikan atau keperluan mendadak"
              className="rounded-2xl"
            />
          </div>

          <label className="flex items-start gap-3 rounded-2xl bg-surface-subtle p-3.5 cursor-pointer">
            <Checkbox
              checked={consent}
              onCheckedChange={(checked) => setConsent(checked === true)}
              disabled={!bankAccount || isPending}
              className="mt-0.5"
            />
            <span className="text-xs leading-relaxed text-foreground">
              Saya menyetujui gaji bulanan saya dipotong otomatis sesuai cicilan dan tenor pinjaman di atas.
            </span>
          </label>
        </section>

        <Button
          type="submit"
          variant="dark"
          size="mobile"
          className="w-full rounded-full h-12 text-sm"
          disabled={!bankAccount || isPending || amount <= 0 || isOverLimit || !consent}
        >
          {isPending ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>Mengirim Pengajuan...</span>
            </>
          ) : (
            <span>Kirim Pengajuan Pinjaman</span>
          )}
        </Button>
      </form>
    </div>
  );
}
