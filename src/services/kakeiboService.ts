import { defaultDb, type KakeiboDatabase } from '../db/database';
import { createBackupService } from './backupService';
import { createDebtService } from './debtService';
import { createReportService } from './reportService';
import { createTransactionService } from './transactionService';
import { createWalletService } from './walletService';

export function createKakeiboService(db: KakeiboDatabase = defaultDb) {
  const walletService = createWalletService(db);
  const transactionService = createTransactionService(db);
  const debtService = createDebtService(db);
  const reportService = createReportService(db);
  const backupService = createBackupService(db);

  return {
    ...walletService,
    ...transactionService,
    ...debtService,
    ...reportService,
    ...backupService,
  };
}

export type KakeiboService = ReturnType<typeof createKakeiboService>;

/** Layer service tunggal untuk seluruh mutasi & query UI. */
export const kakeiboService = createKakeiboService(defaultDb);
