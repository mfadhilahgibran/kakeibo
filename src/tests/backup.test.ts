import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { KakeiboDatabase } from '../db/database';
import { createKakeiboService, type KakeiboService } from '../services/kakeiboService';
import { DomainValidationError } from '../types/domain';

describe('Kakeibo Mobile — Backup/Restore JSON & Ekspor CSV (Fase 6)', () => {
  let db: KakeiboDatabase;
  let service: KakeiboService;

  beforeEach(() => {
    db = new KakeiboDatabase(`kakeibo-backup-test-${Math.random().toString(36).slice(2)}`);
    service = createKakeiboService(db);
  });

  afterEach(async () => {
    db.close();
    await db.delete();
  });

  it('Backup JSON -> Restore JSON memulihkan seluruh kantong, transaksi, hutang, saldo & kekayaan bersih secara persis', async () => {
    const bsi = await service.createWallet({ name: 'BSI', type: 'bank', initialBalance: 1_000_000 });
    const dana = await service.createWallet({ name: 'DANA', type: 'ewallet', initialBalance: 500_000 });

    await service.createTransaction({
      type: 'transfer',
      amount: 200_000,
      walletId: bsi.id,
      toWalletId: dana.id,
      date: '2026-12-11',
      note: 'Top up',
    });
    await service.createTransaction({
      type: 'expense',
      amount: 35_000,
      walletId: dana.id,
      category: 'survival',
      date: '2026-12-11',
      note: 'Makan siang, teh hangat',
    });
    const { debt } = await service.createDebt({
      kind: 'debt',
      counterparty: 'Budi',
      principalAmount: 50_000,
      walletId: bsi.id,
      date: '2026-12-11',
    });
    await service.repayDebt({
      debtId: debt.id,
      amount: 20_000,
      walletId: bsi.id,
      date: '2026-12-11',
    });

    const summaryBefore = await service.getDashboardSummary({ year: 2026, month: 12 });
    const json = await service.exportBackupJson();

    // Uji restore ke database baru yang kosong
    const restoredDb = new KakeiboDatabase(`kakeibo-restored-${Math.random().toString(36).slice(2)}`);
    const restoredService = createKakeiboService(restoredDb);
    try {
      const result = await restoredService.importBackupJson(json);
      expect(result).toEqual({ walletsCount: 2, transactionsCount: 4, debtsCount: 1 });

      const summaryAfter = await restoredService.getDashboardSummary({ year: 2026, month: 12 });
      expect(summaryAfter.totalBalance).toBe(summaryBefore.totalBalance);
      expect(summaryAfter.monthExpense).toBe(summaryBefore.monthExpense);
      expect(summaryAfter.totalDebt).toBe(30_000);
      expect(summaryAfter.netWorth).toBe(summaryBefore.netWorth);
    } finally {
      restoredDb.close();
      await restoredDb.delete();
    }
  });

  it('Restore JSON tidak valid ditolak dan tidak menghapus data lokal yang sudah ada', async () => {
    await service.createWallet({ name: 'Cash', type: 'cash', initialBalance: 250_000 });

    await expect(service.importBackupJson('{ bukan json')).rejects.toBeInstanceOf(
      DomainValidationError,
    );

    await expect(
      service.importBackupJson(
        JSON.stringify({
          app: 'lain',
          schemaVersion: 1,
          data: { wallets: [], transactions: [], debts: [] },
        }),
      ),
    ).rejects.toBeInstanceOf(DomainValidationError);

    // Data awal tetap aman
    const wallets = await service.listWallets();
    expect(wallets).toHaveLength(1);
    expect(wallets[0].balance).toBe(250_000);
  });

  it('Ekspor CSV menghasilkan UTF-8 BOM, format kolom lengkap, dan melindungi dari formula injection', async () => {
    const cash = await service.createWallet({ name: 'Cash', type: 'cash', initialBalance: 100_000 });
    await service.createTransaction({
      type: 'expense',
      amount: 18_000,
      walletId: cash.id,
      category: 'optional',
      date: '2026-12-11',
      note: '=SUM(A1:A2), "Kopi susu"',
    });

    const csv = await service.exportTransactionsCsv();
    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(csv).toContain('Tanggal,Jenis,Kategori,Kantong Asal,Kantong Tujuan,Nominal (Rp),Catatan,Status');
    expect(csv).toContain('2026-12-11,Pengeluaran,Optional,Cash,,18000');
    // Formula diawali '=' harus dinetralkan dengan tanda petik tunggal & tanda kutip di-escape
    expect(csv).toContain('"\'=SUM(A1:A2), ""Kopi susu"""');
  });
});
