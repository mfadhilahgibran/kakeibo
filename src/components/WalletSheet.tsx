import { useEffect, useId, useState, type FormEvent } from 'react';
import { X } from 'lucide-react';
import { BottomSheetFrame } from './BottomSheetFrame';
import { notifyKakeiboChanged } from '../hooks/useKakeiboData';
import { kakeiboService } from '../services/kakeiboService';
import {
  DomainValidationError,
  WALLET_TYPES,
  WALLET_TYPE_LABELS,
  type WalletType,
  type WalletWithBalance,
} from '../types/domain';
import { formatNumberInput, parseDigitsToInt, sanitizeDigits } from '../utils/format';
import { pulseElement } from '../utils/gsap';

interface WalletSheetProps {
  open: boolean;
  editingWallet: WalletWithBalance | null;
  onClose: () => void;
  onSaved: (message: string) => void;
}

export function WalletSheet({ open, editingWallet, onClose, onSaved }: WalletSheetProps) {
  const titleId = useId();
  const nameId = useId();
  const balanceId = useId();

  const [name, setName] = useState('');
  const [type, setType] = useState<WalletType>('bank');
  const [balanceDigits, setBalanceDigits] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setSubmitting(false);

    if (editingWallet) {
      setName(editingWallet.name);
      setType(editingWallet.type);
      setBalanceDigits(String(editingWallet.initialBalance));
    } else {
      setName('');
      setType('bank');
      setBalanceDigits('');
    }
  }, [open, editingWallet]);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    const trimmed = name.trim();
    if (!trimmed) {
      setError('Nama kantong tidak boleh kosong.');
      return;
    }

    const initialBalance = balanceDigits ? parseDigitsToInt(balanceDigits) : 0;

    setSubmitting(true);
    try {
      if (editingWallet) {
        await kakeiboService.updateWallet(editingWallet.id, {
          name: trimmed,
          type,
          initialBalance,
        });
        notifyKakeiboChanged();
        onSaved(`Kantong "${trimmed}" diperbarui.`);
      } else {
        await kakeiboService.createWallet({
          name: trimmed,
          type,
          initialBalance,
        });
        notifyKakeiboChanged();
        onSaved(`Kantong "${trimmed}" ditambahkan.`);
      }
      onClose();
    } catch (err) {
      if (err instanceof DomainValidationError) {
        setError(err.message);
      } else {
        setError('Gagal menyimpan kantong.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <BottomSheetFrame open={open} labelledBy={titleId} onClose={onClose} maxHeightClass="max-h-[88dvh]">
      <div className="flex items-center justify-between gap-3">
        <h2 id={titleId} className="text-lg font-semibold tracking-tight text-[#F5EFE0]">
          {editingWallet ? 'Ubah Kantong' : 'Tambah Kantong Baru'}
        </h2>
        <button
          type="button"
          onClick={onClose}
          aria-label="Tutup form kantong"
          className="inline-flex h-11 w-11 items-center justify-center rounded-full text-[#F5EFE0]/80 hover:bg-white/10 hover:text-[#F5EFE0]"
        >
          <X className="h-5 w-5" aria-hidden="true" />
        </button>
      </div>

      <form onSubmit={handleSubmit} className="mt-4 space-y-4" noValidate>
        <div>
          <label htmlFor={nameId} className="block text-xs font-medium text-[#F5EFE0]/78">
            Nama Kantong
          </label>
          <input
            id={nameId}
            type="text"
            maxLength={40}
            autoFocus
            aria-invalid={error && !name.trim() ? true : undefined}
            placeholder="Contoh: BSI, BCA, Jago, Cash, DANA, GoPay"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="kb-input mt-1.5"
          />
        </div>

        <div>
          <span className="block text-xs font-medium text-[#F5EFE0]/78">Jenis Kantong</span>
          <div className="mt-2 flex flex-wrap gap-2">
            {WALLET_TYPES.map((walletType) => {
              const selected = type === walletType;
              return (
                <button
                  key={walletType}
                  type="button"
                  onClick={(e) => {
                    setType(walletType);
                    pulseElement(e.currentTarget);
                  }}
                  aria-pressed={selected}
                  className={`min-h-[44px] rounded-2xl border px-4 text-xs font-semibold transition-colors ${
                    selected
                      ? 'border-[#F5EFE0] bg-[#7A8450]/45 text-[#F5EFE0]'
                      : 'border-white/15 bg-white/7 text-[#F5EFE0]/82 hover:bg-white/12'
                  }`}
                >
                  {WALLET_TYPE_LABELS[walletType]}
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <label htmlFor={balanceId} className="block text-xs font-medium text-[#F5EFE0]/78">
            Saldo Awal (Rupiah)
          </label>
          <div className="mt-1.5 flex items-center gap-2 rounded-2xl border border-white/22 bg-white/8 px-4 focus-within:border-[#F5EFE0] focus-within:bg-white/12">
            <span className="text-base font-semibold text-[#F5EFE0]/78" aria-hidden="true">
              Rp
            </span>
            <input
              id={balanceId}
              type="text"
              inputMode="numeric"
              pattern="[0-9.]*"
              autoComplete="off"
              placeholder="0"
              value={formatNumberInput(balanceDigits)}
              onChange={(e) => setBalanceDigits(sanitizeDigits(e.target.value))}
              className="tabular-nums min-h-[50px] w-full bg-transparent text-xl font-bold text-[#F5EFE0] placeholder:text-[#F5EFE0]/40 focus:outline-none"
            />
          </div>
          <p className="mt-1.5 text-xs text-[#F5EFE0]/76">
            Saldo aktif selalu dihitung otomatis dari saldo awal ditambah seluruh transaksi terkait.
          </p>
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
          className="min-h-[50px] w-full rounded-2xl bg-[#F5EFE0] px-5 text-sm font-semibold text-[#1F2A44] transition-opacity hover:bg-[#fffaf0] disabled:opacity-50"
        >
          {submitting
            ? 'Menyimpan...'
            : editingWallet
              ? 'Simpan Perubahan'
              : 'Simpan Kantong'}
        </button>
      </form>
    </BottomSheetFrame>
  );
}
