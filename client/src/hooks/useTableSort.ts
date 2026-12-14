import { useMemo, useState } from 'react';

export type SortDirection = 'asc' | 'desc';

export interface SortState<K extends string = string> {
  key: K | null;
  direction: SortDirection;
}

export type SortValue = string | number | boolean | null | undefined;

export function compareSortValues(a: SortValue, b: SortValue, direction: SortDirection): number {
  const aEmpty = a === null || a === undefined || a === '';
  const bEmpty = b === null || b === undefined || b === '';
  if (aEmpty && bEmpty) return 0;
  // Always keep empty values at the bottom regardless of sort direction
  if (aEmpty) return 1;
  if (bEmpty) return -1;

  let cmp = 0;
  if (typeof a === 'number' && typeof b === 'number') {
    cmp = a - b;
  } else if (typeof a === 'boolean' && typeof b === 'boolean') {
    cmp = Number(a) - Number(b);
  } else {
    cmp = String(a).localeCompare(String(b), 'id', { numeric: true, sensitivity: 'base' });
  }
  return direction === 'asc' ? cmp : -cmp;
}

export function useTableSort<T, K extends string = string>(
  items: T[],
  accessors: Record<K, (item: T) => SortValue>,
  initialSort?: SortState<NoInfer<K>>
) {
  const [sort, setSort] = useState<SortState<K>>(
    initialSort ?? { key: null, direction: 'asc' }
  );

  function toggleSort(key: K) {
    setSort((prev) => {
      if (prev.key !== key) return { key, direction: 'asc' };
      if (prev.direction === 'asc') return { key, direction: 'desc' };
      return { key: null, direction: 'asc' };
    });
  }

  const sortedItems = useMemo(() => {
    if (!sort.key) return items;
    const getter = accessors[sort.key];
    if (!getter) return items;
    return [...items].sort((a, b) => compareSortValues(getter(a), getter(b), sort.direction));
  }, [items, sort.key, sort.direction]);

  return {
    sortedItems,
    sort,
    toggleSort,
    setSort,
  };
}
