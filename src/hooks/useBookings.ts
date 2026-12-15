import { useEffect, useState } from 'react';
import { subscribeBookings } from '../services/bookingService';
import type { BookingRecord } from '../types/booking';
import type { SnapshotSyncStatus } from '../types/credit';

export interface UseBookingsResult {
  bookings: BookingRecord[];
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

export function useBookings(options: {
  parentId?: string | null;
  classId?: string | null;
  enabled?: boolean;
  limitCount?: number;
}): UseBookingsResult {
  const enabled = options.enabled !== false;
  const parentId = options.parentId ?? undefined;
  const classId = options.classId ?? undefined;
  const limitCount = options.limitCount ?? 200;

  const [bookings, setBookings] = useState<BookingRecord[]>([]);
  const [loading, setLoading] = useState<boolean>(enabled);
  const [error, setError] = useState<string | null>(null);
  const [syncStatus, setSyncStatus] = useState<SnapshotSyncStatus>(DEFAULT_SYNC_STATUS);

  useEffect(() => {
    if (!enabled) {
      setBookings([]);
      setLoading(false);
      setError(null);
      return;
    }

    let active = true;
    setLoading(true);
    setError(null);

    const unsubscribe = subscribeBookings(
      { parentId, classId, limitCount },
      (items, status) => {
        if (!active) return;
        setBookings(items);
        setSyncStatus(status);
        setLoading(false);
      },
      (err) => {
        if (!active) return;
        setError(err.message || 'ไม่สามารถโหลดรายการจองได้');
        setLoading(false);
      }
    );

    const onNetworkChange = () => {
      setSyncStatus((prev) => ({
        ...prev,
        isOnline: typeof navigator === 'undefined' ? true : navigator.onLine,
      }));
    };

    window.addEventListener('online', onNetworkChange);
    window.addEventListener('offline', onNetworkChange);

    return () => {
      active = false;
      unsubscribe();
      window.removeEventListener('online', onNetworkChange);
      window.removeEventListener('offline', onNetworkChange);
    };
  }, [enabled, parentId, classId, limitCount]);

  return {
    bookings,
    loading,
    error,
    syncStatus,
  };
}
