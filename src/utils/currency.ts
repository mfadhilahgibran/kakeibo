import { DomainValidationError } from '../types/domain';

const rupiahFormatter = new Intl.NumberFormat('id-ID', {
  maximumFractionDigits: 0,
  minimumFractionDigits: 0,
});

/**
 * Format integer rupiah ke bentuk "Rp 1.250.000" atau "-Rp 50.000".
 */
export function formatRupiah(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.trunc(amount) : 0;
  const formatted = rupiahFormatter.format(Math.abs(safe));
  return safe < 0 ? `-Rp ${formatted}` : `Rp ${formatted}`;
}

export function assertPositiveIntegerRupiah(value: unknown, fieldName = 'Nominal'): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value <= 0) {
    throw new DomainValidationError(
      'INVALID_AMOUNT',
      `${fieldName} harus berupa bilangan bulat rupiah lebih dari 0.`,
    );
  }
  return value;
}

export function assertNonNegativeIntegerRupiah(value: unknown, fieldName = 'Saldo awal'): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0) {
    throw new DomainValidationError(
      'INVALID_AMOUNT',
      `${fieldName} harus berupa bilangan bulat rupiah minimal 0.`,
    );
  }
  return value;
}
