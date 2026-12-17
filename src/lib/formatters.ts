import { format, parseISO, isValid } from 'date-fns';
import { id as idLocale } from 'date-fns/locale';

/**
 * Format angka bulat ke standar Rupiah Koperasi Sunday: "Rp2.000.000"
 * (tanpa spasi setelah Rp, pemisah ribuan titik, tanpa desimal ,00).
 */
export function formatRupiah(amount: number | null | undefined): string {
  const safe = typeof amount === 'number' && Number.isFinite(amount) ? Math.round(amount) : 0;
  const prefix = safe < 0 ? '-Rp' : 'Rp';
  return `${prefix}${Math.abs(safe).toLocaleString('id-ID')}`;
}

/**
 * Format angka bulat dengan pemisah titik tanpa prefix Rp (untuk CurrencyInput): "2.000.000"
 */
export function formatThousandDots(amount: number | null | undefined): string {
  if (amount === null || amount === undefined || !Number.isFinite(amount) || amount <= 0) {
    return '';
  }
  return Math.round(amount).toLocaleString('id-ID');
}

/**
 * Ambil digit murni dari input user untuk menghasilkan integer Rupiah.
 */
export function parseRupiahInput(raw: string): number {
  const digits = raw.replace(/\D/g, '');
  if (!digits) return 0;
  const parsed = Number.parseInt(digits, 10);
  return Number.isSafeInteger(parsed) ? parsed : 0;
}

/**
 * Format tanggal ISO ("2026-12-16") menjadi "16 Des 2026" atau "16 Desember 2026".
 */
export function formatTanggal(isoDate: string | null | undefined, long = false): string {
  if (!isoDate) return '-';
  const parsed = parseISO(isoDate);
  if (!isValid(parsed)) return isoDate;
  return format(parsed, long ? 'd MMMM yyyy' : 'd MMM yyyy', { locale: idLocale });
}

/**
 * Format periode "YYYY-MM" menjadi "Desember 2026".
 */
export function formatPeriode(periodKey: string | null | undefined): string {
  if (!periodKey) return '-';
  const parsed = parseISO(`${periodKey}-01`);
  if (!isValid(parsed)) return periodKey;
  return format(parsed, 'MMMM yyyy', { locale: idLocale });
}

/**
 * Hitung simulasi pinjaman bunga flat per pinjaman.
 */
export function calculateFlatLoanSimulation(
  principal: number,
  tenorMonths: number,
  interestRatePct: number
): {
  totalInterest: number;
  totalRepayment: number;
  monthlyInstallment: number;
} {
  if (principal <= 0 || tenorMonths <= 0) {
    return { totalInterest: 0, totalRepayment: 0, monthlyInstallment: 0 };
  }
  const totalInterest = Math.round((principal * interestRatePct) / 100);
  const totalRepayment = principal + totalInterest;
  const monthlyInstallment = Math.round(totalRepayment / tenorMonths);
  return { totalInterest, totalRepayment, monthlyInstallment };
}
