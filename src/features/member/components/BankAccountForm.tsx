'use client';

import { useState, useTransition } from 'react';
import { toast } from 'sonner';
import { Building2, Loader2, Lock } from 'lucide-react';
import type { MemberBankAccount } from '@/types/database';
import { upsertBankAccountAction } from '@/features/member/actions';
import { Combobox, type ComboboxOption } from '@/components/shared/Combobox';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';

const INDONESIAN_BANKS: ComboboxOption[] = [
  { value: 'BCA', label: 'BCA (Bank Central Asia)', keywords: 'bca central asia' },
  { value: 'Mandiri', label: 'Bank Mandiri', keywords: 'mandiri' },
  { value: 'BRI', label: 'BRI (Bank Rakyat Indonesia)', keywords: 'bri rakyat' },
  { value: 'BNI', label: 'BNI (Bank Negara Indonesia)', keywords: 'bni negara' },
  { value: 'BSI', label: 'BSI (Bank Syariah Indonesia)', keywords: 'bsi syariah' },
  { value: 'CIMB Niaga', label: 'CIMB Niaga', keywords: 'cimb niaga' },
  { value: 'SeaBank', label: 'SeaBank Indonesia', keywords: 'seabank' },
  { value: 'Bank Jago', label: 'Bank Jago', keywords: 'jago' },
  { value: 'Permata', label: 'Bank Permata', keywords: 'permata' },
  { value: 'Danamon', label: 'Bank Danamon', keywords: 'danamon' },
  { value: 'OCBC', label: 'Bank OCBC', keywords: 'ocbc nisp' },
  { value: 'BTN', label: 'BTN (Bank Tabungan Negara)', keywords: 'btn' },
  { value: 'BTPN / Jenius', label: 'BTPN / Jenius', keywords: 'btpn jenius smbc' },
  { value: 'Bank Mega', label: 'Bank Mega', keywords: 'mega' },
  { value: 'Panin Bank', label: 'Panin Bank', keywords: 'panin' },
  { value: 'Maybank', label: 'Maybank Indonesia', keywords: 'maybank' },
  { value: 'Lainnya', label: 'Bank Lainnya (Ketik Manual)', keywords: 'lainnya custom' },
];

export function BankAccountForm({
  account,
  isLocked,
  lockReason,
}: {
  account: MemberBankAccount | null;
  isLocked: boolean;
  lockReason: string | null;
}) {
  const [isPending, startTransition] = useTransition();

  const initialPreset = account
    ? INDONESIAN_BANKS.some((b) => b.value === account.bank_name)
      ? account.bank_name
      : 'Lainnya'
    : '';

  const [selectedBank, setSelectedBank] = useState<string>(initialPreset);
  const [customBankName, setCustomBankName] = useState<string>(
    initialPreset === 'Lainnya' && account ? account.bank_name : ''
  );
  const [accountNumber, setAccountNumber] = useState<string>(account?.account_number ?? '');
  const [accountHolderName, setAccountHolderName] = useState<string>(
    account?.account_holder_name ?? ''
  );
  const [errorMsg, setErrorMsg] = useState<string>('');

  const resolvedBankName = selectedBank === 'Lainnya' ? customBankName.trim() : selectedBank;

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg('');

    startTransition(async () => {
      const res = await upsertBankAccountAction({
        bankName: resolvedBankName,
        accountNumber,
        accountHolderName,
      });

      if (!res.ok) {
        setErrorMsg(res.message);
        toast.error(res.message);
        return;
      }

      toast.success(res.message);
    });
  }

  return (
    <div className="space-y-4">
      {/* Dark Visual Bank Card Preview */}
      <section className="relative overflow-hidden rounded-[28px] bg-sidebar p-5 text-sidebar-foreground shadow-sm">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-sidebar-primary text-sidebar-primary-foreground">
              <Building2 className="h-5 w-5" />
            </span>
            <div>
              <p className="text-[11px] font-semibold text-sidebar-secondary-text">
                Rekening Pencairan
              </p>
              <p className="text-sm font-extrabold">
                {resolvedBankName || 'Belum Dipilih'}
              </p>
            </div>
          </div>

          {isLocked && (
            <span className="inline-flex items-center gap-1 rounded-full bg-sidebar-accent px-2.5 py-1 text-[10px] font-bold text-sidebar-primary">
              <Lock className="h-3 w-3" />
              Terkunci
            </span>
          )}
        </div>

        <p className="mt-6 text-xl font-extrabold tracking-widest tabular-nums">
          {accountNumber || '•••• •••• ••••'}
        </p>
        <p className="mt-2 text-xs text-sidebar-foreground/75 truncate">
          {accountHolderName || 'Nama pemilik rekening belum diisi'}
        </p>
      </section>

      {isLocked && (
        <Alert variant="warning" className="rounded-2xl">
          <Lock className="h-4 w-4" />
          <div className="space-y-1">
            <AlertTitle className="text-xs">Rekening Terkunci Sementara</AlertTitle>
            <AlertDescription>
              {lockReason ??
                'Rekening tidak dapat diubah selama masih digunakan pada pengajuan atau pinjaman aktif.'}
            </AlertDescription>
          </div>
        </Alert>
      )}

      {/* Clean Rounded Form Card */}
      <section className="rounded-[28px] bg-card border border-border/60 p-5 shadow-2xs">
        <form onSubmit={handleSubmit} className="space-y-4">
          {errorMsg && (
            <Alert variant="destructive" className="rounded-2xl">
              <AlertDescription>{errorMsg}</AlertDescription>
            </Alert>
          )}

          <div className="space-y-2">
            <Label>Nama Bank</Label>
            <Combobox
              mobileTouch
              value={selectedBank}
              onValueChange={setSelectedBank}
              options={INDONESIAN_BANKS}
              placeholder="Pilih nama bank..."
              searchPlaceholder="Cari nama bank..."
              disabled={isLocked || isPending}
            />
          </div>

          {selectedBank === 'Lainnya' && (
            <div className="space-y-2">
              <Label htmlFor="custom-bank">Nama Bank Lainnya</Label>
              <Input
                id="custom-bank"
                value={customBankName}
                onChange={(e) => setCustomBankName(e.target.value)}
                placeholder="Contoh: Bank DKI"
                disabled={isLocked || isPending}
                className="h-11 rounded-2xl"
              />
            </div>
          )}

          <div className="space-y-2">
            <Label htmlFor="account-number">Nomor Rekening</Label>
            <Input
              id="account-number"
              inputMode="numeric"
              value={accountNumber}
              onChange={(e) => setAccountNumber(e.target.value.replace(/\D/g, ''))}
              placeholder="Contoh: 1234567890"
              disabled={isLocked || isPending}
              className="h-11 rounded-2xl tabular-nums"
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="account-holder">Nama Akun Bank</Label>
            <Input
              id="account-holder"
              value={accountHolderName}
              onChange={(e) => setAccountHolderName(e.target.value)}
              placeholder="Bebas, tidak wajib sama dengan nama anggota"
              disabled={isLocked || isPending}
              className="h-11 rounded-2xl"
            />
          </div>

          <Button
            type="submit"
            size="mobile"
            className="w-full rounded-full h-12"
            disabled={isLocked || isPending}
          >
            {isPending ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Menyimpan...</span>
              </>
            ) : (
              <span>{account ? 'Perbarui Data Bank' : 'Simpan Data Bank'}</span>
            )}
          </Button>
        </form>
      </section>
    </div>
  );
}
