import { useRef, useState } from 'react';
import {
  Archive,
  ArchiveRestore,
  Landmark,
  Pencil,
  PiggyBank,
  Plus,
  Smartphone,
  Trash2,
  Wallet as WalletIcon,
} from 'lucide-react';
import { AnimatedRupiah } from '../components/AnimatedRupiah';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { notifyKakeiboChanged, useWallets } from '../hooks/useKakeiboData';
import { kakeiboService } from '../services/kakeiboService';
import {
  WALLET_TYPE_LABELS,
  type WalletType,
  type WalletWithBalance,
} from '../types/domain';
import { formatRupiah } from '../utils/currency';
import { gsap, MOTION_QUERIES, useGSAP } from '../utils/gsap';

interface WalletsScreenProps {
  onAddWallet: () => void;
  onEditWallet: (wallet: WalletWithBalance) => void;
  onNotify: (message: string, tone?: 'success' | 'error') => void;
}

function WalletIconByType({ type }: { type: WalletType }) {
  const cls = 'h-5 w-5 text-[#F5EFE0]';
  switch (type) {
    case 'bank':
      return <Landmark className={cls} aria-hidden="true" />;
    case 'ewallet':
      return <Smartphone className={cls} aria-hidden="true" />;
    case 'savings':
      return <PiggyBank className={cls} aria-hidden="true" />;
    default:
      return <WalletIcon className={cls} aria-hidden="true" />;
  }
}

export function WalletsScreen({ onAddWallet, onEditWallet, onNotify }: WalletsScreenProps) {
  const { wallets, loading } = useWallets(true);
  const [confirmWallet, setConfirmWallet] = useState<WalletWithBalance | null>(null);
  const [showArchived, setShowArchived] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const activeWallets = wallets.filter((w) => !w.isArchived);
  const archivedWallets = wallets.filter((w) => w.isArchived);
  const totalBalance = wallets.reduce((sum, w) => sum + w.balance, 0);
  const activeKey = activeWallets.map((w) => w.id).join(',');

  const archivedRef = useRef<HTMLDivElement | null>(null);

  useGSAP(
    () => {
      if (loading) return;
      const cards = containerRef.current?.querySelectorAll('.kb-stagger-wallet');
      if (!cards || cards.length === 0) return;

      const targets = Array.from(cards).slice(0, 12);
      const mm = gsap.matchMedia();
      mm.add(MOTION_QUERIES, (context) => {
        if (context.conditions?.reduceMotion) return;
        gsap.fromTo(
          targets,
          { opacity: 0, y: 16, scale: 0.97 },
          {
            opacity: 1,
            y: 0,
            scale: 1,
            duration: 0.34,
            stagger: 0.055,
            ease: 'power3.out',
            clearProps: 'transform,opacity',
          },
        );
      });
      return () => mm.revert();
    },
    { scope: containerRef, dependencies: [loading, activeKey] },
  );

  useGSAP(
    () => {
      if (!showArchived || !archivedRef.current) return;
      const items = Array.from(archivedRef.current.children);
      if (items.length === 0) return;
      const mm = gsap.matchMedia();
      mm.add(MOTION_QUERIES, (context) => {
        if (context.conditions?.reduceMotion) return;
        gsap.fromTo(
          items,
          { opacity: 0, y: 10 },
          {
            opacity: 1,
            y: 0,
            duration: 0.26,
            stagger: 0.04,
            ease: 'power2.out',
            clearProps: 'transform,opacity',
          },
        );
      });
      return () => mm.revert();
    },
    { dependencies: [showArchived] },
  );

  const handleConfirmDeleteOrArchive = async () => {
    if (!confirmWallet) return;
    try {
      const result = await kakeiboService.deleteOrArchiveWallet(confirmWallet.id);
      notifyKakeiboChanged();
      onNotify(
        result.action === 'archived'
          ? `Kantong "${confirmWallet.name}" diarsipkan karena memiliki riwayat transaksi.`
          : `Kantong "${confirmWallet.name}" dihapus permanen.`,
      );
    } catch {
      onNotify('Gagal memproses kantong.', 'error');
    } finally {
      setConfirmWallet(null);
    }
  };

  const handleRestore = async (wallet: WalletWithBalance) => {
    try {
      await kakeiboService.restoreWallet(wallet.id);
      notifyKakeiboChanged();
      onNotify(`Kantong "${wallet.name}" diaktifkan kembali.`);
    } catch {
      onNotify('Gagal memulihkan kantong.', 'error');
    }
  };

  return (
    <div ref={containerRef} className="space-y-5">
      <header className="flex items-center justify-between gap-3 pt-1">
        <h1 className="text-2xl font-bold tracking-tight text-[#F5EFE0]">Kantong Uang</h1>
        <button
          type="button"
          onClick={onAddWallet}
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-2xl bg-[#F5EFE0] px-4 text-xs font-semibold text-[#1F2A44] hover:bg-[#fffaf0]"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>Tambah</span>
        </button>
      </header>

      {/* Ringkasan Saldo Gabungan */}
      <section className="glass-hero p-5">
        <p className="text-xs font-medium text-[#F5EFE0]/75">Total Seluruh Kantong</p>
        <p className="tabular-nums mt-1 text-2xl font-bold tracking-tight text-[#F5EFE0]">
          {loading ? 'Rp —' : <AnimatedRupiah value={totalBalance} />}
        </p>
        <p className="mt-1.5 text-xs text-[#F5EFE0]/72">
          {activeWallets.length} kantong aktif
          {archivedWallets.length > 0 ? ` · ${archivedWallets.length} diarsipkan` : ''}
        </p>
      </section>

      {/* Daftar Kantong Aktif */}
      <section aria-label="Daftar kantong aktif" className="space-y-2.5">
        {!loading && activeWallets.length === 0 ? (
          <div className="glass-tile p-6 text-center">
            <p className="text-sm font-semibold text-[#F5EFE0]">Belum ada kantong aktif</p>
            <p className="mt-1.5 text-xs leading-relaxed text-[#F5EFE0]/70">
              Tambahkan rekening bank, dompet tunai, atau e-wallet seperti BSI, BCA, Jago, Cash,
              iSaku, DANA, atau GoPay.
            </p>
            <button
              type="button"
              onClick={onAddWallet}
              className="mt-4 inline-flex min-h-[44px] items-center gap-1.5 rounded-2xl bg-[#F5EFE0] px-4 text-xs font-semibold text-[#1F2A44]"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Tambah Kantong Pertama</span>
            </button>
          </div>
        ) : (
          activeWallets.map((wallet) => (
            <article
              key={wallet.id}
              className="kb-stagger-wallet glass-tile flex items-center justify-between gap-3 p-4"
            >
              <div className="flex min-w-0 items-center gap-3">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#7A8450]/30">
                  <WalletIconByType type={wallet.type} />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h2 className="truncate text-sm font-semibold text-[#F5EFE0]">{wallet.name}</h2>
                    <span className="rounded-lg bg-white/10 px-2 py-0.5 text-[10px] font-medium text-[#F5EFE0]/78">
                      {WALLET_TYPE_LABELS[wallet.type]}
                    </span>
                  </div>
                  <p className="tabular-nums mt-0.5 text-base font-bold text-[#F5EFE0]">
                    {formatRupiah(wallet.balance)}
                  </p>
                  <p className="tabular-nums mt-0.5 text-[11px] text-[#F5EFE0]/76">
                    Saldo awal {formatRupiah(wallet.initialBalance)} · {wallet.transactionCount}{' '}
                    transaksi
                  </p>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-1">
                <button
                  type="button"
                  onClick={() => onEditWallet(wallet)}
                  aria-label={`Ubah kantong ${wallet.name}`}
                  className="inline-flex h-11 w-11 items-center justify-center rounded-xl text-[#F5EFE0]/78 hover:bg-white/10 hover:text-[#F5EFE0]"
                >
                  <Pencil className="h-4 w-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmWallet(wallet)}
                  aria-label={
                    wallet.transactionCount > 0
                      ? `Arsipkan kantong ${wallet.name}`
                      : `Hapus kantong ${wallet.name}`
                  }
                  className="inline-flex h-11 w-11 items-center justify-center rounded-xl text-[#F4A292]/90 hover:bg-[#F4A292]/15"
                >
                  {wallet.transactionCount > 0 ? (
                    <Archive className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  )}
                </button>
              </div>
            </article>
          ))
        )}
      </section>

      {/* Kantong Diarsipkan */}
      {archivedWallets.length > 0 && (
        <section aria-label="Kantong diarsipkan" className="pt-2">
          <button
            type="button"
            onClick={() => setShowArchived((prev) => !prev)}
            aria-expanded={showArchived}
            className="flex min-h-[44px] w-full items-center justify-between rounded-2xl px-2 text-xs font-semibold text-[#F5EFE0]/72 hover:bg-white/6"
          >
            <span>Kantong Diarsipkan ({archivedWallets.length})</span>
            <span>{showArchived ? 'Sembunyikan' : 'Tampilkan'}</span>
          </button>

          {showArchived && (
            <div ref={archivedRef} className="mt-2 space-y-2">
              {archivedWallets.map((wallet) => (
                <article
                  key={wallet.id}
                  className="glass-tile flex items-center justify-between gap-3 p-3.5 opacity-80"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-[#F5EFE0]">{wallet.name}</p>
                    <p className="tabular-nums text-xs text-[#F5EFE0]/70">
                      {formatRupiah(wallet.balance)} · {WALLET_TYPE_LABELS[wallet.type]}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleRestore(wallet)}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-white/20 bg-white/8 px-3 text-xs font-medium text-[#F5EFE0] hover:bg-white/14"
                  >
                    <ArchiveRestore className="h-4 w-4" aria-hidden="true" />
                    <span>Aktifkan</span>
                  </button>
                </article>
              ))}
            </div>
          )}
        </section>
      )}

      <ConfirmDialog
        open={confirmWallet !== null}
        title={
          confirmWallet && confirmWallet.transactionCount > 0
            ? `Arsipkan "${confirmWallet.name}"?`
            : `Hapus "${confirmWallet?.name ?? ''}"?`
        }
        description={
          confirmWallet && confirmWallet.transactionCount > 0
            ? 'Kantong ini sudah dipakai dalam transaksi sehingga tidak akan dihapus permanen. Kantong akan diarsipkan agar seluruh riwayat dan hitungan saldo tetap konsisten.'
            : 'Kantong ini belum memiliki transaksi dan akan dihapus dari perangkat. Tindakan ini tidak dapat dibatalkan.'
        }
        confirmLabel={
          confirmWallet && confirmWallet.transactionCount > 0 ? 'Arsipkan' : 'Hapus'
        }
        danger
        onCancel={() => setConfirmWallet(null)}
        onConfirm={handleConfirmDeleteOrArchive}
      />
    </div>
  );
}
