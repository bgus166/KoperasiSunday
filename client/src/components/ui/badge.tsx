import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const badgeVariants = cva(
  'inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap transition-colors',
  {
    variants: {
      variant: {
        default: 'bg-[#4DCA05]/15 text-[#1F5A00] border-[#4DCA05]/35',
        success: 'bg-[#4DCA05]/15 text-[#1F5A00] border-[#4DCA05]/35',
        sage: 'bg-[#A9C29D]/30 text-[#05110F] border-[#A9C29D]/60',
        dark: 'bg-[#05110F] text-white border-[#05110F]',
        secondary: 'bg-muted text-muted-foreground border-border',
        warning: 'bg-amber-50 text-amber-800 border-amber-300',
        destructive: 'bg-[#EA1C09]/10 text-[#EA1C09] border-[#EA1C09]/30',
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
