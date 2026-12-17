'use client';

import * as React from 'react';
import { formatThousandDots, parseRupiahInput } from '@/lib/formatters';
import { cn } from '@/lib/utils';

export interface CurrencyInputProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'type'> {
  value: number;
  onValueChange: (value: number) => void;
  mobileTouch?: boolean;
}

/**
 * Input nominal Rupiah dengan pemisah ribuan titik otomatis (cth: "2.000.000")
 * serta prefix "Rp" sehingga pengguna tidak perlu menghitung jumlah nol.
 */
export const CurrencyInput = React.forwardRef<HTMLInputElement, CurrencyInputProps>(
  ({ value, onValueChange, mobileTouch = false, className, disabled, ...props }, ref) => {
    const displayValue = formatThousandDots(value);

    function handleChange(e: React.ChangeEvent<HTMLInputElement>) {
      const numeric = parseRupiahInput(e.target.value);
      onValueChange(numeric);
    }

    return (
      <div className={cn('relative flex items-center', className)}>
        <span className="pointer-events-none absolute left-3.5 text-sm font-bold text-muted-foreground select-none">
          Rp
        </span>
        <input
          ref={ref}
          type="text"
          inputMode="numeric"
          autoComplete="off"
          disabled={disabled}
          value={displayValue}
          onChange={handleChange}
          placeholder="0"
          className={cn(
            'flex w-full rounded-xl border border-input bg-surface-subtle pl-10 pr-3.5 py-2 text-sm font-semibold text-foreground tabular-nums shadow-2xs transition-colors placeholder:text-muted-foreground hover:bg-card focus:bg-card focus:outline-none focus:border-ring focus:ring-2 focus:ring-ring/15 disabled:cursor-not-allowed disabled:opacity-50',
            mobileTouch ? 'h-11 text-base' : 'h-10'
          )}
          {...props}
        />
      </div>
    );
  }
);
CurrencyInput.displayName = 'CurrencyInput';
