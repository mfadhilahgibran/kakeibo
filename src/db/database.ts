import Dexie, { type EntityTable } from 'dexie';
import type { DebtRecord, Transaction, Wallet } from '../types/domain';

export const DEFAULT_DB_NAME = 'kakeibo-mobile-db';

export class KakeiboDatabase extends Dexie {
  wallets!: EntityTable<Wallet, 'id'>;
  transactions!: EntityTable<Transaction, 'id'>;
  debts!: EntityTable<DebtRecord, 'id'>;

  constructor(name: string = DEFAULT_DB_NAME) {
    super(name);

    this.version(1).stores({
      wallets: 'id, name, type, isArchived, createdAt',
      transactions: 'id, type, walletId, toWalletId, category, date, debtId, isCancelled, createdAt',
      debts: 'id, kind, counterparty, walletId, date, isCancelled, createdAt',
    });
  }
}

export const defaultDb = new KakeiboDatabase();
