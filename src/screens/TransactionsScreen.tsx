import { useMemo, useRef, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  HandCoins,
  Pencil,
  RotateCcw,
  Search,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { ConfirmDialog } from '../components/ConfirmDialog';
import {
  notifyKakeiboChanged,
  useTransactions,
  useWallets,
} from '../hooks/useKakeiboData';
import { kakeiboService } from '../services/kakeiboService';
import {
  DomainValidationError,
  KAKEIBO_CATEGORIES,
  type KakeiboCategory,
  type LedgerTransactionType,
  type Transaction,
} from '../types/domain';
import { formatRupiah } from '../utils/currency';
import { getTodayDateString } from '../utils/date';
import {
  CATEGORY_META,
  formatDateHeading,
  formatMonthYear,
  shiftMonth,
  TRANSACTION_TYPE_LABELS,
} from '../utils/format';
import { gsap, MOTION_QUERIES, pulseElement, useGSAP } from '../utils/gsap';

interface TransactionsScreenProps {
  onEditTransaction: (tx: Transaction) => void;
  onNotify: (message: string, tone?: 'success' | 'error') => void;
}

const FILTER_TYPES: { id: 'all' | 'expense' | 'income' | 'transfer'; label: string }[] = [
  { id: 'all', label: 'Semua' },
  { id: 'expense', label: 'Pengeluaran' },
  { id: 'income', label: 'Pemasukan' },
  { id: 'transfer', label: 'Transfer' },
];

function isEditableUserType(type: LedgerTransactionType): boolean {
  return type === 'expense' || type === 'income' || type === 'transfer';
}

export function TransactionsScreen({
  onEditTransaction,
  onNotify,
}: TransactionsScreenProps) {
  const now = new Date();
  const [period, setPeriod] = useState({ year: now.getFullYear(), month: now.getMonth() + 1 });
  const [allPeriods, setAllPeriods] = useState(false);
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | 'expense' | 'income' | 'transfer'>('all');
  const [walletFilter, setWalletFilter] = useState<string>('');
  const [categoryFilter, setCategoryFilter] = useState<KakeiboCategory | ''>('');
  const [showFilters, setShowFilters] = useState(false);
  const [filtersRendered, setFiltersRendered] = useState(false);
  const [confirmCancelTx, setConfirmCancelTx] = useState<Transaction | null>(null);
  const listContainerRef = useRef<HTMLDivElement | null>(null);
  const filterPanelRef = useRef<HTMLElement | null>(null);

  if (showFilters && !filtersRendered) {
    setFiltersRendered(true);
  }

  const { wallets } = useWallets(true);
  const walletMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const w of wallets) map.set(w.id, w.name);
    return map;
  }, [wallets]);

  const { transactions, loading } = useTransactions({
    year: allPeriods ? undefined : period.year,
    month: allPeriods ? undefined : period.month,
    type: typeFilter,
    walletId: walletFilter || undefined,
    category: categoryFilter || undefined,
    search: search.trim() || undefined,
  });

  const todayIso = getTodayDateString();

  const grouped = useMemo(() => {
    const groups: { date: string; items: Transaction[] }[] = [];
    for (const tx of transactions) {
      const last = groups[groups.length - 1];
      if (last && last.date === tx.date) {
        last.items.push(tx);
      } else {
        groups.push({ date: tx.date, items: [tx] });
      }
    }
    return groups;
  }, [transactions]);

  const activeFilterCount =
    (typeFilter !== 'all' ? 1 : 0) + (walletFilter ? 1 : 0) + (categoryFilter ? 1 : 0);

  const txStaggerKey = transactions
    .slice(0, 15)
    .map((t) => t.id)
    .join(',');

  useGSAP(
    () => {
      if (!filtersRendered || !filterPanelRef.current) return;
      const panel = filterPanelRef.current;
      const mm = gsap.matchMedia();
      mm.add(MOTION_QUERIES, (context) => {
        const reduceMotion = Boolean(context.conditions?.reduceMotion);
        if (showFilters) {
          if (reduceMotion) return;
          gsap.fromTo(
            panel,
            { opacity: 0, y: -12, scale: 0.98 },
            {
              opacity: 1,
              y: 0,
              scale: 1,
              duration: 0.28,
              ease: 'power3.out',
              clearProps: 'transform,opacity',
            },
          );
          return;
        }
        if (reduceMotion) {
          setFiltersRendered(false);
          return;
        }
        gsap.to(panel, {
          opacity: 0,
          y: -10,
          scale: 0.98,
          duration: 0.2,
          ease: 'power2.in',
          onComplete: () => setFiltersRendered(false),
        });
      });
      return () => mm.revert();
    },
    { dependencies: [showFilters, filtersRendered] },
  );

  useGSAP(
    () => {
      if (loading || transactions.length === 0) return;
      const items = listContainerRef.current?.querySelectorAll('.kb-stagger-tx');
      if (!items || items.length === 0) return;

      const targets = Array.from(items).slice(0, 15);
      const mm = gsap.matchMedia();
      mm.add(MOTION_QUERIES, (context) => {
        if (context.conditions?.reduceMotion) return;
        gsap.fromTo(
          targets,
          { opacity: 0, y: 14 },
          {
            opacity: 1,
            y: 0,
            duration: 0.3,
            stagger: 0.035,
            ease: 'power3.out',
            clearProps: 'transform,opacity',
          },
        );
      });
      return () => mm.revert();
    },
    { scope: listContainerRef, dependencies: [loading, txStaggerKey] },
  );

  const handleConfirmCancel = async () => {
    if (!confirmCancelTx) return;
    try {
      await kakeiboService.cancelTransaction(confirmCancelTx.id);
      notifyKakeiboChanged();
      onNotify('Transaksi dibatalkan dan saldo kantong diperbarui.');
    } catch (err) {
      if (err instanceof DomainValidationError) {
        onNotify(err.message, 'error');
      } else {
        onNotify('Gagal membatalkan transaksi.', 'error');
      }
    } finally {
      setConfirmCancelTx(null);
    }
  };

  return (
    <div className="space-y-4">
      <header className="flex items-center justify-between gap-2 pt-1">
        <h1 className="text-2xl font-bold tracking-tight text-[#F5EFE0]">Transaksi</h1>
        <button
          type="button"
          onClick={() => setAllPeriods((prev) => !prev)}
          aria-pressed={allPeriods}
          className={`min-h-[40px] rounded-xl border px-3 text-xs font-medium transition-colors ${
            allPeriods
              ? 'border-[#F5EFE0] bg-[#7A8450]/45 text-[#F5EFE0]'
              : 'border-white/15 bg-white/7 text-[#F5EFE0]/80 hover:bg-white/12'
          }`}
        >
          {allPeriods ? 'Semua Waktu' : 'Per Bulan'}
        </button>
      </header>

      {/* Navigasi Periode Bulan/Tahun */}
      {!allPeriods && (
        <div className="glass-panel flex items-center justify-between px-2 py-1.5">
          <button
            type="button"
            onClick={() => setPeriod((p) => shiftMonth(p, -1))}
            aria-label="Bulan sebelumnya"
            className="inline-flex h-11 w-11 items-center justify-center rounded-xl text-[#F5EFE0]/80 hover:bg-white/10"
          >
            <ChevronLeft className="h-5 w-5" aria-hidden="true" />
          </button>
          <span className="tabular-nums text-sm font-semibold text-[#F5EFE0]">
            {formatMonthYear(period.year, period.month)}
          </span>
          <button
            type="button"
            onClick={() => setPeriod((p) => shiftMonth(p, 1))}
            aria-label="Bulan berikutnya"
            className="inline-flex h-11 w-11 items-center justify-center rounded-xl text-[#F5EFE0]/80 hover:bg-white/10"
          >
            <ChevronRight className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Kolom Cari + Tombol Filter */}
      <div className="flex items-center gap-2">
        <div className="relative flex-1">
          <Search
            className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#F5EFE0]/60"
            aria-hidden="true"
          />
          <input
            type="search"
            aria-label="Cari catatan transaksi"
            placeholder="Cari catatan transaksi..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="kb-input pr-10 pl-10 text-sm"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch('')}
              aria-label="Hapus pencarian"
              className="absolute top-1/2 right-1.5 inline-flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg text-[#F5EFE0]/70 hover:bg-white/10"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={(e) => {
            pulseElement(e.currentTarget);
            setShowFilters((prev) => !prev);
          }}
          aria-expanded={showFilters}
          aria-label="Buka filter transaksi"
          className={`relative inline-flex min-h-[46px] items-center gap-1.5 rounded-[14px] border px-3.5 text-xs font-semibold transition-colors ${
            showFilters || activeFilterCount > 0
              ? 'border-[#F5EFE0] bg-[#7A8450]/45 text-[#F5EFE0]'
              : 'border-white/20 bg-white/8 text-[#F5EFE0]/85 hover:bg-white/12'
          }`}
        >
          <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
          <span>Filter</span>
          {activeFilterCount > 0 && (
            <span className="tabular-nums rounded-full bg-[#F5EFE0] px-1.5 py-0.5 text-[10px] font-bold text-[#1F2A44]">
              {activeFilterCount}
            </span>
          )}
        </button>
      </div>

      {/* Panel Filter */}
      {filtersRendered && (
        <section
          ref={filterPanelRef}
          aria-label="Filter riwayat transaksi"
          className="glass-tile space-y-3.5 p-4"
        >
          {/* Filter Jenis */}
          <div>
            <p className="text-xs font-medium text-[#F5EFE0]/72">Jenis Transaksi</p>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {FILTER_TYPES.map((item) => {
                const active = typeFilter === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setTypeFilter(item.id);
                      if (item.id !== 'expense' && item.id !== 'all') {
                        setCategoryFilter('');
                      }
                    }}
                    aria-pressed={active}
                    className={`min-h-[38px] rounded-xl border px-3 text-xs font-medium transition-colors ${
                      active
                        ? 'border-[#F5EFE0] bg-[#F5EFE0] text-[#1F2A44]'
                        : 'border-white/15 bg-white/6 text-[#F5EFE0]/82 hover:bg-white/12'
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Filter Kantong */}
          {wallets.length > 0 && (
            <div>
              <p className="text-xs font-medium text-[#F5EFE0]/72">Kantong</p>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => setWalletFilter('')}
                  aria-pressed={walletFilter === ''}
                  className={`min-h-[38px] rounded-xl border px-3 text-xs font-medium transition-colors ${
                    walletFilter === ''
                      ? 'border-[#F5EFE0] bg-[#F5EFE0] text-[#1F2A44]'
                      : 'border-white/15 bg-white/6 text-[#F5EFE0]/82 hover:bg-white/12'
                  }`}
                >
                  Semua Kantong
                </button>
                {wallets.map((w) => {
                  const active = walletFilter === w.id;
                  return (
                    <button
                      key={w.id}
                      type="button"
                      onClick={() => setWalletFilter(active ? '' : w.id)}
                      aria-pressed={active}
                      className={`min-h-[38px] rounded-xl border px-3 text-xs font-medium transition-colors ${
                        active
                          ? 'border-[#F5EFE0] bg-[#7A8450]/50 text-[#F5EFE0]'
                          : 'border-white/15 bg-white/6 text-[#F5EFE0]/82 hover:bg-white/12'
                      }`}
                    >
                      {w.name}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Filter 4 Kategori Kakeibo */}
          {(typeFilter === 'all' || typeFilter === 'expense') && (
            <div>
              <p className="text-xs font-medium text-[#F5EFE0]/72">Kategori Pengeluaran</p>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => setCategoryFilter('')}
                  aria-pressed={categoryFilter === ''}
                  className={`min-h-[38px] rounded-xl border px-3 text-xs font-medium transition-colors ${
                    categoryFilter === ''
                      ? 'border-[#F5EFE0] bg-[#F5EFE0] text-[#1F2A44]'
                      : 'border-white/15 bg-white/6 text-[#F5EFE0]/82 hover:bg-white/12'
                  }`}
                >
                  Semua
                </button>
                {KAKEIBO_CATEGORIES.map((cat) => {
                  const meta = CATEGORY_META[cat];
                  const active = categoryFilter === cat;
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setCategoryFilter(active ? '' : cat)}
                      aria-pressed={active}
                      className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border px-3 text-xs font-medium transition-colors ${
                        active
                          ? 'border-[#F5EFE0] bg-white/18 text-[#F5EFE0]'
                          : 'border-white/15 bg-white/6 text-[#F5EFE0]/82 hover:bg-white/12'
                      }`}
                    >
                      <span
                        className="h-2.5 w-2.5 rounded-full"
                        style={{ backgroundColor: meta.color }}
                        aria-hidden="true"
                      />
                      <span>{meta.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {activeFilterCount > 0 && (
            <button
              type="button"
              onClick={() => {
                setTypeFilter('all');
                setWalletFilter('');
                setCategoryFilter('');
              }}
              className="min-h-[38px] text-xs font-semibold text-[#B7C482] underline underline-offset-4"
            >
              Reset semua filter
            </button>
          )}
        </section>
      )}

      {/* Daftar Riwayat */}
      {!loading && grouped.length === 0 ? (
        <div className="glass-tile p-6 text-center">
          <p className="text-sm font-semibold text-[#F5EFE0]">Belum ada transaksi cocok</p>
          <p className="mt-1 text-xs leading-relaxed text-[#F5EFE0]/70">
            {search || activeFilterCount > 0
              ? 'Coba ubah kata kunci atau reset filter untuk melihat transaksi lainnya.'
              : 'Ketuk tombol "+ Catat Transaksi" di bawah untuk mulai mencatat pengeluaran, pemasukan, atau transfer.'}
          </p>
        </div>
      ) : (
        <div ref={listContainerRef} className="space-y-4">
          {grouped.map((group) => (
            <section key={group.date} aria-label={formatDateHeading(group.date, todayIso)}>
              <h2 className="mb-2 px-1 text-xs font-semibold text-[#F5EFE0]/72">
                {formatDateHeading(group.date, todayIso)}
              </h2>
              <ul className="glass-tile divide-y divide-white/10 overflow-hidden">
                {group.items.map((tx) => {
                  const sourceName = walletMap.get(tx.walletId) ?? 'Kantong';
                  const destName = tx.toWalletId ? walletMap.get(tx.toWalletId) ?? 'Kantong' : '';
                  const isExpense = tx.type === 'expense';
                  const isIncome = tx.type === 'income';
                  const isTransfer = tx.type === 'transfer';
                  const isDebtTx = !isEditableUserType(tx.type);
                  const canCancel =
                    tx.type !== 'debt_borrow' && tx.type !== 'receivable_lend';

                  const amountColor = isIncome
                    ? 'text-[#9FD49B]'
                    : isExpense
                      ? 'text-[#F4A292]'
                      : isTransfer
                        ? 'text-[#A3C6EF]'
                        : tx.type === 'debt_borrow' || tx.type === 'receivable_collect'
                          ? 'text-[#A3C6EF]'
                          : 'text-[#F0C674]';

                  const amountPrefix =
                    isIncome || tx.type === 'debt_borrow' || tx.type === 'receivable_collect'
                      ? '+'
                      : isExpense || tx.type === 'debt_repay' || tx.type === 'receivable_lend'
                        ? '-'
                        : '';

                  const catMeta = tx.category ? CATEGORY_META[tx.category] : null;

                  return (
                    <li
                      key={tx.id}
                      className="kb-stagger-tx flex items-start justify-between gap-2.5 p-3.5"
                    >
                      <div className="flex min-w-0 flex-1 items-start gap-3">
                        <div
                          className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
                          style={{
                            backgroundColor: catMeta
                              ? catMeta.softBg
                              : isIncome
                                ? 'rgba(159, 212, 155, 0.16)'
                                : isTransfer
                                  ? 'rgba(163, 198, 239, 0.16)'
                                  : 'rgba(240, 198, 116, 0.16)',
                          }}
                        >
                          {isIncome ? (
                            <ArrowDownLeft className="h-4 w-4 text-[#9FD49B]" aria-hidden="true" />
                          ) : isExpense ? (
                            <ArrowUpRight
                              className="h-4 w-4"
                              style={{ color: catMeta?.color ?? '#F4A292' }}
                              aria-hidden="true"
                            />
                          ) : isTransfer ? (
                            <ArrowLeftRight className="h-4 w-4 text-[#A3C6EF]" aria-hidden="true" />
                          ) : (
                            <HandCoins className="h-4 w-4 text-[#F0C674]" aria-hidden="true" />
                          )}
                        </div>

                        <div className="min-w-0 flex-1">
                          <p className="line-clamp-2 text-sm font-semibold leading-snug text-[#F5EFE0]">
                            {tx.note ||
                              (isTransfer
                                ? `${sourceName} → ${destName}`
                                : catMeta?.label ?? TRANSACTION_TYPE_LABELS[tx.type])}
                          </p>
                          <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-[#F5EFE0]/76">
                            <span>
                              {isTransfer ? `${sourceName} → ${destName}` : sourceName}
                            </span>
                            {catMeta && (
                              <span
                                className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 font-medium text-[#F5EFE0]"
                                style={{ backgroundColor: catMeta.softBg }}
                              >
                                <span
                                  className="h-1.5 w-1.5 rounded-full"
                                  style={{ backgroundColor: catMeta.color }}
                                  aria-hidden="true"
                                />
                                {catMeta.label}
                              </span>
                            )}
                            {isDebtTx && (
                              <span className="rounded-md bg-white/10 px-1.5 py-0.5 font-medium text-[#F5EFE0]/85">
                                {TRANSACTION_TYPE_LABELS[tx.type]}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="flex shrink-0 flex-col items-end gap-1">
                        <span className={`tabular-nums text-sm font-bold ${amountColor}`}>
                          {amountPrefix}
                          {formatRupiah(tx.amount)}
                        </span>
                        <div className="flex items-center gap-0.5">
                          {isEditableUserType(tx.type) && (
                            <button
                              type="button"
                              onClick={() => onEditTransaction(tx)}
                              aria-label={`Ubah transaksi ${tx.note || TRANSACTION_TYPE_LABELS[tx.type]}`}
                              className="inline-flex h-10 w-10 items-center justify-center rounded-xl text-[#F5EFE0]/76 hover:bg-white/10 hover:text-[#F5EFE0]"
                            >
                              <Pencil className="h-4 w-4" aria-hidden="true" />
                            </button>
                          )}
                          {canCancel && (
                            <button
                              type="button"
                              onClick={() => setConfirmCancelTx(tx)}
                              aria-label={`Batalkan transaksi ${tx.note || TRANSACTION_TYPE_LABELS[tx.type]}`}
                              className="inline-flex h-10 w-10 items-center justify-center rounded-xl text-[#F4A292]/90 hover:bg-[#F4A292]/15"
                            >
                              <RotateCcw className="h-4 w-4" aria-hidden="true" />
                            </button>
                          )}
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </div>
      )}

      <ConfirmDialog
        open={confirmCancelTx !== null}
        title="Batalkan transaksi ini?"
        description={
          confirmCancelTx?.type === 'transfer'
            ? 'Transfer ini akan dibatalkan dan saldo kantong asal serta kantong tujuan akan dikembalikan secara otomatis.'
            : confirmCancelTx?.type === 'debt_repay' ||
                confirmCancelTx?.type === 'receivable_collect'
              ? 'Pelunasan ini akan dibatalkan. Saldo kantong dan sisa hutang/piutang akan kembali seperti sebelumnya.'
              : 'Transaksi akan dibatalkan dan saldo kantong terkait langsung diperbarui otomatis.'
        }
        confirmLabel="Ya, Batalkan"
        danger
        onCancel={() => setConfirmCancelTx(null)}
        onConfirm={handleConfirmCancel}
      />
    </div>
  );
}
