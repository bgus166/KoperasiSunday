'use client';

import { useState, useTransition } from 'react';
import { toast } from 'sonner';
import {
  Copy,
  History,
  KeyRound,
  Loader2,
  Plus,
  Save,
  Settings,
  Shield,
  UserPlus,
} from 'lucide-react';
import type {
  AdminPermission,
  AdminRole,
  AdminUser,
  CooperativeSettingsMap,
  Department,
} from '@/types/database';
import {
  createAdminUserAction,
  createCustomRoleAction,
  createDepartmentAction,
  resetAdminPasswordAction,
  toggleDepartmentAction,
  updateAdminUserAction,
  updateCooperativeSettingsAction,
  updateRolePermissionsAction,
} from '@/features/admin/actions/settings';
import { PageHeader } from '@/components/shared/PageHeader';
import { CurrencyInput } from '@/components/shared/CurrencyInput';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import { Badge } from '@/components/ui/badge';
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

const PERMISSION_CATALOG: Array<{ code: AdminPermission; label: string }> = [
  { code: 'dashboard.view', label: 'Lihat Dashboard' },
  { code: 'members.view', label: 'Lihat Anggota' },
  { code: 'members.manage', label: 'Kelola Anggota & Import' },
  { code: 'members.reset_password', label: 'Reset Password User' },
  { code: 'applications.view', label: 'Lihat Pengajuan' },
  { code: 'applications.approve', label: 'Approve / Reject Pengajuan' },
  { code: 'applications.transfer', label: 'Tandai Sudah Ditransfer' },
  { code: 'loans.view', label: 'Lihat Daftar Pinjaman' },
  { code: 'payroll.view', label: 'Lihat Potongan Gaji (HRD)' },
  { code: 'payroll.finalize', label: 'Generate & Finalisasi Gaji' },
  { code: 'reports.export', label: 'Export Excel & PDF' },
  { code: 'settings.manage', label: 'Ubah Parameter & Departemen' },
  { code: 'roles.manage', label: 'Kelola Pengurus & Role' },
];

type AdminUserWithRole = AdminUser & { role_name: string; role_code: string };

interface ActivityLogRow {
  id: string;
  actor_role: string;
  action: string;
  entity_type: string;
  summary: string;
  created_at: string;
}

export function AdminSettingsClient({
  settings,
  departments,
  roles,
  adminUsers,
  activityLogs,
  canManageSettings,
  canManageRoles,
}: {
  settings: CooperativeSettingsMap;
  departments: Department[];
  roles: AdminRole[];
  adminUsers: AdminUserWithRole[];
  activityLogs: ActivityLogRow[];
  canManageSettings: boolean;
  canManageRoles: boolean;
}) {
  const [isPending, startTransition] = useTransition();

  // Form Parameter Koperasi
  const [coopName, setCoopName] = useState(settings.cooperative_name);
  const [interestPct, setInterestPct] = useState(String(settings.loan_interest_rate_pct));
  const [mandatorySavings, setMandatorySavings] = useState(settings.monthly_mandatory_savings);
  const [principalSavings, setPrincipalSavings] = useState(settings.principal_savings_default);
  const [maxLoanAmount, setMaxLoanAmount] = useState(settings.max_loan_amount);
  const [tenorsText, setTenorsText] = useState(settings.available_tenors.join(', '));
  const [newDeptName, setNewDeptName] = useState('');

  // State Permission Matrix lokal per role
  const [rolePermState, setRolePermState] = useState<Record<string, AdminPermission[]>>(() => {
    const map: Record<string, AdminPermission[]> = {};
    for (const r of roles) map[r.id] = [...r.permissions];
    return map;
  });

  // Dialog Tambah Pengurus
  const [addAdminOpen, setAddAdminOpen] = useState(false);
  const [newAdminName, setNewAdminName] = useState('');
  const [newAdminUsername, setNewAdminUsername] = useState('');
  const [newAdminRoleId, setNewAdminRoleId] = useState(roles[0]?.id ?? '');

  // Dialog Tambah Custom Role
  const [addRoleOpen, setAddRoleOpen] = useState(false);
  const [newRoleName, setNewRoleName] = useState('');
  const [newRoleDesc, setNewRoleDesc] = useState('');

  // Dialog Kredensial Pengurus 1x
  const [adminCreds, setAdminCreds] = useState<{ username: string; tempPassword: string } | null>(
    null
  );

  function handleSaveSettings(e: React.FormEvent) {
    e.preventDefault();
    startTransition(async () => {
      const res = await updateCooperativeSettingsAction({
        cooperativeName: coopName,
        loanInterestRatePct: Number.parseFloat(interestPct) || 0,
        monthlyMandatorySavings: mandatorySavings,
        principalSavingsDefault: principalSavings,
        maxLoanAmount,
        availableTenorsText: tenorsText,
      });
      if (res.ok) toast.success(res.message);
      else toast.error(res.message);
    });
  }

  function handleAddDept(e: React.FormEvent) {
    e.preventDefault();
    startTransition(async () => {
      const res = await createDepartmentAction(newDeptName);
      if (res.ok) {
        toast.success(res.message);
        setNewDeptName('');
      } else {
        toast.error(res.message);
      }
    });
  }

  function togglePerm(roleId: string, perm: AdminPermission) {
    setRolePermState((prev) => {
      const current = prev[roleId] ?? [];
      const exists = current.includes(perm);
      return {
        ...prev,
        [roleId]: exists ? current.filter((p) => p !== perm) : [...current, perm],
      };
    });
  }

  function handleSaveRolePermissions(roleId: string) {
    startTransition(async () => {
      const res = await updateRolePermissionsAction(roleId, rolePermState[roleId] ?? []);
      if (res.ok) toast.success(res.message);
      else toast.error(res.message);
    });
  }

  function handleCreateAdmin(e: React.FormEvent) {
    e.preventDefault();
    startTransition(async () => {
      const res = await createAdminUserAction({
        fullName: newAdminName,
        username: newAdminUsername,
        roleId: newAdminRoleId,
      });
      if (res.ok) {
        toast.success(res.message);
        setAddAdminOpen(false);
        setNewAdminName('');
        setNewAdminUsername('');
        if (res.credentials) setAdminCreds(res.credentials);
      } else {
        toast.error(res.message);
      }
    });
  }

  function handleCreateCustomRole(e: React.FormEvent) {
    e.preventDefault();
    startTransition(async () => {
      const res = await createCustomRoleAction({
        name: newRoleName,
        description: newRoleDesc,
        permissions: ['dashboard.view'],
      });
      if (res.ok) {
        toast.success(res.message);
        setAddRoleOpen(false);
        setNewRoleName('');
        setNewRoleDesc('');
      } else {
        toast.error(res.message);
      }
    });
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Setting & Audit"
        description="Atur suku bunga pinjaman, iuran bulanan, departemen, hak akses role pengurus, dan log aktivitas."
      />

      <Tabs defaultValue={canManageSettings ? 'parameters' : 'rbac'}>
        <TabsList>
          {canManageSettings && (
            <TabsTrigger value="parameters" className="gap-1.5">
              <Settings className="h-3.5 w-3.5" />
              <span>Parameter & Departemen</span>
            </TabsTrigger>
          )}
          {canManageRoles && (
            <TabsTrigger value="rbac" className="gap-1.5">
              <Shield className="h-3.5 w-3.5" />
              <span>Pengurus & Hak Akses</span>
            </TabsTrigger>
          )}
          <TabsTrigger value="audit" className="gap-1.5">
            <History className="h-3.5 w-3.5" />
            <span>Activity Log</span>
          </TabsTrigger>
        </TabsList>

        {/* TAB 1: Parameter Koperasi & Master Departemen */}
        {canManageSettings && (
          <TabsContent value="parameters" className="space-y-6">
            <div className="grid gap-6 lg:grid-cols-2">
              <Card>
                <CardHeader>
                  <CardTitle>Parameter Pinjaman & Simpanan</CardTitle>
                  <CardDescription>
                    Seluruh perubahan langsung berlaku pada simulasi Portal User dan draft potongan gaji berikutnya.
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <form onSubmit={handleSaveSettings} className="space-y-4">
                    <div className="space-y-2">
                      <Label htmlFor="set-name">Nama Koperasi</Label>
                      <Input
                        id="set-name"
                        value={coopName}
                        onChange={(e) => setCoopName(e.target.value)}
                        disabled={isPending}
                      />
                    </div>

                    <div className="grid gap-3 sm:grid-cols-2">
                      <div className="space-y-2">
                        <Label htmlFor="set-interest">Bunga Flat per Pinjaman (%)</Label>
                        <Input
                          id="set-interest"
                          type="number"
                          step="0.1"
                          min="0"
                          max="100"
                          value={interestPct}
                          onChange={(e) => setInterestPct(e.target.value)}
                          disabled={isPending}
                          className="tabular-nums"
                        />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="set-tenors">Pilihan Tenor (Bulan, pisah koma)</Label>
                        <Input
                          id="set-tenors"
                          value={tenorsText}
                          onChange={(e) => setTenorsText(e.target.value)}
                          placeholder="3, 6, 10, 12"
                          disabled={isPending}
                          className="tabular-nums"
                        />
                      </div>
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="set-max-loan">Batas Maksimal Pinjaman</Label>
                      <CurrencyInput
                        id="set-max-loan"
                        value={maxLoanAmount}
                        onValueChange={setMaxLoanAmount}
                        disabled={isPending}
                      />
                    </div>

                    <div className="grid gap-3 sm:grid-cols-2">
                      <div className="space-y-2">
                        <Label htmlFor="set-mandatory">Iuran Wajib / Bulan</Label>
                        <CurrencyInput
                          id="set-mandatory"
                          value={mandatorySavings}
                          onValueChange={setMandatorySavings}
                          disabled={isPending}
                        />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="set-principal">Simpanan Pokok Default</Label>
                        <CurrencyInput
                          id="set-principal"
                          value={principalSavings}
                          onValueChange={setPrincipalSavings}
                          disabled={isPending}
                        />
                      </div>
                    </div>

                    <Button type="submit" disabled={isPending}>
                      {isPending ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Save className="h-4 w-4" />
                      )}
                      <span>Simpan Parameter Koperasi</span>
                    </Button>
                  </form>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle>Master Departemen</CardTitle>
                  <CardDescription>
                    Daftar departemen untuk pilihan saat pendaftaran anggota dan pengelompokan laporan.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <form onSubmit={handleAddDept} className="flex gap-2">
                    <Input
                      value={newDeptName}
                      onChange={(e) => setNewDeptName(e.target.value)}
                      placeholder="Nama departemen baru (cth: Finance)"
                      disabled={isPending}
                    />
                    <Button type="submit" variant="dark" disabled={isPending || !newDeptName.trim()}>
                      <Plus className="h-4 w-4" />
                      <span>Tambah</span>
                    </Button>
                  </form>

                  <div className="divide-y divide-border rounded-xl border border-border">
                    {departments.map((d) => (
                      <div
                        key={d.id}
                        className="flex items-center justify-between px-3.5 py-2.5 text-sm"
                      >
                        <span className="font-semibold text-foreground">{d.name}</span>
                        <div className="flex items-center gap-2">
                          <StatusBadge status={d.is_active ? 'active' : 'inactive'} />
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            disabled={isPending}
                            onClick={() =>
                              startTransition(async () => {
                                const res = await toggleDepartmentAction(d.id, !d.is_active);
                                if (res.ok) toast.success(res.message);
                                else toast.error(res.message);
                              })
                            }
                          >
                            {d.is_active ? 'Non-aktifkan' : 'Aktifkan'}
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>
            </div>
          </TabsContent>
        )}

        {/* TAB 2: Pengurus & Permission Matrix */}
        {canManageRoles && (
          <TabsContent value="rbac" className="space-y-6">
            {/* Daftar User Pengurus */}
            <Card className="overflow-hidden">
              <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <CardTitle>Akun Pengurus & HRD</CardTitle>
                  <CardDescription>
                    Atur siapa saja yang bisa login ke Dashboard Pengurus dan tentukan role-nya.
                  </CardDescription>
                </div>
                <Button type="button" size="sm" onClick={() => setAddAdminOpen(true)}>
                  <UserPlus className="h-4 w-4" />
                  <span>Tambah Pengurus</span>
                </Button>
              </CardHeader>
              <CardContent className="p-0">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Nama & Username</TableHead>
                      <TableHead>Role</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead className="text-right">Aksi</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {adminUsers.map((u) => (
                      <TableRow key={u.id}>
                        <TableCell className="whitespace-nowrap">
                          <p className="text-sm font-semibold text-foreground">{u.full_name}</p>
                          <p className="text-xs text-muted-foreground">{u.username}</p>
                        </TableCell>
                        <TableCell>
                          <Select
                            value={u.role_id}
                            disabled={isPending}
                            onValueChange={(nextRoleId) =>
                              startTransition(async () => {
                                const res = await updateAdminUserAction({
                                  id: u.id,
                                  roleId: nextRoleId,
                                  status: u.status,
                                });
                                if (res.ok) toast.success(res.message);
                                else toast.error(res.message);
                              })
                            }
                          >
                            <SelectTrigger className="w-48 h-9">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              {roles.map((r) => (
                                <SelectItem key={r.id} value={r.id}>
                                  {r.name}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </TableCell>
                        <TableCell>
                          <StatusBadge status={u.status} />
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              disabled={isPending}
                              onClick={() =>
                                startTransition(async () => {
                                  const res = await resetAdminPasswordAction(u.id);
                                  if (res.ok) {
                                    toast.success(res.message);
                                    if (res.credentials) setAdminCreds(res.credentials);
                                  } else {
                                    toast.error(res.message);
                                  }
                                })
                              }
                            >
                              <KeyRound className="h-3.5 w-3.5" />
                              <span>Reset Password</span>
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              disabled={isPending}
                              onClick={() =>
                                startTransition(async () => {
                                  const res = await updateAdminUserAction({
                                    id: u.id,
                                    roleId: u.role_id,
                                    status: u.status === 'active' ? 'inactive' : 'active',
                                  });
                                  if (res.ok) toast.success(res.message);
                                  else toast.error(res.message);
                                })
                              }
                            >
                              {u.status === 'active' ? 'Non-aktifkan' : 'Aktifkan'}
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>

            {/* Permission Matrix */}
            <Card className="overflow-hidden">
              <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <CardTitle>Matriks Hak Akses (RBAC Permission Matrix)</CardTitle>
                  <CardDescription>
                    Sesuaikan centang izin untuk tiap role, lalu klik Simpan pada kolom role tersebut.
                  </CardDescription>
                </div>
                <Button type="button" variant="outline" size="sm" onClick={() => setAddRoleOpen(true)}>
                  <Plus className="h-4 w-4" />
                  <span>Tambah Role Custom</span>
                </Button>
              </CardHeader>
              <CardContent className="p-0">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="min-w-[220px]">Hak Akses / Modul</TableHead>
                      {roles.map((r) => (
                        <TableHead key={r.id} className="text-center min-w-[130px]">
                          <div className="space-y-1.5 py-1">
                            <p className="text-foreground font-extrabold normal-case text-xs">
                              {r.name}
                            </p>
                            <Button
                              type="button"
                              size="sm"
                              variant="dark"
                              className="h-7 px-2.5 text-[11px]"
                              disabled={isPending}
                              onClick={() => handleSaveRolePermissions(r.id)}
                            >
                              Simpan
                            </Button>
                          </div>
                        </TableHead>
                      ))}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {PERMISSION_CATALOG.map((permItem) => (
                      <TableRow key={permItem.code}>
                        <TableCell>
                          <p className="text-xs font-bold text-foreground">{permItem.label}</p>
                          <p className="text-[11px] font-mono text-muted-foreground">
                            {permItem.code}
                          </p>
                        </TableCell>
                        {roles.map((role) => {
                          const checked = (rolePermState[role.id] ?? []).includes(permItem.code);
                          const lockedSuper =
                            role.code === 'super_admin' &&
                            (permItem.code === 'roles.manage' ||
                              permItem.code === 'settings.manage' ||
                              permItem.code === 'dashboard.view');

                          return (
                            <TableCell key={`${role.id}-${permItem.code}`} className="text-center">
                              <div className="flex justify-center">
                                <Checkbox
                                  checked={checked}
                                  disabled={lockedSuper || isPending}
                                  onCheckedChange={() => togglePerm(role.id, permItem.code)}
                                />
                              </div>
                            </TableCell>
                          );
                        })}
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </TabsContent>
        )}

        {/* TAB 3: Activity Log */}
        <TabsContent value="audit">
          <Card className="overflow-hidden">
            <CardHeader>
              <CardTitle>Activity Log (Audit Trail)</CardTitle>
              <CardDescription>
                50 riwayat aksi terbaru dari seluruh pengurus koperasi.
              </CardDescription>
            </CardHeader>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Waktu</TableHead>
                    <TableHead>Pengurus & Role</TableHead>
                    <TableHead>Aksi</TableHead>
                    <TableHead>Ringkasan</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {activityLogs.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={4} className="text-center text-xs text-muted-foreground py-8">
                        Belum ada catatan aktivitas pengurus.
                      </TableCell>
                    </TableRow>
                  ) : (
                    activityLogs.map((log) => (
                      <TableRow key={log.id}>
                        <TableCell className="text-xs tabular-nums text-muted-foreground whitespace-nowrap">
                          {new Date(log.created_at).toLocaleString('id-ID')}
                        </TableCell>
                        <TableCell className="text-xs font-semibold">{log.actor_role}</TableCell>
                        <TableCell>
                          <Badge variant="outline" className="font-mono text-[10px]">
                            {log.action}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-xs text-foreground">{log.summary}</TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Dialog Tambah Pengurus */}
      <Dialog open={addAdminOpen} onOpenChange={setAddAdminOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Tambah Akun Pengurus / HRD</DialogTitle>
            <DialogDescription>
              Password sementara akan dibuat otomatis dan tampil satu kali setelah disimpan.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreateAdmin} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="adm-name">Nama Lengkap</Label>
              <Input
                id="adm-name"
                value={newAdminName}
                onChange={(e) => setNewAdminName(e.target.value)}
                placeholder="Contoh: Ibu Rina (HRD)"
                required
                disabled={isPending}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="adm-user">Username Login</Label>
              <Input
                id="adm-user"
                value={newAdminUsername}
                onChange={(e) => setNewAdminUsername(e.target.value.toLowerCase())}
                placeholder="Contoh: rina.hrd"
                required
                disabled={isPending}
              />
            </div>
            <div className="space-y-2">
              <Label>Role Hak Akses</Label>
              <Select value={newAdminRoleId} onValueChange={setNewAdminRoleId} disabled={isPending}>
                <SelectTrigger>
                  <SelectValue placeholder="Pilih role" />
                </SelectTrigger>
                <SelectContent>
                  {roles.map((r) => (
                    <SelectItem key={r.id} value={r.id}>
                      {r.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setAddAdminOpen(false)}>
                Batal
              </Button>
              <Button type="submit" disabled={isPending}>
                {isPending && <Loader2 className="h-4 w-4 animate-spin" />}
                <span>Buat Akun Pengurus</span>
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Dialog Tambah Role Custom */}
      <Dialog open={addRoleOpen} onOpenChange={setAddRoleOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Tambah Role Custom</DialogTitle>
            <DialogDescription>
              Setelah dibuat, atur centang hak aksesnya langsung pada Matriks Hak Akses.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreateCustomRole} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="role-name">Nama Role</Label>
              <Input
                id="role-name"
                value={newRoleName}
                onChange={(e) => setNewRoleName(e.target.value)}
                placeholder="Contoh: Pengawas Internal"
                required
                disabled={isPending}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="role-desc">Deskripsi (Opsional)</Label>
              <Input
                id="role-desc"
                value={newRoleDesc}
                onChange={(e) => setNewRoleDesc(e.target.value)}
                placeholder="Ringkasan tugas role ini"
                disabled={isPending}
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setAddRoleOpen(false)}>
                Batal
              </Button>
              <Button type="submit" disabled={isPending}>
                {isPending && <Loader2 className="h-4 w-4 animate-spin" />}
                <span>Buat Role</span>
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Dialog Kredensial Pengurus 1x */}
      <Dialog open={Boolean(adminCreds)} onOpenChange={(o) => !o && setAdminCreds(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Kredensial Login Pengurus</DialogTitle>
            <DialogDescription>
              Salin kredensial berikut. Password sementara hanya ditampilkan satu kali.
            </DialogDescription>
          </DialogHeader>
          {adminCreds && (
            <div className="space-y-4">
              <div className="rounded-2xl border border-border bg-surface-subtle p-4 space-y-2 text-sm">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Username</span>
                  <span className="font-extrabold">{adminCreds.username}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Password Sementara</span>
                  <span className="font-extrabold font-mono text-brand-emphasis">
                    {adminCreds.tempPassword}
                  </span>
                </div>
              </div>
              <Button
                type="button"
                variant="dark"
                className="w-full"
                onClick={() => {
                  navigator.clipboard.writeText(
                    `Dashboard Pengurus Koperasi Sunday\nUsername: ${adminCreds.username}\nPassword: ${adminCreds.tempPassword}`
                  );
                  toast.success('Kredensial disalin ke clipboard.');
                }}
              >
                <Copy className="h-4 w-4" />
                <span>Salin Kredensial</span>
              </Button>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
