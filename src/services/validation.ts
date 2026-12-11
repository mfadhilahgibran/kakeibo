import {
  DEBT_KINDS,
  DomainValidationError,
  KAKEIBO_CATEGORIES,
  USER_TRANSACTION_TYPES,
  WALLET_TYPES,
  type DebtKind,
  type DebtRecord,
  type DebtStatus,
  type DebtSummary,
  type KakeiboCategory,
  type Transaction,
  type UserTransactionType,
  type Wallet,
  type WalletType,
} from '../types/domain';

export function assertWalletName(value: unknown): string {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new DomainValidationError('INVALID_WALLET_NAME', 'Nama kantong tidak boleh kosong.');
  }
  return value.trim();
}

export function assertWalletType(value: unknown): WalletType {
  if (typeof value !== 'string' || !WALLET_TYPES.includes(value as WalletType)) {
    throw new DomainValidationError('INVALID_WALLET_TYPE', 'Jenis kantong tidak valid.');
  }
  return value as WalletType;
}

export function assertCategory(value: unknown): KakeiboCategory {
  if (typeof value !== 'string' || !KAKEIBO_CATEGORIES.includes(value as KakeiboCategory)) {
    throw new DomainValidationError(
      'INVALID_CATEGORY',
      'Kategori pengeluaran harus salah satu dari: Survival, Optional, Culture, Extra.',
    );
  }
  return value as KakeiboCategory;
}

export function assertUserTransactionType(value: unknown): UserTransactionType {
  if (
    typeof value !== 'string' ||
    !USER_TRANSACTION_TYPES.includes(value as UserTransactionType)
  ) {
    throw new DomainValidationError(
      'INVALID_TRANSACTION_TYPE',
      'Jenis transaksi harus Pengeluaran, Pemasukan, atau Transfer.',
    );
  }
  return value as UserTransactionType;
}

export function assertDebtKind(value: unknown): DebtKind {
  if (typeof value !== 'string' || !DEBT_KINDS.includes(value as DebtKind)) {
    throw new DomainValidationError('INVALID_DEBT_KIND', 'Jenis catatan harus Hutang atau Piutang.');
  }
  return value as DebtKind;
}

export function assertCounterparty(value: unknown): string {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new DomainValidationError('INVALID_COUNTERPARTY', 'Nama pihak tidak boleh kosong.');
  }
  return value.trim();
}

/**
 * Menghitung perubahan saldo satu kantong dari satu transaksi.
 * Transaksi yang dibatalkan selalu bernilai 0.
 */
export function getWalletDeltaForTransaction(tx: Transaction, walletId: string): number {
  if (tx.isCancelled) {
    return 0;
  }

  switch (tx.type) {
    case 'income':
    case 'debt_borrow':
    case 'receivable_collect':
      return tx.walletId === walletId ? tx.amount : 0;

    case 'expense':
    case 'debt_repay':
    case 'receivable_lend':
      return tx.walletId === walletId ? -tx.amount : 0;

    case 'transfer': {
      let delta = 0;
      if (tx.walletId === walletId) {
        delta -= tx.amount;
      }
      if (tx.toWalletId === walletId) {
        delta += tx.amount;
      }
      return delta;
    }
  }
}

/**
 * Menghitung saldo dinamis kantong: saldo awal + seluruh dampak transaksi aktif terkait.
 */
export function computeWalletBalance(
  wallet: Wallet,
  transactions: readonly Transaction[],
): number {
  let balance = wallet.initialBalance;
  for (const tx of transactions) {
    balance += getWalletDeltaForTransaction(tx, wallet.id);
  }
  return balance;
}

export function deriveDebtStatus(paidAmount: number, remainingAmount: number): DebtStatus {
  if (remainingAmount <= 0) {
    return 'paid';
  }
  if (paidAmount > 0) {
    return 'partial';
  }
  return 'unpaid';
}

/**
 * Menghitung ringkasan hutang/piutang secara dinamis dari transaksi pelunasan aktif.
 */
export function computeDebtSummary(
  debt: DebtRecord,
  transactions: readonly Transaction[],
): DebtSummary {
  const repaymentType = debt.kind === 'debt' ? 'debt_repay' : 'receivable_collect';
  let paidAmount = 0;

  for (const tx of transactions) {
    if (!tx.isCancelled && tx.debtId === debt.id && tx.type === repaymentType) {
      paidAmount += tx.amount;
    }
  }

  const remainingAmount = Math.max(0, debt.principalAmount - paidAmount);
  return {
    ...debt,
    paidAmount,
    remainingAmount,
    status: deriveDebtStatus(paidAmount, remainingAmount),
  };
}
