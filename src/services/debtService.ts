import type { KakeiboDatabase } from '../db/database';
import {
  DomainValidationError,
  type CreateDebtInput,
  type DebtKind,
  type DebtRecord,
  type DebtSummary,
  type RepayDebtInput,
  type Transaction,
} from '../types/domain';
import { assertPositiveIntegerRupiah } from '../utils/currency';
import { assertValidDateString, getTodayDateString } from '../utils/date';
import { createId } from '../utils/id';
import { assertCounterparty, assertDebtKind, computeDebtSummary } from './validation';

export function createDebtService(db: KakeiboDatabase) {
  async function createDebt(
    input: CreateDebtInput,
  ): Promise<{ debt: DebtSummary; transaction: Transaction | null }> {
    return db.transaction('rw', [db.wallets, db.debts, db.transactions], async () => {
      const kind = assertDebtKind(input.kind);
      const counterparty = assertCounterparty(input.counterparty);
      const principalAmount = assertPositiveIntegerRupiah(
        input.principalAmount,
        kind === 'debt' ? 'Nominal hutang' : 'Nominal piutang',
      );
      const date = assertValidDateString(input.date ?? getTodayDateString(), 'Tanggal pinjaman');
      const dueDate =
        input.dueDate !== undefined && input.dueDate !== null && input.dueDate !== ''
          ? assertValidDateString(input.dueDate, 'Tanggal jatuh tempo')
          : null;
      const note = (input.note ?? '').trim();

      let walletId: string | null = null;
      if (input.walletId) {
        const wallet = await db.wallets.get(input.walletId);
        if (!wallet) {
          throw new DomainValidationError('WALLET_NOT_FOUND', 'Kantong tidak ditemukan.');
        }
        if (wallet.isArchived) {
          throw new DomainValidationError(
            'WALLET_ARCHIVED',
            'Kantong yang diarsipkan tidak dapat digunakan untuk pinjaman baru.',
          );
        }
        walletId = wallet.id;
      }

      const now = new Date().toISOString();
      const debt: DebtRecord = {
        id: createId(),
        kind,
        counterparty,
        principalAmount,
        walletId,
        date,
        dueDate,
        note,
        isCancelled: false,
        cancelledAt: null,
        createdAt: now,
        updatedAt: now,
      };

      await db.debts.add(debt);

      let linkedTx: Transaction | null = null;
      if (walletId) {
        const defaultLabel =
          kind === 'debt' ? `Pinjaman diterima dari ${counterparty}` : `Pinjaman diberikan ke ${counterparty}`;
        linkedTx = {
          id: createId(),
          type: kind === 'debt' ? 'debt_borrow' : 'receivable_lend',
          amount: principalAmount,
          walletId,
          toWalletId: null,
          category: null,
          date,
          note: note ? `${defaultLabel} — ${note}` : defaultLabel,
          debtId: debt.id,
          isCancelled: false,
          cancelledAt: null,
          createdAt: now,
          updatedAt: now,
        };
        await db.transactions.add(linkedTx);
      }

      return {
        debt: computeDebtSummary(debt, linkedTx ? [linkedTx] : []),
        transaction: linkedTx,
      };
    });
  }

  async function repayDebt(
    input: RepayDebtInput,
  ): Promise<{ debt: DebtSummary; transaction: Transaction }> {
    return db.transaction('rw', [db.wallets, db.debts, db.transactions], async () => {
      const debt = await db.debts.get(input.debtId);
      if (!debt) {
        throw new DomainValidationError('DEBT_NOT_FOUND', 'Catatan hutang/piutang tidak ditemukan.');
      }
      if (debt.isCancelled) {
        throw new DomainValidationError(
          'DEBT_ALREADY_CANCELLED',
          'Catatan hutang/piutang yang dibatalkan tidak dapat dilunasi.',
        );
      }

      const amount = assertPositiveIntegerRupiah(input.amount, 'Nominal pelunasan');
      const date = assertValidDateString(input.date ?? getTodayDateString(), 'Tanggal pelunasan');

      const wallet = await db.wallets.get(input.walletId);
      if (!wallet) {
        throw new DomainValidationError('WALLET_NOT_FOUND', 'Kantong pelunasan tidak ditemukan.');
      }
      if (wallet.isArchived) {
        throw new DomainValidationError(
          'WALLET_ARCHIVED',
          'Kantong yang diarsipkan tidak dapat digunakan untuk pelunasan.',
        );
      }

      const relatedTxs = await db.transactions.where('debtId').equals(debt.id).toArray();
      const currentSummary = computeDebtSummary(debt, relatedTxs);

      if (amount > currentSummary.remainingAmount) {
        throw new DomainValidationError(
          'OVERPAYMENT',
          `Nominal pelunasan melebihi sisa ${debt.kind === 'debt' ? 'hutang' : 'piutang'} (${currentSummary.remainingAmount}).`,
        );
      }

      const now = new Date().toISOString();
      const defaultLabel =
        debt.kind === 'debt'
          ? `Pelunasan hutang ke ${debt.counterparty}`
          : `Pelunasan piutang dari ${debt.counterparty}`;
      const trimmedNote = (input.note ?? '').trim();

      const repaymentTx: Transaction = {
        id: createId(),
        type: debt.kind === 'debt' ? 'debt_repay' : 'receivable_collect',
        amount,
        walletId: wallet.id,
        toWalletId: null,
        category: null,
        date,
        note: trimmedNote ? `${defaultLabel} — ${trimmedNote}` : defaultLabel,
        debtId: debt.id,
        isCancelled: false,
        cancelledAt: null,
        createdAt: now,
        updatedAt: now,
      };

      await db.transactions.add(repaymentTx);

      const updatedSummary = computeDebtSummary(debt, [...relatedTxs, repaymentTx]);
      return {
        debt: updatedSummary,
        transaction: repaymentTx,
      };
    });
  }

  async function cancelDebt(id: string): Promise<DebtRecord> {
    return db.transaction('rw', [db.debts, db.transactions], async () => {
      const debt = await db.debts.get(id);
      if (!debt) {
        throw new DomainValidationError('DEBT_NOT_FOUND', 'Catatan hutang/piutang tidak ditemukan.');
      }
      if (debt.isCancelled) {
        throw new DomainValidationError(
          'DEBT_ALREADY_CANCELLED',
          'Catatan hutang/piutang sudah dibatalkan.',
        );
      }

      const relatedTxs = await db.transactions.where('debtId').equals(debt.id).toArray();
      const repaymentType = debt.kind === 'debt' ? 'debt_repay' : 'receivable_collect';
      const hasActiveRepayments = relatedTxs.some(
        (tx) => !tx.isCancelled && tx.type === repaymentType,
      );
      if (hasActiveRepayments) {
        throw new DomainValidationError(
          'DEBT_HAS_REPAYMENTS',
          'Batalkan transaksi pelunasan terlebih dahulu sebelum membatalkan catatan ini.',
        );
      }

      const now = new Date().toISOString();
      for (const tx of relatedTxs) {
        if (!tx.isCancelled) {
          await db.transactions.put({
            ...tx,
            isCancelled: true,
            cancelledAt: now,
            updatedAt: now,
          });
        }
      }

      const cancelled: DebtRecord = {
        ...debt,
        isCancelled: true,
        cancelledAt: now,
        updatedAt: now,
      };
      await db.debts.put(cancelled);
      return cancelled;
    });
  }

  async function listDebts(options?: {
    kind?: DebtKind;
    includeCancelled?: boolean;
  }): Promise<DebtSummary[]> {
    const includeCancelled = options?.includeCancelled ?? false;

    return db.transaction('r', [db.debts, db.transactions], async () => {
      const [debts, transactions] = await Promise.all([
        db.debts.toArray(),
        db.transactions.toArray(),
      ]);

      return debts
        .filter((debt) => {
          if (!includeCancelled && debt.isCancelled) return false;
          if (options?.kind && debt.kind !== options.kind) return false;
          return true;
        })
        .map((debt) => computeDebtSummary(debt, transactions))
        .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
    });
  }

  async function getDebtById(id: string): Promise<DebtSummary | undefined> {
    return db.transaction('r', [db.debts, db.transactions], async () => {
      const debt = await db.debts.get(id);
      if (!debt) return undefined;
      const relatedTxs = await db.transactions.where('debtId').equals(id).toArray();
      return computeDebtSummary(debt, relatedTxs);
    });
  }

  return {
    createDebt,
    repayDebt,
    cancelDebt,
    listDebts,
    getDebtById,
  };
}
