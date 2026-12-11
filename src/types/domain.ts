export const WALLET_TYPES = ['bank', 'cash', 'ewallet', 'savings', 'other'] as const;
export type WalletType = (typeof WALLET_TYPES)[number];

export const WALLET_TYPE_LABELS: Record<WalletType, string> = {
  bank: 'Bank',
  cash: 'Tunai',
  ewallet: 'E-wallet',
  savings: 'Tabungan',
  other: 'Lainnya',
};

export const KAKEIBO_CATEGORIES = ['survival', 'optional', 'culture', 'extra'] as const;
export type KakeiboCategory = (typeof KAKEIBO_CATEGORIES)[number];

export const KAKEIBO_CATEGORY_LABELS: Record<KakeiboCategory, string> = {
  survival: 'Survival',
  optional: 'Optional',
  culture: 'Culture',
  extra: 'Extra',
};

export const USER_TRANSACTION_TYPES = ['expense', 'income', 'transfer'] as const;
export type UserTransactionType = (typeof USER_TRANSACTION_TYPES)[number];

export const LEDGER_TRANSACTION_TYPES = [
  'expense',
  'income',
  'transfer',
  'debt_borrow',
  'debt_repay',
  'receivable_lend',
  'receivable_collect',
] as const;
export type LedgerTransactionType = (typeof LEDGER_TRANSACTION_TYPES)[number];

export const DEBT_KINDS = ['debt', 'receivable'] as const;
export type DebtKind = (typeof DEBT_KINDS)[number];

export const DEBT_STATUSES = ['unpaid', 'partial', 'paid'] as const;
export type DebtStatus = (typeof DEBT_STATUSES)[number];

export const DEBT_STATUS_LABELS: Record<DebtStatus, string> = {
  unpaid: 'Belum Lunas',
  partial: 'Dibayar Sebagian',
  paid: 'Lunas',
};

export interface Wallet {
  id: string;
  name: string;
  type: WalletType;
  /** Disimpan sebagai integer rupiah (>= 0). */
  initialBalance: number;
  isArchived: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface WalletWithBalance extends Wallet {
  /** Dihitung dinamis: initialBalance + semua transaksi aktif terkait. */
  balance: number;
  transactionCount: number;
}

export interface Transaction {
  id: string;
  type: LedgerTransactionType;
  /** Disimpan sebagai integer rupiah (> 0). */
  amount: number;
  /** Kantong utama; untuk transfer merupakan kantong asal. */
  walletId: string;
  /** Khusus transfer: kantong tujuan (harus berbeda dari walletId). */
  toWalletId: string | null;
  /** Khusus expense: tepat satu dari 4 kategori Kakeibo. */
  category: KakeiboCategory | null;
  /** Format lokal YYYY-MM-DD. */
  date: string;
  note: string;
  /** Referensi ke DebtRecord jika transaksi berasal dari hutang/piutang atau pelunasannya. */
  debtId: string | null;
  isCancelled: boolean;
  cancelledAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface DebtRecord {
  id: string;
  kind: DebtKind;
  counterparty: string;
  /** Pokok pinjaman sebagai integer rupiah (> 0). */
  principalAmount: number;
  /** Kantong yang terdampak saat pinjaman dicatat (null bila pencatatan historis tanpa mutasi kantong). */
  walletId: string | null;
  /** Format lokal YYYY-MM-DD. */
  date: string;
  dueDate: string | null;
  note: string;
  isCancelled: boolean;
  cancelledAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface DebtSummary extends DebtRecord {
  paidAmount: number;
  remainingAmount: number;
  status: DebtStatus;
}

export interface CategoryBreakdownItem {
  category: KakeiboCategory;
  label: string;
  amount: number;
  percentage: number;
}

export interface DashboardSummary {
  totalBalance: number;
  wallets: WalletWithBalance[];
  monthExpense: number;
  monthIncome: number;
  categoryBreakdown: CategoryBreakdownItem[];
  totalReceivable: number;
  totalDebt: number;
  /** Kekayaan bersih = totalBalance + totalReceivable - totalDebt */
  netWorth: number;
  period: {
    year: number;
    month: number;
  };
}

export interface CreateWalletInput {
  name: string;
  type: WalletType;
  initialBalance: number;
}

export interface UpdateWalletInput {
  name?: string;
  type?: WalletType;
  initialBalance?: number;
}

export interface CreateTransactionInput {
  type: UserTransactionType;
  amount: number;
  walletId: string;
  toWalletId?: string | null;
  category?: KakeiboCategory | null;
  date?: string;
  note?: string;
}

export interface UpdateTransactionInput {
  type?: UserTransactionType;
  amount?: number;
  walletId?: string;
  toWalletId?: string | null;
  category?: KakeiboCategory | null;
  date?: string;
  note?: string;
}

export interface TransactionFilter {
  year?: number;
  month?: number;
  type?: LedgerTransactionType | 'all';
  walletId?: string;
  category?: KakeiboCategory;
  search?: string;
  includeCancelled?: boolean;
}

export interface CreateDebtInput {
  kind: DebtKind;
  counterparty: string;
  principalAmount: number;
  walletId?: string | null;
  date?: string;
  dueDate?: string | null;
  note?: string;
}

export interface RepayDebtInput {
  debtId: string;
  amount: number;
  walletId: string;
  date?: string;
  note?: string;
}

export type ValidationErrorCode =
  | 'INVALID_AMOUNT'
  | 'INVALID_WALLET_NAME'
  | 'INVALID_WALLET_TYPE'
  | 'WALLET_NOT_FOUND'
  | 'WALLET_ARCHIVED'
  | 'SAME_TRANSFER_WALLET'
  | 'MISSING_DESTINATION_WALLET'
  | 'INVALID_CATEGORY'
  | 'INVALID_TRANSACTION_TYPE'
  | 'TRANSACTION_NOT_FOUND'
  | 'TRANSACTION_ALREADY_CANCELLED'
  | 'PROTECTED_LEDGER_TRANSACTION'
  | 'INVALID_DATE'
  | 'INVALID_COUNTERPARTY'
  | 'INVALID_DEBT_KIND'
  | 'DEBT_NOT_FOUND'
  | 'DEBT_ALREADY_CANCELLED'
  | 'DEBT_HAS_REPAYMENTS'
  | 'OVERPAYMENT';

export class DomainValidationError extends Error {
  readonly code: ValidationErrorCode;

  constructor(code: ValidationErrorCode, message: string) {
    super(message);
    this.name = 'DomainValidationError';
    this.code = code;
  }
}
