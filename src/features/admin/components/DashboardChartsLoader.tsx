'use client';

import dynamic from 'next/dynamic';
import { Skeleton } from '@/components/ui/skeleton';

const DynamicCharts = dynamic(
  () => import('@/features/admin/components/DashboardCharts').then((m) => m.DashboardCharts),
  {
    ssr: false,
    loading: () => (
      <div className="grid gap-4 lg:grid-cols-2">
        <Skeleton className="h-80 rounded-2xl" />
        <Skeleton className="h-80 rounded-2xl" />
      </div>
    ),
  }
);

export function DashboardChartsLoader(props: {
  monthlyTrend: Array<{
    period: string;
    label: string;
    simpanan: number;
    cicilan: number;
  }>;
  departmentStats: Array<{
    department: string;
    simpanan: number;
    pinjaman: number;
    anggota: number;
  }>;
}) {
  return <DynamicCharts {...props} />;
}
