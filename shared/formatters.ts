export type LocaleCode = 'id' | 'en';

export function formatIDR(amount: number | null | undefined): string {
  if (amount === null || amount === undefined || Number.isNaN(amount)) {
    return '—';
  }
  const sign = amount < 0 ? '-' : '';
  const abs = Math.abs(Math.round(amount));
  const formatted = abs.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${sign}Rp ${formatted}`;
}

export function formatIDRCompact(amount: number): string {
  const abs = Math.abs(amount);
  const sign = amount < 0 ? '-' : '';
  if (abs >= 1_000_000_000) {
    return `${sign}Rp ${(abs / 1_000_000_000).toFixed(1).replace('.', ',')} M`;
  }
  if (abs >= 1_000_000) {
    return `${sign}Rp ${(abs / 1_000_000).toFixed(1).replace('.', ',')} jt`;
  }
  if (abs >= 1_000) {
    return `${sign}Rp ${(abs / 1_000).toFixed(0)} rb`;
  }
  return formatIDR(amount);
}

const MONTH_NAMES: Record<LocaleCode, string[]> = {
  en: [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December',
  ],
  id: [
    'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
    'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
  ],
};

const MONTH_SHORT: Record<LocaleCode, string[]> = {
  en: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
  id: ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'],
};

export function formatPeriodLabel(
  period: string,
  short = false,
  locale: LocaleCode = 'en'
): string {
  if (!period || !/^\d{4}-\d{2}$/.test(period)) {
    return period || (locale === 'id' ? 'Semua Periode' : 'All Periods');
  }
  const [year, monthStr] = period.split('-');
  const idx = parseInt(monthStr, 10) - 1;
  if (idx < 0 || idx > 11) return period;
  const names = short ? MONTH_SHORT[locale] : MONTH_NAMES[locale];
  return `${names[idx]} ${year}`;
}

export function formatDateDisplay(
  isoDate: string | null | undefined,
  locale: LocaleCode = 'en'
): string {
  if (!isoDate) return '—';
  const m = isoDate.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return isoDate;
  const [, y, mo, d] = m;
  const idx = parseInt(mo, 10) - 1;
  return `${d} ${MONTH_SHORT[locale][idx] || mo} ${y}`;
}

export function formatDateTimeDisplay(
  isoTs: string | null | undefined,
  locale: LocaleCode = 'en'
): string {
  if (!isoTs) return '—';
  const dt = new Date(isoTs);
  if (Number.isNaN(dt.getTime())) return formatDateDisplay(isoTs, locale);
  const d = String(dt.getDate()).padStart(2, '0');
  const mo = MONTH_SHORT[locale][dt.getMonth()] || String(dt.getMonth() + 1).padStart(2, '0');
  const y = dt.getFullYear();
  const hh = String(dt.getHours()).padStart(2, '0');
  const mm = String(dt.getMinutes()).padStart(2, '0');
  return `${d} ${mo} ${y}, ${hh}:${mm}`;
}

export function getMonthOptions(locale: LocaleCode = 'en') {
  return MONTH_NAMES[locale].map((label, idx) => ({
    value: idx + 1,
    label,
  }));
}
