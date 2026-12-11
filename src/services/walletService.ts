import type { KakeiboDatabase } from '../db/database';
import {
  DomainValidationError,
  type CreateWalletInput,
  type UpdateWalletInput,
  type Wallet,
  type WalletWithBalance,
} from '../types/domain';
import { assertNonNegativeIntegerRupiah } from '../utils/currency';
import { createId } from '../utils/id';
import { assertWalletName, assertWalletType, computeWalletBalance } from './validation';

export function createWalletService(db: KakeiboDatabase) {
  async function createWallet(input: CreateWalletInput): Promise<Wallet> {
    const name = assertWalletName(input.name);
    const type = assertWalletType(input.type);
    const initialBalance = assertNonNegativeIntegerRupiah(input.initialBalance, 'Saldo awal');
    const now = new Date().toISOString();

    const wallet: Wallet = {
      id: createId(),
      name,
      type,
      initialBalance,
      isArchived: false,
      createdAt: now,
      updatedAt: now,
    };

    await db.wallets.add(wallet);
    return wallet;
  }

  async function updateWallet(id: string, input: UpdateWalletInput): Promise<Wallet> {
    const existing = await db.wallets.get(id);
    if (!existing) {
      throw new DomainValidationError('WALLET_NOT_FOUND', 'Kantong tidak ditemukan.');
    }

    const updated: Wallet = {
      ...existing,
      name: input.name !== undefined ? assertWalletName(input.name) : existing.name,
      type: input.type !== undefined ? assertWalletType(input.type) : existing.type,
      initialBalance:
        input.initialBalance !== undefined
          ? assertNonNegativeIntegerRupiah(input.initialBalance, 'Saldo awal')
          : existing.initialBalance,
      updatedAt: new Date().toISOString(),
    };

    await db.wallets.put(updated);
    return updated;
  }

  async function archiveWallet(id: string): Promise<Wallet> {
    const existing = await db.wallets.get(id);
    if (!existing) {
      throw new DomainValidationError('WALLET_NOT_FOUND', 'Kantong tidak ditemukan.');
    }

    const updated: Wallet = {
      ...existing,
      isArchived: true,
      updatedAt: new Date().toISOString(),
    };
    await db.wallets.put(updated);
    return updated;
  }

  async function restoreWallet(id: string): Promise<Wallet> {
    const existing = await db.wallets.get(id);
    if (!existing) {
      throw new DomainValidationError('WALLET_NOT_FOUND', 'Kantong tidak ditemukan.');
    }

    const updated: Wallet = {
      ...existing,
      isArchived: false,
      updatedAt: new Date().toISOString(),
    };
    await db.wallets.put(updated);
    return updated;
  }

  /**
   * Jika kantong sudah pernah dipakai transaksi atau hutang/piutang, wajib diarsipkan (tidak dihapus permanen).
   */
  async function deleteOrArchiveWallet(
    id: string,
  ): Promise<{ action: 'deleted' | 'archived'; wallet: Wallet }> {
    return db.transaction('rw', [db.wallets, db.transactions, db.debts], async () => {
      const existing = await db.wallets.get(id);
      if (!existing) {
        throw new DomainValidationError('WALLET_NOT_FOUND', 'Kantong tidak ditemukan.');
      }

      const [txFromCount, txToCount, debtCount] = await Promise.all([
        db.transactions.where('walletId').equals(id).count(),
        db.transactions.where('toWalletId').equals(id).count(),
        db.debts.where('walletId').equals(id).count(),
      ]);

      if (txFromCount > 0 || txToCount > 0 || debtCount > 0) {
        const archived: Wallet = {
          ...existing,
          isArchived: true,
          updatedAt: new Date().toISOString(),
        };
        await db.wallets.put(archived);
        return { action: 'archived' as const, wallet: archived };
      }

      await db.wallets.delete(id);
      return { action: 'deleted' as const, wallet: existing };
    });
  }

  async function listWallets(options?: {
    includeArchived?: boolean;
  }): Promise<WalletWithBalance[]> {
    const includeArchived = options?.includeArchived ?? false;

    return db.transaction('r', [db.wallets, db.transactions], async () => {
      const [wallets, transactions] = await Promise.all([
        db.wallets.orderBy('createdAt').toArray(),
        db.transactions.toArray(),
      ]);

      const filtered = includeArchived ? wallets : wallets.filter((w) => !w.isArchived);

      return filtered.map((wallet) => {
        let transactionCount = 0;
        for (const tx of transactions) {
          if (!tx.isCancelled && (tx.walletId === wallet.id || tx.toWalletId === wallet.id)) {
            transactionCount += 1;
          }
        }
        return {
          ...wallet,
          balance: computeWalletBalance(wallet, transactions),
          transactionCount,
        };
      });
    });
  }

  async function getWalletWithBalance(id: string): Promise<WalletWithBalance> {
    return db.transaction('r', [db.wallets, db.transactions], async () => {
      const wallet = await db.wallets.get(id);
      if (!wallet) {
        throw new DomainValidationError('WALLET_NOT_FOUND', 'Kantong tidak ditemukan.');
      }
      const transactions = await db.transactions.toArray();
      let transactionCount = 0;
      for (const tx of transactions) {
        if (!tx.isCancelled && (tx.walletId === wallet.id || tx.toWalletId === wallet.id)) {
          transactionCount += 1;
        }
      }
      return {
        ...wallet,
        balance: computeWalletBalance(wallet, transactions),
        transactionCount,
      };
    });
  }

  async function getTotalBalance(): Promise<number> {
    const allWallets = await listWallets({ includeArchived: true });
    return allWallets.reduce((sum, wallet) => sum + wallet.balance, 0);
  }

  return {
    createWallet,
    updateWallet,
    archiveWallet,
    restoreWallet,
    deleteOrArchiveWallet,
    listWallets,
    getWalletWithBalance,
    getTotalBalance,
  };
}
