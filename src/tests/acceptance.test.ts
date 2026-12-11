import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { KakeiboDatabase } from '../db/database';
import { createKakeiboService, type KakeiboService } from '../services/kakeiboService';
import { DomainValidationError, type Wallet } from '../types/domain';
import { formatRupiah } from '../utils/currency';

const SAMPLE_WALLETS = [
  { name: 'BSI', type: 'bank' as const, initialBalance: 1_000_000 },
  { name: 'BCA', type: 'bank' as const, initialBalance: 1_000_000 },
  { name: 'Jago', type: 'bank' as const, initialBalance: 1_000_000 },
  { name: 'Cash', type: 'cash' as const, initialBalance: 1_000_000 },
  { name: 'iSaku', type: 'ewallet' as const, initialBalance: 1_000_000 },
  { name: 'DANA', type: 'ewallet' as const, initialBalance: 1_000_000 },
  { name: 'GoPay', type: 'ewallet' as const, initialBalance: 1_000_000 },
];

const TEST_PERIOD = { year: 2026, month: 12 };
const TEST_DATE = '2026-12-11';

describe('Kakeibo Mobile — Acceptance Tests (Fase 1)', () => {
  let db: KakeiboDatabase;
  let service: KakeiboService;
  let wallets: Record<string, Wallet>;

  async function seedSevenWallets() {
    const created: Record<string, Wallet> = {};
    for (const item of SAMPLE_WALLETS) {
      created[item.name] = await service.createWallet(item);
    }
    return created;
  }

  beforeEach(async () => {
    db = new KakeiboDatabase(`kakeibo-test-${Math.random().toString(36).slice(2)}`);
    service = createKakeiboService(db);
    wallets = await seedSevenWallets();
  });

  afterEach(async () => {
    db.close();
    await db.delete();
  });

  it('AT-1: Buat 7 kantong masing-masing saldo awal Rp1.000.000 -> total Rp7.000.000', async () => {
    const list = await service.listWallets();
    expect(list).toHaveLength(7);
    for (const wallet of list) {
      expect(wallet.balance).toBe(1_000_000);
    }

    const totalBalance = await service.getTotalBalance();
    expect(totalBalance).toBe(7_000_000);

    const summary = await service.getDashboardSummary(TEST_PERIOD);
    expect(summary.totalBalance).toBe(7_000_000);
    expect(summary.netWorth).toBe(7_000_000);
  });

  it('AT-2: Transfer Rp200.000 BSI -> DANA mengubah kedua kantong, total tetap Rp7.000.000, pemasukan/pengeluaran & pie chart tidak berubah', async () => {
    await service.createTransaction({
      type: 'transfer',
      amount: 200_000,
      walletId: wallets.BSI.id,
      toWalletId: wallets.DANA.id,
      date: TEST_DATE,
      note: 'Top up DANA dari BSI',
    });

    const bsi = await service.getWalletWithBalance(wallets.BSI.id);
    const dana = await service.getWalletWithBalance(wallets.DANA.id);
    expect(bsi.balance).toBe(800_000);
    expect(dana.balance).toBe(1_200_000);

    const summary = await service.getDashboardSummary(TEST_PERIOD);
    expect(summary.totalBalance).toBe(7_000_000);
    expect(summary.monthIncome).toBe(0);
    expect(summary.monthExpense).toBe(0);
    expect(summary.categoryBreakdown.every((item) => item.amount === 0)).toBe(true);
  });

  it('AT-3: Pengeluaran Rp30.000 dari Cash mengurangi saldo Cash dan tercatat di tepat satu dari 4 kategori Kakeibo', async () => {
    const tx = await service.createTransaction({
      type: 'expense',
      amount: 30_000,
      walletId: wallets.Cash.id,
      category: 'survival',
      date: TEST_DATE,
      note: 'Makan siang warteg',
    });

    expect(tx.category).toBe('survival');

    const cash = await service.getWalletWithBalance(wallets.Cash.id);
    expect(cash.balance).toBe(970_000);

    const summary = await service.getDashboardSummary(TEST_PERIOD);
    expect(summary.totalBalance).toBe(6_970_000);
    expect(summary.monthExpense).toBe(30_000);
    expect(summary.monthIncome).toBe(0);

    const nonZeroCategories = summary.categoryBreakdown.filter((item) => item.amount > 0);
    expect(nonZeroCategories).toHaveLength(1);
    expect(nonZeroCategories[0]).toMatchObject({
      category: 'survival',
      amount: 30_000,
      percentage: 100,
    });
  });

  it('AT-4: Pemasukan Rp500.000 ke GoPay menambah saldo GoPay dan total saldo gabungan', async () => {
    await service.createTransaction({
      type: 'income',
      amount: 500_000,
      walletId: wallets.GoPay.id,
      date: TEST_DATE,
      note: 'Freelance desain',
    });

    const gopay = await service.getWalletWithBalance(wallets.GoPay.id);
    expect(gopay.balance).toBe(1_500_000);

    const summary = await service.getDashboardSummary(TEST_PERIOD);
    expect(summary.totalBalance).toBe(7_500_000);
    expect(summary.monthIncome).toBe(500_000);
    expect(summary.monthExpense).toBe(0);
    expect(summary.netWorth).toBe(7_500_000);
  });

  it('AT-5: Pinjaman Rp50.000 tidak dihitung pendapatan; pelunasan sebagian & penuh memperbarui saldo dan sisa hutang tanpa hitung ganda', async () => {
    // Terima pinjaman (hutang) Rp50.000 masuk ke Cash
    const { debt } = await service.createDebt({
      kind: 'debt',
      counterparty: 'Budi',
      principalAmount: 50_000,
      walletId: wallets.Cash.id,
      date: TEST_DATE,
      note: 'Pinjam sementara',
    });

    expect(debt.status).toBe('unpaid');
    expect(debt.remainingAmount).toBe(50_000);

    let cash = await service.getWalletWithBalance(wallets.Cash.id);
    expect(cash.balance).toBe(1_050_000);

    let summary = await service.getDashboardSummary(TEST_PERIOD);
    expect(summary.monthIncome).toBe(0); // Bukan pendapatan!
    expect(summary.monthExpense).toBe(0);
    expect(summary.totalBalance).toBe(7_050_000);
    expect(summary.totalDebt).toBe(50_000);
    expect(summary.netWorth).toBe(7_000_000); // saldo 7.050.000 - hutang 50.000

    // Pelunasan sebagian Rp20.000 dari Cash
    const partial = await service.repayDebt({
      debtId: debt.id,
      amount: 20_000,
      walletId: wallets.Cash.id,
      date: TEST_DATE,
      note: 'Cicilan 1',
    });
    expect(partial.debt.status).toBe('partial');
    expect(partial.debt.paidAmount).toBe(20_000);
    expect(partial.debt.remainingAmount).toBe(30_000);

    cash = await service.getWalletWithBalance(wallets.Cash.id);
    expect(cash.balance).toBe(1_030_000);

    summary = await service.getDashboardSummary(TEST_PERIOD);
    expect(summary.monthExpense).toBe(0); // Pelunasan bukan pengeluaran ganda
    expect(summary.totalDebt).toBe(30_000);
    expect(summary.netWorth).toBe(7_000_000);

    // Pelunasan penuh sisa Rp30.000 dari BSI
    const full = await service.repayDebt({
      debtId: debt.id,
      amount: 30_000,
      walletId: wallets.BSI.id,
      date: TEST_DATE,
      note: 'Pelunasan akhir',
    });
    expect(full.debt.status).toBe('paid');
    expect(full.debt.paidAmount).toBe(50_000);
    expect(full.debt.remainingAmount).toBe(0);

    const bsi = await service.getWalletWithBalance(wallets.BSI.id);
    expect(bsi.balance).toBe(970_000);

    summary = await service.getDashboardSummary(TEST_PERIOD);
    expect(summary.totalBalance).toBe(7_000_000);
    expect(summary.totalDebt).toBe(0);
    expect(summary.netWorth).toBe(7_000_000);
  });

  it('AT-6: Edit dan batalkan transaksi (termasuk transfer) mengoreksi semua dampak saldo secara konsisten', async () => {
    // 1. Buat transfer BSI -> DANA Rp200.000
    const transfer = await service.createTransaction({
      type: 'transfer',
      amount: 200_000,
      walletId: wallets.BSI.id,
      toWalletId: wallets.DANA.id,
      date: TEST_DATE,
    });

    // 2. Edit transfer: ubah nominal jadi Rp350.000 dan tujuan jadi GoPay
    await service.updateTransaction(transfer.id, {
      amount: 350_000,
      toWalletId: wallets.GoPay.id,
    });

    expect((await service.getWalletWithBalance(wallets.BSI.id)).balance).toBe(650_000);
    expect((await service.getWalletWithBalance(wallets.DANA.id)).balance).toBe(1_000_000);
    expect((await service.getWalletWithBalance(wallets.GoPay.id)).balance).toBe(1_350_000);
    expect(await service.getTotalBalance()).toBe(7_000_000);

    // 3. Batalkan transfer -> semua kantong kembali Rp1.000.000
    await service.cancelTransaction(transfer.id);
    expect((await service.getWalletWithBalance(wallets.BSI.id)).balance).toBe(1_000_000);
    expect((await service.getWalletWithBalance(wallets.GoPay.id)).balance).toBe(1_000_000);
    expect(await service.getTotalBalance()).toBe(7_000_000);

    // 4. Buat pengeluaran Cash Rp30.000, edit jadi Rp75.000 dari BCA kategori optional, lalu batalkan
    const expense = await service.createTransaction({
      type: 'expense',
      amount: 30_000,
      walletId: wallets.Cash.id,
      category: 'survival',
      date: TEST_DATE,
    });

    await service.updateTransaction(expense.id, {
      amount: 75_000,
      walletId: wallets.BCA.id,
      category: 'optional',
    });

    expect((await service.getWalletWithBalance(wallets.Cash.id)).balance).toBe(1_000_000);
    expect((await service.getWalletWithBalance(wallets.BCA.id)).balance).toBe(925_000);

    await service.cancelTransaction(expense.id);
    expect((await service.getWalletWithBalance(wallets.BCA.id)).balance).toBe(1_000_000);
    expect(await service.getTotalBalance()).toBe(7_000_000);
  });

  it('AT-7: Transfer asal = tujuan ditolak; nominal 0, negatif, atau non-integer ditolak', async () => {
    await expect(
      service.createTransaction({
        type: 'transfer',
        amount: 100_000,
        walletId: wallets.BSI.id,
        toWalletId: wallets.BSI.id,
        date: TEST_DATE,
      }),
    ).rejects.toMatchObject({ code: 'SAME_TRANSFER_WALLET' });

    const invalidAmounts = [0, -1, -50_000, 12_500.5, 0.01, Number.NaN, Number.POSITIVE_INFINITY];

    for (const amount of invalidAmounts) {
      await expect(
        service.createTransaction({
          type: 'expense',
          amount,
          walletId: wallets.Cash.id,
          category: 'survival',
          date: TEST_DATE,
        }),
      ).rejects.toMatchObject({ code: 'INVALID_AMOUNT' });
    }

    // Validasi saldo awal kantong: negatif atau non-integer ditolak (0 diperbolehkan untuk kantong baru)
    await expect(
      service.createWallet({ name: 'Dompet Minus', type: 'other', initialBalance: -100 }),
    ).rejects.toMatchObject({ code: 'INVALID_AMOUNT' });

    await expect(
      service.createWallet({ name: 'Dompet Desimal', type: 'other', initialBalance: 1000.25 }),
    ).rejects.toMatchObject({ code: 'INVALID_AMOUNT' });

    // Validasi nominal hutang/piutang
    await expect(
      service.createDebt({
        kind: 'debt',
        counterparty: 'Andi',
        principalAmount: 0,
        walletId: wallets.Cash.id,
      }),
    ).rejects.toBeInstanceOf(DomainValidationError);
  });

  describe('Aturan Integritas Tambahan', () => {
    it('Hapus kantong yang sudah punya transaksi otomatis diarsipkan (bukan dihapus permanen)', async () => {
      await service.createTransaction({
        type: 'expense',
        amount: 25_000,
        walletId: wallets.iSaku.id,
        category: 'optional',
        date: TEST_DATE,
      });

      const resultUsed = await service.deleteOrArchiveWallet(wallets.iSaku.id);
      expect(resultUsed.action).toBe('archived');
      expect(resultUsed.wallet.isArchived).toBe(true);

      // Kantong yang belum pernah dipakai boleh dihapus permanen
      const resultUnused = await service.deleteOrArchiveWallet(wallets.Jago.id);
      expect(resultUnused.action).toBe('deleted');

      const activeWallets = await service.listWallets();
      expect(activeWallets.map((w) => w.name)).not.toContain('iSaku');
      expect(activeWallets.map((w) => w.name)).not.toContain('Jago');

      // iSaku tetap ada di daftar arsip dengan saldo akurat Rp975.000
      const allWallets = await service.listWallets({ includeArchived: true });
      const archivedIsaku = allWallets.find((w) => w.id === wallets.iSaku.id);
      expect(archivedIsaku?.isArchived).toBe(true);
      expect(archivedIsaku?.balance).toBe(975_000);
    });

    it('Piutang (pinjaman diberikan) & pelunasannya menjaga kekayaan bersih dan menolak pelunasan berlebih', async () => {
      const { debt: receivable } = await service.createDebt({
        kind: 'receivable',
        counterparty: 'Citra',
        principalAmount: 100_000,
        walletId: wallets.BCA.id,
        date: TEST_DATE,
      });

      expect((await service.getWalletWithBalance(wallets.BCA.id)).balance).toBe(900_000);
      let summary = await service.getDashboardSummary(TEST_PERIOD);
      expect(summary.monthExpense).toBe(0);
      expect(summary.totalReceivable).toBe(100_000);
      expect(summary.netWorth).toBe(7_000_000);

      // Tolak pelunasan melebihi sisa piutang
      await expect(
        service.repayDebt({
          debtId: receivable.id,
          amount: 120_000,
          walletId: wallets.BCA.id,
          date: TEST_DATE,
        }),
      ).rejects.toMatchObject({ code: 'OVERPAYMENT' });

      // Pelunasan penuh masuk ke DANA
      const settled = await service.repayDebt({
        debtId: receivable.id,
        amount: 100_000,
        walletId: wallets.DANA.id,
        date: TEST_DATE,
      });
      expect(settled.debt.status).toBe('paid');
      expect((await service.getWalletWithBalance(wallets.DANA.id)).balance).toBe(1_100_000);

      summary = await service.getDashboardSummary(TEST_PERIOD);
      expect(summary.monthIncome).toBe(0);
      expect(summary.totalReceivable).toBe(0);
      expect(summary.totalBalance).toBe(7_000_000);
      expect(summary.netWorth).toBe(7_000_000);
    });

    it('Menolak kategori di luar 4 kategori Kakeibo dan memformat rupiah sesuai standar Indonesia', async () => {
      await expect(
        service.createTransaction({
          type: 'expense',
          amount: 15_000,
          walletId: wallets.Cash.id,
          // @ts-expect-error pengujian kategori tidak valid pada runtime
          category: 'investasi',
          date: TEST_DATE,
        }),
      ).rejects.toMatchObject({ code: 'INVALID_CATEGORY' });

      expect(formatRupiah(1_250_000)).toBe('Rp 1.250.000');
      expect(formatRupiah(0)).toBe('Rp 0');
      expect(formatRupiah(-50_000)).toBe('-Rp 50.000');
    });
  });
});
