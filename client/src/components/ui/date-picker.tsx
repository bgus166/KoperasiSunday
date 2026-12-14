import React, { useMemo, useState } from 'react';
import { Calendar as CalendarIcon, ChevronLeft, ChevronRight, X } from 'lucide-react';
import { formatDateDisplay, formatPeriodLabel, getMonthOptions } from '../../../../shared/formatters';
import { useI18n } from '@/lib/i18n';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

const WEEKDAYS = {
  id: ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'],
  en: ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'],
};

const SHORT_MONTHS = {
  id: ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'],
  en: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
};

function parseIsoDate(value: string): { y: number; m: number; d: number } | null {
  const match = value?.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return null;
  return {
    y: parseInt(match[1], 10),
    m: parseInt(match[2], 10) - 1,
    d: parseInt(match[3], 10),
  };
}

function toIsoDate(y: number, m: number, d: number): string {
  return `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

export function DatePicker({
  value,
  onChange,
  placeholder,
  clearable = false,
  disabled = false,
  className = '',
  id,
}: {
  value: string;
  onChange: (isoDate: string) => void;
  placeholder?: string;
  clearable?: boolean;
  disabled?: boolean;
  className?: string;
  id?: string;
}) {
  const { lang } = useI18n();
  const [open, setOpen] = useState(false);

  const parsed = parseIsoDate(value);
  const today = new Date();
  const todayIso = toIsoDate(today.getFullYear(), today.getMonth(), today.getDate());

  const [viewYear, setViewYear] = useState<number>(parsed?.y ?? today.getFullYear());
  const [viewMonth, setViewMonth] = useState<number>(parsed?.m ?? today.getMonth());

  function handleOpenChange(next: boolean) {
    if (next) {
      const p = parseIsoDate(value);
      setViewYear(p?.y ?? today.getFullYear());
      setViewMonth(p?.m ?? today.getMonth());
    }
    setOpen(next);
  }

  const months = getMonthOptions(lang);
  const yearOptions = useMemo(() => {
    const cur = today.getFullYear();
    const list: number[] = [];
    for (let y = cur - 15; y <= cur + 5; y++) list.push(y);
    return list;
  }, []);

  // Build 42-cell (6-week) calendar grid
  const cells = useMemo(() => {
    const firstDay = new Date(viewYear, viewMonth, 1).getDay();
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const prevMonthDays = new Date(viewYear, viewMonth, 0).getDate();

    const grid: Array<{ y: number; m: number; d: number; outside: boolean; iso: string }> = [];

    // Leading days from previous month
    const prevM = viewMonth === 0 ? 11 : viewMonth - 1;
    const prevY = viewMonth === 0 ? viewYear - 1 : viewYear;
    for (let i = firstDay - 1; i >= 0; i--) {
      const d = prevMonthDays - i;
      grid.push({ y: prevY, m: prevM, d, outside: true, iso: toIsoDate(prevY, prevM, d) });
    }

    // Current month days
    for (let d = 1; d <= daysInMonth; d++) {
      grid.push({ y: viewYear, m: viewMonth, d, outside: false, iso: toIsoDate(viewYear, viewMonth, d) });
    }

    // Trailing days from next month
    const nextM = viewMonth === 11 ? 0 : viewMonth + 1;
    const nextY = viewMonth === 11 ? viewYear + 1 : viewYear;
    let nextD = 1;
    while (grid.length < 42) {
      grid.push({ y: nextY, m: nextM, d: nextD, outside: true, iso: toIsoDate(nextY, nextM, nextD) });
      nextD++;
    }
    return grid;
  }, [viewYear, viewMonth]);

  function stepMonth(delta: number) {
    const dt = new Date(viewYear, viewMonth + delta, 1);
    setViewYear(dt.getFullYear());
    setViewMonth(dt.getMonth());
  }

  return (
    <Popover open={open} onOpenChange={handleOpenChange} modal={true}>
      <div className={cn('relative flex items-center', className)}>
        <PopoverTrigger asChild>
          <button
            id={id}
            type="button"
            disabled={disabled}
            className={cn(
              'flex h-10 w-full items-center justify-between gap-2 rounded-xl border border-input bg-[#F8F9F8] px-3.5 py-2 text-sm text-left shadow-2xs transition-colors hover:bg-white focus:outline-none focus:border-ring focus:ring-2 focus:ring-ring/15 disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer',
              !value && 'text-muted-foreground',
              clearable && value && 'pr-9'
            )}
          >
            <span className="inline-flex items-center gap-2.5 truncate">
              <CalendarIcon className="w-4 h-4 text-[#505A57] shrink-0" />
              <span className={cn('truncate tabular-nums', value && 'font-medium text-foreground')}>
                {value
                  ? formatDateDisplay(value, lang)
                  : placeholder || (lang === 'id' ? 'Pilih tanggal...' : 'Pick a date...')}
              </span>
            </span>
          </button>
        </PopoverTrigger>
        {clearable && value && !disabled && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onChange('');
            }}
            className="absolute right-2.5 p-1 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted cursor-pointer"
            aria-label="Clear date"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      <PopoverContent className="w-[300px] p-3.5" align="start">
        {/* Calendar Header with Quick Month/Year Selectors */}
        <div className="flex items-center justify-between gap-1.5 mb-3">
          <button
            type="button"
            onClick={() => stepMonth(-1)}
            className="h-8 w-8 inline-flex items-center justify-center rounded-lg border border-border bg-[#F8F9F8] hover:bg-accent text-foreground transition cursor-pointer"
            aria-label="Previous month"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>

          <div className="flex items-center gap-1.5 flex-1 justify-center">
            <select
              aria-label="Select month"
              value={viewMonth}
              onChange={(e) => setViewMonth(Number(e.target.value))}
              className="h-8 rounded-lg border border-border bg-[#F8F9F8] px-2 text-xs font-bold text-foreground outline-none focus:border-ring cursor-pointer"
            >
              {months.map((m) => (
                <option key={m.value} value={m.value - 1}>
                  {m.label}
                </option>
              ))}
            </select>
            <select
              aria-label="Select year"
              value={viewYear}
              onChange={(e) => setViewYear(Number(e.target.value))}
              className="h-8 rounded-lg border border-border bg-[#F8F9F8] px-2 text-xs font-bold text-foreground outline-none focus:border-ring tabular-nums cursor-pointer"
            >
              {yearOptions.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={() => stepMonth(1)}
            className="h-8 w-8 inline-flex items-center justify-center rounded-lg border border-border bg-[#F8F9F8] hover:bg-accent text-foreground transition cursor-pointer"
            aria-label="Next month"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        {/* Weekday Headers */}
        <div className="grid grid-cols-7 gap-1 mb-1">
          {WEEKDAYS[lang].map((day) => (
            <div
              key={day}
              className="h-7 flex items-center justify-center text-[11px] font-bold text-muted-foreground"
            >
              {day}
            </div>
          ))}
        </div>

        {/* Day Grid */}
        <div className="grid grid-cols-7 gap-1">
          {cells.map((c) => {
            const isSelected = value === c.iso;
            const isToday = c.iso === todayIso;
            return (
              <button
                key={c.iso}
                type="button"
                onClick={() => {
                  onChange(c.iso);
                  setOpen(false);
                }}
                className={cn(
                  'h-8 w-full rounded-lg text-xs tabular-nums transition flex items-center justify-center cursor-pointer',
                  c.outside ? 'text-muted-foreground/45 hover:bg-muted' : 'text-foreground font-medium hover:bg-accent',
                  isToday && !isSelected && 'ring-1 ring-[#A9C29D] font-bold bg-[#A9C29D]/15',
                  isSelected && 'bg-[#4DCA05] text-[#05110F] font-extrabold shadow-xs hover:bg-[#43B304]'
                )}
              >
                {c.d}
              </button>
            );
          })}
        </div>

        {/* Footer Actions */}
        <div className="flex items-center justify-between pt-3 mt-2.5 border-t border-border">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-7 px-2.5 text-xs"
            onClick={() => {
              onChange(todayIso);
              setOpen(false);
            }}
          >
            {lang === 'id' ? 'Hari Ini' : 'Today'}
          </Button>
          {clearable && value && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-7 px-2.5 text-xs text-muted-foreground"
              onClick={() => {
                onChange('');
                setOpen(false);
              }}
            >
              {lang === 'id' ? 'Hapus' : 'Clear'}
            </Button>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}

export function MonthPicker({
  value,
  onChange,
  disabled = false,
  className = '',
  id,
}: {
  value: string; // YYYY-MM
  onChange: (period: string) => void;
  disabled?: boolean;
  className?: string;
  id?: string;
}) {
  const { lang } = useI18n();
  const [open, setOpen] = useState(false);

  const match = value?.match(/^(\d{4})-(\d{2})$/);
  const selectedYear = match ? parseInt(match[1], 10) : new Date().getFullYear();
  const selectedMonth = match ? parseInt(match[2], 10) - 1 : new Date().getMonth();

  const [viewYear, setViewYear] = useState<number>(selectedYear);

  function handleOpenChange(next: boolean) {
    if (next) setViewYear(selectedYear);
    setOpen(next);
  }

  return (
    <Popover open={open} onOpenChange={handleOpenChange} modal={true}>
      <PopoverTrigger asChild>
        <button
          id={id}
          type="button"
          disabled={disabled}
          className={cn(
            'flex h-10 w-full items-center justify-between gap-2 rounded-xl border border-input bg-[#F8F9F8] px-3.5 py-2 text-sm text-left shadow-2xs transition-colors hover:bg-white focus:outline-none focus:border-ring focus:ring-2 focus:ring-ring/15 disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer',
            className
          )}
        >
          <span className="inline-flex items-center gap-2.5 truncate">
            <CalendarIcon className="w-4 h-4 text-[#505A57] shrink-0" />
            <span className="truncate font-medium text-foreground">
              {value
                ? formatPeriodLabel(value, false, lang)
                : lang === 'id'
                ? 'Pilih periode...'
                : 'Pick period...'}
            </span>
          </span>
        </button>
      </PopoverTrigger>

      <PopoverContent className="w-[268px] p-3.5" align="start">
        <div className="flex items-center justify-between mb-3">
          <button
            type="button"
            onClick={() => setViewYear((y) => y - 1)}
            className="h-8 w-8 inline-flex items-center justify-center rounded-lg border border-border bg-[#F8F9F8] hover:bg-accent text-foreground transition cursor-pointer"
            aria-label="Previous year"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <span className="text-sm font-extrabold text-foreground tabular-nums">{viewYear}</span>
          <button
            type="button"
            onClick={() => setViewYear((y) => y + 1)}
            className="h-8 w-8 inline-flex items-center justify-center rounded-lg border border-border bg-[#F8F9F8] hover:bg-accent text-foreground transition cursor-pointer"
            aria-label="Next year"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-3 gap-1.5">
          {SHORT_MONTHS[lang].map((label, idx) => {
            const isSelected = viewYear === selectedYear && idx === selectedMonth;
            const periodStr = `${viewYear}-${String(idx + 1).padStart(2, '0')}`;
            return (
              <button
                key={label}
                type="button"
                onClick={() => {
                  onChange(periodStr);
                  setOpen(false);
                }}
                className={cn(
                  'h-9 rounded-xl text-xs font-semibold transition cursor-pointer',
                  isSelected
                    ? 'bg-[#4DCA05] text-[#05110F] font-extrabold shadow-xs'
                    : 'bg-[#F8F9F8] text-foreground hover:bg-accent'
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
