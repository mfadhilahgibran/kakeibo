import { DomainValidationError } from '../types/domain';

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export function getTodayDateString(now: Date = new Date()): string {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function assertValidDateString(value: string, fieldName = 'Tanggal'): string {
  if (!DATE_PATTERN.test(value)) {
    throw new DomainValidationError('INVALID_DATE', `${fieldName} harus berformat YYYY-MM-DD.`);
  }
  const [year, month, day] = value.split('-').map(Number);
  const parsed = new Date(year, month - 1, day);
  if (
    parsed.getFullYear() !== year ||
    parsed.getMonth() !== month - 1 ||
    parsed.getDate() !== day
  ) {
    throw new DomainValidationError('INVALID_DATE', `${fieldName} tidak valid.`);
  }
  return value;
}

export function getMonthDateBounds(year: number, month: number): { start: string; end: string } {
  const paddedMonth = String(month).padStart(2, '0');
  const lastDay = new Date(year, month, 0).getDate();
  return {
    start: `${year}-${paddedMonth}-01`,
    end: `${year}-${paddedMonth}-${String(lastDay).padStart(2, '0')}`,
  };
}
