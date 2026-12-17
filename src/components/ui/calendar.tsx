'use client';

import * as React from 'react';
import { DayPicker } from 'react-day-picker';
import { id as idLocale } from 'date-fns/locale';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { cn } from '@/lib/utils';
import { buttonVariants } from '@/components/ui/button';

export type CalendarProps = React.ComponentProps<typeof DayPicker>;

function Calendar({ className, classNames, showOutsideDays = true, ...props }: CalendarProps) {
  return (
    <DayPicker
      locale={idLocale}
      showOutsideDays={showOutsideDays}
      className={cn('p-1', className)}
      classNames={{
        months: 'flex flex-col sm:flex-row gap-4',
        month: 'flex flex-col gap-3',
        month_caption: 'flex justify-center pt-1 relative items-center gap-1.5',
        caption_label: 'text-sm font-bold text-foreground hidden',
        dropdowns: 'flex items-center gap-1.5',
        dropdown:
          'h-8 rounded-lg border border-border bg-surface-subtle px-2 text-xs font-bold text-foreground outline-none focus:border-ring cursor-pointer',
        nav: 'flex items-center gap-1',
        button_previous: cn(
          buttonVariants({ variant: 'outline', size: 'icon' }),
          'h-7 w-7 bg-surface-subtle p-0 hover:bg-accent absolute left-1 top-1'
        ),
        button_next: cn(
          buttonVariants({ variant: 'outline', size: 'icon' }),
          'h-7 w-7 bg-surface-subtle p-0 hover:bg-accent absolute right-1 top-1'
        ),
        month_grid: 'w-full border-collapse space-y-1',
        weekdays: 'grid grid-cols-7 gap-1',
        weekday: 'text-muted-foreground rounded-md w-9 font-bold text-[11px] text-center',
        week: 'grid grid-cols-7 gap-1 mt-1',
        day: 'h-9 w-9 text-center text-sm p-0 relative focus-within:relative focus-within:z-20',
        day_button: cn(
          'h-9 w-9 p-0 font-medium rounded-lg inline-flex items-center justify-center transition-colors hover:bg-accent cursor-pointer tabular-nums'
        ),
        selected:
          '[&>button]:bg-primary [&>button]:text-primary-foreground [&>button]:font-extrabold [&>button]:hover:bg-primary-hover',
        today: '[&>button]:ring-1 [&>button]:ring-secondary [&>button]:font-bold',
        outside: '[&>button]:text-muted-foreground/45',
        disabled: '[&>button]:text-muted-foreground/40 [&>button]:pointer-events-none',
        hidden: 'invisible',
        ...classNames,
      }}
      components={{
        Chevron: ({ orientation }) =>
          orientation === 'left' ? (
            <ChevronLeft className="h-4 w-4" />
          ) : (
            <ChevronRight className="h-4 w-4" />
          ),
      }}
      {...props}
    />
  );
}
Calendar.displayName = 'Calendar';

export { Calendar };
