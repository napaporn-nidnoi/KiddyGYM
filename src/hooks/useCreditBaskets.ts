import { useEffect, useMemo, useState } from 'react';
import { subscribeBaskets } from '../services/creditService';
import type {
  CourseCreditGroup,
  CreditBasketRecord,
  CreditSummary,
  SnapshotSyncStatus,
} from '../types/credit';
import { groupBasketsByCourse, summarizeCredits } from '../utils/creditMath';

export interface UseCreditBasketsResult {
  baskets: CreditBasketRecord[];
  summary: CreditSummary;
  groupedByCourse: CourseCreditGroup[];
  loading: boolean;
  error: string | null;
  syncStatus: SnapshotSyncStatus;
}

const DEFAULT_SYNC_STATUS: SnapshotSyncStatus = {
  fromCache: false,
  hasPendingWrites: false,
  lastSyncedAt: null,
  isOnline: typeof navigator === 'undefined' ? true : navigator.onLine,
};

export function useCreditBaskets(parentId: string | null | undefined): UseCreditBasketsResult {
  const [baskets, setBaskets] = useState<CreditBasketRecord[]>([]);
  const [loading, setLoading] = useState<boolean>(Boolean(parentId));
  const [error, setError] = useState<string | null>(null);
  const [syncStatus, setSyncStatus] = useState<SnapshotSyncStatus>(DEFAULT_SYNC_STATUS);

  useEffect(() => {
    if (!parentId) {
      setBaskets([]);
      setLoading(false);
      setError(null);
      return;
    }

    let active = true;
    setLoading(true);
    setError(null);

    const unsubscribe = subscribeBaskets(
      parentId,
      (items, status) => {
        if (!active) return;
        setBaskets(items);
        setSyncStatus(status);
        setLoading(false);
      },
      (err) => {
        if (!active) return;
        setError(err.message || 'ไม่สามารถโหลดข้อมูลตะกร้าเครดิตได้');
        setLoading(false);
      }
    );

    const handleOnlineChange = () => {
      setSyncStatus((prev) => ({
        ...prev,
        isOnline: typeof navigator === 'undefined' ? true : navigator.onLine,
      }));
    };

    window.addEventListener('online', handleOnlineChange);
    window.addEventListener('offline', handleOnlineChange);

    return () => {
      active = false;
      unsubscribe();
      window.removeEventListener('online', handleOnlineChange);
      window.removeEventListener('offline', handleOnlineChange);
    };
  }, [parentId]);

  const summary = useMemo(() => summarizeCredits(baskets, new Date()), [baskets]);
  const groupedByCourse = useMemo(() => groupBasketsByCourse(baskets, new Date()), [baskets]);

  return {
    baskets,
    summary,
    groupedByCourse,
    loading,
    error,
    syncStatus,
  };
}
