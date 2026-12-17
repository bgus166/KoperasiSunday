import * as React from 'react';
import type { LucideIcon } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { cn } from '@/lib/utils';

export function KpiCard({
  label,
  value,
  subtext,
  icon: Icon,
  tone = 'default',
  className,
}: {
  label: string;
  value: string;
  subtext?: string;
  icon: LucideIcon;
  tone?: 'default' | 'primary' | 'dark' | 'warning';
  className?: string;
}) {
  const iconToneClass =
    tone === 'primary'
      ? 'bg-primary text-primary-foreground'
      : tone === 'dark'
      ? 'bg-sidebar text-sidebar-foreground'
      : tone === 'warning'
      ? 'bg-status-warning-soft text-status-warning'
      : 'bg-accent text-foreground';

  return (
    <Card className={cn('print-card', className)}>
      <CardContent className="p-5 sm:p-6">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
              {label}
            </p>
            <p className="mt-2 text-2xl sm:text-3xl font-extrabold tracking-tight text-foreground tabular-nums truncate">
              {value}
            </p>
            {subtext && (
              <p className="mt-1.5 text-xs text-muted-foreground truncate">{subtext}</p>
            )}
          </div>
          <div
            className={cn(
              'flex h-10 w-10 shrink-0 items-center justify-center rounded-xl',
              iconToneClass
            )}
          >
            <Icon className="h-5 w-5" />
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
