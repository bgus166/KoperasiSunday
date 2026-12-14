import React, { useEffect, useState } from 'react';
import { toast } from 'sonner';
import {
  Save,
  Database,
  Shield,
  Activity,
  Download,
  RefreshCw,
  UserPlus,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import type {
  ActivityLogEntry,
  CooperativeSettings,
  DatabaseStatus,
  RepaymentRule,
  UserAccount,
} from '../../../shared/types';
import { formatDateTimeDisplay } from '../../../shared/formatters';
import { apiFetch } from '@/lib/api';
import { useTableSort } from '@/hooks/useTableSort';
import { useI18n } from '@/lib/i18n';
import type { AuthUser } from '@/components/LoginView';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Separator } from '@/components/ui/separator';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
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
  SortableTableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';

export function SettingsPage({
  user,
  settings,
  dbStatus,
  onSettingsUpdated,
  onRefreshDbStatus,
}: {
  user: AuthUser;
  settings: CooperativeSettings | null;
  dbStatus: DatabaseStatus | null;
  onSettingsUpdated: (s: CooperativeSettings) => void;
  onRefreshDbStatus: () => void;
}) {
  const { lang, t, statusLabel } = useI18n();
  const [subTab, setSubTab] = useState<string>(user.role === 'admin' ? 'policy' : 'audit');
  const [form, setForm] = useState<CooperativeSettings | null>(settings);
  const [deptText, setDeptText] = useState('');
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  const [users, setUsers] = useState<UserAccount[]>([]);
  const [newUser, setNewUser] = useState({
    username: '',
    full_name: '',
    role: 'clerk' as 'admin' | 'clerk',
    password: '',
  });
  const [logs, setLogs] = useState<ActivityLogEntry[]>([]);

  useEffect(() => {
    if (settings) {
      setForm(settings);
      setDeptText(settings.payroll_departments.join('\n'));
    }
  }, [settings]);

  async function loadAuditAndUsers() {
    try {
      const logRes = await apiFetch<{ logs: ActivityLogEntry[] }>('/api/activity-log?limit=150');
      setLogs(logRes.logs);
      if (user.role === 'admin') {
        const uRes = await apiFetch<{ users: UserAccount[] }>('/api/users');
        setUsers(uRes.users);
      }
    } catch {
      // ignore
    }
  }

  useEffect(() => {
    void loadAuditAndUsers();
  }, [user.role]);

  async function handleSaveSettings(e: React.FormEvent) {
    e.preventDefault();
    if (!form) return;
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const depts = deptText
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean);
      const payload: CooperativeSettings = {
        ...form,
        payroll_departments: depts.length > 0 ? depts : ['Manajemen'],
      };
      const res = await apiFetch<{ settings: CooperativeSettings }>('/api/settings', {
        method: 'PUT',
        body: JSON.stringify(payload),
      });
      onSettingsUpdated(res.settings);
      const okMsg =
        lang === 'id'
          ? 'Pengaturan koperasi tersimpan ke tab Settings di Spreadsheet Database.'
          : 'Cooperative settings saved to the Spreadsheet Database Settings tab.';
      setNotice(okMsg);
      toast.success(lang === 'id' ? 'Pengaturan berhasil disimpan' : 'Settings saved', {
        description: okMsg,
      });
      await loadAuditAndUsers();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to save settings';
      setError(msg);
      toast.error(lang === 'id' ? 'Gagal menyimpan pengaturan' : 'Failed to save settings', {
        description: msg,
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleVerifySchema() {
    setError('');
    setNotice('');
    try {
      await apiFetch('/api/database/init', { method: 'POST' });
      onRefreshDbStatus();
      const okMsg =
        lang === 'id'
          ? 'Seluruh tab dan header baku spreadsheet terverifikasi.'
          : 'Verified all required spreadsheet tabs and fixed headers.';
      setNotice(okMsg);
      toast.success(
        lang === 'id' ? 'Skema Google Sheets terverifikasi' : 'Spreadsheet schema verified',
        { description: okMsg }
      );
      await loadAuditAndUsers();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to verify spreadsheet schema';
      setError(msg);
      toast.error(
        lang === 'id' ? 'Gagal memverifikasi skema spreadsheet' : 'Schema verification failed',
        { description: msg }
      );
    }
  }

  async function handleCreateUser(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setNotice('');
    try {
      const createdUsername = newUser.username;
      const createdRole = newUser.role;
      await apiFetch('/api/users', {
        method: 'POST',
        body: JSON.stringify(newUser),
      });
      setNewUser({ username: '', full_name: '', role: 'clerk', password: '' });
      setNotice(lang === 'id' ? 'Akun pengguna berhasil dibuat.' : 'User account created.');
      toast.success(lang === 'id' ? 'Akun pengguna berhasil dibuat' : 'User account created', {
        description: `@${createdUsername} (${createdRole})`,
      });
      await loadAuditAndUsers();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to create user';
      setError(msg);
      toast.error(lang === 'id' ? 'Gagal membuat akun pengguna' : 'Failed to create user', {
        description: msg,
      });
    }
  }

  async function handleToggleUserStatus(u: UserAccount) {
    const nextStatus = u.status === 'active' ? 'inactive' : 'active';
    try {
      await apiFetch(`/api/users/${encodeURIComponent(u.user_id)}`, {
        method: 'PUT',
        body: JSON.stringify({ status: nextStatus }),
      });
      toast.success(
        nextStatus === 'active'
          ? lang === 'id'
            ? 'Akun pengguna diaktifkan'
            : 'User account activated'
          : lang === 'id'
          ? 'Akun pengguna dinonaktifkan'
          : 'User account deactivated',
        { description: `${u.full_name} (@${u.username})` }
      );
      await loadAuditAndUsers();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to update user';
      setError(msg);
      toast.error(lang === 'id' ? 'Gagal mengubah status pengguna' : 'Failed to update user', {
        description: msg,
      });
    }
  }

  const { sortedItems: sortedLogs, sort: logSort, toggleSort: toggleLogSort } = useTableSort(logs, {
    timestamp: (l) => l.timestamp,
    user: (l) => l.user,
    action: (l) => l.action,
    entity: (l) => `${l.entity}|${l.record_id}`,
    change_summary: (l) => l.change_summary,
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-foreground">{t('settingsTitle')}</h1>
        <p className="text-sm text-muted-foreground mt-0.5">{t('settingsDesc')}</p>
      </div>

      {notice && (
        <Alert variant="success">
          <CheckCircle2 />
          <AlertDescription className="font-semibold">{notice}</AlertDescription>
        </Alert>
      )}
      {error && (
        <Alert variant="destructive">
          <AlertCircle />
          <AlertDescription className="font-semibold">{error}</AlertDescription>
        </Alert>
      )}

      <Tabs value={subTab} onValueChange={setSubTab}>
        <TabsList>
          {user.role === 'admin' && <TabsTrigger value="policy">{t('tabPolicy')}</TabsTrigger>}
          <TabsTrigger value="database">{t('tabDatabase')}</TabsTrigger>
          {user.role === 'admin' && <TabsTrigger value="users">{t('tabUsers')}</TabsTrigger>}
          <TabsTrigger value="audit">
            {t('tabAudit')} ({logs.length})
          </TabsTrigger>
        </TabsList>

        {user.role === 'admin' && form && (
          <TabsContent value="policy">
            <Card className="p-6">
              <form onSubmit={handleSaveSettings} className="space-y-6">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                  <div className="space-y-1.5">
                    <Label htmlFor="s-name">{t('coopDisplayName')}</Label>
                    <Input
                      id="s-name"
                      type="text"
                      required
                      value={form.cooperative_name}
                      onChange={(e) => setForm({ ...form, cooperative_name: e.target.value })}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="s-near">{t('nearingThresholdLabel')}</Label>
                    <Input
                      id="s-near"
                      type="number"
                      min={1}
                      max={24}
                      value={form.nearing_completion_threshold}
                      onChange={(e) =>
                        setForm({ ...form, nearing_completion_threshold: Number(e.target.value) })
                      }
                      className="tabular-nums"
                    />
                  </div>
                </div>

                <Separator />

                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                  <div className="space-y-1.5">
                    <Label htmlFor="s-ps">{t('configPrincipalLabel')}</Label>
                    <Input
                      id="s-ps"
                      type="number"
                      min={0}
                      value={form.principal_savings_default}
                      onChange={(e) =>
                        setForm({ ...form, principal_savings_default: Number(e.target.value) })
                      }
                      className="tabular-nums"
                    />
                    <p className="text-[11px] text-muted-foreground">{t('configPrincipalHint')}</p>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="s-ms">{t('configMandatoryLabel')}</Label>
                    <Input
                      id="s-ms"
                      type="number"
                      min={0}
                      value={form.mandatory_savings_default}
                      onChange={(e) =>
                        setForm({ ...form, mandatory_savings_default: Number(e.target.value) })
                      }
                      className="tabular-nums"
                    />
                  </div>
                </div>

                <Separator />

                <div className="space-y-4">
                  <h3 className="text-sm font-bold text-foreground">{t('loanRuleSectionTitle')}</h3>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div className="space-y-1.5">
                      <Label>{t('defaultCalcRuleLabel')}</Label>
                      <Select
                        value={form.loan_calculation_rule}
                        onValueChange={(val) =>
                          setForm({ ...form, loan_calculation_rule: val as RepaymentRule })
                        }
                      >
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="unspecified">{t('ruleUnspecified')}</SelectItem>
                          <SelectItem value="principal_only">{t('rulePrincipalOnly')}</SelectItem>
                          <SelectItem value="flat_interest">{t('ruleFlatInterest')}</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="s-rate">{t('flatRateLabel')}</Label>
                      <Input
                        id="s-rate"
                        type="number"
                        step="0.01"
                        min={0}
                        value={form.loan_interest_rate_pct ?? ''}
                        onChange={(e) =>
                          setForm({
                            ...form,
                            loan_interest_rate_pct:
                              e.target.value === '' ? null : Number(e.target.value),
                          })
                        }
                        className="tabular-nums"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="s-fee">{t('flatFeeLabel')}</Label>
                      <Input
                        id="s-fee"
                        type="number"
                        min={0}
                        value={form.loan_admin_fee_flat ?? ''}
                        onChange={(e) =>
                          setForm({
                            ...form,
                            loan_admin_fee_flat:
                              e.target.value === '' ? null : Number(e.target.value),
                          })
                        }
                        className="tabular-nums"
                      />
                    </div>
                  </div>
                </div>

                <Separator />

                <div className="space-y-1.5">
                  <Label htmlFor="s-depts">{t('deptsListLabel')}</Label>
                  <Textarea
                    id="s-depts"
                    rows={6}
                    value={deptText}
                    onChange={(e) => setDeptText(e.target.value)}
                    className="font-mono"
                  />
                </div>

                <div className="flex justify-end">
                  <Button type="submit" disabled={saving}>
                    <Save className="w-4 h-4" />
                    {saving ? t('saving') : t('saveSettingsBtn')}
                  </Button>
                </div>
              </form>
            </Card>
          </TabsContent>
        )}

        <TabsContent value="database">
          <Card className="p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-2xl bg-[#05110F] text-[#4DCA05] flex items-center justify-center shrink-0">
                  <Database className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-foreground">{t('dbLayerTitle')}</h2>
                  <p className="text-xs text-muted-foreground">{dbStatus?.message}</p>
                </div>
              </div>
              <Badge variant={dbStatus?.connected ? 'success' : 'destructive'}>
                {dbStatus?.mode === 'google_sheets' ? t('gsLive') : t('localWorkbook')}
              </Badge>
            </div>

            <div className="rounded-xl bg-muted border border-border p-4 space-y-2 text-xs">
              <div className="font-bold text-foreground">{t('verifiedTabsTitle')}</div>
              <div className="flex flex-wrap gap-1.5">
                {(dbStatus?.tabs_present || []).map((tabName) => (
                  <Badge key={tabName} variant="sage">
                    {tabName}
                  </Badge>
                ))}
              </div>
              <p className="text-muted-foreground pt-2">{t('credsSecurityNote')}</p>
            </div>

            {user.role === 'admin' && (
              <div className="flex flex-wrap gap-3">
                {dbStatus?.spreadsheet_id && (
                  <Button asChild size="sm">
                    <a
                      href={`https://docs.google.com/spreadsheets/d/${dbStatus.spreadsheet_id}/edit`}
                      target="_blank"
                      rel="noreferrer"
                    >
                      <Database className="w-4 h-4" />
                      {t('openLiveSheetBtn')}
                    </a>
                  </Button>
                )}
                <Button type="button" variant="dark" size="sm" onClick={handleVerifySchema}>
                  <RefreshCw className="w-4 h-4 text-[#4DCA05]" />
                  {t('verifySchemaBtn')}
                </Button>
                <Button asChild variant="outline" size="sm">
                  <a href="/api/database/download">
                    <Download className="w-4 h-4" />
                    {t('downloadBackupBtn')}
                  </a>
                </Button>
              </div>
            )}
          </Card>
        </TabsContent>

        {user.role === 'admin' && (
          <TabsContent value="users">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              <Card className="lg:col-span-7">
                <CardHeader className="flex-row items-center gap-2 space-y-0">
                  <Shield className="w-4 h-4 text-foreground" />
                  <div>
                    <CardTitle className="text-base">{t('accountsTitle')}</CardTitle>
                    <CardDescription>{t('accountsDesc')}</CardDescription>
                  </div>
                </CardHeader>
                <CardContent className="divide-y divide-[#ECEFED]">
                  {users.map((u) => (
                    <div key={u.user_id} className="py-3 flex items-center justify-between gap-3">
                      <div>
                        <div className="text-sm font-bold text-foreground">
                          {u.full_name}{' '}
                          <span className="font-mono text-xs font-normal text-muted-foreground">
                            (@{u.username})
                          </span>
                        </div>
                        <div className="flex items-center gap-2 mt-1">
                          <Badge variant={u.role === 'admin' ? 'dark' : 'sage'}>
                            {u.role === 'admin' ? t('roleAdmin') : t('roleClerk')}
                          </Badge>
                          <Badge variant={u.status === 'active' ? 'success' : 'secondary'}>
                            {statusLabel(u.status)}
                          </Badge>
                        </div>
                      </div>
                      {u.user_id !== user.user_id && (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => handleToggleUserStatus(u)}
                        >
                          {u.status === 'active' ? t('deactivateBtn') : t('activateBtn')}
                        </Button>
                      )}
                    </div>
                  ))}
                </CardContent>
              </Card>

              <Card className="lg:col-span-5">
                <CardHeader className="flex-row items-center gap-2 space-y-0">
                  <UserPlus className="w-4 h-4 text-foreground" />
                  <div>
                    <CardTitle className="text-base">{t('addAccountTitle')}</CardTitle>
                    <CardDescription>{t('addAccountDesc')}</CardDescription>
                  </div>
                </CardHeader>
                <CardContent>
                  <form onSubmit={handleCreateUser} className="space-y-3.5">
                    <div className="space-y-1.5">
                      <Label htmlFor="u-name">{t('username')} *</Label>
                      <Input
                        id="u-name"
                        type="text"
                        required
                        minLength={3}
                        value={newUser.username}
                        onChange={(e) => setNewUser({ ...newUser, username: e.target.value })}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="u-full">{t('fullNameLabel')}</Label>
                      <Input
                        id="u-full"
                        type="text"
                        required
                        value={newUser.full_name}
                        onChange={(e) => setNewUser({ ...newUser, full_name: e.target.value })}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label>{t('roleLabel')}</Label>
                      <Select
                        value={newUser.role}
                        onValueChange={(val) =>
                          setNewUser({ ...newUser, role: val as 'admin' | 'clerk' })
                        }
                      >
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="clerk">{t('roleClerkDesc')}</SelectItem>
                          <SelectItem value="admin">{t('roleAdminDesc')}</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="u-pass">{t('passwordMinLabel')}</Label>
                      <Input
                        id="u-pass"
                        type="password"
                        required
                        minLength={6}
                        value={newUser.password}
                        onChange={(e) => setNewUser({ ...newUser, password: e.target.value })}
                      />
                    </div>
                    <Button type="submit" className="w-full">
                      {t('createAccountBtn')}
                    </Button>
                  </form>
                </CardContent>
              </Card>
            </div>
          </TabsContent>
        )}

        <TabsContent value="audit">
          <Card className="overflow-hidden">
            <CardHeader className="flex-row items-center gap-2 space-y-0 border-b border-[#ECEFED]">
              <Activity className="w-4 h-4 text-foreground" />
              <div>
                <CardTitle className="text-base">{t('auditLogTitle')}</CardTitle>
                <CardDescription>{t('auditLogDesc')}</CardDescription>
              </div>
            </CardHeader>
            <Table className="text-xs">
              <TableHeader>
                <TableRow>
                  <SortableTableHead
                    active={logSort.key === 'timestamp'}
                    direction={logSort.direction}
                    onSort={() => toggleLogSort('timestamp')}
                  >
                    {t('colTimestamp')}
                  </SortableTableHead>
                  <SortableTableHead
                    active={logSort.key === 'user'}
                    direction={logSort.direction}
                    onSort={() => toggleLogSort('user')}
                  >
                    {t('colUser')}
                  </SortableTableHead>
                  <SortableTableHead
                    active={logSort.key === 'action'}
                    direction={logSort.direction}
                    onSort={() => toggleLogSort('action')}
                  >
                    {t('colAction')}
                  </SortableTableHead>
                  <SortableTableHead
                    active={logSort.key === 'entity'}
                    direction={logSort.direction}
                    onSort={() => toggleLogSort('entity')}
                  >
                    {t('colEntity')}
                  </SortableTableHead>
                  <SortableTableHead
                    active={logSort.key === 'change_summary'}
                    direction={logSort.direction}
                    onSort={() => toggleLogSort('change_summary')}
                  >
                    {t('colSummary')}
                  </SortableTableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {sortedLogs.map((l) => (
                  <TableRow key={l.log_id}>
                    <TableCell className="whitespace-nowrap text-muted-foreground tabular-nums">
                      {formatDateTimeDisplay(l.timestamp, lang)}
                    </TableCell>
                    <TableCell className="whitespace-nowrap font-semibold">
                      {l.user}{' '}
                      <span className="text-muted-foreground font-normal">({l.role})</span>
                    </TableCell>
                    <TableCell className="whitespace-nowrap">
                      <Badge
                        variant={
                          l.action === 'CORRECTION' ||
                          l.action === 'VOID' ||
                          l.action === 'REOPEN_PERIOD'
                            ? 'warning'
                            : l.action === 'EXCEL_IMPORT' || l.action === 'REPLACE_DATABASE'
                            ? 'success'
                            : 'sage'
                        }
                      >
                        {l.action}
                      </Badge>
                    </TableCell>
                    <TableCell className="whitespace-nowrap font-mono">
                      {l.entity} • {l.record_id}
                    </TableCell>
                    <TableCell>{l.change_summary}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
