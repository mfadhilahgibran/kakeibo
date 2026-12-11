import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { X } from 'lucide-react';
import { BottomSheetFrame } from './BottomSheetFrame';
import { notifyKakeiboChanged } from '../hooks/useKakeiboData';
import { kakeiboService } from '../services/kakeiboService';
import {
  DomainValidationError,
  type DebtSummary,
  type WalletWithBalance,
} from '../types/domain';
import { formatRupiah } from '../utils/currency';
import { getTodayDateString } from '../utils/date';
import { formatNumberInput, parseDigitsToInt, sanitizeDigits } from '../utils/format';
import { pulseElement } from '../utils/gsap';

interface RepaySheetProps {
  debt: DebtSummary | null;
  wallets: WalletWithBalance[];
  onClose: () => void;
  onSaved: (message: string) => void;
}

export function RepaySheet({ debt, wallets, onClose, onSaved }: RepaySheetProps) {
  const titleId = useId();
  const amountId = useId();
  const dateId = useId();
  const noteId = useId();

  const activeWallets = wallets.filter((w) => !w.isArchived);

  const [amountDigits, setAmountDigits] = useState('');
  const [walletId, setWalletId] = useState('');
  const [date, setDate] = useState(getTodayDateString());
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const lastDebtRef = useRef<DebtSummary | null>(debt);
  if (debt) {
    lastDebtRef.current = debt;
  }
  const activeDebt = debt ?? lastDebtRef.current;

  useEffect(() => {
    if (!debt) return;
    setError(null);
    setSubmitting(false);
    setAmountDigits(String(debt.remainingAmount));
    const defaultWallet =
      activeWallets.find((w) => w.id === debt.walletId)?.id ?? activeWallets[0]?.id ?? '';
    setWalletId(defaultWallet);
    setDate(getTodayDateString());
    setNote('');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debt]);

  if (!activeDebt) return null;

  const isDebt = activeDebt.kind === 'debt';

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);

    const amount = parseDigitsToInt(amountDigits);
    if (amount <= 0) {
      setError('Masukkan nominal pelunasan lebih dari Rp 0.');
      return;
    }
    if (!walletId) {
      setError('Pilih kantong untuk pelunasan.');
      return;
    }

    setSubmitting(true);
    try {
      const result = await kakeiboService.repayDebt({
        debtId: activeDebt.id,
        amount,
        walletId,
        date,
        note,
      });
      notifyKakeiboChanged();
      onSaved(
        result.debt.status === 'paid'
          ? `${isDebt ? 'Hutang' : 'Piutang'} dengan ${activeDebt.counterparty} lunas!`
          : `Pelunasan sebagian (${formatRupiah(amount)}) tersimpan.`,
      );
      onClose();
    } catch (err) {
      if (err instanceof DomainValidationError) {
        setError(err.message);
      } else {
        setError('Gagal menyimpan pelunasan.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <BottomSheetFrame
      open={debt !== null}
      labelledBy={titleId}
      onClose={onClose}
      maxHeightClass="max-h-[88dvh]"
    >
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 id={titleId} className="text-lg font-semibold tracking-tight text-[#F5EFE0]">
            {isDebt ? 'Bayar Hutang' : 'Terima Pelunasan Piutang'}
          </h2>
          <p className="mt-0.5 text-xs text-[#F5EFE0]/76">
            {activeDebt.counterparty} · Sisa{' '}
            <span className="tabular-nums font-semibold text-[#F5EFE0]">
              {formatRupiah(activeDebt.remainingAmount)}
            </span>
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Tutup form pelunasan"
          className="inline-flex h-11 w-11 items-center justify-center rounded-full text-[#F5EFE0]/80 hover:bg-white/10"
        >
          <X className="h-5 w-5" aria-hidden="true" />
        </button>
      </div>

      {activeWallets.length === 0 ? (
        <p className="mt-4 rounded-2xl border border-white/15 bg-white/8 p-4 text-xs text-[#F5EFE0]/80">
          Tambahkan minimal satu kantong uang aktif sebelum mencatat pelunasan.
        </p>
      ) : (
        <form onSubmit={handleSubmit} className="mt-4 space-y-4" noValidate>
          <div>
            <div className="flex items-center justify-between gap-2">
              <label htmlFor={amountId} className="text-xs font-medium text-[#F5EFE0]/78">
                Nominal Pelunasan (sebagian atau penuh)
              </label>
              <button
                type="button"
                onClick={() => setAmountDigits(String(activeDebt.remainingAmount))}
                className="text-xs font-semibold text-[#B7C482] underline underline-offset-4"
              >
                Lunasi Penuh
              </button>
            </div>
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
                placeholder="0"
                value={formatNumberInput(amountDigits)}
                onChange={(e) => setAmountDigits(sanitizeDigits(e.target.value))}
                className="tabular-nums min-h-[50px] w-full bg-transparent text-xl font-bold text-[#F5EFE0] placeholder:text-[#F5EFE0]/40 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <span className="block text-xs font-medium text-[#F5EFE0]/78">
              {isDebt ? 'Bayar dari Kantong' : 'Terima ke Kantong'}
            </span>
            <div className="mt-2 flex flex-wrap gap-2">
              {activeWallets.map((w) => {
                const selected = walletId === w.id;
                return (
                  <button
                    key={w.id}
                    type="button"
                    onClick={(e) => {
                      pulseElement(e.currentTarget);
                      setWalletId(w.id);
                    }}
                    aria-pressed={selected}
                    className={`min-h-[44px] rounded-2xl border px-3.5 py-2 text-left transition-colors ${
                      selected
                        ? 'border-[#F5EFE0] bg-[#7A8450]/45 text-[#F5EFE0]'
                        : 'border-white/15 bg-white/7 text-[#F5EFE0]/82 hover:bg-white/12'
                    }`}
                  >
                    <span className="block text-xs font-semibold leading-tight">{w.name}</span>
                    <span className="tabular-nums mt-0.5 block text-[11px] text-[#F5EFE0]/76">
                      {formatRupiah(w.balance)}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor={dateId} className="block text-xs font-medium text-[#F5EFE0]/78">
                Tanggal Pelunasan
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
                placeholder="Misal: Cicilan 1"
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
            disabled={submitting}
            className="min-h-[50px] w-full rounded-2xl bg-[#F5EFE0] px-5 text-sm font-semibold text-[#1F2A44] hover:bg-[#fffaf0] disabled:opacity-50"
          >
            {submitting ? 'Menyimpan...' : 'Simpan Pelunasan'}
          </button>
        </form>
      )}
    </BottomSheetFrame>
  );
}
