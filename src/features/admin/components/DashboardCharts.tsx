'use client';

import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { formatRupiah } from '@/lib/formatters';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

function formatCompactRp(value: number): string {
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(1)}jt`;
  if (value >= 1_000) return `${Math.round(value / 1_000)}rb`;
  return String(value);
}

export function DashboardCharts({
  monthlyTrend,
  departmentStats,
}: {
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
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      {/* Grafik 1: Tren Bulanan */}
      <Card className="print-card">
        <CardHeader>
          <CardTitle>Tren Potongan Bulanan</CardTitle>
          <CardDescription>Perbandingan simpanan masuk vs cicilan pinjaman per periode.</CardDescription>
        </CardHeader>
        <CardContent>
          {monthlyTrend.length === 0 ? (
            <div className="flex h-64 items-center justify-center rounded-xl bg-surface-subtle text-xs text-muted-foreground">
              Belum ada periode potongan gaji yang tercatat.
            </div>
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={monthlyTrend} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                  <XAxis
                    dataKey="label"
                    tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }}
                    axisLine={{ stroke: 'var(--border)' }}
                  />
                  <YAxis
                    tickFormatter={formatCompactRp}
                    tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }}
                    axisLine={{ stroke: 'var(--border)' }}
                    width={52}
                  />
                  <Tooltip
                    formatter={(value) => formatRupiah(Number(value ?? 0))}
                    contentStyle={{
                      backgroundColor: 'var(--card)',
                      borderColor: 'var(--border)',
                      borderRadius: '12px',
                      fontSize: '12px',
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                  <Area
                    type="monotone"
                    dataKey="simpanan"
                    name="Simpanan"
                    stroke="var(--chart-savings-principal)"
                    fill="var(--chart-savings-mandatory)"
                    fillOpacity={0.35}
                    strokeWidth={2}
                  />
                  <Area
                    type="monotone"
                    dataKey="cicilan"
                    name="Cicilan Pinjaman"
                    stroke="var(--brand-emphasis)"
                    fill="var(--chart-loan-installment)"
                    fillOpacity={0.45}
                    strokeWidth={2}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Grafik 2: Perbandingan Departemen */}
      <Card className="print-card">
        <CardHeader>
          <CardTitle>Simpanan & Pinjaman per Departemen</CardTitle>
          <CardDescription>Distribusi akumulasi simpanan dan pinjaman aktif tiap departemen.</CardDescription>
        </CardHeader>
        <CardContent>
          {departmentStats.length === 0 ? (
            <div className="flex h-64 items-center justify-center rounded-xl bg-surface-subtle text-xs text-muted-foreground">
              Belum ada data departemen untuk dibandingkan.
            </div>
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={departmentStats} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                  <XAxis
                    dataKey="department"
                    tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }}
                    axisLine={{ stroke: 'var(--border)' }}
                  />
                  <YAxis
                    tickFormatter={formatCompactRp}
                    tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }}
                    axisLine={{ stroke: 'var(--border)' }}
                    width={52}
                  />
                  <Tooltip
                    formatter={(value) => formatRupiah(Number(value ?? 0))}
                    contentStyle={{
                      backgroundColor: 'var(--card)',
                      borderColor: 'var(--border)',
                      borderRadius: '12px',
                      fontSize: '12px',
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                  <Bar
                    dataKey="simpanan"
                    name="Simpanan"
                    fill="var(--chart-savings-principal)"
                    radius={[6, 6, 0, 0]}
                  />
                  <Bar
                    dataKey="pinjaman"
                    name="Pinjaman Aktif"
                    fill="var(--chart-loan-installment)"
                    radius={[6, 6, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
