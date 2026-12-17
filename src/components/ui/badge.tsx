import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const badgeVariants = cva(
  'inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap transition-colors',
  {
    variants: {
      variant: {
        default: 'bg-status-success-soft text-status-success-text border-status-success/35',
        success: 'bg-status-success-soft text-status-success-text border-status-success/35',
        info: 'bg-status-info-soft text-status-info-text border-status-info/35',
        warning: 'bg-status-warning-soft text-status-warning-text border-status-warning/35',
        destructive: 'bg-status-danger-soft text-status-danger border-status-danger/30',
        sage: 'bg-secondary/30 text-foreground border-secondary/60',
        dark: 'bg-sidebar text-sidebar-foreground border-sidebar',
        secondary: 'bg-muted text-muted-foreground border-border',
        outline: 'text-foreground border-border bg-transparent',
      },
    },
    defaultVariants: {
      variant: 'secondary',
    },
  }
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

function Badge({ className, variant, ...props }: BadgeProps) {
  return (
    <span data-slot="badge" className={cn(badgeVariants({ variant }), className)} {...props} />
  );
}

export { Badge, badgeVariants };
