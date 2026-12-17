'use client';

import * as React from 'react';
import { format, isValid, parseISO } from 'date-fns';
import { id as idLocale } from 'date-fns/locale';
import { Calendar as CalendarIcon, X } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Calendar } from '@/components/ui/calendar';
import { cn } from '@/lib/utils';

export function DatePicker({
  value,
  onChange,
  placeholder = 'Pilih tanggal',
  clearable = false,
  disabled = false,
  mobileTouch = false,
  className,
}: {
  value: string; // YYYY-MM-DD atau ''
  onChange: (isoDate: string) => void;
  placeholder?: string;
  clearable?: boolean;
  disabled?: boolean;
  mobileTouch?: boolean;
  className?: string;
}) {
  const [open, setOpen] = React.useState(false);

  const selectedDate = React.useMemo(() => {
    if (!value) return undefined;
    const parsed = parseISO(value);
    return isValid(parsed) ? parsed : undefined;
  }, [value]);

  const currentYear = new Date().getFullYear();

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <div className={cn('relative flex items-center', className)}>
        <PopoverTrigger asChild>
          <button
            type="button"
            disabled={disabled}
            className={cn(
              'flex w-full items-center justify-between gap-2 rounded-xl border border-input bg-surface-subtle px-3.5 py-2 text-sm text-left font-medium shadow-2xs transition-colors hover:bg-card focus:bg-card focus:outline-none focus:border-ring focus:ring-2 focus:ring-ring/15 disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer',
              mobileTouch ? 'h-11' : 'h-10',
              clearable && value ? 'pr-9' : ''
            )}
          >
            <span className={cn('truncate', selectedDate ? 'text-foreground' : 'text-muted-foreground')}>
              {selectedDate ? format(selectedDate, 'd MMM yyyy', { locale: idLocale }) : placeholder}
            </span>
            <CalendarIcon className="h-4 w-4 shrink-0 text-muted-foreground" />
          </button>
        </PopoverTrigger>
        {clearable && value && !disabled && (
          <button
            type="button"
            aria-label="Hapus tanggal"
            onClick={(e) => {
              e.stopPropagation();
              onChange('');
            }}
            className="absolute right-8 rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-foreground cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>
      <PopoverContent className="w-auto p-2">
        <Calendar
          mode="single"
          selected={selectedDate}
          defaultMonth={selectedDate ?? new Date()}
          captionLayout="dropdown"
          startMonth={new Date(currentYear - 15, 0)}
          endMonth={new Date(currentYear + 5, 11)}
          onSelect={(date) => {
            if (date) {
              onChange(format(date, 'yyyy-MM-dd'));
              setOpen(false);
            }
          }}
        />
      </PopoverContent>
    </Popover>
  );
}
