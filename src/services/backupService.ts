import type { KakeiboDatabase } from '../db/database';
import {
  DEBT_KINDS,
  DomainValidationError,
  KAKEIBO_CATEGORIES,
  LEDGER_TRANSACTION_TYPES,
  WALLET_TYPES,
  type DebtRecord,
  type Transaction,
  type Wallet,
} from '../types/domain';
import {
  assertNonNegativeIntegerRupiah,
  assertPositiveIntegerRupiah,
} from '../utils/currency';
import { assertValidDateString } from '../utils/date';
import { CATEGORY_META, TRANSACTION_TYPE_LABELS } from '../utils/format';

export interface KakeiboBackupPayload {
  app: 'kakeibo-mobile';
  schemaVersion: 1;
  exportedAt: string;
  data: {
    wallets: Wallet[];
    transactions: Transaction[];
    debts: DebtRecord[];
  };
}

export interface RestoreBackupResult {
  walletsCount: number;
  transactionsCount: number;
  debtsCount: number;
}

function escapeCsvCell(raw: string | number): string {
  const str = String(raw);
  // Cegah formula injection saat dibuka di Excel/Sheets
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  if (/[",\r\n]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

function isObjectRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function parseAndValidateBackupPayload(rawJson: string): KakeiboBackupPayload {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    throw new DomainValidationError('INVALID_AMOUNT', 'File backup bukan JSON yang valid.');
  }

  if (
    !isObjectRecord(parsed) ||
    parsed.app !== 'kakeibo-mobile' ||
    parsed.schemaVersion !== 1 ||
    !isObjectRecord(parsed.data)
  ) {
    throw new DomainValidationError(
      'INVALID_TRANSACTION_TYPE',
      'Format file backup tidak dikenali sebagai backup Kakeibo Mobile v1.',
    );
  }

  const rawWallets = parsed.data.wallets;
  const rawTransactions = parsed.data.transactions;
  const rawDebts = parsed.data.debts;

  if (!Array.isArray(rawWallets) || !Array.isArray(rawTransactions) || !Array.isArray(rawDebts)) {
    throw new DomainValidationError(
      'INVALID_TRANSACTION_TYPE',
      'Struktur data backup tidak lengkap (wallets/transactions/debts).',
    );
  }

  const walletIds = new Set<string>();
  const wallets: Wallet[] = rawWallets.map((item) => {
    if (!isObjectRecord(item) || typeof item.id !== 'string' || !item.id.trim()) {
      throw new DomainValidationError('WALLET_NOT_FOUND', 'Data kantong pada backup tidak valid.');
    }
    if (typeof item.name !== 'string' || !item.name.trim()) {
      throw new DomainValidationError('INVALID_WALLET_NAME', 'Nama kantong pada backup kosong.');
    }
    if (typeof item.type !== 'string' || !WALLET_TYPES.includes(item.type as Wallet['type'])) {
      throw new DomainValidationError('INVALID_WALLET_TYPE', 'Jenis kantong pada backup tidak valid.');
    }
    const initialBalance = assertNonNegativeIntegerRupiah(item.initialBalance, 'Saldo awal backup');
    walletIds.add(item.id);
    const now = new Date().toISOString();
    return {
      id: item.id,
      name: item.name.trim(),
      type: item.type as Wallet['type'],
      initialBalance,
      isArchived: Boolean(item.isArchived),
      createdAt: typeof item.createdAt === 'string' ? item.createdAt : now,
      updatedAt: typeof item.updatedAt === 'string' ? item.updatedAt : now,
    };
  });

  const debts: DebtRecord[] = rawDebts.map((item) => {
    if (!isObjectRecord(item) || typeof item.id !== 'string' || !item.id.trim()) {
      throw new DomainValidationError('DEBT_NOT_FOUND', 'Data hutang/piutang pada backup tidak valid.');
    }
    if (typeof item.kind !== 'string' || !DEBT_KINDS.includes(item.kind as DebtRecord['kind'])) {
      throw new DomainValidationError('INVALID_DEBT_KIND', 'Jenis hutang/piutang pada backup tidak valid.');
    }
    if (typeof item.counterparty !== 'string' || !item.counterparty.trim()) {
      throw new DomainValidationError('INVALID_COUNTERPARTY', 'Nama pihak hutang/piutang kosong.');
    }
    const principalAmount = assertPositiveIntegerRupiah(item.principalAmount, 'Nominal pinjaman backup');
    const date = assertValidDateString(String(item.date ?? ''), 'Tanggal pinjaman backup');
    const dueDate =
      typeof item.dueDate === 'string' && item.dueDate
        ? assertValidDateString(item.dueDate, 'Jatuh tempo backup')
        : null;
    const walletId = typeof item.walletId === 'string' && item.walletId ? item.walletId : null;
    if (walletId && !walletIds.has(walletId)) {
      throw new DomainValidationError('WALLET_NOT_FOUND', 'Referensi kantong pada hutang/piutang tidak ditemukan.');
    }
    const now = new Date().toISOString();
    return {
      id: item.id,
      kind: item.kind as DebtRecord['kind'],
      counterparty: item.counterparty.trim(),
      principalAmount,
      walletId,
      date,
      dueDate,
      note: typeof item.note === 'string' ? item.note : '',
      isCancelled: Boolean(item.isCancelled),
      cancelledAt: typeof item.cancelledAt === 'string' ? item.cancelledAt : null,
      createdAt: typeof item.createdAt === 'string' ? item.createdAt : now,
      updatedAt: typeof item.updatedAt === 'string' ? item.updatedAt : now,
    };
  });

  const transactions: Transaction[] = rawTransactions.map((item) => {
    if (!isObjectRecord(item) || typeof item.id !== 'string' || !item.id.trim()) {
      throw new DomainValidationError('TRANSACTION_NOT_FOUND', 'Data transaksi pada backup tidak valid.');
    }
    if (
      typeof item.type !== 'string' ||
      !LEDGER_TRANSACTION_TYPES.includes(item.type as Transaction['type'])
    ) {
      throw new DomainValidationError('INVALID_TRANSACTION_TYPE', 'Jenis transaksi pada backup tidak valid.');
    }
    const amount = assertPositiveIntegerRupiah(item.amount, 'Nominal transaksi backup');
    const date = assertValidDateString(String(item.date ?? ''), 'Tanggal transaksi backup');

    if (typeof item.walletId !== 'string' || !walletIds.has(item.walletId)) {
      throw new DomainValidationError('WALLET_NOT_FOUND', 'Referensi kantong transaksi pada backup tidak ditemukan.');
    }

    let toWalletId: string | null = null;
    let category: Transaction['category'] = null;

    if (item.type === 'transfer') {
      if (typeof item.toWalletId !== 'string' || !walletIds.has(item.toWalletId)) {
        throw new DomainValidationError('MISSING_DESTINATION_WALLET', 'Kantong tujuan transfer pada backup tidak valid.');
      }
      if (item.toWalletId === item.walletId) {
        throw new DomainValidationError('SAME_TRANSFER_WALLET', 'Transfer dengan kantong sama ditemukan pada backup.');
      }
      toWalletId = item.toWalletId;
    } else if (item.type === 'expense') {
      if (
        typeof item.category !== 'string' ||
        !KAKEIBO_CATEGORIES.includes(item.category as NonNullable<Transaction['category']>)
      ) {
        throw new DomainValidationError('INVALID_CATEGORY', 'Kategori pengeluaran pada backup tidak valid.');
      }
      category = item.category as NonNullable<Transaction['category']>;
    }

    const now = new Date().toISOString();
    return {
      id: item.id,
      type: item.type as Transaction['type'],
      amount,
      walletId: item.walletId,
      toWalletId,
      category,
      date,
      note: typeof item.note === 'string' ? item.note : '',
      debtId: typeof item.debtId === 'string' ? item.debtId : null,
      isCancelled: Boolean(item.isCancelled),
      cancelledAt: typeof item.cancelledAt === 'string' ? item.cancelledAt : null,
      createdAt: typeof item.createdAt === 'string' ? item.createdAt : now,
      updatedAt: typeof item.updatedAt === 'string' ? item.updatedAt : now,
    };
  });

  return {
    app: 'kakeibo-mobile',
    schemaVersion: 1,
    exportedAt: typeof parsed.exportedAt === 'string' ? parsed.exportedAt : new Date().toISOString(),
    data: {
      wallets,
      transactions,
      debts,
    },
  };
}

export function createBackupService(db: KakeiboDatabase) {
  async function exportBackupJson(): Promise<string> {
    const payload = await db.transaction('r', [db.wallets, db.transactions, db.debts], async () => {
      const [wallets, transactions, debts] = await Promise.all([
        db.wallets.orderBy('createdAt').toArray(),
        db.transactions.orderBy('createdAt').toArray(),
        db.debts.orderBy('createdAt').toArray(),
      ]);

      const backup: KakeiboBackupPayload = {
        app: 'kakeibo-mobile',
        schemaVersion: 1,
        exportedAt: new Date().toISOString(),
        data: { wallets, transactions, debts },
      };
      return backup;
    });

    return JSON.stringify(payload, null, 2);
  }

  async function importBackupJson(rawJson: string): Promise<RestoreBackupResult> {
    const validated = parseAndValidateBackupPayload(rawJson);

    return db.transaction('rw', [db.wallets, db.transactions, db.debts], async () => {
      await Promise.all([db.wallets.clear(), db.transactions.clear(), db.debts.clear()]);

      if (validated.data.wallets.length > 0) {
        await db.wallets.bulkAdd(validated.data.wallets);
      }
      if (validated.data.debts.length > 0) {
        await db.debts.bulkAdd(validated.data.debts);
      }
      if (validated.data.transactions.length > 0) {
        await db.transactions.bulkAdd(validated.data.transactions);
      }

      return {
        walletsCount: validated.data.wallets.length,
        transactionsCount: validated.data.transactions.length,
        debtsCount: validated.data.debts.length,
      };
    });
  }

  async function exportTransactionsCsv(options?: { includeCancelled?: boolean }): Promise<string> {
    const includeCancelled = options?.includeCancelled ?? false;

    const { wallets, transactions } = await db.transaction(
      'r',
      [db.wallets, db.transactions],
      async () => {
        const [w, t] = await Promise.all([db.wallets.toArray(), db.transactions.toArray()]);
        return { wallets: w, transactions: t };
      },
    );

    const walletMap = new Map<string, string>();
    for (const w of wallets) {
      walletMap.set(w.id, w.name);
    }

    const filtered = transactions
      .filter((tx) => (includeCancelled ? true : !tx.isCancelled))
      .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));

    const header = [
      'Tanggal',
      'Jenis',
      'Kategori',
      'Kantong Asal',
      'Kantong Tujuan',
      'Nominal (Rp)',
      'Catatan',
      'Status',
    ];

    const rows = filtered.map((tx) => [
      escapeCsvCell(tx.date),
      escapeCsvCell(TRANSACTION_TYPE_LABELS[tx.type]),
      escapeCsvCell(tx.category ? CATEGORY_META[tx.category].label : ''),
      escapeCsvCell(walletMap.get(tx.walletId) ?? tx.walletId),
      escapeCsvCell(tx.toWalletId ? walletMap.get(tx.toWalletId) ?? tx.toWalletId : ''),
      escapeCsvCell(tx.amount),
      escapeCsvCell(tx.note),
      escapeCsvCell(tx.isCancelled ? 'Dibatalkan' : 'Aktif'),
    ]);

    // UTF-8 BOM agar karakter Indonesia tampil rapi di Excel & Spreadsheet mobile
    return `\uFEFF${[header.join(','), ...rows.map((r) => r.join(','))].join('\r\n')}`;
  }

  return {
    exportBackupJson,
    importBackupJson,
    exportTransactionsCsv,
  };
}
