import Link from 'next/link';
import {
  Wallet,
  Landmark,
  Users,
  ReceiptText,
  ArrowRight,
  Clock,
  Banknote,
  CheckCircle2,
  ShieldAlert,
} from 'lucide-react';
import { requireAdminSession } from '@/lib/auth/admin';
import { getAdminDashboardData } from '@/features/admin/queries';
import { formatRupiah } from '@/lib/formatters';
import { PageHeader } from '@/components/shared/PageHeader';
import { KpiCard } from '@/components/shared/KpiCard';
import { DashboardChartsLoader } from '@/features/admin/components/DashboardChartsLoader';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Alert, AlertDescription } from '@/components/ui/alert';

export default async function AdminDashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ forbidden?: string }>;
}) {
  const [{ admin }, params, data] = await Promise.all([
    requireAdminSession('dashboard.view'),
    searchParams,
    getAdminDashboardData(),
  ]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Dashboard Pengurus"
        description={`Selamat datang, ${admin.full_name} (${admin.role.name}). Pantau kesehatan kas dan antrean tugas koperasi.`}
        actions={
          <Button asChild variant="dark" size="sm">
            <Link href="/admin/applications">
              <span>Lihat Antrean Pengajuan</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
          </Button>
        }
      />

      {params.forbidden === '1' && (
        <Alert variant="warning">
          <ShieldAlert className="h-4 w-4" />
          <AlertDescription>
            Role Anda (<strong>{admin.role.name}</strong>) tidak memiliki izin untuk membuka halaman tersebut.
          </AlertDescription>
        </Alert>
      )}

      {/* 4 KPI Utama */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          label="Total Simpanan Koperasi"
          value={formatRupiah(data.kpis.totalSavings)}
          subtext="Akumulasi transaksi final"
          icon={Wallet}
          tone="primary"
        />
        <KpiCard
          label="Pinjaman Aktif Beredar"
          value={formatRupiah(data.kpis.activeLoansAmount)}
          subtext={`${data.kpis.activeLoansCount} pinjaman berjalan`}
          icon={Landmark}
          tone="dark"
        />
        <KpiCard
          label="Estimasi Potongan Bulan Ini"
          value={formatRupiah(data.kpis.estimatedMonthlyDeductions)}
          subtext="Iuran wajib + cicilan aktif"
          icon={ReceiptText}
        />
        <KpiCard
          label="Anggota Aktif"
          value={String(data.kpis.activeMembersCount)}
          subtext={`${data.kpis.pendingApprovalCount} butuh approve · ${data.kpis.readyToTransferCount} siap transfer`}
          icon={Users}
          tone={data.kpis.pendingApprovalCount > 0 ? 'warning' : 'default'}
        />
      </div>

      {/* Action Queue (Antrean Tugas Operasional) */}
      <div className="grid gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between gap-2">
              <CardTitle className="text-sm flex items-center gap-2">
                <Clock className="h-4 w-4 text-status-warning" />
                <span>Butuh Approve</span>
              </CardTitle>
              <Badge variant={data.kpis.pendingApprovalCount > 0 ? 'warning' : 'secondary'}>
                {data.kpis.pendingApprovalCount}
              </Badge>
            </div>
            <CardDescription>Pengajuan baru yang menunggu tinjauan Approver.</CardDescription>
          </CardHeader>
          <CardContent>
            <Button asChild variant="outline" size="sm" className="w-full justify-between">
              <Link href="/admin/applications?tab=pending">
                <span>Buka Antrean Approve</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between gap-2">
              <CardTitle className="text-sm flex items-center gap-2">
                <Banknote className="h-4 w-4 text-status-info" />
                <span>Approved — Belum Transfer</span>
              </CardTitle>
              <Badge variant={data.kpis.readyToTransferCount > 0 ? 'info' : 'secondary'}>
                {data.kpis.readyToTransferCount}
              </Badge>
            </div>
            <CardDescription className="tabular-nums">
              Total siap dicairkan: <strong>{formatRupiah(data.kpis.readyToTransferAmount)}</strong>
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button asChild variant="outline" size="sm" className="w-full justify-between">
              <Link href="/admin/applications?tab=approved">
                <span>Buka Antrean Transfer</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between gap-2">
              <CardTitle className="text-sm flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-brand-emphasis" />
                <span>Pinjaman Hampir Lunas</span>
              </CardTitle>
              <Badge variant="success">{data.nearingCompletionLoans.length}</Badge>
            </div>
            <CardDescription>Pinjaman aktif dengan sisa 1–2 tenor terakhir.</CardDescription>
          </CardHeader>
          <CardContent>
            {data.nearingCompletionLoans.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                Belum ada pinjaman yang mendekati pelunasan.
              </p>
            ) : (
              <div className="space-y-1.5">
                {data.nearingCompletionLoans.map((loan) => (
                  <div
                    key={loan.id}
                    className="flex items-center justify-between gap-2 rounded-lg bg-surface-subtle px-2.5 py-1.5 text-xs"
                  >
                    <span className="font-semibold truncate">{loan.member_name}</span>
                    <span className="shrink-0 font-bold tabular-nums text-brand-emphasis">
                      Sisa {loan.remaining}x
                    </span>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* 2 Grafik Recharts (Dynamic Loaded) */}
      <DashboardChartsLoader
        monthlyTrend={data.monthlyTrend}
        departmentStats={data.departmentStats}
      />
    </div>
  );
}
