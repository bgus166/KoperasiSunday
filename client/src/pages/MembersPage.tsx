import React, { useEffect, useState } from 'react';
import { toast } from 'sonner';
import {
  Search,
  UserPlus,
  Edit3,
  UserX,
  UserCheck,
  Landmark,
  Users,
  AlertCircle,
} from 'lucide-react';
import type { CooperativeSettings, Member } from '../../../shared/types';
import { formatDateDisplay, formatIDR } from '../../../shared/formatters';
import { apiFetch, buildQuery } from '@/lib/api';
import { useTableSort } from '@/hooks/useTableSort';
import { useI18n } from '@/lib/i18n';
import type { AuthUser } from '@/components/LoginView';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Alert, AlertDescription } from '@/components/ui/alert';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { DatePicker } from '@/components/ui/date-picker';
import { SearchableSelect } from '@/components/ui/searchable-select';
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
  SortableTableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { EmptyState } from '@/components/EmptyState';

interface EnrichedMember extends Member {
  active_loans_count: number;
  total_loans_count: number;
  total_savings: number;
  total_outstanding_loan: number;
}

export function MembersPage({
  user,
  settings,
  onInspectMemberLoans,
}: {
  user: AuthUser;
  settings: CooperativeSettings | null;
  onInspectMemberLoans: (memberId: string) => void;
}) {
  const { lang, t, statusLabel } = useI18n();
  const [members, setMembers] = useState<EnrichedMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState('');
  const [department, setDepartment] = useState('all');
  const [status, setStatus] = useState('all');
  const [error, setError] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<EnrichedMember | null>(null);
  const [form, setForm] = useState({
    member_id: '',
    name: '',
    payroll_department: '',
    join_date: '',
    notes: '',
  });
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  async function loadMembers() {
    setLoading(true);
    setError('');
    try {
      const res = await apiFetch<{ members: EnrichedMember[] }>(
        `/api/members${buildQuery({ q, department, status })}`
      );
      setMembers(res.members);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load members');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadMembers();
  }, [q, department, status]);

  function openAdd() {
    setEditing(null);
    setForm({
      member_id: '',
      name: '',
      payroll_department: settings?.payroll_departments[0] || 'Manajemen',
      join_date: new Date().toISOString().slice(0, 10),
      notes: '',
    });
    setFormError('');
    setModalOpen(true);
  }

  function openEdit(m: EnrichedMember) {
    setEditing(m);
    setForm({
      member_id: m.member_id,
      name: m.name,
      payroll_department: m.payroll_department,
      join_date: m.join_date || '',
      notes: m.notes || '',
    });
    setFormError('');
    setModalOpen(true);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setFormError('');
    try {
      if (editing) {
        await apiFetch(`/api/members/${encodeURIComponent(editing.member_id)}`, {
          method: 'PUT',
          body: JSON.stringify({
            name: form.name,
            payroll_department: form.payroll_department,
            join_date: form.join_date,
            notes: form.notes,
          }),
        });
        toast.success(
          lang === 'id' ? 'Anggota berhasil diperbarui' : 'Member updated successfully',
          { description: `${form.name} (${editing.member_id})` }
        );
      } else {
        const res = await apiFetch<{ member: Member }>('/api/members', {
          method: 'POST',
          body: JSON.stringify({
            member_id: form.member_id || undefined,
            name: form.name,
            payroll_department: form.payroll_department,
            join_date: form.join_date,
            notes: form.notes,
          }),
        });
        toast.success(
          lang === 'id' ? 'Anggota baru berhasil ditambahkan' : 'New member created successfully',
          { description: `${res.member.name} (${res.member.member_id})` }
        );
      }
      setModalOpen(false);
      await loadMembers();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to save member';
      setFormError(msg);
      toast.error(lang === 'id' ? 'Gagal menyimpan anggota' : 'Failed to save member', {
        description: msg,
      });
    } finally {
      setSaving(false);
    }
  }

  async function toggleStatus(m: EnrichedMember) {
    const action = m.status === 'active' ? 'deactivate' : 'activate';
    try {
      await apiFetch(`/api/members/${encodeURIComponent(m.member_id)}/${action}`, {
        method: 'POST',
      });
      toast.success(
        action === 'deactivate'
          ? lang === 'id'
            ? 'Anggota dinonaktifkan'
            : 'Member deactivated'
          : lang === 'id'
          ? 'Anggota diaktifkan kembali'
          : 'Member reactivated',
        { description: `${m.name} (${m.member_id})` }
      );
      await loadMembers();
    } catch (err) {
      const msg = err instanceof Error ? err.message : `Failed to ${action} member`;
      setError(msg);
      toast.error(
        lang === 'id' ? 'Gagal mengubah status anggota' : 'Failed to update member status',
        { description: msg }
      );
    }
  }

  const { sortedItems: sortedMembers, sort, toggleSort } = useTableSort(members, {
    member_id: (m) => m.member_id,
    name: (m) => m.name,
    payroll_department: (m) => m.payroll_department,
    join_date: (m) => m.join_date,
    total_savings: (m) => m.total_savings,
    total_outstanding_loan: (m) => m.total_outstanding_loan,
    status: (m) => m.status,
  });

  const departments = Array.from(
    new Set([...(settings?.payroll_departments || []), ...members.map((m) => m.payroll_department)])
  ).sort();

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-foreground">{t('membersTitle')}</h1>
          <p className="text-sm text-muted-foreground mt-0.5">{t('membersDesc')}</p>
        </div>
        <Button type="button" onClick={openAdd}>
          <UserPlus className="w-4 h-4" />
          {t('addMemberBtn')}
        </Button>
      </div>

      {/* Search & Filters */}
      <Card className="p-3.5 flex-col md:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-muted-foreground absolute left-3.5 top-1/2 -translate-y-1/2" />
          <Input
            type="text"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={t('searchMembersPlaceholder')}
            className="pl-10"
          />
        </div>
        <SearchableSelect
          value={department}
          onValueChange={setDepartment}
          className="w-full md:w-[210px]"
          searchPlaceholder={lang === 'id' ? 'Cari unit / payroll...' : 'Search department...'}
          options={[
            { value: 'all', label: t('allDepartments') },
            ...departments.map((d) => ({ value: d, label: d })),
          ]}
        />
        <Select value={status} onValueChange={setStatus}>
          <SelectTrigger className="w-full md:w-[155px]">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{t('allStatuses')}</SelectItem>
            <SelectItem value="active">{t('active')}</SelectItem>
            <SelectItem value="inactive">{t('inactive')}</SelectItem>
          </SelectContent>
        </Select>
      </Card>

      {error && (
        <Alert variant="destructive">
          <AlertCircle />
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      {!loading && members.length === 0 ? (
        <EmptyState
          icon={<Users className="w-6 h-6" />}
          title={t('emptyMembersTitle')}
          description={t('emptyMembersDesc')}
        />
      ) : (
        <Card className="overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow>
                <SortableTableHead
                  active={sort.key === 'member_id'}
                  direction={sort.direction}
                  onSort={() => toggleSort('member_id')}
                >
                  {t('colMemberId')}
                </SortableTableHead>
                <SortableTableHead
                  active={sort.key === 'name'}
                  direction={sort.direction}
                  onSort={() => toggleSort('name')}
                >
                  {t('colName')}
                </SortableTableHead>
                <SortableTableHead
                  active={sort.key === 'payroll_department'}
                  direction={sort.direction}
                  onSort={() => toggleSort('payroll_department')}
                >
                  {t('colPayrollDept')}
                </SortableTableHead>
                <SortableTableHead
                  active={sort.key === 'join_date'}
                  direction={sort.direction}
                  onSort={() => toggleSort('join_date')}
                >
                  {t('colJoinDate')}
                </SortableTableHead>
                <SortableTableHead
                  align="right"
                  active={sort.key === 'total_savings'}
                  direction={sort.direction}
                  onSort={() => toggleSort('total_savings')}
                >
                  {t('colTotalSavings')}
                </SortableTableHead>
                <SortableTableHead
                  align="right"
                  active={sort.key === 'total_outstanding_loan'}
                  direction={sort.direction}
                  onSort={() => toggleSort('total_outstanding_loan')}
                >
                  {t('colActiveLoans')}
                </SortableTableHead>
                <SortableTableHead
                  active={sort.key === 'status'}
                  direction={sort.direction}
                  onSort={() => toggleSort('status')}
                >
                  {t('status')}
                </SortableTableHead>
                <TableHead className="text-right">{t('actions')}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {sortedMembers.map((m) => (
                <TableRow key={m.member_id}>
                  <TableCell className="font-mono text-xs font-bold text-foreground whitespace-nowrap">
                    {m.member_id}
                  </TableCell>
                  <TableCell className="max-w-[200px]">
                    <div className="font-bold text-foreground truncate">{m.name}</div>
                    {m.notes && (
                      <div className="text-xs text-muted-foreground truncate" title={m.notes}>
                        {m.notes}
                      </div>
                    )}
                  </TableCell>
                  <TableCell className="font-medium whitespace-nowrap">
                    {m.payroll_department}
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                    {formatDateDisplay(m.join_date, lang)}
                  </TableCell>
                  <TableCell className="text-right font-semibold tabular-nums whitespace-nowrap">
                    {formatIDR(m.total_savings)}
                  </TableCell>
                  <TableCell className="text-right whitespace-nowrap">
                    {m.total_loans_count > 0 ? (
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() => onInspectMemberLoans(m.member_id)}
                        className="bg-[#A9C29D]/25 hover:bg-[#A9C29D]/45 text-foreground shadow-none"
                      >
                        <Landmark className="w-3.5 h-3.5" />
                        {m.active_loans_count} {t('activeCountSuffix')} (
                        {formatIDR(m.total_outstanding_loan)})
                      </Button>
                    ) : (
                      <span className="text-xs text-muted-foreground">{t('noLoans')}</span>
                    )}
                  </TableCell>
                  <TableCell className="whitespace-nowrap">
                    <Badge variant={m.status === 'active' ? 'success' : 'secondary'}>
                      {statusLabel(m.status)}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        onClick={() => openEdit(m)}
                        title={t('editMemberTitle')}
                      >
                        <Edit3 className="w-4 h-4" />
                      </Button>
                      {user.role === 'admin' && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          onClick={() => toggleStatus(m)}
                          className={
                            m.status === 'active'
                              ? 'hover:bg-[#EA1C09]/10 hover:text-[#EA1C09]'
                              : 'hover:bg-[#4DCA05]/15 hover:text-[#1F5A00]'
                          }
                          title={m.status === 'active' ? t('deactivateMember') : t('reactivateMember')}
                        >
                          {m.status === 'active' ? (
                            <UserX className="w-4 h-4" />
                          ) : (
                            <UserCheck className="w-4 h-4" />
                          )}
                        </Button>
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
      )}

      {/* Add / Edit Member Dialog */}
      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {editing ? `${t('editMemberTitle')} ${editing.member_id}` : t('addMemberTitle')}
            </DialogTitle>
            <DialogDescription>{t('memberModalDesc')}</DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSave} className="space-y-4">
            {formError && (
              <Alert variant="destructive">
                <AlertCircle />
                <AlertDescription>{formError}</AlertDescription>
              </Alert>
            )}

            {!editing && (
              <div className="space-y-1.5">
                <Label htmlFor="m-id">{t('memberIdOptLabel')}</Label>
                <Input
                  id="m-id"
                  type="text"
                  value={form.member_id}
                  onChange={(e) => setForm({ ...form, member_id: e.target.value })}
                  placeholder="MBR-0200"
                />
              </div>
            )}

            <div className="space-y-1.5">
              <Label htmlFor="m-name">{t('fullNameLabel')}</Label>
              <Input
                id="m-name"
                type="text"
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder={t('fullNamePlaceholder')}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="space-y-1.5">
                <Label>{t('payrollDeptLabel')}</Label>
                <SearchableSelect
                  value={form.payroll_department}
                  onValueChange={(val) => setForm({ ...form, payroll_department: val })}
                  searchPlaceholder={lang === 'id' ? 'Cari unit / payroll...' : 'Search department...'}
                  options={departments.map((d) => ({ value: d, label: d }))}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="m-join">{t('joinDateLabel')}</Label>
                <DatePicker
                  id="m-join"
                  value={form.join_date}
                  onChange={(iso) => setForm({ ...form, join_date: iso })}
                  clearable
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="m-notes">{t('notes')}</Label>
              <Textarea
                id="m-notes"
                rows={2}
                value={form.notes}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
                placeholder={t('memberNotesPlaceholder')}
              />
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
                {t('cancel')}
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? t('saving') : editing ? t('saveChangesBtn') : t('createMemberBtn')}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
