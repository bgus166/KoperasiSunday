import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronsUpDown, Search, X } from 'lucide-react';
import { useI18n } from '@/lib/i18n';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { cn } from '@/lib/utils';

export interface SearchableOption {
  value: string;
  label: string;
  subtitle?: string;
  keywords?: string;
}

export function SearchableSelect({
  value,
  onValueChange,
  options,
  placeholder,
  searchPlaceholder,
  emptyText,
  disabled = false,
  className = '',
  popoverWidthClass = 'w-[var(--radix-popover-trigger-width)] min-w-[260px]',
  ariaLabel,
}: {
  value: string;
  onValueChange: (val: string) => void;
  options: SearchableOption[];
  placeholder?: string;
  searchPlaceholder?: string;
  emptyText?: string;
  disabled?: boolean;
  className?: string;
  popoverWidthClass?: string;
  ariaLabel?: string;
}) {
  const { lang } = useI18n();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [activeIdx, setActiveIdx] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  const selected = useMemo(
    () => options.find((o) => o.value === value),
    [options, value]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter((o) => {
      const hay = `${o.label} ${o.subtitle || ''} ${o.keywords || ''} ${o.value}`.toLowerCase();
      return hay.includes(q);
    });
  }, [options, query]);

  useEffect(() => {
    setActiveIdx(0);
  }, [query, open]);

  useEffect(() => {
    if (open) {
      const timer = setTimeout(() => inputRef.current?.focus(), 20);
      return () => clearTimeout(timer);
    } else {
      setQuery('');
    }
  }, [open]);

  function handleKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIdx((i) => Math.min(filtered.length - 1, i + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIdx((i) => Math.max(0, i - 1));
    } else if (e.key === 'Enter' && filtered[activeIdx]) {
      e.preventDefault();
      onValueChange(filtered[activeIdx].value);
      setOpen(false);
    }
  }

  return (
    <Popover open={open} onOpenChange={setOpen} modal={true}>
      <PopoverTrigger asChild>
        <button
          type="button"
          role="combobox"
          aria-expanded={open}
          aria-label={ariaLabel}
          disabled={disabled}
          className={cn(
            'flex h-10 w-full items-center justify-between gap-2 rounded-xl border border-input bg-[#F8F9F8] px-3 py-2 text-sm font-medium text-foreground shadow-2xs transition-colors hover:bg-white focus:outline-none focus:border-ring focus:ring-2 focus:ring-ring/15 disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer',
            className
          )}
        >
          <span className={cn('truncate text-left', !selected && 'text-muted-foreground')}>
            {selected
              ? selected.label
              : placeholder || (lang === 'id' ? 'Pilih...' : 'Select...')}
          </span>
          <ChevronsUpDown className="h-4 w-4 text-muted-foreground shrink-0 opacity-70" />
        </button>
      </PopoverTrigger>

      <PopoverContent className={cn('p-0 overflow-hidden', popoverWidthClass)} align="start">
        {/* Sticky Search Box */}
        <div className="flex items-center gap-2 border-b border-border px-3 py-2 bg-[#FAFBF9]">
          <Search className="w-4 h-4 text-muted-foreground shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={
              searchPlaceholder || (lang === 'id' ? 'Ketik untuk mencari...' : 'Type to search...')
            }
            className="w-full bg-transparent text-xs text-foreground placeholder:text-muted-foreground outline-none py-1"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              className="p-0.5 rounded text-muted-foreground hover:text-foreground cursor-pointer"
              aria-label="Clear search"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Scrollable Results List */}
        <div className="max-h-64 overflow-y-auto p-1">
          {filtered.length === 0 ? (
            <div className="py-6 text-center text-xs text-muted-foreground">
              {emptyText || (lang === 'id' ? 'Data tidak ditemukan.' : 'No matching items.')}
            </div>
          ) : (
            filtered.map((opt, idx) => {
              const isSelected = opt.value === value;
              const isHighlighted = idx === activeIdx;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onMouseEnter={() => setActiveIdx(idx)}
                  onClick={() => {
                    onValueChange(opt.value);
                    setOpen(false);
                  }}
                  className={cn(
                    'w-full flex items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs transition cursor-pointer',
                    isHighlighted ? 'bg-accent text-accent-foreground' : 'text-foreground',
                    isSelected && 'font-bold'
                  )}
                >
                  <div className="min-w-0">
                    <div className="truncate">{opt.label}</div>
                    {opt.subtitle && (
                      <div className="text-[11px] font-normal text-muted-foreground truncate">
                        {opt.subtitle}
                      </div>
                    )}
                  </div>
                  {isSelected && <Check className="w-3.5 h-3.5 text-[#4DCA05] shrink-0" />}
                </button>
              );
            })
          )}
        </div>

        {/* Subtle Match Count Footer */}
        <div className="border-t border-border bg-[#FAFBF9] px-3 py-1.5 text-[10px] text-muted-foreground flex items-center justify-between">
          <span>
            {filtered.length} / {options.length} {lang === 'id' ? 'pilihan' : 'options'}
          </span>
          <span>↑↓ Enter</span>
        </div>
      </PopoverContent>
    </Popover>
  );
}
