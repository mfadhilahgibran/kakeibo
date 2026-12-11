import type { KakeiboCategory, LedgerTransactionType } from '../types/domain';

const MONTH_NAMES_ID = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
] as const;

const MONTH_SHORT_ID = [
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

export function formatMonthYear(year: number, month: number): string {
  return `${MONTH_NAMES_ID[month - 1] ?? ''} ${year}`;
}

export function formatShortDate(isoDate: string): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  if (!y || !m || !d) return isoDate;
  return `${d} ${MONTH_SHORT_ID[m - 1] ?? ''} ${y}`;
}

export function formatDateHeading(isoDate: string, todayIso: string): string {
  if (isoDate === todayIso) {
    return `Hari ini · ${formatShortDate(isoDate)}`;
  }
  const [y, m, d] = todayIso.split('-').map(Number);
  const yesterday = new Date(y, m - 1, d - 1);
  const yStr = `${yesterday.getFullYear()}-${String(yesterday.getMonth() + 1).padStart(2, '0')}-${String(yesterday.getDate()).padStart(2, '0')}`;
  if (isoDate === yStr) {
    return `Kemarin · ${formatShortDate(isoDate)}`;
  }
  return formatShortDate(isoDate);
}

/**
 * Mengambil hanya digit dari string input dan memformatnya dengan titik ribuan Indonesia.
 */
export function sanitizeDigits(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (!digits) return '';
  return digits.replace(/^0+(?=\d)/, '');
}

export function formatNumberInput(digits: string): string {
  if (!digits) return '';
  return digits.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

export function parseDigitsToInt(digits: string): number {
  if (!digits) return 0;
  const parsed = Number.parseInt(digits, 10);
  return Number.isSafeInteger(parsed) ? parsed : 0;
}

export const CATEGORY_META: Record<
  KakeiboCategory,
  { label: string; hint: string; color: string; softBg: string }
> = {
  survival: {
    label: 'Survival',
    hint: 'Kebutuhan pokok',
    color: '#8FB87B',
    softBg: 'rgba(143, 184, 123, 0.18)',
  },
  optional: {
    label: 'Optional',
    hint: 'Keinginan & jajan',
    color: '#E6B86A',
    softBg: 'rgba(230, 184, 106, 0.18)',
  },
  culture: {
    label: 'Culture',
    hint: 'Buku, kursus, hobi',
    color: '#8BB8E8',
    softBg: 'rgba(139, 184, 232, 0.18)',
  },
  extra: {
    label: 'Extra',
    hint: 'Tak terduga & darurat',
    color: '#E89282',
    softBg: 'rgba(232, 146, 130, 0.18)',
  },
};

export const TRANSACTION_TYPE_LABELS: Record<LedgerTransactionType, string> = {
  expense: 'Pengeluaran',
  income: 'Pemasukan',
  transfer: 'Transfer',
  debt_borrow: 'Pinjaman Diterima',
  debt_repay: 'Bayar Hutang',
  receivable_lend: 'Pinjaman Diberikan',
  receivable_collect: 'Terima Piutang',
};

export function shiftMonth(
  period: { year: number; month: number },
  delta: number,
): { year: number; month: number } {
  const date = new Date(period.year, period.month - 1 + delta, 1);
  return {
    year: date.getFullYear(),
    month: date.getMonth() + 1,
  };
}
