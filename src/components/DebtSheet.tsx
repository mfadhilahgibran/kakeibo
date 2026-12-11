import { useEffect, useId, useState, type FormEvent } from 'react';
import { X } from 'lucide-react';
import { BottomSheetFrame } from './BottomSheetFrame';
import { notifyKakeiboChanged } from '../hooks/useKakeiboData';
import { kakeiboService } from '../services/kakeiboService';
import {
  DomainValidationError,
  type DebtKind,
  type WalletWithBalance,
} from '../types/domain';
import { formatRupiah } from '../utils/currency';
import { getTodayDateString } from '../utils/date';
import { formatNumberInput, parseDigitsToInt, sanitizeDigits } from '../utils/format';
import { pulseElement } from '../utils/gsap';

interface DebtSheetProps {
  open: boolean;
  initialKind?: DebtKind;
  wallets: WalletWithBalance[];
  onClose: () => void;
  onSaved: (message: string) => void;
}

export function DebtSheet({
  open,
  initialKind = 'debt',
  wallets,
  onClose,
  onSaved,
}: DebtSheetProps) {
  const titleId = useId();
  const partyId = useId();
  const amountId = useId();
  const dateId = useId();
  const dueDateId = useId();
  const noteId = useId();

  const activeWallets = wallets.filter((w) => !w.isArchived);

  const [kind, setKind] = useState<DebtKind>(initialKind);
  const [counterparty, setCounterparty] = useState('');
  const [amountDigits, setAmountDigits] = useState('');
  const [walletId, setWalletId] = useState<string>('');
  const [date, setDate] = useState(getTodayDateString());
  const [dueDate, setDueDate] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setSubmitting(false);
    setKind(initialKind);
    setCounterparty('');
    setAmountDigits('');
    setWalletId(activeWallets[0]?.id ?? '');
    setDate(getTodayDateString());
    setDueDate('');
    setNote('');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initialKind]);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);

    const amount = parseDigitsToInt(amountDigits);
    if (!counterparty.trim()) {
      setError('Masukkan nama pihak terlebih dahulu.');
      return;
    }
    if (amount <= 0) {
      setError('Nominal pinjaman harus lebih dari Rp 0.');
      return;
    }

    setSubmitting(true);
    try {
      await kakeiboService.createDebt({
        kind,
        counterparty: counterparty.trim(),
        principalAmount: amount,
        walletId: walletId || null,
        date,
        dueDate: dueDate || null,
        note,
      });
      notifyKakeiboChanged();
      onSaved(kind === 'debt' ? 'Catatan hutang tersimpan.' : 'Catatan piutang tersimpan.');
      onClose();
    } catch (err) {
      if (err instanceof DomainValidationError) {
        setError(err.message);
      } else {
        setError('Gagal menyimpan catatan.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <BottomSheetFrame open={open} labelledBy={titleId} onClose={onClose}>
      <div className="flex items-center justify-between gap-3">
        <h2 id={titleId} className="text-lg font-semibold tracking-tight text-[#F5EFE0]">
          Catat Hutang / Piutang
        </h2>
        <button
          type="button"
          onClick={onClose}
          aria-label="Tutup form hutang atau piutang"
          className="inline-flex h-11 w-11 items-center justify-center rounded-full text-[#F5EFE0]/80 hover:bg-white/10"
        >
          <X className="h-5 w-5" aria-hidden="true" />
        </button>
      </div>

      <div
        role="tablist"
        aria-label="Jenis catatan"
        className="mt-3 grid grid-cols-2 gap-1.5 rounded-2xl bg-white/8 p-1"
      >
        <button
          type="button"
          role="tab"
          aria-selected={kind === 'debt'}
          onClick={(e) => {
            pulseElement(e.currentTarget);
            setKind('debt');
          }}
          className={`min-h-[42px] rounded-xl text-sm font-medium transition-colors ${
            kind === 'debt'
              ? 'bg-[#F5EFE0] text-[#1F2A44]'
              : 'text-[#F5EFE0]/78 hover:bg-white/8'
          }`}
        >
          Hutang (Diterima)
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={kind === 'receivable'}
          onClick={(e) => {
            pulseElement(e.currentTarget);
            setKind('receivable');
          }}
          className={`min-h-[42px] rounded-xl text-sm font-medium transition-colors ${
            kind === 'receivable'
              ? 'bg-[#F5EFE0] text-[#1F2A44]'
              : 'text-[#F5EFE0]/78 hover:bg-white/8'
          }`}
        >
          Piutang (Diberikan)
        </button>
      </div>

      <form onSubmit={handleSubmit} className="mt-4 space-y-4" noValidate>
        <div>
          <label htmlFor={partyId} className="block text-xs font-medium text-[#F5EFE0]/78">
            {kind === 'debt' ? 'Meminjam dari' : 'Meminjamkan ke'}
          </label>
          <input
            id={partyId}
            type="text"
            maxLength={60}
            autoFocus
            placeholder="Contoh: Budi, Citra, Koperasi"
            value={counterparty}
            onChange={(e) => setCounterparty(e.target.value)}
            className="kb-input mt-1.5"
          />
        </div>

        <div>
          <label htmlFor={amountId} className="block text-xs font-medium text-[#F5EFE0]/78">
            Nominal Pokok (Rupiah)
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
              placeholder="0"
              value={formatNumberInput(amountDigits)}
              onChange={(e) => setAmountDigits(sanitizeDigits(e.target.value))}
              className="tabular-nums min-h-[50px] w-full bg-transparent text-xl font-bold text-[#F5EFE0] placeholder:text-[#F5EFE0]/40 focus:outline-none"
            />
          </div>
        </div>

        <div>
          <span className="block text-xs font-medium text-[#F5EFE0]/78">
            {kind === 'debt' ? 'Dana Masuk ke Kantong' : 'Dana Keluar dari Kantong'}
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
            <button
              type="button"
              onClick={(e) => {
                pulseElement(e.currentTarget);
                setWalletId('');
              }}
              aria-pressed={walletId === ''}
              className={`min-h-[44px] rounded-2xl border px-3.5 py-2 text-xs font-medium transition-colors ${
                walletId === ''
                  ? 'border-[#F5EFE0] bg-white/18 text-[#F5EFE0]'
                  : 'border-white/15 bg-white/5 text-[#F5EFE0]/76 hover:bg-white/10'
              }`}
            >
              Tanpa mutasi kantong
            </button>
          </div>
          <p className="mt-1.5 text-xs text-[#F5EFE0]/76">
            Pinjaman tidak dihitung sebagai pemasukan atau pengeluaran biasa.
          </p>
        </div>

        <div className="grid grid-cols-2 gap-3">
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
            <label htmlFor={dueDateId} className="block text-xs font-medium text-[#F5EFE0]/78">
              Jatuh tempo (opsional)
            </label>
            <input
              id={dueDateId}
              type="date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              className="kb-input tabular-nums mt-1.5"
            />
          </div>
        </div>

        <div>
          <label htmlFor={noteId} className="block text-xs font-medium text-[#F5EFE0]/78">
            Catatan (opsional)
          </label>
          <input
            id={noteId}
            type="text"
            maxLength={140}
            placeholder="Keterangan singkat"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            className="kb-input mt-1.5"
          />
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
          {submitting ? 'Menyimpan...' : 'Simpan Catatan'}
        </button>
      </form>
    </BottomSheetFrame>
  );
}
