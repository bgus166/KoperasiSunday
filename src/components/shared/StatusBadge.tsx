import * as React from 'react';
import { cn } from '@/lib/utils';

export type AppStatus =
  | 'pending'
  | 'approved'
  | 'transferred'
  | 'rejected'
  | 'active'
  | 'paid_off'
  | 'inactive'
  | 'draft'
  | 'finalized';

const STATUS_CONFIG: Record<AppStatus, { label: string; className: string }> = {
  pending: {
    label: 'Butuh Approve',
    className: 'bg-status-warning-soft text-status-warning-text',
  },
  approved: {
    label: 'Siap Transfer',
    className: 'bg-status-info-soft text-status-info-text',
  },
  transferred: {
    label: 'Ditransfer',
    className: 'bg-status-success-soft text-status-success-text',
  },
  rejected: {
    label: 'Ditolak',
    className: 'bg-status-danger-soft text-status-danger',
  },
  active: {
    label: 'Aktif',
    className: 'bg-status-success-soft text-status-success-text',
  },
  paid_off: {
    label: 'Lunas',
    className: 'bg-sidebar text-sidebar-foreground',
  },
  inactive: {
    label: 'Non-Aktif',
    className: 'bg-muted text-muted-foreground',
  },
  draft: {
    label: 'Draft',
    className: 'bg-status-warning-soft text-status-warning-text',
  },
  finalized: {
    label: 'Final',
    className: 'bg-sidebar text-sidebar-foreground',
  },
};

export function StatusBadge({
  status,
  labelOverride,
  className,
}: {
  status: AppStatus | string;
  labelOverride?: string;
  className?: string;
}) {
  const cfg = STATUS_CONFIG[status as AppStatus] ?? {
    label: status,
    className: 'bg-muted text-muted-foreground',
  };

  return (
    <span
      data-slot="status-badge"
      className={cn(
        'inline-flex items-center justify-center rounded-lg px-2.5 py-1 text-xs font-semibold whitespace-nowrap',
        cfg.className,
        className
      )}
    >
      {labelOverride ?? cfg.label}
    </span>
  );
}
