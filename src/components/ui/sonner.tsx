'use client';

import { Toaster as Sonner, type ToasterProps } from 'sonner';

export function Toaster(props: ToasterProps) {
  return (
    <Sonner
      position="top-center"
      richColors
      closeButton
      toastOptions={{
        classNames: {
          toast:
            'rounded-2xl border border-border bg-card text-foreground shadow-xl font-sans text-sm',
          title: 'font-bold text-foreground',
          description: 'text-xs text-muted-foreground',
          success: 'border-status-success/40 bg-status-success-soft text-status-success-text',
          error: 'border-status-danger/35 bg-status-danger-soft text-status-danger',
        },
      }}
      {...props}
    />
  );
}
