import type { KakeiboDatabase } from '../db/database';
import {
  DomainValidationError,
  type CreateTransactionInput,
  type KakeiboCategory,
  type Transaction,
  type TransactionFilter,
  type UpdateTransactionInput,
  type UserTransactionType,
} from '../types/domain';
import { assertPositiveIntegerRupiah } from '../utils/currency';
import { assertValidDateString, getMonthDateBounds, getTodayDateString } from '../utils/date';
import { createId } from '../utils/id';
import { assertCategory, assertUserTransactionType } from './validation';

const USER_EDITABLE_TYPES = new Set<string>(['expense', 'income', 'transfer']);

export function createTransactionService(db: KakeiboDatabase) {
  async function validateTransactionFields(
    params: {
      type: UserTransactionType;
      amount: number;
      walletId: string;
      toWalletId: string | null;
      category: KakeiboCategory | null;
      date: string;
    },
    allowedArchivedWalletIds: ReadonlySet<string> = new Set(),
  ) {
    const type = assertUserTransactionType(params.type);
    const amount = assertPositiveIntegerRupiah(params.amount, 'Nominal transaksi');
    const date = assertValidDateString(params.date, 'Tanggal transaksi');

    const sourceWallet = await db.wallets.get(params.walletId);
    if (!sourceWallet) {
      throw new DomainValidationError('WALLET_NOT_FOUND', 'Kantong asal tidak ditemukan.');
    }
    if (sourceWallet.isArchived && !allowedArchivedWalletIds.has(sourceWallet.id)) {
      throw new DomainValidationError(
        'WALLET_ARCHIVED',
        'Kantong yang diarsipkan tidak dapat menerima transaksi baru.',
      );
    }

    let toWalletId: string | null = null;
    let category: KakeiboCategory | null = null;

    if (type === 'transfer') {
      if (!params.toWalletId) {
        throw new DomainValidationError(
          'MISSING_DESTINATION_WALLET',
          'Kantong tujuan wajib dipilih untuk transfer.',
        );
      }
      if (params.toWalletId === params.walletId) {
        throw new DomainValidationError(
          'SAME_TRANSFER_WALLET',
          'Kantong asal dan kantong tujuan transfer tidak boleh sama.',
        );
      }
      const destWallet = await db.wallets.get(params.toWalletId);
      if (!destWallet) {
        throw new DomainValidationError('WALLET_NOT_FOUND', 'Kantong tujuan tidak ditemukan.');
      }
      if (destWallet.isArchived && !allowedArchivedWalletIds.has(destWallet.id)) {
        throw new DomainValidationError(
          'WALLET_ARCHIVED',
          'Kantong tujuan yang diarsipkan tidak dapat menerima transfer baru.',
        );
      }
      toWalletId = destWallet.id;
      category = null;
    } else if (type === 'expense') {
      category = assertCategory(params.category);
      toWalletId = null;
    } else {
      category = null;
      toWalletId = null;
    }

    return { type, amount, walletId: sourceWallet.id, toWalletId, category, date };
  }

  async function createTransaction(input: CreateTransactionInput): Promise<Transaction> {
    return db.transaction('rw', [db.wallets, db.transactions], async () => {
      const validated = await validateTransactionFields({
        type: input.type,
        amount: input.amount,
        walletId: input.walletId,
        toWalletId: input.toWalletId ?? null,
        category: input.category ?? null,
        date: input.date ?? getTodayDateString(),
      });

      const now = new Date().toISOString();
      const tx: Transaction = {
        id: createId(),
        type: validated.type,
        amount: validated.amount,
        walletId: validated.walletId,
        toWalletId: validated.toWalletId,
        category: validated.category,
        date: validated.date,
        note: (input.note ?? '').trim(),
        debtId: null,
        isCancelled: false,
        cancelledAt: null,
        createdAt: now,
        updatedAt: now,
      };

      await db.transactions.add(tx);
      return tx;
    });
  }

  async function updateTransaction(
    id: string,
    patch: UpdateTransactionInput,
  ): Promise<Transaction> {
    return db.transaction('rw', [db.wallets, db.transactions], async () => {
      const existing = await db.transactions.get(id);
      if (!existing) {
        throw new DomainValidationError('TRANSACTION_NOT_FOUND', 'Transaksi tidak ditemukan.');
      }
      if (existing.isCancelled) {
        throw new DomainValidationError(
          'TRANSACTION_ALREADY_CANCELLED',
          'Transaksi yang sudah dibatalkan tidak dapat diubah.',
        );
      }
      if (!USER_EDITABLE_TYPES.has(existing.type)) {
        throw new DomainValidationError(
          'PROTECTED_LEDGER_TRANSACTION',
          'Transaksi hutang/piutang hanya dapat dikelola melalui menu Piutang & Hutang.',
        );
      }

      const allowedArchived = new Set<string>([existing.walletId]);
      if (existing.toWalletId) {
        allowedArchived.add(existing.toWalletId);
      }

      const nextType = (patch.type ?? existing.type) as UserTransactionType;
      const validated = await validateTransactionFields(
        {
          type: nextType,
          amount: patch.amount ?? existing.amount,
          walletId: patch.walletId ?? existing.walletId,
          toWalletId:
            patch.toWalletId !== undefined
              ? patch.toWalletId
              : nextType === 'transfer'
                ? existing.toWalletId
                : null,
          category:
            patch.category !== undefined
              ? patch.category
              : nextType === 'expense'
                ? existing.category
                : null,
          date: patch.date ?? existing.date,
        },
        allowedArchived,
      );

      const updated: Transaction = {
        ...existing,
        type: validated.type,
        amount: validated.amount,
        walletId: validated.walletId,
        toWalletId: validated.toWalletId,
        category: validated.category,
        date: validated.date,
        note: patch.note !== undefined ? patch.note.trim() : existing.note,
        updatedAt: new Date().toISOString(),
      };

      await db.transactions.put(updated);
      return updated;
    });
  }

  async function cancelTransaction(id: string): Promise<Transaction> {
    return db.transaction('rw', [db.transactions], async () => {
      const existing = await db.transactions.get(id);
      if (!existing) {
        throw new DomainValidationError('TRANSACTION_NOT_FOUND', 'Transaksi tidak ditemukan.');
      }
      if (existing.isCancelled) {
        throw new DomainValidationError(
          'TRANSACTION_ALREADY_CANCELLED',
          'Transaksi sudah dibatalkan sebelumnya.',
        );
      }
      if (existing.type === 'debt_borrow' || existing.type === 'receivable_lend') {
        throw new DomainValidationError(
          'PROTECTED_LEDGER_TRANSACTION',
          'Batalkan pokok hutang/piutang melalui menu Piutang & Hutang agar saldo tetap konsisten.',
        );
      }

      const now = new Date().toISOString();
      const cancelled: Transaction = {
        ...existing,
        isCancelled: true,
        cancelledAt: now,
        updatedAt: now,
      };
      await db.transactions.put(cancelled);
      return cancelled;
    });
  }

  async function getTransactionById(id: string): Promise<Transaction | undefined> {
    return db.transactions.get(id);
  }

  async function listTransactions(filter: TransactionFilter = {}): Promise<Transaction[]> {
    const all = await db.transactions.toArray();
    const includeCancelled = filter.includeCancelled ?? false;
    const searchLower = filter.search?.trim().toLowerCase() ?? '';

    let monthBounds: { start: string; end: string } | null = null;
    if (filter.year !== undefined && filter.month !== undefined) {
      monthBounds = getMonthDateBounds(filter.year, filter.month);
    }

    const filtered = all.filter((tx) => {
      if (!includeCancelled && tx.isCancelled) {
        return false;
      }
      if (monthBounds) {
        if (tx.date < monthBounds.start || tx.date > monthBounds.end) {
          return false;
        }
      } else if (filter.year !== undefined) {
        if (!tx.date.startsWith(`${filter.year}-`)) {
          return false;
        }
      }
      if (filter.type && filter.type !== 'all' && tx.type !== filter.type) {
        return false;
      }
      if (filter.walletId && tx.walletId !== filter.walletId && tx.toWalletId !== filter.walletId) {
        return false;
      }
      if (filter.category && tx.category !== filter.category) {
        return false;
      }
      if (searchLower && !tx.note.toLowerCase().includes(searchLower)) {
        return false;
      }
      return true;
    });

    filtered.sort((a, b) => {
      if (a.date !== b.date) {
        return b.date.localeCompare(a.date);
      }
      return b.createdAt.localeCompare(a.createdAt);
    });

    return filtered;
  }

  return {
    createTransaction,
    updateTransaction,
    cancelTransaction,
    getTransactionById,
    listTransactions,
  };
}
