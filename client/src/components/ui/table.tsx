import * as React from 'react';
import { ArrowDown, ArrowUp, ArrowUpDown } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { SortDirection } from '@/hooks/useTableSort';

const Table = React.forwardRef<HTMLTableElement, React.HTMLAttributes<HTMLTableElement>>(
  ({ className, ...props }, ref) => (
    <div className="relative w-full overflow-x-auto">
      <table
        ref={ref}
        data-slot="table"
        className={cn('w-full caption-bottom text-sm border-collapse text-left', className)}
        {...props}
      />
    </div>
  )
);
Table.displayName = 'Table';

const TableHeader = React.forwardRef<
  HTMLTableSectionElement,
  React.HTMLAttributes<HTMLTableSectionElement>
>(({ className, ...props }, ref) => (
  <thead
    ref={ref}
    data-slot="table-header"
    className={cn('bg-[#F8F9F8] [&_tr]:border-b [&_tr]:border-[#ECEFED]', className)}
    {...props}
  />
));
TableHeader.displayName = 'TableHeader';

const TableBody = React.forwardRef<
  HTMLTableSectionElement,
  React.HTMLAttributes<HTMLTableSectionElement>
>(({ className, ...props }, ref) => (
  <tbody
    ref={ref}
    data-slot="table-body"
    className={cn('divide-y divide-[#ECEFED] [&_tr:last-child]:border-0', className)}
    {...props}
  />
));
TableBody.displayName = 'TableBody';

const TableFooter = React.forwardRef<
  HTMLTableSectionElement,
  React.HTMLAttributes<HTMLTableSectionElement>
>(({ className, ...props }, ref) => (
  <tfoot
    ref={ref}
    data-slot="table-footer"
    className={cn('bg-[#05110F] font-bold text-white', className)}
    {...props}
  />
));
TableFooter.displayName = 'TableFooter';

const TableRow = React.forwardRef<HTMLTableRowElement, React.HTMLAttributes<HTMLTableRowElement>>(
  ({ className, ...props }, ref) => (
    <tr
      ref={ref}
      data-slot="table-row"
      className={cn('transition-colors hover:bg-[#FAFBF9]', className)}
      {...props}
    />
  )
);
TableRow.displayName = 'TableRow';

const TableHead = React.forwardRef<
  HTMLTableCellElement,
  React.ThHTMLAttributes<HTMLTableCellElement>
>(({ className, ...props }, ref) => (
  <th
    ref={ref}
    data-slot="table-head"
    className={cn(
      'h-11 px-3 align-middle text-[11px] font-bold uppercase tracking-wider text-muted-foreground whitespace-nowrap',
      className
    )}
    {...props}
  />
));
TableHead.displayName = 'TableHead';

const TableCell = React.forwardRef<
  HTMLTableCellElement,
  React.TdHTMLAttributes<HTMLTableCellElement>
>(({ className, ...props }, ref) => (
  <td ref={ref} data-slot="table-cell" className={cn('py-3 px-3 align-middle', className)} {...props} />
));
TableCell.displayName = 'TableCell';

const TableCaption = React.forwardRef<
  HTMLTableCaptionElement,
  React.HTMLAttributes<HTMLTableCaptionElement>
>(({ className, ...props }, ref) => (
  <caption
    ref={ref}
    data-slot="table-caption"
    className={cn('mt-4 text-xs text-muted-foreground', className)}
    {...props}
  />
));
TableCaption.displayName = 'TableCaption';

interface SortableTableHeadProps extends React.ThHTMLAttributes<HTMLTableCellElement> {
  active?: boolean;
  direction?: SortDirection;
  onSort?: () => void;
  align?: 'left' | 'right';
}

function SortableTableHead({
  className,
  children,
  active = false,
  direction = 'asc',
  onSort,
  align = 'left',
  ...props
}: SortableTableHeadProps) {
  return (
    <TableHead
      className={cn(
        'select-none cursor-pointer hover:text-foreground transition-colors',
        align === 'right' && 'text-right',
        active && 'text-foreground',
        className
      )}
      onClick={onSort}
      aria-sort={active ? (direction === 'asc' ? 'ascending' : 'descending') : 'none'}
      {...props}
    >
      <button
        type="button"
        className={cn(
          'inline-flex items-center gap-1.5 font-bold uppercase tracking-wider cursor-pointer outline-none focus-visible:underline',
          align === 'right' && 'flex-row-reverse'
        )}
      >
        <span>{children}</span>
        {active ? (
          direction === 'asc' ? (
            <ArrowUp className="w-3.5 h-3.5 text-[#4DCA05] shrink-0" />
          ) : (
            <ArrowDown className="w-3.5 h-3.5 text-[#4DCA05] shrink-0" />
          )
        ) : (
          <ArrowUpDown className="w-3 h-3 opacity-45 shrink-0" />
        )}
      </button>
    </TableHead>
  );
}

export {
  Table,
  TableHeader,
  TableBody,
  TableFooter,
  TableHead,
  SortableTableHead,
  TableRow,
  TableCell,
  TableCaption,
};
