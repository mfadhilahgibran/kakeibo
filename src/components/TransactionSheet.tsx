import { useEffect, useId, useState, type FormEvent } from 'react';
import { ArrowRight, X } from 'lucide-react';
import { BottomSheetFrame } from './BottomSheetFrame';
import { notifyKakeiboChanged } from '../hooks/useKakeiboData';
import { kakeiboService } from '../services/kakeiboService';
import {
  DomainValidationError,
  KAKEIBO_CATEGORIES,
  WALLET_TYPE_LABELS,
  type KakeiboCategory,
  type Transaction,
  type UserTransactionType,
  type WalletWithBalance,
} from '../types/domain';
import { formatRupiah } from '../utils/currency';
import { getTodayDateString } from '../utils/date';
import {
  CATEGORY_META,
  formatNumberInput,
  parseDigitsToInt,
  sanitizeDigits,
} from '../utils/format';
import { pulseElement } from '../utils/gsap';

interface TransactionSheetProps {
  open: boolean;
  wallets: WalletWithBalance[];
  editingTransaction: Transaction | null;
  initialType?: UserTransactionType;
  onClose: () => void;
  onSaved: (message: string) => void;
  onRequestAddWallet: () => void;
}

const TABS: { id: UserTransactionType; label: string }[] = [
  { id: 'expense', label: 'Pengeluaran' },
  { id: 'income', label: 'Pemasukan' },
  { id: 'transfer', label: 'Transfer' },
];

export function TransactionSheet({
  open,
  wallets,
  editingTransaction,
  initialType = 'expense',
  onClose,
  onSaved,
  onRequestAddWallet,
}: TransactionSheetProps) {
  const titleId = useId();
  const amountId = useId();
  const dateId = useId();
  const noteId = useId();

  const activeWallets = wallets.filter((w) => !w.isArchived);
  const selectableWallets = editingTransaction
    ? wallets.filter(
        (w) =>
          !w.isArchived ||
          w.id === editingTransaction.walletId ||
          w.id === editingTransaction.toWalletId,
      )
    : activeWallets;

  const [type, setType] = useState<UserTransactionType>(initialType);
  const [amountDigits, setAmountDigits] = useState('');
  const [walletId, setWalletId] = useState('');
  const [toWalletId, setToWalletId] = useState('');
  const [category, setCategory] = useState<KakeiboCategory>('survival');
  const [date, setDate] = useState(getTodayDateString());
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setSubmitting(false);

    if (editingTransaction) {
      const editType =
        editingTransaction.type === 'income' ||
        editingTransaction.type === 'transfer' ||
        editingTransaction.type === 'expense'
          ? editingTransaction.type
          : 'expense';
      setType(editType);
      setAmountDigits(String(editingTransaction.amount));
      setWalletId(editingTransaction.walletId);
      setToWalletId(editingTransaction.toWalletId ?? '');
      setCategory(editingTransaction.category ?? 'survival');
      setDate(editingTransaction.date);
      setNote(editingTransaction.note);
    } else {
      const firstId = activeWallets[0]?.id ?? '';
      const secondId = activeWallets[1]?.id ?? '';
      setType(initialType);
      setAmountDigits('');
      setWalletId(firstId);
      setToWalletId(secondId);
      setCategory('survival');
      setDate(getTodayDateString());
      setNote('');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, editingTransaction, initialType]);

  const handleSelectSourceWallet = (nextId: string, el: HTMLElement) => {
    pulseElement(el);
    setWalletId(nextId);
    if (type === 'transfer' && toWalletId === nextId) {
      const alt = selectableWallets.find((w) => w.id !== nextId);
      setToWalletId(alt?.id ?? '');
    }
  };

  const handleTabChange = (nextTab: UserTransactionType, el: HTMLElement) => {
    pulseElement(el);
    setType(nextTab);
    setError(null);
    if (nextTab === 'transfer' && (!toWalletId || toWalletId === walletId)) {
      const alt = selectableWallets.find((w) => w.id !== walletId);
      setToWalletId(alt?.id ?? '');
    }
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);

    const amount = parseDigitsToInt(amountDigits);
    if (amount <= 0) {
      setError('Masukkan nominal rupiah lebih dari Rp 0.');
      return;
    }
    if (!walletId) {
      setError('Pilih kantong terlebih dahulu.');
      return;
    }
    if (type === 'transfer' && !toWalletId) {
      setError('Pilih kantong tujuan yang berbeda dari kantong asal.');
      return;
    }

    setSubmitting(true);
    try {
      if (editingTransaction) {
        await kakeiboService.updateTransaction(editingTransaction.id, {
          type,
          amount,
          walletId,
          toWalletId: type === 'transfer' ? toWalletId : null,
          category: type === 'expense' ? category : null,
          date,
          note,
        });
        notifyKakeiboChanged();
        onSaved('Transaksi diperbarui.');
      } else {
        await kakeiboService.createTransaction({
          type,
          amount,
          walletId,
          toWalletId: type === 'transfer' ? toWalletId : null,
          category: type === 'expense' ? category : null,
          date,
          note,
        });
        notifyKakeiboChanged();
        onSaved(
          type === 'transfer'
            ? 'Transfer antar-kantong tersimpan.'
            : type === 'income'
              ? 'Pemasukan berhasil dicatat.'
              : 'Pengeluaran berhasil dicatat.',
        );
      }
      onClose();
    } catch (err) {
      if (err instanceof DomainValidationError) {
        setError(err.message);
      } else {
        setError('Gagal menyimpan transaksi. Periksa kembali isian Anda.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const hasEnoughWalletsForTransfer = selectableWallets.length >= 2;

  return (
    <BottomSheetFrame open={open} labelledBy={titleId} onClose={onClose}>
      <div className="flex items-center justify-between gap-3">
        <h2 id={titleId} className="text-lg font-semibold tracking-tight text-[#F5EFE0]">
          {editingTransaction ? 'Ubah Transaksi' : 'Catat Transaksi'}
        </h2>
        <button
          type="button"
          onClick={onClose}
          aria-label="Tutup form transaksi"
          className="inline-flex h-11 w-11 items-center justify-center rounded-full text-[#F5EFE0]/80 hover:bg-white/10 hover:text-[#F5EFE0]"
        >
          <X className="h-5 w-5" aria-hidden="true" />
        </button>
      </div>

      {/* 3 Tab Jenis Transaksi */}
      <div
        role="tablist"
        aria-label="Jenis transaksi"
        className="mt-3 grid grid-cols-3 gap-1.5 rounded-2xl bg-white/8 p-1"
      >
        {TABS.map((tab) => {
          const active = type === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={(e) => handleTabChange(tab.id, e.currentTarget)}
              className={`min-h-[42px] rounded-xl text-sm font-medium transition-colors ${
                active
                  ? 'bg-[#F5EFE0] text-[#1F2A44] shadow-sm'
                  : 'text-[#F5EFE0]/78 hover:bg-white/8 hover:text-[#F5EFE0]'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {selectableWallets.length === 0 ? (
        <div className="mt-5 rounded-2xl border border-white/15 bg-white/8 p-5 text-center">
          <p className="text-sm text-[#F5EFE0]/85">
            Belum ada kantong uang aktif. Tambahkan kantong terlebih dahulu (misal Cash, BSI, atau
            DANA) untuk mulai mencatat transaksi.
          </p>
          <button
            type="button"
            onClick={() => {
              onClose();
              onRequestAddWallet();
            }}
            className="mt-4 inline-flex min-h-[46px] items-center justify-center rounded-2xl bg-[#F5EFE0] px-5 text-sm font-semibold text-[#1F2A44]"
          >
            Tambah Kantong Pertama
          </button>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="mt-4 space-y-4" noValidate>
          {/* Input Nominal Angka */}
          <div>
            <label htmlFor={amountId} className="block text-xs font-medium text-[#F5EFE0]/78">
              Nominal (Rupiah)
            </label>
            <div className="mt-1.5 flex items-center gap-2 rounded-2xl border border-white/22 bg-white/8 px-4 focus-within:border-[#F5EFE0] focus-within:bg-white/12">
              <span className="text-base font-semibold text-[#F5EFE0]/78" aria-hidden="true">
                Rp
              </span>
              <input
                id={amountId}
                type="text"
                inputMode="numeric"
                pattern="[0-9.]*"
                autoComplete="off"
                autoFocus
                aria-invalid={error ? true : undefined}
                placeholder="0"
                value={formatNumberInput(amountDigits)}
                onChange={(e) => setAmountDigits(sanitizeDigits(e.target.value))}
                className="tabular-nums min-h-[54px] w-full bg-transparent text-2xl font-bold tracking-tight text-[#F5EFE0] placeholder:text-[#F5EFE0]/40 focus:outline-none"
              />
            </div>
          </div>

          {/* Pilihan Kantong Asal / Utama */}
          <div>
            <span className="block text-xs font-medium text-[#F5EFE0]/78">
              {type === 'transfer'
                ? 'Kantong Asal'
                : type === 'income'
                  ? 'Masuk ke Kantong'
                  : 'Bayar dari Kantong'}
            </span>
            <div className="mt-2 flex flex-wrap gap-2">
              {selectableWallets.map((wallet) => {
                const selected = walletId === wallet.id;
                return (
                  <button
                    key={wallet.id}
                    type="button"
                    onClick={(e) => handleSelectSourceWallet(wallet.id, e.currentTarget)}
                    aria-pressed={selected}
                    className={`min-h-[44px] rounded-2xl border px-3.5 py-2 text-left transition-colors ${
                      selected
                        ? 'border-[#F5EFE0] bg-[#7A8450]/45 text-[#F5EFE0]'
                        : 'border-white/15 bg-white/7 text-[#F5EFE0]/85 hover:bg-white/12'
                    }`}
                  >
                    <span className="block text-xs font-semibold leading-tight">
                      {wallet.name}
                    </span>
                    <span className="tabular-nums mt-0.5 block text-[11px] text-[#F5EFE0]/76">
                      {formatRupiah(wallet.balance)}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Khusus Transfer: Kantong Tujuan */}
          {type === 'transfer' && (
            <div>
              <div className="flex items-center gap-1.5 text-xs font-medium text-[#F5EFE0]/78">
                <ArrowRight className="h-3.5 w-3.5 text-[#A3C6EF]" aria-hidden="true" />
                <span>Kantong Tujuan</span>
              </div>
              {!hasEnoughWalletsForTransfer ? (
                <p className="mt-2 rounded-xl border border-[#F0C674]/30 bg-[#F0C674]/10 p-3 text-xs text-[#F5EFE0]/85">
                  Minimal butuh 2 kantong aktif untuk melakukan transfer antar-kantong.
                </p>
              ) : (
                <div className="mt-2 flex flex-wrap gap-2">
                  {selectableWallets.map((wallet) => {
                    const isSameAsSource = wallet.id === walletId;
                    const selected = toWalletId === wallet.id;
                    return (
                      <button
                        key={wallet.id}
                        type="button"
                        disabled={isSameAsSource}
                        onClick={(e) => {
                          pulseElement(e.currentTarget);
                          setToWalletId(wallet.id);
                        }}
                        aria-pressed={selected}
                        className={`min-h-[44px] rounded-2xl border px-3.5 py-2 text-left transition-colors ${
                          isSameAsSource
                            ? 'cursor-not-allowed border-white/10 bg-white/4 text-[#F5EFE0]/35'
                            : selected
                              ? 'border-[#A3C6EF] bg-[#A3C6EF]/25 text-[#F5EFE0]'
                              : 'border-white/15 bg-white/7 text-[#F5EFE0]/85 hover:bg-white/12'
                        }`}
                      >
                        <span className="block text-xs font-semibold leading-tight">
                          {wallet.name}
                        </span>
                        <span className="mt-0.5 block text-[11px] text-[#F5EFE0]/76">
                          {WALLET_TYPE_LABELS[wallet.type]}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
              <p className="mt-2 text-xs text-[#F5EFE0]/76">
                Transfer tidak mengubah total saldo gabungan. Jika ada biaya admin, catat terpisah
                sebagai Pengeluaran.
              </p>
            </div>
          )}

          {/* Khusus Pengeluaran: 4 Kategori Kakeibo */}
          {type === 'expense' && (
            <div>
              <span className="block text-xs font-medium text-[#F5EFE0]/78">
                Kategori Kakeibo (pilih tepat 1)
              </span>
              <div className="mt-2 grid grid-cols-2 gap-2">
                {KAKEIBO_CATEGORIES.map((cat) => {
                  const meta = CATEGORY_META[cat];
                  const selected = category === cat;
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={(e) => {
                        pulseElement(e.currentTarget);
                        setCategory(cat);
                      }}
                      aria-pressed={selected}
                      className={`flex min-h-[52px] items-center gap-2.5 rounded-2xl border px-3.5 py-2.5 text-left transition-colors ${
                        selected
                          ? 'border-[#F5EFE0] bg-white/16 text-[#F5EFE0]'
                          : 'border-white/15 bg-white/6 text-[#F5EFE0]/82 hover:bg-white/12'
                      }`}
                    >
                      <span
                        className="h-3 w-3 shrink-0 rounded-full"
                        style={{ backgroundColor: meta.color }}
                        aria-hidden="true"
                      />
                      <span className="min-w-0">
                        <span className="block text-sm font-semibold leading-tight">
                          {meta.label}
                        </span>
                        <span className="block truncate text-[11px] text-[#F5EFE0]/76">
                          {meta.hint}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Tanggal & Catatan */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor={dateId} className="block text-xs font-medium text-[#F5EFE0]/78">
                Tanggal
              </label>
              <input
                id={dateId}
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="kb-input tabular-nums mt-1.5"
              />
            </div>

            <div>
              <label htmlFor={noteId} className="block text-xs font-medium text-[#F5EFE0]/78">
                Catatan (opsional)
              </label>
              <input
                id={noteId}
                type="text"
                maxLength={140}
                placeholder={
                  type === 'transfer'
                    ? 'Misal: Top up e-wallet'
                    : type === 'income'
                      ? 'Misal: Gaji, bonus, freelance'
                      : 'Misal: Makan siang, bensin, buku'
                }
                value={note}
                onChange={(e) => setNote(e.target.value)}
                className="kb-input mt-1.5"
              />
            </div>
          </div>

          {error && (
            <p
              role="alert"
              className="rounded-xl border border-[#F4A292]/40 bg-[#F4A292]/15 px-3.5 py-2.5 text-xs font-medium text-[#F5EFE0]"
            >
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting || (type === 'transfer' && !hasEnoughWalletsForTransfer)}
            className="min-h-[50px] w-full rounded-2xl bg-[#F5EFE0] px-5 text-sm font-semibold text-[#1F2A44] transition-opacity hover:bg-[#fffaf0] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {submitting
              ? 'Menyimpan...'
              : editingTransaction
                ? 'Simpan Perubahan'
                : 'Simpan Transaksi'}
          </button>
        </form>
      )}
    </BottomSheetFrame>
  );
}
