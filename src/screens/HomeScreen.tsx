import { useRef } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  ChevronRight,
  Landmark,
  PiggyBank,
  Plus,
  Smartphone,
  Wallet as WalletIcon,
} from 'lucide-react';
import { AnimatedRupiah } from '../components/AnimatedRupiah';
import type { NavTab } from '../components/BottomNav';
import { useDashboard } from '../hooks/useKakeiboData';
import { usePwaStatus } from '../hooks/usePwaInstall';
import { WALLET_TYPE_LABELS, type WalletType } from '../types/domain';
import { formatRupiah } from '../utils/currency';
import { CATEGORY_META, formatMonthYear } from '../utils/format';
import { gsap, MOTION_QUERIES, useGSAP } from '../utils/gsap';

interface HomeScreenProps {
  onNavigate: (tab: NavTab) => void;
  onAddWallet: () => void;
}

function WalletTypeIcon({ type }: { type: WalletType }) {
  const cls = 'h-4 w-4 text-[#F5EFE0]/80';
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

export function HomeScreen({ onNavigate, onAddWallet }: HomeScreenProps) {
  const { summary, loading } = useDashboard();
  const { isOnline } = usePwaStatus();
  const containerRef = useRef<HTMLDivElement | null>(null);

  const now = new Date();
  const periodLabel = summary
    ? formatMonthYear(summary.period.year, summary.period.month)
    : formatMonthYear(now.getFullYear(), now.getMonth() + 1);

  const activeWallets = summary?.wallets.filter((w) => !w.isArchived) ?? [];
  const walletIdsKey = activeWallets.map((w) => w.id).join(',');

  useGSAP(
    () => {
      if (loading) return;
      const container = containerRef.current;
      if (!container) return;

      const sections = Array.from(container.querySelectorAll('.kb-reveal'));
      const cards = Array.from(container.querySelectorAll('.kb-stagger-wallet')).slice(0, 12);

      const mm = gsap.matchMedia();
      mm.add(MOTION_QUERIES, (context) => {
        if (context.conditions?.reduceMotion) return;
        const tl = gsap.timeline();
        if (sections.length > 0) {
          tl.fromTo(
            sections,
            { opacity: 0, y: 16 },
            {
              opacity: 1,
              y: 0,
              duration: 0.36,
              stagger: 0.06,
              ease: 'power3.out',
              clearProps: 'transform,opacity',
            },
            0,
          );
        }
        if (cards.length > 0) {
          tl.fromTo(
            cards,
            { opacity: 0, y: 14, scale: 0.96 },
            {
              opacity: 1,
              y: 0,
              scale: 1,
              duration: 0.34,
              stagger: 0.05,
              ease: 'power3.out',
              clearProps: 'transform,opacity',
            },
            0.08,
          );
        }
      });
      return () => mm.revert();
    },
    { scope: containerRef, dependencies: [loading, walletIdsKey] },
  );

  return (
    <div ref={containerRef} className="space-y-6">
      {/* Header layar */}
      <header className="flex items-baseline justify-between gap-3 pt-1">
        <h1 className="text-2xl font-bold tracking-tight text-[#F5EFE0]">Kakeibo</h1>
        <span className="tabular-nums text-xs font-medium text-[#F5EFE0]/72">{periodLabel}</span>
      </header>

      {/* Hero Glass Utama — Total Saldo & Arus Kas Bulan Ini (tanpa kartu bersarang) */}
      <section aria-label="Ringkasan saldo utama" className="kb-reveal glass-hero p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <p className="text-xs font-medium text-[#F5EFE0]/78">Total Saldo Gabungan</p>
            <p className="tabular-nums mt-1.5 text-[1.75rem] font-bold leading-tight tracking-tight text-[#F5EFE0] sm:text-[1.95rem]">
              {loading || !summary ? 'Rp —' : <AnimatedRupiah value={summary.totalBalance} />}
            </p>
          </div>
          <span
            className={`shrink-0 rounded-full px-3 py-1 text-[11px] font-semibold ${
              isOnline
                ? 'bg-[#7A8450]/35 text-[#F5EFE0]'
                : 'bg-[#F0C674]/25 text-[#F0C674]'
            }`}
          >
            {isOnline ? 'Lokal' : 'Offline'}
          </span>
        </div>

        <div className="mt-3 flex items-center justify-between text-xs text-[#F5EFE0]/78">
          <span>Kekayaan bersih</span>
          <span className="tabular-nums font-semibold text-[#F5EFE0]">
            {loading || !summary ? 'Rp —' : <AnimatedRupiah value={summary.netWorth} />}
          </span>
        </div>

        {/* Pembatas tipis + Pemasukan & Pengeluaran bulan ini */}
        <div className="mt-4 grid grid-cols-2 divide-x divide-white/15 border-t border-white/15 pt-4">
          <div className="pr-3">
            <div className="flex items-center gap-1.5 text-xs text-[#F5EFE0]/72">
              <ArrowDownLeft className="h-3.5 w-3.5 text-[#9FD49B]" aria-hidden="true" />
              <span>Pemasukan</span>
            </div>
            <p className="tabular-nums mt-1 text-base font-semibold text-[#9FD49B]">
              {loading || !summary ? 'Rp —' : <AnimatedRupiah value={summary.monthIncome} />}
            </p>
          </div>
          <div className="pl-3.5">
            <div className="flex items-center gap-1.5 text-xs text-[#F5EFE0]/72">
              <ArrowUpRight className="h-3.5 w-3.5 text-[#F4A292]" aria-hidden="true" />
              <span>Pengeluaran</span>
            </div>
            <p className="tabular-nums mt-1 text-base font-semibold text-[#F4A292]">
              {loading || !summary ? 'Rp —' : <AnimatedRupiah value={summary.monthExpense} />}
            </p>
          </div>
        </div>

        {/* Baris ringkas Piutang & Hutang */}
        <div className="mt-3.5 flex items-center justify-between gap-2 border-t border-white/12 pt-3 text-xs">
          <button
            type="button"
            onClick={() => onNavigate('more')}
            className="flex min-h-[36px] flex-1 items-center justify-between rounded-xl px-1.5 py-1 text-left transition-colors hover:bg-white/8"
          >
            <span className="text-[#F5EFE0]/72">Piutang</span>
            <span className="tabular-nums font-semibold text-[#A3C6EF]">
              {summary ? formatRupiah(summary.totalReceivable) : 'Rp 0'}
            </span>
          </button>
          <span className="h-4 w-px bg-white/15" aria-hidden="true" />
          <button
            type="button"
            onClick={() => onNavigate('more')}
            className="flex min-h-[36px] flex-1 items-center justify-between rounded-xl px-1.5 py-1 text-left transition-colors hover:bg-white/8"
          >
            <span className="text-[#F5EFE0]/72">Hutang</span>
            <span className="tabular-nums font-semibold text-[#F0C674]">
              {summary ? formatRupiah(summary.totalDebt) : 'Rp 0'}
            </span>
          </button>
        </div>
      </section>

      {/* Daftar Saldo Kantong */}
      <section aria-labelledby="home-wallets-heading">
        <div className="mb-3 flex items-center justify-between">
          <h2 id="home-wallets-heading" className="text-base font-semibold text-[#F5EFE0]">
            Kantong Uang
          </h2>
          <button
            type="button"
            onClick={() => onNavigate('wallets')}
            className="inline-flex min-h-[44px] items-center gap-1 rounded-xl px-2 text-xs font-medium text-[#B7C482] hover:bg-white/8"
          >
            <span>Kelola</span>
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {!loading && activeWallets.length === 0 ? (
          <div className="glass-tile p-5 text-center">
            <p className="text-sm font-medium text-[#F5EFE0]">Belum ada kantong uang</p>
            <p className="mt-1 text-xs leading-relaxed text-[#F5EFE0]/70">
              Mulai dengan menambahkan rekening bank, uang tunai, atau e-wallet beserta saldo
              awalnya.
            </p>
            <button
              type="button"
              onClick={onAddWallet}
              className="mt-4 inline-flex min-h-[44px] items-center gap-1.5 rounded-2xl bg-[#F5EFE0] px-4 text-xs font-semibold text-[#1F2A44]"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Tambah Kantong</span>
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-2.5">
            {activeWallets.map((wallet) => (
              <button
                key={wallet.id}
                type="button"
                onClick={() => onNavigate('wallets')}
                className="kb-stagger-wallet glass-tile-interactive flex min-h-[82px] flex-col justify-between p-3.5 text-left"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate text-sm font-semibold text-[#F5EFE0]">
                    {wallet.name}
                  </span>
                  <WalletTypeIcon type={wallet.type} />
                </div>
                <div className="mt-2">
                  <p className="tabular-nums text-sm font-bold text-[#F5EFE0]">
                    {formatRupiah(wallet.balance)}
                  </p>
                  <p className="mt-0.5 text-[11px] text-[#F5EFE0]/76">
                    {WALLET_TYPE_LABELS[wallet.type]}
                  </p>
                </div>
              </button>
            ))}
          </div>
        )}
      </section>

      {/* Komposisi 4 Kategori Kakeibo Bulan Ini */}
      <section aria-labelledby="home-kakeibo-heading">
        <div className="mb-3 flex items-center justify-between">
          <h2 id="home-kakeibo-heading" className="text-base font-semibold text-[#F5EFE0]">
            4 Kategori Kakeibo
          </h2>
          <button
            type="button"
            onClick={() => onNavigate('reports')}
            className="inline-flex min-h-[44px] items-center gap-1 rounded-xl px-2 text-xs font-medium text-[#B7C482] hover:bg-white/8"
          >
            <span>Lihat Grafik</span>
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="kb-reveal glass-tile p-4">
          {/* Bar proporsi 4 kategori */}
          <div
            className="flex h-2.5 w-full overflow-hidden rounded-full bg-white/10"
            role="img"
            aria-label="Proporsi pengeluaran 4 kategori Kakeibo bulan ini"
          >
            {summary && summary.monthExpense > 0 ? (
              summary.categoryBreakdown.map((item) =>
                item.amount > 0 ? (
                  <div
                    key={item.category}
                    style={{
                      width: `${item.percentage}%`,
                      backgroundColor: CATEGORY_META[item.category].color,
                    }}
                  />
                ) : null,
              )
            ) : (
              <div className="h-full w-full bg-white/8" />
            )}
          </div>

          <ul className="mt-3.5 divide-y divide-white/10">
            {(summary?.categoryBreakdown ?? []).map((item) => {
              const meta = CATEGORY_META[item.category];
              return (
                <li
                  key={item.category}
                  className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: meta.color }}
                      aria-hidden="true"
                    />
                    <div className="min-w-0">
                      <span className="block text-sm font-medium leading-tight text-[#F5EFE0]">
                        {item.label}
                      </span>
                      <span className="block truncate text-[11px] text-[#F5EFE0]/76">
                        {meta.hint}
                      </span>
                    </div>
                  </div>
                  <div className="shrink-0 text-right">
                    <span className="tabular-nums block text-sm font-semibold leading-tight text-[#F5EFE0]">
                      {formatRupiah(item.amount)}
                    </span>
                    <span className="tabular-nums block text-[11px] text-[#F5EFE0]/76">
                      {item.percentage}%
                    </span>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      </section>
    </div>
  );
}
