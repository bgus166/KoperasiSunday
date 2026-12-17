'use client';

import * as React from 'react';
import { Calendar as CalendarIcon, ChevronLeft, ChevronRight } from 'lucide-react';
import { formatPeriode } from '@/lib/formatters';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

const MONTHS_ID = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agu',
  'Sep',
  'Okt',
  'Nov',
  'Des',
] as const;

export function MonthPicker({
  value,
  onChange,
  disabled = false,
  className,
}: {
  value: string; // YYYY-MM
  onChange: (periodKey: string) => void;
  disabled?: boolean;
  className?: string;
}) {
  const [open, setOpen] = React.useState(false);

  const parsedYear = React.useMemo(() => {
    const m = value.match(/^(\d{4})-(\d{2})$/);
    return m ? Number.parseInt(m[1], 10) : new Date().getFullYear();
  }, [value]);

  const parsedMonthIndex = React.useMemo(() => {
    const m = value.match(/^(\d{4})-(\d{2})$/);
    return m ? Number.parseInt(m[2], 10) - 1 : new Date().getMonth();
  }, [value]);

  const [viewYear, setViewYear] = React.useState(parsedYear);

  React.useEffect(() => {
    if (open) setViewYear(parsedYear);
  }, [open, parsedYear]);

  function selectMonth(monthIdx: number) {
    const next = `${viewYear}-${String(monthIdx + 1).padStart(2, '0')}`;
    onChange(next);
    setOpen(false);
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          disabled={disabled}
          className={cn(
            'inline-flex h-10 min-w-[190px] items-center justify-between gap-2.5 rounded-xl border border-input bg-card px-3.5 py-2 text-sm font-bold text-foreground shadow-2xs transition-colors hover:bg-surface-subtle focus:outline-none focus:border-ring focus:ring-2 focus:ring-ring/15 disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer',
            className
          )}
        >
          <span className="truncate">{formatPeriode(value)}</span>
          <CalendarIcon className="h-4 w-4 shrink-0 text-muted-foreground" />
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-64 p-3" align="start">
        <div className="mb-3 flex items-center justify-between">
          <Button
            type="button"
            variant="outline"
            size="icon"
            className="h-8 w-8"
            onClick={() => setViewYear((y) => y - 1)}
            aria-label="Tahun sebelumnya"
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <span className="text-sm font-extrabold tabular-nums text-foreground">{viewYear}</span>
          <Button
            type="button"
            variant="outline"
            size="icon"
            className="h-8 w-8"
            onClick={() => setViewYear((y) => y + 1)}
            aria-label="Tahun berikutnya"
          >
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>

        <div className="grid grid-cols-3 gap-1.5">
          {MONTHS_ID.map((label, idx) => {
            const isSelected = viewYear === parsedYear && idx === parsedMonthIndex;
            return (
              <button
                key={label}
                type="button"
                onClick={() => selectMonth(idx)}
                className={cn(
                  'h-9 rounded-xl text-xs font-bold transition-colors cursor-pointer',
                  isSelected
                    ? 'bg-primary text-primary-foreground shadow-2xs'
                    : 'bg-surface-subtle text-foreground hover:bg-accent'
                )}
              >
                {label}
              </button>
            );
          })}
        </div>
      </PopoverContent>
    </Popover>
  );
}
