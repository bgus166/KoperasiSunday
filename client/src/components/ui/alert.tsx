import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const alertVariants = cva(
  'relative w-full rounded-xl border px-4 py-3 text-xs flex items-start gap-2.5 [&>svg]:size-4 [&>svg]:shrink-0 [&>svg]:mt-0.5',
  {
    variants: {
      variant: {
        default: 'bg-card text-foreground border-border',
        destructive: 'bg-[#EA1C09]/10 border-[#EA1C09]/30 text-[#EA1C09]',
        success: 'bg-[#4DCA05]/12 border-[#4DCA05]/35 text-[#1F5A00]',
        warning: 'bg-amber-50 border-amber-300 text-amber-900',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  }
);

function Alert({
  className,
  variant,
  ...props
}: React.ComponentProps<'div'> & VariantProps<typeof alertVariants>) {
  return (
    <div
      data-slot="alert"
      role="alert"
      className={cn(alertVariants({ variant }), className)}
      {...props}
    />
  );
}

function AlertTitle({ className, ...props }: React.ComponentProps<'h5'>) {
  return (
    <h5
      data-slot="alert-title"
      className={cn('font-bold leading-snug tracking-tight mb-0.5', className)}
      {...props}
    />
  );
}

function AlertDescription({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      data-slot="alert-description"
      className={cn('text-xs leading-relaxed opacity-95', className)}
      {...props}
    />
  );
}

export { Alert, AlertTitle, AlertDescription };
