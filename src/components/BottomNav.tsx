import { useRef } from 'react';
import {
  ArrowLeftRight,
  Home,
  MoreHorizontal,
  PieChart,
  Plus,
  Wallet,
} from 'lucide-react';
import { gsap, MOTION_QUERIES, pulseElement, useGSAP } from '../utils/gsap';

export type NavTab = 'home' | 'transactions' | 'wallets' | 'reports' | 'more';

interface BottomNavProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  onOpenAddTransaction: () => void;
}

const NAV_ITEMS: { id: NavTab; label: string; icon: typeof Home }[] = [
  { id: 'home', label: 'Beranda', icon: Home },
  { id: 'transactions', label: 'Transaksi', icon: ArrowLeftRight },
  { id: 'wallets', label: 'Kantong', icon: Wallet },
  { id: 'reports', label: 'Laporan', icon: PieChart },
  { id: 'more', label: 'Lainnya', icon: MoreHorizontal },
];

export function BottomNav({
  activeTab,
  onSelectTab,
  onOpenAddTransaction,
}: BottomNavProps) {
  const indicatorRef = useRef<HTMLDivElement | null>(null);
  const hasMountedRef = useRef(false);
  const activeIndex = Math.max(
    0,
    NAV_ITEMS.findIndex((item) => item.id === activeTab),
  );

  useGSAP(
    () => {
      const pill = indicatorRef.current;
      if (!pill) return;

      const mm = gsap.matchMedia();
      mm.add(MOTION_QUERIES, (context) => {
        const reduceMotion = Boolean(context.conditions?.reduceMotion);
        const targetXPercent = activeIndex * 100;

        if (reduceMotion || !hasMountedRef.current) {
          gsap.set(pill, { xPercent: targetXPercent });
          hasMountedRef.current = true;
          return;
        }

        gsap.to(pill, {
          xPercent: targetXPercent,
          duration: 0.34,
          ease: 'power3.out',
          overwrite: 'auto',
        });
      });

      return () => mm.revert();
    },
    { dependencies: [activeIndex] },
  );

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-30 mx-auto max-w-[430px] px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
      {/* Tombol utama Catat Transaksi — mudah dijangkau ibu jari */}
      <div className="mb-2.5 flex justify-end pr-1">
        <button
          type="button"
          onClick={(e) => {
            pulseElement(e.currentTarget);
            onOpenAddTransaction();
          }}
          className="pointer-events-auto inline-flex min-h-[48px] items-center gap-2 rounded-full bg-[#F5EFE0] px-5 py-3 text-sm font-semibold text-[#1F2A44] shadow-[0_12px_28px_rgba(10,16,30,0.52)] transition-colors hover:bg-[#fffaf0]"
        >
          <Plus className="h-4.5 w-4.5 stroke-[2.5]" aria-hidden="true" />
          <span>Catat Transaksi</span>
        </button>
      </div>

      {/* Bilah navigasi bawah 5 layar dengan sliding indicator GSAP */}
      <nav
        aria-label="Navigasi utama"
        className="glass-panel pointer-events-auto relative grid grid-cols-5 items-center px-1.5 py-1.5"
      >
        <div
          ref={indicatorRef}
          aria-hidden="true"
          className="pointer-events-none absolute top-1.5 bottom-1.5 left-1.5 rounded-[16px] border border-[#F5EFE0]/22 bg-[#7A8450]/45 shadow-[inset_0_1px_0_rgba(245,239,224,0.28)]"
          style={{ width: 'calc((100% - 12px) / 5)' }}
        />

        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={(e) => {
                pulseElement(e.currentTarget);
                onSelectTab(item.id);
              }}
              aria-current={isActive ? 'page' : undefined}
              className={`relative z-10 flex min-h-[48px] flex-col items-center justify-center gap-1 rounded-[16px] px-1 py-1.5 text-[11px] font-medium transition-colors ${
                isActive ? 'text-[#F5EFE0]' : 'text-[#F5EFE0]/76 hover:text-[#F5EFE0]'
              }`}
            >
              <Icon
                className={`h-5 w-5 ${isActive ? 'stroke-[2.25]' : 'stroke-[1.75]'}`}
                aria-hidden="true"
              />
              <span className="leading-none">{item.label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
