'use client';

import { useState, useTransition } from 'react';
import { toast } from 'sonner';
import { Eye, EyeOff, KeyRound, Loader2, LogOut, Pencil, Phone, Wallet } from 'lucide-react';
import type { CooperativeSettingsMap, Member } from '@/types/database';
import { formatRupiah, formatTanggal } from '@/lib/formatters';
import { logoutAction } from '@/features/auth/actions';
import {
  changeMemberPasswordAction,
  updateMemberWhatsappAction,
} from '@/features/member/actions';
import { StatusBadge } from '@/components/shared/StatusBadge';
import {
  BottomSheet,
  BottomSheetContent,
  BottomSheetDescription,
  BottomSheetHeader,
  BottomSheetTitle,
} from '@/components/ui/bottom-sheet';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'KS';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function MemberProfileClient({
  member,
  settings,
}: {
  member: Member & { department_name: string };
  settings: CooperativeSettingsMap;
}) {
  const [waPending, startWaTransition] = useTransition();
  const [pwdPending, startPwdTransition] = useTransition();

  // State untuk tampilan & BottomSheet WhatsApp
  const [savedWhatsapp, setSavedWhatsapp] = useState(member.whatsapp_number ?? '');
  const [waSheetOpen, setWaSheetOpen] = useState(false);
  const [waDraft, setWaDraft] = useState(member.whatsapp_number ?? '');

  // State untuk BottomSheet Ganti Password
  const [pwdSheetOpen, setPwdSheetOpen] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);

  function openWhatsappSheet() {
    setWaDraft(savedWhatsapp);
    setWaSheetOpen(true);
  }

  function openPasswordSheet() {
    setCurrentPassword('');
    setNewPassword('');
    setConfirmPassword('');
    setShowCurrent(false);
    setShowNew(false);
    setPwdSheetOpen(true);
  }

  function handleSaveWhatsapp(e: React.FormEvent) {
    e.preventDefault();
    startWaTransition(async () => {
      const res = await updateMemberWhatsappAction(waDraft);
      if (res.ok) {
        setSavedWhatsapp(waDraft.trim());
        setWaSheetOpen(false);
        toast.success(res.message);
      } else {
        toast.error(res.message);
      }
    });
  }

  function handleChangePassword(e: React.FormEvent) {
    e.preventDefault();
    startPwdTransition(async () => {
      const res = await changeMemberPasswordAction({
        currentPassword,
        newPassword,
        confirmPassword,
      });
      if (res.ok) {
        setPwdSheetOpen(false);
        setCurrentPassword('');
        setNewPassword('');
        setConfirmPassword('');
        toast.success(res.message);
      } else {
        toast.error(res.message);
      }
    });
  }

  return (
    <div className="space-y-4">
      {/* Hero Profile Header Card */}
      <section className="rounded-[28px] bg-card border border-border/60 p-5 shadow-2xs flex items-center gap-4">
        <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground text-xl font-black shadow-xs">
          {getInitials(member.full_name)}
        </div>
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex items-center justify-between gap-2">
            <h1 className="text-lg font-extrabold tracking-tight text-foreground truncate">
              {member.full_name}
            </h1>
            <StatusBadge status={member.status} />
          </div>
          <p className="text-xs font-semibold text-muted-foreground truncate">
            {member.username} · {member.member_code}
          </p>
          <p className="text-xs text-muted-foreground truncate">{member.department_name}</p>
        </div>
      </section>

      {/* Lime Highlight Card: Simpanan Rutin Bulanan */}
      <section className="rounded-[28px] bg-primary p-5 text-primary-foreground shadow-sm flex items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-1.5 text-xs font-bold text-primary-foreground/80">
            <Wallet className="h-3.5 w-3.5" />
            <span>Deposit / Iuran Bulanan</span>
          </div>
          <p className="mt-1 text-2xl font-extrabold tabular-nums">
            {formatRupiah(settings.monthly_mandatory_savings)}
            <span className="text-xs font-bold opacity-75"> / bulan</span>
          </p>
          <p className="mt-1 text-[11px] font-semibold text-primary-foreground/75">
            Simpanan Pokok {formatRupiah(settings.principal_savings_default)}
          </p>
        </div>
        <span className="rounded-full bg-sidebar px-3 py-1.5 text-[11px] font-bold text-sidebar-foreground shrink-0">
          Otomatis
        </span>
      </section>

      {/* Identitas Lengkap */}
      <section className="rounded-[28px] bg-card border border-border/60 p-5 shadow-2xs space-y-3 text-sm">
        <h2 className="text-sm font-extrabold text-foreground">Detail Keanggotaan</h2>
        <div className="space-y-2.5 text-xs">
          <div className="flex items-center justify-between gap-2 py-1 border-b border-border/60">
            <span className="text-muted-foreground">ID Anggota</span>
            <span className="font-bold tabular-nums">{member.member_code}</span>
          </div>
          <div className="flex items-center justify-between gap-2 py-1 border-b border-border/60">
            <span className="text-muted-foreground">Username</span>
            <span className="font-bold">{member.username}</span>
          </div>
          <div className="flex items-center justify-between gap-2 py-1 border-b border-border/60">
            <span className="text-muted-foreground">Departemen</span>
            <span className="font-bold text-right">{member.department_name}</span>
          </div>
          <div className="flex items-center justify-between gap-2 py-1">
            <span className="text-muted-foreground">Tanggal Bergabung</span>
            <span className="font-bold tabular-nums">
              {formatTanggal(member.join_date, true)}
            </span>
          </div>
        </div>
      </section>

      {/* Pengaturan Akun Ringkas (List Row -> Bottom Sheet) */}
      <section className="rounded-[28px] bg-card border border-border/60 p-5 shadow-2xs space-y-3">
        <h2 className="text-sm font-extrabold text-foreground">Pengaturan Akun</h2>

        <div className="space-y-2">
          {/* Row 1: Kontak WhatsApp */}
          <div className="flex items-center justify-between gap-3 rounded-2xl bg-surface-subtle p-3.5">
            <div className="flex items-center gap-3 min-w-0">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-accent text-brand-emphasis">
                <Phone className="h-4 w-4" />
              </span>
              <div className="min-w-0">
                <p className="text-xs font-semibold text-muted-foreground">Nomor WhatsApp</p>
                <p className="text-sm font-bold text-foreground tabular-nums truncate">
                  {savedWhatsapp || 'Belum diisi'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={openWhatsappSheet}
              aria-label="Ubah nomor WhatsApp"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-card border border-border text-foreground shadow-2xs transition hover:bg-accent cursor-pointer"
            >
              <Pencil className="h-3.5 w-3.5" />
            </button>
          </div>

          {/* Row 2: Ganti Password */}
          <div className="flex items-center justify-between gap-3 rounded-2xl bg-surface-subtle p-3.5">
            <div className="flex items-center gap-3 min-w-0">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-accent text-brand-emphasis">
                <KeyRound className="h-4 w-4" />
              </span>
              <div className="min-w-0">
                <p className="text-xs font-semibold text-muted-foreground">Password Akun</p>
                <p className="text-sm font-bold text-foreground tracking-widest">••••••••</p>
              </div>
            </div>
            <button
              type="button"
              onClick={openPasswordSheet}
              aria-label="Ganti password"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-card border border-border text-foreground shadow-2xs transition hover:bg-accent cursor-pointer"
            >
              <Pencil className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </section>

      {/* Tombol Keluar */}
      <form action={logoutAction}>
        <Button
          type="submit"
          variant="destructive"
          size="mobile"
          className="w-full rounded-full h-12"
        >
          <LogOut className="h-4 w-4" />
          <span>Keluar dari Akun</span>
        </Button>
      </form>

      {/* Bottom Sheet: Ubah Nomor WhatsApp */}
      <BottomSheet open={waSheetOpen} onOpenChange={setWaSheetOpen}>
        <BottomSheetContent>
          <BottomSheetHeader>
            <BottomSheetTitle>Nomor WhatsApp</BottomSheetTitle>
            <BottomSheetDescription>
              Opsional, untuk memudahkan komunikasi atau info persetujuan dari pengurus.
            </BottomSheetDescription>
          </BottomSheetHeader>

          <form onSubmit={handleSaveWhatsapp} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="sheet-wa-number">Nomor WhatsApp</Label>
              <Input
                id="sheet-wa-number"
                type="tel"
                inputMode="tel"
                value={waDraft}
                onChange={(e) => setWaDraft(e.target.value)}
                placeholder="081234567890"
                disabled={waPending}
                autoFocus
                className="h-11 rounded-2xl tabular-nums"
              />
            </div>

            <Button
              type="submit"
              variant="dark"
              size="mobile"
              className="w-full rounded-full h-12"
              disabled={waPending}
            >
              {waPending ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Menyimpan...</span>
                </>
              ) : (
                <span>Simpan</span>
              )}
            </Button>
          </form>
        </BottomSheetContent>
      </BottomSheet>

      {/* Bottom Sheet: Ganti Password */}
      <BottomSheet open={pwdSheetOpen} onOpenChange={setPwdSheetOpen}>
        <BottomSheetContent>
          <BottomSheetHeader>
            <BottomSheetTitle>Ganti Password</BottomSheetTitle>
            <BottomSheetDescription>
              Masukkan password lama lalu buat password baru minimal 6 karakter.
            </BottomSheetDescription>
          </BottomSheetHeader>

          <form onSubmit={handleChangePassword} className="space-y-3.5">
            <div className="space-y-1.5">
              <Label htmlFor="sheet-current-pwd">Password Lama</Label>
              <div className="relative">
                <Input
                  id="sheet-current-pwd"
                  type={showCurrent ? 'text' : 'password'}
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  autoComplete="current-password"
                  required
                  disabled={pwdPending}
                  className="h-11 rounded-2xl pr-10"
                />
                <button
                  type="button"
                  onClick={() => setShowCurrent((v) => !v)}
                  aria-label={showCurrent ? 'Sembunyikan password lama' : 'Lihat password lama'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full p-1.5 text-muted-foreground hover:bg-muted cursor-pointer"
                >
                  {showCurrent ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="sheet-new-pwd">Password Baru</Label>
              <div className="relative">
                <Input
                  id="sheet-new-pwd"
                  type={showNew ? 'text' : 'password'}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  autoComplete="new-password"
                  required
                  disabled={pwdPending}
                  className="h-11 rounded-2xl pr-10"
                />
                <button
                  type="button"
                  onClick={() => setShowNew((v) => !v)}
                  aria-label={showNew ? 'Sembunyikan password baru' : 'Lihat password baru'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full p-1.5 text-muted-foreground hover:bg-muted cursor-pointer"
                >
                  {showNew ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="sheet-confirm-pwd">Konfirmasi Password Baru</Label>
              <Input
                id="sheet-confirm-pwd"
                type={showNew ? 'text' : 'password'}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                autoComplete="new-password"
                required
                disabled={pwdPending}
                className="h-11 rounded-2xl"
              />
            </div>

            <Button
              type="submit"
              variant="dark"
              size="mobile"
              className="w-full rounded-full h-12 mt-1"
              disabled={pwdPending}
            >
              {pwdPending ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Menyimpan...</span>
                </>
              ) : (
                <span>Simpan Password</span>
              )}
            </Button>
          </form>
        </BottomSheetContent>
      </BottomSheet>
    </div>
  );
}
