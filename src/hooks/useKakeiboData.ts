import { useCallback, useEffect, useState } from 'react';
import { kakeiboService } from '../services/kakeiboService';
import type {
  DashboardSummary,
  DebtSummary,
  Transaction,
  TransactionFilter,
  WalletWithBalance,
} from '../types/domain';

type Listener = () => void;
const listeners = new Set<Listener>();

export function notifyKakeiboChanged(): void {
  for (const listener of listeners) {
    listener();
  }
}

export function useDataRevision(): number {
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    const onChange = () => setRevision((prev) => prev + 1);
    listeners.add(onChange);
    return () => {
      listeners.delete(onChange);
    };
  }, []);

  return revision;
}

export function useDashboard(period?: { year: number; month: number }) {
  const revision = useDataRevision();
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const year = period?.year;
  const month = period?.month;

  const refresh = useCallback(async () => {
    const data = await kakeiboService.getDashboardSummary(
      year !== undefined && month !== undefined ? { year, month } : undefined,
    );
    setSummary(data);
    setLoading(false);
  }, [year, month]);

  useEffect(() => {
    let active = true;
    void kakeiboService
      .getDashboardSummary(year !== undefined && month !== undefined ? { year, month } : undefined)
      .then((data) => {
        if (!active) return;
        setSummary(data);
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [revision, year, month]);

  return { summary, loading, refresh };
}

export function useWallets(includeArchived = true) {
  const revision = useDataRevision();
  const [wallets, setWallets] = useState<WalletWithBalance[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    void kakeiboService.listWallets({ includeArchived }).then((data) => {
      if (!active) return;
      setWallets(data);
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [revision, includeArchived]);

  return { wallets, loading };
}

export function useTransactions(filter: TransactionFilter) {
  const revision = useDataRevision();
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [loading, setLoading] = useState(true);

  const filterKey = JSON.stringify(filter);

  useEffect(() => {
    let active = true;
    void kakeiboService.listTransactions(filter).then((data) => {
      if (!active) return;
      setTransactions(data);
      setLoading(false);
    });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [revision, filterKey]);

  return { transactions, loading };
}

export function useDebts() {
  const revision = useDataRevision();
  const [debts, setDebts] = useState<DebtSummary[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    void kakeiboService.listDebts().then((data) => {
      if (!active) return;
      setDebts(data);
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [revision]);

  return { debts, loading };
}
