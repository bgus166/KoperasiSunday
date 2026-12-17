'use client';

import { useMemo, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import {
  Building2,
  Copy,
  Eye,
  FileUp,
  KeyRound,
  Loader2,
  Pencil,
  Plus,
  Search,
  SlidersHorizontal,
  UserCheck,
  UserX,
  Users,
} from 'lucide-react';
import type { Department } from '@/types/database';
import type { AdminMemberRow } from '@/features/admin/queries';
import {
  createMemberAction,
  resetMemberPasswordAction,
  toggleMemberStatusAction,
  updateMemberAction,
  type MemberCredentialPayload,
} from '@/features/admin/actions/members';
import { formatRupiah, formatTanggal } from '@/lib/formatters';
import { PageHeader } from '@/components/shared/PageHeader';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { EmptyState } from '@/components/shared/EmptyState';
import { CurrencyInput } from '@/components/shared/CurrencyInput';
import { DatePicker } from '@/components/shared/DatePicker';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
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
import { Alert, AlertDescription } from '@/components/ui/alert';
import { cn } from '@/lib/utils';

export function AdminMembersClient({
  members,
  departments,
  defaultPrincipalSavings,
  canManage,
  canResetPassword,
}: {
  members: AdminMemberRow[];
  departments: Department[];
  defaultPrincipalSavings: number;
  canManage: boolean;
  canResetPassword: boolean;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const [query, setQuery] = useState('');
  const [deptFilter, setDeptFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');

  const [formOpen, setFormOpen] = useState(false);
  const [editingMember, setEditingMember] = useState<AdminMemberRow | null>(null);
  const [fullName, setFullName] = useState('');
  const [departmentId, setDepartmentId] = useState(departments[0]?.id ?? '');
  const [joinDate, setJoinDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [whatsapp, setWhatsapp] = useState('');
  const [initialSavings, setInitialSavings] = useState(defaultPrincipalSavings);
  const [notes, setNotes] = useState('');

  const [detailMember, setDetailMember] = useState<AdminMemberRow | null>(null);
  const [credentialsModal, setCredentialsModal] = useState<MemberCredentialPayload | null>(null);

  const [importOpen, setImportOpen] = useState(false);
  const [importing, setImporting] = useState(false);
  const [importResult, setImportResult] = useState<{
    importedCount: number;
    skippedCount: number;
    imported: Array<{ memberCode: string; fullName: string; username: string; tempPassword: string }>;
    skipped: Array<{ row: number; reason: string }>;
  } | null>(null);

  const hasActiveFilters = deptFilter !== 'all' || statusFilter !== 'all';

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return members.filter((m) => {
      if (deptFilter !== 'all' && m.department_id !== deptFilter) return false;
      if (statusFilter !== 'all' && m.status !== statusFilter) return false;
      if (!q) return true;
      return (
        m.full_name.toLowerCase().includes(q) ||
        m.username.toLowerCase().includes(q) ||
        m.member_code.toLowerCase().includes(q) ||
        m.department_name.toLowerCase().includes(q)
      );
    });
  }, [members, query, deptFilter, statusFilter]);

  function openCreateDialog() {
    setEditingMember(null);
    setFullName('');
    setDepartmentId(departments.find((d) => d.is_active)?.id ?? departments[0]?.id ?? '');
    setJoinDate(new Date().toISOString().slice(0, 10));
    setWhatsapp('');
    setInitialSavings(defaultPrincipalSavings);
    setNotes('');
    setFormOpen(true);
  }

  function openEditDialog(m: AdminMemberRow) {
    setEditingMember(m);
    setFullName(m.full_name);
    setDepartmentId(m.department_id);
    setJoinDate(m.join_date);
    setWhatsapp(m.whatsapp_number ?? '');
    setNotes(m.notes ?? '');
    setFormOpen(true);
  }

  function handleSaveMember(e: React.FormEvent) {
    e.preventDefault();
    startTransition(async () => {
      if (editingMember) {
        const res = await updateMemberAction({
          id: editingMember.id,
          fullName,
          departmentId,
          joinDate,
          whatsappNumber: whatsapp,
          notes,
        });
        if (res.ok) {
          toast.success(res.message);
          setFormOpen(false);
        } else {
          toast.error(res.message);
        }
      } else {
        const res = await createMemberAction({
          fullName,
          departmentId,
          joinDate,
          whatsappNumber: whatsapp,
          initialSavings,
          notes,
        });
        if (res.ok) {
          toast.success(res.message);
          setFormOpen(false);
          if (res.credentials) setCredentialsModal(res.credentials);
        } else {
          toast.error(res.message);
        }
      }
    });
  }

  function handleResetPassword(m: AdminMemberRow) {
    startTransition(async () => {
      const res = await resetMemberPasswordAction(m.id);
      if (res.ok) {
        toast.success(res.message);
        if (res.credentials) setCredentialsModal(res.credentials);
      } else {
        toast.error(res.message);
      }
    });
  }

  function handleToggleStatus(m: AdminMemberRow) {
    const nextStatus = m.status === 'active' ? 'inactive' : 'active';
    startTransition(async () => {
      const res = await toggleMemberStatusAction(m.id, nextStatus);
      if (res.ok) toast.success(res.message);
      else toast.error(res.message);
    });
  }

  async function handleImportUpload(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    setImporting(true);
    setImportResult(null);
    try {
      const res = await fetch('/api/admin/import/excel', {
        method: 'POST',
        body: formData,
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error ?? 'Import Excel gagal.');
        return;
      }
      setImportResult(json);
      toast.success(`Berhasil import ${json.importedCount} anggota.`);
      router.refresh();
    } catch {
      toast.error('Gagal mengunggah file Excel.');
    } finally {
      setImporting(false);
    }
  }

  function copyCredentials(creds: MemberCredentialPayload) {
    navigator.clipboard.writeText(
      `Login Koperasi Sunday\nID: ${creds.memberCode}\nUsername: ${creds.username}\nPassword Sementara: ${creds.tempPassword}`
    );
    toast.success('Kredensial disalin ke clipboard.');
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Daftar Anggota"
        description="Kelola data anggota, generate akun otomatis (nama+urutan), dan reset password portal."
        actions={
          canManage ? (
            <>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  setImportResult(null);
                  setImportOpen(true);
                }}
              >
                <FileUp className="h-4 w-4" />
                <span>Import Excel</span>
              </Button>
              <Button type="button" size="sm" onClick={openCreateDialog}>
                <Plus className="h-4 w-4" />
                <span>Tambah Anggota</span>
              </Button>
            </>
          ) : undefined
        }
      />

      {/* Unified TailAdmin Table 2 Card */}
      <section className="overflow-hidden rounded-2xl border border-border bg-card shadow-xs">
        <div className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div>
            <h2 className="text-base font-bold tracking-tight text-foreground">Data Anggota</h2>
            <p className="text-xs text-muted-foreground">
              Menampilkan {filtered.length} dari {members.length} anggota
            </p>
          </div>

          <div className="flex items-center gap-2.5">
            <div className="relative flex-1 sm:w-64 md:w-72">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Cari nama, username, ID..."
                className="h-10 w-full rounded-xl border border-input bg-transparent pl-10 pr-3.5 text-sm text-foreground placeholder:text-muted-foreground transition focus:border-ring focus:outline-none focus:ring-2 focus:ring-ring/15"
              />
            </div>

            <Popover>
              <PopoverTrigger asChild>
                <button
                  type="button"
                  className={cn(
                    'inline-flex h-10 shrink-0 items-center gap-2 rounded-xl border px-4 text-sm font-medium shadow-2xs transition cursor-pointer',
                    hasActiveFilters
                      ? 'border-sidebar bg-sidebar text-sidebar-foreground'
                      : 'border-input bg-card text-foreground hover:bg-surface-subtle'
                  )}
                >
                  <SlidersHorizontal className="h-4 w-4" />
                  <span>Filter</span>
                </button>
              </PopoverTrigger>
              <PopoverContent align="end" className="w-64 space-y-3 p-3.5">
                <div className="space-y-1.5">
                  <Label>Departemen</Label>
                  <Select value={deptFilter} onValueChange={setDeptFilter}>
                    <SelectTrigger className="h-9">
                      <SelectValue placeholder="Semua Departemen" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">Semua Departemen</SelectItem>
                      {departments.map((d) => (
                        <SelectItem key={d.id} value={d.id}>
                          {d.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label>Status</Label>
                  <Select value={statusFilter} onValueChange={setStatusFilter}>
                    <SelectTrigger className="h-9">
                      <SelectValue placeholder="Semua Status" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">Semua Status</SelectItem>
                      <SelectItem value="active">Aktif</SelectItem>
                      <SelectItem value="inactive">Non-Aktif</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                {hasActiveFilters && (
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    className="w-full"
                    onClick={() => {
                      setDeptFilter('all');
                      setStatusFilter('all');
                    }}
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
              icon={Users}
              title="Belum Ada Anggota yang Cocok"
              description="Tambahkan anggota baru atau ubah kata kunci filter pencarian."
              className="border-0 bg-transparent py-6"
              action={
                canManage ? (
                  <Button type="button" onClick={openCreateDialog}>
                    <Plus className="h-4 w-4" />
                    <span>Tambah Anggota</span>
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
                    <TableHead>Departemen</TableHead>
                    <TableHead>Total Simpanan</TableHead>
                    <TableHead>Pinjaman Aktif</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="sticky right-0 z-10 bg-surface-subtle text-center border-l border-border/70">
                      Aksi
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filtered.map((m) => (
                    <TableRow key={m.id}>
                      <TableCell className="whitespace-nowrap text-sm font-medium text-foreground tabular-nums">
                        {m.member_code}
                      </TableCell>
                      <TableCell className="whitespace-nowrap">
                        <p className="text-sm font-semibold text-foreground">{m.full_name}</p>
                        <p className="text-xs text-muted-foreground">{m.username}</p>
                      </TableCell>
                      <TableCell className="whitespace-nowrap">
                        <p className="text-sm font-medium text-foreground">{m.department_name}</p>
                        <p className="text-xs text-muted-foreground tabular-nums">
                          Gabung {formatTanggal(m.join_date)}
                        </p>
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-sm font-semibold text-foreground tabular-nums">
                        {formatRupiah(m.total_savings)}
                      </TableCell>
                      <TableCell className="whitespace-nowrap tabular-nums">
                        {m.active_loans_count > 0 ? (
                          <div>
                            <p className="text-sm font-semibold text-foreground">
                              {formatRupiah(m.active_loans_total)}
                            </p>
                            <p className="text-xs text-muted-foreground">
                              {m.active_loans_count} pinjaman
                            </p>
                          </div>
                        ) : (
                          <span className="text-xs text-muted-foreground">—</span>
                        )}
                      </TableCell>
                      <TableCell className="whitespace-nowrap">
                        <StatusBadge status={m.status} />
                      </TableCell>
                      <TableCell className="sticky right-0 z-10 border-l border-border/70 bg-card text-center whitespace-nowrap transition-colors group-hover:bg-surface-subtle">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            title="Lihat detail"
                            onClick={() => setDetailMember(m)}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground transition hover:bg-surface-subtle hover:text-foreground cursor-pointer"
                          >
                            <Eye className="h-4 w-4" />
                          </button>
                          {canManage && (
                            <button
                              type="button"
                              title="Edit anggota"
                              onClick={() => openEditDialog(m)}
                              disabled={isPending}
                              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground transition hover:bg-surface-subtle hover:text-foreground cursor-pointer"
                            >
                              <Pencil className="h-4 w-4" />
                            </button>
                          )}
                          {canResetPassword && (
                            <button
                              type="button"
                              title="Reset password user"
                              onClick={() => handleResetPassword(m)}
                              disabled={isPending}
                              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground transition hover:bg-accent hover:text-brand-emphasis cursor-pointer"
                            >
                              <KeyRound className="h-4 w-4" />
                            </button>
                          )}
                          {canManage && (
                            <button
                              type="button"
                              title={m.status === 'active' ? 'Non-aktifkan' : 'Aktifkan kembali'}
                              onClick={() => handleToggleStatus(m)}
                              disabled={isPending}
                              className={cn(
                                'inline-flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground transition cursor-pointer',
                                m.status === 'active'
                                  ? 'hover:bg-status-danger-soft hover:text-status-danger'
                                  : 'hover:bg-status-success-soft hover:text-brand-emphasis'
                              )}
                            >
                              {m.status === 'active' ? (
                                <UserX className="h-4 w-4" />
                              ) : (
                                <UserCheck className="h-4 w-4" />
                              )}
                            </button>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>

            {/* MOBILE LIST VIEW (< md) */}
            <div className="divide-y divide-border/70 border-t border-border/80 md:hidden">
              {filtered.map((m) => (
                <div key={m.id} className="p-4 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-foreground truncate">
                        {m.full_name}
                      </p>
                      <p className="text-xs text-muted-foreground truncate">
                        {m.member_code} · {m.username} · {m.department_name}
                      </p>
                    </div>
                    <StatusBadge status={m.status} className="shrink-0" />
                  </div>

                  <div className="flex items-center justify-between rounded-xl bg-surface-subtle px-3.5 py-2.5 text-xs tabular-nums">
                    <div>
                      <p className="text-muted-foreground">Simpanan</p>
                      <p className="font-bold text-foreground">{formatRupiah(m.total_savings)}</p>
                    </div>
                    <div className="text-right">
                      <p className="text-muted-foreground">Pinjaman Aktif</p>
                      <p className="font-bold text-foreground">
                        {m.active_loans_count > 0 ? formatRupiah(m.active_loans_total) : '—'}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center justify-end gap-1.5">
                    <Button type="button" size="sm" variant="outline" onClick={() => setDetailMember(m)}>
                      Detail
                    </Button>
                    {canResetPassword && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => handleResetPassword(m)}
                        disabled={isPending}
                      >
                        Reset Password
                      </Button>
                    )}
                    {canManage && (
                      <Button
                        type="button"
                        size="sm"
                        variant="dark"
                        onClick={() => openEditDialog(m)}
                        disabled={isPending}
                      >
                        Edit
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </section>

      {/* Dialog Tambah / Edit Anggota */}
      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editingMember ? 'Edit Data Anggota' : 'Tambah Anggota Baru'}</DialogTitle>
            <DialogDescription>
              {editingMember
                ? `Perbarui informasi anggota ${editingMember.member_code} (${editingMember.username}).`
                : 'Username (format nama+urutan) dan password sementara akan dibuat otomatis.'}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSaveMember} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="m-name">Nama Lengkap</Label>
              <Input
                id="m-name"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Contoh: Budi Santoso"
                required
                disabled={isPending}
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-2">
                <Label>Departemen</Label>
                <Select value={departmentId} onValueChange={setDepartmentId} disabled={isPending}>
                  <SelectTrigger>
                    <SelectValue placeholder="Pilih departemen" />
                  </SelectTrigger>
                  <SelectContent>
                    {departments.map((d) => (
                      <SelectItem key={d.id} value={d.id}>
                        {d.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Tanggal Bergabung</Label>
                <DatePicker value={joinDate} onChange={setJoinDate} disabled={isPending} />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="m-wa">No. WhatsApp (Opsional)</Label>
                <Input
                  id="m-wa"
                  value={whatsapp}
                  onChange={(e) => setWhatsapp(e.target.value)}
                  placeholder="081234567890"
                  disabled={isPending}
                  className="tabular-nums"
                />
              </div>
              {!editingMember && (
                <div className="space-y-2">
                  <Label htmlFor="m-savings">Simpanan Pokok Awal</Label>
                  <CurrencyInput
                    id="m-savings"
                    value={initialSavings}
                    onValueChange={setInitialSavings}
                    disabled={isPending}
                  />
                </div>
              )}
            </div>

            <div className="space-y-2">
              <Label htmlFor="m-notes">Catatan (Opsional)</Label>
              <Textarea
                id="m-notes"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                disabled={isPending}
              />
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setFormOpen(false)}
                disabled={isPending}
              >
                Batal
              </Button>
              <Button type="submit" disabled={isPending}>
                {isPending && <Loader2 className="h-4 w-4 animate-spin" />}
                <span>{editingMember ? 'Simpan Perubahan' : 'Buat Anggota & Akun'}</span>
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Dialog Detail Anggota */}
      <Dialog open={Boolean(detailMember)} onOpenChange={(o) => !o && setDetailMember(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{detailMember?.full_name}</DialogTitle>
            <DialogDescription>
              {detailMember?.member_code} · Username: {detailMember?.username}
            </DialogDescription>
          </DialogHeader>
          {detailMember && (
            <div className="space-y-3 text-sm">
              <div className="grid grid-cols-2 gap-3 rounded-xl bg-surface-subtle p-3.5 text-xs">
                <div>
                  <p className="text-muted-foreground">Departemen</p>
                  <p className="font-bold mt-0.5">{detailMember.department_name}</p>
                </div>
                <div>
                  <p className="text-muted-foreground">Tanggal Gabung</p>
                  <p className="font-bold mt-0.5 tabular-nums">
                    {formatTanggal(detailMember.join_date, true)}
                  </p>
                </div>
                <div>
                  <p className="text-muted-foreground">No. WhatsApp</p>
                  <p className="font-bold mt-0.5 tabular-nums">
                    {detailMember.whatsapp_number || '-'}
                  </p>
                </div>
                <div>
                  <p className="text-muted-foreground">Total Simpanan</p>
                  <p className="font-extrabold mt-0.5 tabular-nums text-brand-emphasis">
                    {formatRupiah(detailMember.total_savings)}
                  </p>
                </div>
              </div>

              <div className="rounded-xl border border-border p-3.5 text-xs space-y-1">
                <div className="flex items-center gap-1.5 font-bold text-foreground">
                  <Building2 className="h-3.5 w-3.5" />
                  <span>Rekening Bank Pencairan</span>
                </div>
                {detailMember.bank_account ? (
                  <p className="text-muted-foreground tabular-nums">
                    {detailMember.bank_account.bank_name} ·{' '}
                    {detailMember.bank_account.account_number} (a.n.{' '}
                    {detailMember.bank_account.account_holder_name})
                  </p>
                ) : (
                  <p className="text-muted-foreground">Anggota belum mengisi rekening bank.</p>
                )}
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Dialog Kredensial 1x */}
      <Dialog
        open={Boolean(credentialsModal)}
        onOpenChange={(o) => !o && setCredentialsModal(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Kredensial Login Portal Anggota</DialogTitle>
            <DialogDescription>
              Salin dan berikan kepada anggota. Password sementara ini hanya ditampilkan satu kali.
            </DialogDescription>
          </DialogHeader>
          {credentialsModal && (
            <div className="space-y-4">
              <div className="rounded-2xl border border-border bg-surface-subtle p-4 space-y-2 text-sm">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">ID Anggota</span>
                  <span className="font-bold tabular-nums">{credentialsModal.memberCode}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Username</span>
                  <span className="font-extrabold">{credentialsModal.username}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Password Sementara</span>
                  <span className="font-extrabold font-mono text-brand-emphasis">
                    {credentialsModal.tempPassword}
                  </span>
                </div>
              </div>
              <DialogFooter>
                <Button
                  type="button"
                  variant="dark"
                  className="w-full"
                  onClick={() => copyCredentials(credentialsModal)}
                >
                  <Copy className="h-4 w-4" />
                  <span>Salin Kredensial</span>
                </Button>
              </DialogFooter>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Dialog Import Excel */}
      <Dialog open={importOpen} onOpenChange={setImportOpen}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle>Import Anggota dari Excel (.xlsx)</DialogTitle>
            <DialogDescription>
              Baris pertama file wajib berisi kolom <strong>Nama</strong> (opsional: Departemen,
              Tanggal Gabung, WhatsApp, Simpanan Pokok). Akun login dibuat otomatis.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleImportUpload} className="space-y-4">
            <Input type="file" name="file" accept=".xlsx" required disabled={importing} />
            <Button type="submit" disabled={importing} className="w-full">
              {importing ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Memproses Excel...</span>
                </>
              ) : (
                <>
                  <FileUp className="h-4 w-4" />
                  <span>Unggah & Import Sekarang</span>
                </>
              )}
            </Button>
          </form>

          {importResult && (
            <div className="space-y-3 pt-2">
              <Alert variant="success">
                <AlertDescription>
                  Selesai: <strong>{importResult.importedCount}</strong> anggota diimpor,{' '}
                  <strong>{importResult.skippedCount}</strong> dilewati.
                </AlertDescription>
              </Alert>
              {importResult.imported.length > 0 && (
                <div className="max-h-48 overflow-y-auto rounded-xl border border-border p-3 text-xs space-y-1.5">
                  <p className="font-bold">Daftar Akun Baru (Salin untuk Dibagikan):</p>
                  {importResult.imported.map((item) => (
                    <div key={item.username} className="flex justify-between font-mono">
                      <span>
                        {item.fullName} ({item.username})
                      </span>
                      <span className="font-bold">{item.tempPassword}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
