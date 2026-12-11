import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { BottomNav, type NavTab } from './components/BottomNav';
import { Toast, type ToastMessage } from './components/Toast';
import { TransactionSheet } from './components/TransactionSheet';
import { WalletSheet } from './components/WalletSheet';
import { requestPersistentStorage, type StoragePersistenceStatus } from './db/storage';
import { useWallets } from './hooks/useKakeiboData';
import { HomeScreen } from './screens/HomeScreen';
import { MoreScreen } from './screens/MoreScreen';
import { TransactionsScreen } from './screens/TransactionsScreen';
import { WalletsScreen } from './screens/WalletsScreen';
import type { Transaction, WalletWithBalance } from './types/domain';
import { gsap, MOTION_QUERIES, useGSAP } from './utils/gsap';

const TAB_ORDER: NavTab[] = ['home', 'transactions', 'wallets', 'reports', 'more'];

const ReportsScreen = lazy(() =>
  import('./screens/ReportsScreen').then((m) => ({ default: m.ReportsScreen })),
);

export default function App() {
  const [activeTab, setActiveTab] = useState<NavTab>('home');
  const [storageStatus, setStorageStatus] = useState<StoragePersistenceStatus | null>(null);

  const [txSheetOpen, setTxSheetOpen] = useState(false);
  const [editingTx, setEditingTx] = useState<Transaction | null>(null);

  const [walletSheetOpen, setWalletSheetOpen] = useState(false);
  const [editingWallet, setEditingWallet] = useState<WalletWithBalance | null>(null);

  const [toast, setToast] = useState<ToastMessage | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const pageContainerRef = useRef<HTMLDivElement | null>(null);
  const prevTabIndexRef = useRef<number>(0);

  const { wallets } = useWallets(true);

  useGSAP(
    () => {
      const page = pageContainerRef.current;
      if (!page) return;
      const nextIndex = TAB_ORDER.indexOf(activeTab);
      const direction = nextIndex >= prevTabIndexRef.current ? 1 : -1;
      const isInitial = prevTabIndexRef.current === nextIndex;
      prevTabIndexRef.current = nextIndex;

      const mm = gsap.matchMedia();
      mm.add(MOTION_QUERIES, (context) => {
        if (context.conditions?.reduceMotion) return;
        gsap.fromTo(
          page,
          isInitial ? { opacity: 0, y: 14 } : { opacity: 0, x: direction * 28 },
          {
            opacity: 1,
            x: 0,
            y: 0,
            duration: 0.32,
            ease: 'power3.out',
            clearProps: 'transform,opacity',
          },
        );
      });
      return () => mm.revert();
    },
    { dependencies: [activeTab] },
  );

  useEffect(() => {
    let active = true;
    void requestPersistentStorage().then((status) => {
      if (active) setStorageStatus(status);
    });
    return () => {
      active = false;
    };
  }, []);

  const showToast = useCallback((text: string, tone: 'success' | 'error' = 'success') => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    setToast({ id: Date.now(), text, tone });
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
    }, 3000);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const openAddTransaction = () => {
    setEditingTx(null);
    setTxSheetOpen(true);
  };

  const openEditTransaction = (tx: Transaction) => {
    setEditingTx(tx);
    setTxSheetOpen(true);
  };

  const openAddWallet = () => {
    setEditingWallet(null);
    setWalletSheetOpen(true);
  };

  const openEditWallet = (wallet: WalletWithBalance) => {
    setEditingWallet(wallet);
    setWalletSheetOpen(true);
  };

  return (
    <div className="kakeibo-canvas">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-xl focus:bg-[#F5EFE0] focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-[#1F2A44]"
      >
        Lewati ke konten utama
      </a>

      <Toast toast={toast} />

      <main
        id="main-content"
        className="mx-auto min-h-dvh w-full max-w-[430px] px-4 pt-5 pb-40"
      >
        <div ref={pageContainerRef}>
          {activeTab === 'home' && (
            <HomeScreen onNavigate={setActiveTab} onAddWallet={openAddWallet} />
          )}
          {activeTab === 'transactions' && (
            <TransactionsScreen
              onEditTransaction={openEditTransaction}
              onNotify={showToast}
            />
          )}
          {activeTab === 'wallets' && (
            <WalletsScreen
              onAddWallet={openAddWallet}
              onEditWallet={openEditWallet}
              onNotify={showToast}
            />
          )}
          {activeTab === 'reports' && (
            <Suspense
              fallback={
                <div className="space-y-4 pt-1" aria-busy="true" aria-label="Memuat laporan">
                  <div className="h-8 w-44 animate-pulse rounded-xl bg-white/10" />
                  <div className="glass-hero h-36 animate-pulse" />
                  <div className="glass-tile h-72 animate-pulse" />
                </div>
              }
            >
              <ReportsScreen />
            </Suspense>
          )}
          {activeTab === 'more' && (
            <MoreScreen storageStatus={storageStatus} onNotify={showToast} />
          )}
        </div>
      </main>

      <BottomNav
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        onOpenAddTransaction={openAddTransaction}
      />

      <TransactionSheet
        open={txSheetOpen}
        wallets={wallets}
        editingTransaction={editingTx}
        onClose={() => {
          setTxSheetOpen(false);
          setEditingTx(null);
        }}
        onSaved={(msg) => showToast(msg)}
        onRequestAddWallet={openAddWallet}
      />

      <WalletSheet
        open={walletSheetOpen}
        editingWallet={editingWallet}
        onClose={() => {
          setWalletSheetOpen(false);
          setEditingWallet(null);
        }}
        onSaved={(msg) => showToast(msg)}
      />
    </div>
  );
}
