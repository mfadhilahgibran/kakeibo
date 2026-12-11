import type { KakeiboDatabase } from '../db/database';
import {
  KAKEIBO_CATEGORIES,
  KAKEIBO_CATEGORY_LABELS,
  type CategoryBreakdownItem,
  type DashboardSummary,
  type KakeiboCategory,
  type WalletWithBalance,
} from '../types/domain';
import { getMonthDateBounds } from '../utils/date';
import { computeDebtSummary, computeWalletBalance } from './validation';

export function createReportService(db: KakeiboDatabase) {
  async function getDashboardSummary(period?: {
    year: number;
    month: number;
  }): Promise<DashboardSummary> {
    const now = new Date();
    const year = period?.year ?? now.getFullYear();
    const month = period?.month ?? now.getMonth() + 1;
    const { start, end } = getMonthDateBounds(year, month);

    return db.transaction('r', [db.wallets, db.transactions, db.debts], async () => {
      const [wallets, transactions, debts] = await Promise.all([
        db.wallets.orderBy('createdAt').toArray(),
        db.transactions.toArray(),
        db.debts.toArray(),
      ]);

      const walletsWithBalance: WalletWithBalance[] = wallets.map((wallet) => {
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

      const totalBalance = walletsWithBalance.reduce((sum, wallet) => sum + wallet.balance, 0);

      let monthExpense = 0;
      let monthIncome = 0;
      const categoryTotals: Record<KakeiboCategory, number> = {
        survival: 0,
        optional: 0,
        culture: 0,
        extra: 0,
      };

      for (const tx of transactions) {
        if (tx.isCancelled) continue;
        if (tx.date < start || tx.date > end) continue;

        if (tx.type === 'expense' && tx.category) {
          monthExpense += tx.amount;
          categoryTotals[tx.category] += tx.amount;
        } else if (tx.type === 'income') {
          monthIncome += tx.amount;
        }
      }

      const categoryBreakdown: CategoryBreakdownItem[] = KAKEIBO_CATEGORIES.map((category) => {
        const amount = categoryTotals[category];
        const percentage =
          monthExpense > 0 ? Math.round((amount / monthExpense) * 1000) / 10 : 0;
        return {
          category,
          label: KAKEIBO_CATEGORY_LABELS[category],
          amount,
          percentage,
        };
      });

      let totalReceivable = 0;
      let totalDebt = 0;
      for (const debt of debts) {
        if (debt.isCancelled) continue;
        const summary = computeDebtSummary(debt, transactions);
        if (debt.kind === 'receivable') {
          totalReceivable += summary.remainingAmount;
        } else {
          totalDebt += summary.remainingAmount;
        }
      }

      const netWorth = totalBalance + totalReceivable - totalDebt;

      return {
        totalBalance,
        wallets: walletsWithBalance,
        monthExpense,
        monthIncome,
        categoryBreakdown,
        totalReceivable,
        totalDebt,
        netWorth,
        period: { year, month },
      };
    });
  }

  return {
    getDashboardSummary,
  };
}
