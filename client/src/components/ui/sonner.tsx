import { Toaster as Sonner, type ToasterProps } from 'sonner';

export function Toaster({ ...props }: ToasterProps) {
  return (
    <Sonner
      theme="light"
      position="bottom-right"
      richColors
      closeButton
      toastOptions={{
        classNames: {
          toast:
            'group rounded-xl border border-border bg-card text-foreground shadow-lg font-sans text-sm',
          title: 'font-bold text-sm',
          description: 'text-xs text-muted-foreground',
          success: '!border-[#4DCA05]/40 !bg-[#F4FCEB] !text-[#05110F]',
          error: '!border-[#EA1C09]/40 !bg-[#FEF2F2] !text-[#EA1C09]',
          warning: '!border-amber-300 !bg-amber-50 !text-amber-900',
        },
      }}
      {...props}
    />
  );
}
