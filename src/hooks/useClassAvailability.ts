import { useEffect, useState } from 'react';
import { doc, onSnapshot } from 'firebase/firestore';
import { parseClassSchedule } from '../services/classService';
import { db, handleFirestoreError, OperationType } from '../services/firebase';
import type { SnapshotSyncStatus } from '../types/credit';
import type { ClassScheduleRecord } from '../types/masterData';

export interface UseClassAvailabilityResult {
  gymClass: ClassScheduleRecord | null;
  seatsLeft: number;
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

export function useClassAvailability(classId: string | null | undefined): UseClassAvailabilityResult {
  const [gymClass, setGymClass] = useState<ClassScheduleRecord | null>(null);
  const [loading, setLoading] = useState<boolean>(Boolean(classId));
  const [error, setError] = useState<string | null>(null);
  const [syncStatus, setSyncStatus] = useState<SnapshotSyncStatus>(DEFAULT_SYNC_STATUS);

  useEffect(() => {
    if (!classId) {
      setGymClass(null);
      setLoading(false);
      setError(null);
      return;
    }

    let active = true;
    setLoading(true);
    setError(null);

    const ref = doc(db, 'classes', classId);
    const unsubscribe = onSnapshot(
      ref,
      { includeMetadataChanges: true },
      (snap) => {
        if (!active) return;
        const isOnline = typeof navigator === 'undefined' ? true : navigator.onLine;
        setSyncStatus({
          fromCache: snap.metadata.fromCache,
          hasPendingWrites: snap.metadata.hasPendingWrites,
          lastSyncedAt: snap.metadata.fromCache ? null : new Date().toISOString(),
          isOnline,
        });
        if (!snap.exists()) {
          setGymClass(null);
          setError('ไม่พบรอบคลาสนี้หรือคลาสอาจถูกปิดรับจองแล้ว');
        } else {
          setGymClass(parseClassSchedule(snap.data(), snap.id));
          setError(null);
        }
        setLoading(false);
      },
      (err) => {
        if (!active) return;
        setError(err.message || 'ไม่สามารถเชื่อมต่อข้อมูลรอบคลาสแบบเรียลไทม์ได้');
        setLoading(false);
        if (!err.message?.includes('Missing or insufficient permissions')) {
          handleFirestoreError(err, OperationType.GET, `classes/${classId}`);
        }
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
  }, [classId]);

  const seatsLeft = gymClass ? Math.max(0, gymClass.maxCapacity - gymClass.bookedCount) : 0;

  return {
    gymClass,
    seatsLeft,
    loading,
    error,
    syncStatus,
  };
}
