import { useRef, useState, type ChangeEvent } from 'react';
import {
  CheckCircle2,
  Database,
  Download,
  FileSpreadsheet,
  HandCoins,
  Plus,
  RotateCcw,
  ShieldCheck,
  Smartphone,
  Upload,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { DebtSheet } from '../components/DebtSheet';
import { RepaySheet } from '../components/RepaySheet';
import type { StoragePersistenceStatus } from '../db/storage';
import { notifyKakeiboChanged, useDebts, useWallets } from '../hooks/useKakeiboData';
import { usePwaStatus } from '../hooks/usePwaInstall';
import { parseAndValidateBackupPayload } from '../services/backupService';
import { kakeiboService } from '../services/kakeiboService';
import {
  DEBT_STATUS_LABELS,
  DomainValidationError,
  type DebtKind,
  type DebtSummary,
} from '../types/domain';
import { formatRupiah } from '../utils/currency';
import { getTodayDateString } from '../utils/date';
import { downloadTextFile } from '../utils/download';
import { formatShortDate } from '../utils/format';
import { gsap, MOTION_QUERIES, useGSAP } from '../utils/gsap';

interface MoreScreenProps {
  storageStatus: StoragePersistenceStatus | null;
  onNotify: (message: string, tone?: 'success' | 'error') => void;
}

interface PendingRestore {
  rawJson: string;
  walletsCount: number;
  transactionsCount: number;
  debtsCount: number;
}

export function MoreScreen({ storageStatus, onNotify }: MoreScreenProps) {
  const { debts, loading } = useDebts();
  const { wallets } = useWallets(true);
  const { canInstall, isInstalled, isOnline, promptInstall } = usePwaStatus();

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [kindFilter, setKindFilter] = useState<'all' | DebtKind>('all');
  const [debtSheetOpen, setDebtSheetOpen] = useState(false);
  const [repayTarget, setRepayTarget] = useState<DebtSummary | null>(null);
  const [cancelTarget, setCancelTarget] = useState<DebtSummary | null>(null);
  const [pendingRestore, setPendingRestore] = useState<PendingRestore | null>(null);
  const [busyAction, setBusyAction] = useState<string | null>(null);

  const totalReceivable = debts
    .filter((d) => d.kind === 'receivable')
    .reduce((sum, d) => sum + d.remainingAmount, 0);
  const totalDebt = debts
    .filter((d) => d.kind === 'debt')
    .reduce((sum, d) => sum + d.remainingAmount, 0);

  const visibleDebts =
    kindFilter === 'all' ? debts : debts.filter((d) => d.kind === kindFilter);
  const debtsKey = `${kindFilter}-${visibleDebts.map((d) => d.id).join(',')}`;

  useGSAP(
    () => {
      if (loading) return;
      const cards = containerRef.current?.querySelectorAll('.kb-reveal');
      if (!cards || cards.length === 0) return;
      const mm = gsap.matchMedia();
      mm.add(MOTION_QUERIES, (context) => {
        if (context.conditions?.reduceMotion) return;
        gsap.fromTo(
          cards,
          { opacity: 0, y: 16 },
          {
            opacity: 1,
            y: 0,
            duration: 0.34,
            stagger: 0.055,
            ease: 'power3.out',
            clearProps: 'transform,opacity',
          },
        );
      });
      return () => mm.revert();
    },
    { scope: containerRef, dependencies: [loading, debtsKey] },
  );

  const handleConfirmCancelDebt = async () => {
    if (!cancelTarget) return;
    try {
      await kakeiboService.cancelDebt(cancelTarget.id);
      notifyKakeiboChanged();
      onNotify(`Catatan dengan ${cancelTarget.counterparty} dibatalkan.`);
    } catch (err) {
      if (err instanceof DomainValidationError) {
        onNotify(err.message, 'error');
      } else {
        onNotify('Gagal membatalkan catatan.', 'error');
      }
    } finally {
      setCancelTarget(null);
    }
  };

  const handleExportJson = async () => {
    setBusyAction('json');
    try {
      const json = await kakeiboService.exportBackupJson();
      const today = getTodayDateString();
      downloadTextFile(`kakeibo-backup-${today}.json`, json, 'application/json;charset=utf-8');
      onNotify('Backup JSON berhasil diunduh.');
    } catch {
      onNotify('Gagal membuat file backup JSON.', 'error');
    } finally {
      setBusyAction(null);
    }
  };

  const handleExportCsv = async () => {
    setBusyAction('csv');
    try {
      const csv = await kakeiboService.exportTransactionsCsv();
      const today = getTodayDateString();
      downloadTextFile(`kakeibo-transaksi-${today}.csv`, csv, 'text/csv;charset=utf-8');
      onNotify('Ekspor CSV transaksi berhasil diunduh.');
    } catch {
      onNotify('Gagal mengekspor CSV.', 'error');
    } finally {
      setBusyAction(null);
    }
  };

  const handleSelectBackupFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    try {
      const text = await file.text();
      const parsed = parseAndValidateBackupPayload(text);
      setPendingRestore({
        rawJson: text,
        walletsCount: parsed.data.wallets.length,
        transactionsCount: parsed.data.transactions.length,
        debtsCount: parsed.data.debts.length,
      });
    } catch (err) {
      if (err instanceof DomainValidationError) {
        onNotify(err.message, 'error');
      } else {
        onNotify('File backup tidak valid atau rusak.', 'error');
      }
    }
  };

  const handleConfirmRestore = async () => {
    if (!pendingRestore) return;
    setBusyAction('restore');
    try {
      const res = await kakeiboService.importBackupJson(pendingRestore.rawJson);
      notifyKakeiboChanged();
      onNotify(
        `Restore selesai: ${res.walletsCount} kantong, ${res.transactionsCount} transaksi, ${res.debtsCount} hutang/piutang.`,
      );
    } catch (err) {
      if (err instanceof DomainValidationError) {
        onNotify(err.message, 'error');
      } else {
        onNotify('Gagal memulihkan backup JSON.', 'error');
      }
    } finally {
      setPendingRestore(null);
      setBusyAction(null);
    }
  };

  const handleInstallApp = async () => {
    const outcome = await promptInstall();
    if (outcome === 'accepted') {
      onNotify('Kakeibo Mobile sedang dipasang ke layar utama.');
    }
  };

  return (
    <div ref={containerRef} className="space-y-6">
      <header className="flex items-center justify-between gap-3 pt-1">
        <h1 className="text-2xl font-bold tracking-tight text-[#F5EFE0]">Lainnya</h1>
        <span
          className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-semibold ${
            isOnline
              ? 'bg-[#7A8450]/35 text-[#F5EFE0]'
              : 'bg-[#F0C674]/25 text-[#F0C674]'
          }`}
        >
          {isOnline ? (
            <Wifi className="h-3.5 w-3.5" aria-hidden="true" />
          ) : (
            <WifiOff className="h-3.5 w-3.5" aria-hidden="true" />
          )}
          <span>{isOnline ? 'Online · Lokal' : 'Mode Offline'}</span>
        </span>
      </header>

      {/* Bagian Piutang & Hutang */}
      <section aria-labelledby="more-debts-heading" className="space-y-4">
        <div className="flex items-center justify-between gap-3">
          <h2 id="more-debts-heading" className="text-base font-semibold text-[#F5EFE0]">
            Piutang &amp; Hutang
          </h2>
          <button
            type="button"
            onClick={() => setDebtSheetOpen(true)}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-2xl bg-[#F5EFE0] px-4 text-xs font-semibold text-[#1F2A44] hover:bg-[#fffaf0]"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Catat</span>
          </button>
        </div>

        {/* Ringkasan Total Piutang & Hutang */}
        <div className="kb-reveal glass-hero grid grid-cols-2 divide-x divide-white/15 p-5">
          <div className="pr-3">
            <p className="text-xs text-[#F5EFE0]/76">Total Piutang</p>
            <p className="tabular-nums mt-1 text-lg font-bold text-[#A3C6EF]">
              {formatRupiah(totalReceivable)}
            </p>
            <p className="mt-0.5 text-[11px] text-[#F5EFE0]/76">Uang dipinjamkan</p>
          </div>
          <div className="pl-3.5">
            <p className="text-xs text-[#F5EFE0]/76">Total Hutang</p>
            <p className="tabular-nums mt-1 text-lg font-bold text-[#F0C674]">
              {formatRupiah(totalDebt)}
            </p>
            <p className="mt-0.5 text-[11px] text-[#F5EFE0]/76">Pinjaman diterima</p>
          </div>
        </div>

        {/* Filter Tab */}
        <div className="flex gap-2">
          {(
            [
              { id: 'all', label: 'Semua' },
              { id: 'debt', label: 'Hutang' },
              { id: 'receivable', label: 'Piutang' },
            ] as const
          ).map((tab) => {
            const active = kindFilter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setKindFilter(tab.id)}
                aria-pressed={active}
                className={`min-h-[40px] rounded-xl border px-3.5 text-xs font-semibold transition-colors ${
                  active
                    ? 'border-[#F5EFE0] bg-[#7A8450]/45 text-[#F5EFE0]'
                    : 'border-white/15 bg-white/7 text-[#F5EFE0]/80 hover:bg-white/12'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Daftar Piutang & Hutang */}
        {!loading && visibleDebts.length === 0 ? (
          <div className="glass-tile p-5 text-center">
            <HandCoins className="mx-auto h-6 w-6 text-[#F5EFE0]/55" aria-hidden="true" />
            <p className="mt-2 text-sm font-medium text-[#F5EFE0]">
              Belum ada catatan{' '}
              {kindFilter === 'debt'
                ? 'hutang'
                : kindFilter === 'receivable'
                  ? 'piutang'
                  : 'piutang atau hutang'}
            </p>
            <p className="mt-1 text-xs leading-relaxed text-[#F5EFE0]/76">
              Catat pinjaman secara terpisah dari pemasukan/pengeluaran agar laporan Kakeibo dan
              kekayaan bersih tetap akurat.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {visibleDebts.map((item) => {
              const isDebt = item.kind === 'debt';
              const progressPct =
                item.principalAmount > 0
                  ? Math.min(100, Math.round((item.paidAmount / item.principalAmount) * 100))
                  : 0;

              const statusColor =
                item.status === 'paid'
                  ? 'bg-[#9FD49B]/20 text-[#9FD49B]'
                  : item.status === 'partial'
                    ? 'bg-[#A3C6EF]/20 text-[#A3C6EF]'
                    : 'bg-[#F0C674]/20 text-[#F0C674]';

              return (
                <article key={item.id} className="kb-reveal glass-tile p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <h3 className="truncate text-sm font-semibold text-[#F5EFE0]">
                          {item.counterparty}
                        </h3>
                        <span className="rounded-md bg-white/10 px-2 py-0.5 text-[10px] font-medium text-[#F5EFE0]/80">
                          {isDebt ? 'Hutang' : 'Piutang'}
                        </span>
                      </div>
                      <p className="tabular-nums mt-1 text-[11px] text-[#F5EFE0]/76">
                        {formatShortDate(item.date)}
                        {item.dueDate ? ` · Tempo ${formatShortDate(item.dueDate)}` : ''}
                      </p>
                      {item.note && (
                        <p className="mt-1 text-xs text-[#F5EFE0]/78">{item.note}</p>
                      )}
                    </div>

                    <span
                      className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-semibold ${statusColor}`}
                    >
                      {DEBT_STATUS_LABELS[item.status]}
                    </span>
                  </div>

                  {/* Progress pelunasan */}
                  <div className="mt-3">
                    <div className="flex items-baseline justify-between text-xs">
                      <span className="text-[#F5EFE0]/76">
                        Terbayar{' '}
                        <strong className="tabular-nums text-[#F5EFE0]">
                          {formatRupiah(item.paidAmount)}
                        </strong>{' '}
                        / <span className="tabular-nums">{formatRupiah(item.principalAmount)}</span>
                      </span>
                      <span className="tabular-nums font-semibold text-[#F5EFE0]">
                        Sisa {formatRupiah(item.remainingAmount)}
                      </span>
                    </div>
                    <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${progressPct}%`,
                          backgroundColor:
                            item.status === 'paid'
                              ? '#9FD49B'
                              : isDebt
                                ? '#F0C674'
                                : '#A3C6EF',
                        }}
                      />
                    </div>
                  </div>

                  {/* Aksi pelunasan / pembatalan */}
                  <div className="mt-3.5 flex items-center justify-between gap-2 border-t border-white/10 pt-3">
                    {item.status !== 'paid' ? (
                      <button
                        type="button"
                        onClick={() => setRepayTarget(item)}
                        className="inline-flex min-h-[42px] items-center justify-center rounded-xl bg-[#F5EFE0] px-4 text-xs font-semibold text-[#1F2A44] hover:bg-[#fffaf0]"
                      >
                        {isDebt ? 'Bayar / Lunasi' : 'Terima Pelunasan'}
                      </button>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#9FD49B]">
                        <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                        <span>Sudah lunas</span>
                      </span>
                    )}

                    {item.paidAmount === 0 && (
                      <button
                        type="button"
                        onClick={() => setCancelTarget(item)}
                        className="inline-flex min-h-[42px] items-center gap-1 rounded-xl px-3 text-xs font-medium text-[#F4A292] hover:bg-[#F4A292]/15"
                      >
                        <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Batalkan</span>
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Bagian Backup JSON & Ekspor CSV */}
      <section aria-labelledby="more-backup-heading" className="kb-reveal glass-tile space-y-3.5 p-4">
        <div>
          <h2 id="more-backup-heading" className="text-sm font-semibold text-[#F5EFE0]">
            Backup &amp; Ekspor Data Lokal
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-[#F5EFE0]/76">
            Simpan salinan cadangan JSON secara berkala agar data Anda aman saat ganti perangkat,
            atau ekspor riwayat transaksi ke CSV untuk dibuka di Excel/Sheets.
          </p>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept="application/json,.json"
          onChange={handleSelectBackupFile}
          className="sr-only"
          aria-label="Pilih file backup JSON"
        />

        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            disabled={busyAction !== null}
            onClick={handleExportJson}
            className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-2xl bg-[#F5EFE0] px-3.5 text-xs font-semibold text-[#1F2A44] hover:bg-[#fffaf0] disabled:opacity-50"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            <span>{busyAction === 'json' ? 'Mengunduh...' : 'Backup JSON'}</span>
          </button>

          <button
            type="button"
            disabled={busyAction !== null}
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-2xl border border-white/22 bg-white/8 px-3.5 text-xs font-semibold text-[#F5EFE0] hover:bg-white/14 disabled:opacity-50"
          >
            <Upload className="h-4 w-4" aria-hidden="true" />
            <span>{busyAction === 'restore' ? 'Memulihkan...' : 'Restore JSON'}</span>
          </button>
        </div>

        <button
          type="button"
          disabled={busyAction !== null}
          onClick={handleExportCsv}
          className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-2xl border border-white/20 bg-white/6 px-4 text-xs font-semibold text-[#F5EFE0] hover:bg-white/12 disabled:opacity-50"
        >
          <FileSpreadsheet className="h-4 w-4 text-[#9FD49B]" aria-hidden="true" />
          <span>{busyAction === 'csv' ? 'Menyiapkan CSV...' : 'Ekspor Transaksi ke CSV'}</span>
        </button>
      </section>

      {/* Bagian Pasang Aplikasi (PWA Home Screen) & Penyimpanan Lokal */}
      <section aria-labelledby="more-storage-heading" className="kb-reveal glass-tile space-y-3 p-4">
        <div className="flex items-center gap-2.5">
          <Database className="h-4.5 w-4.5 text-[#B7C482]" aria-hidden="true" />
          <h2 id="more-storage-heading" className="text-sm font-semibold text-[#F5EFE0]">
            Aplikasi Offline &amp; Penyimpanan Perangkat
          </h2>
        </div>

        <p className="text-xs leading-relaxed text-[#F5EFE0]/76">
          Seluruh kantong, transaksi, dan catatan hutang/piutang disimpan 100% lokal di IndexedDB
          perangkat Anda. Tidak ada akun, login, atau pengiriman data ke server.
        </p>

        {canInstall && (
          <button
            type="button"
            onClick={handleInstallApp}
            className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-2xl bg-[#7A8450]/55 px-4 text-xs font-semibold text-[#F5EFE0] hover:bg-[#7A8450]/70"
          >
            <Smartphone className="h-4 w-4" aria-hidden="true" />
            <span>Pasang Kakeibo ke Layar Utama</span>
          </button>
        )}

        <div className="space-y-2 border-t border-white/10 pt-3 text-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-[#F5EFE0]/76">
              <ShieldCheck className="h-4 w-4 text-[#9FD49B]" aria-hidden="true" />
              <span>Perlindungan penyimpanan</span>
            </span>
            <span className="font-semibold text-[#F5EFE0]">
              {storageStatus === null
                ? 'Memeriksa...'
                : storageStatus.persisted
                  ? 'Persisten aktif'
                  : storageStatus.supported
                    ? 'Didukung browser'
                    : 'Mode standar'}
            </span>
          </div>

          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-[#F5EFE0]/76">
              <Smartphone className="h-4 w-4 text-[#A3C6EF]" aria-hidden="true" />
              <span>Status PWA</span>
            </span>
            <span className="font-semibold text-[#F5EFE0]">
              {isInstalled
                ? 'Terpasang di Layar Utama'
                : canInstall
                  ? 'Siap dipasang'
                  : 'Buka menu browser → Tambah ke Layar Utama'}
            </span>
          </div>
        </div>
      </section>

      <DebtSheet
        open={debtSheetOpen}
        wallets={wallets}
        onClose={() => setDebtSheetOpen(false)}
        onSaved={(msg) => onNotify(msg)}
      />

      <RepaySheet
        debt={repayTarget}
        wallets={wallets}
        onClose={() => setRepayTarget(null)}
        onSaved={(msg) => onNotify(msg)}
      />

      <ConfirmDialog
        open={cancelTarget !== null}
        title={`Batalkan ${cancelTarget?.kind === 'debt' ? 'hutang' : 'piutang'}?`}
        description="Catatan ini beserta dampak saldo kantong awalnya akan dibatalkan secara konsisten."
        confirmLabel="Ya, Batalkan"
        danger
        onCancel={() => setCancelTarget(null)}
        onConfirm={handleConfirmCancelDebt}
      />

      <ConfirmDialog
        open={pendingRestore !== null}
        title="Pulihkan data dari Backup JSON?"
        description={
          pendingRestore
            ? `Data lokal saat ini akan diganti dengan ${pendingRestore.walletsCount} kantong, ${pendingRestore.transactionsCount} transaksi, dan ${pendingRestore.debtsCount} catatan hutang/piutang dari file backup.`
            : ''
        }
        confirmLabel="Pulihkan Sekarang"
        danger
        onCancel={() => setPendingRestore(null)}
        onConfirm={handleConfirmRestore}
      />
    </div>
  );
}
