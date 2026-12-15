import { useEffect, useState } from 'react';
import { doc, onSnapshot } from 'firebase/firestore';
import { subscribeRoster } from '../services/attendanceService';
import { parseClassSchedule } from '../services/classService';
import { db } from '../services/firebase';
import type { BookingRecord } from '../types/booking';
import type { SnapshotSyncStatus } from '../types/credit';
import type { ClassScheduleRecord } from '../types/masterData';

export function useClassRoster(classId?: string) {
  const [gymClass, setGymClass] = useState<ClassScheduleRecord | null>(null);
  const [roster, setRoster] = useState<BookingRecord[]>([]);
  const [syncStatus, setSyncStatus] = useState<SnapshotSyncStatus>({
    fromCache: false,
    hasPendingWrites: false,
    lastSyncedAt: null,
    isOnline: typeof navigator === 'undefined' ? true : navigator.onLine,
  });
  const [loading, setLoading] = useState(Boolean(classId));
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!classId) {
      setGymClass(null);
      setRoster([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);

    let classLoaded = false;
    let rosterLoaded = false;
    const markReady = () => {
      if (classLoaded && rosterLoaded) setLoading(false);
    };

    const unsubClass = onSnapshot(
      doc(db, 'classes', classId),
      (snap) => {
        if (!snap.exists()) {
          setGymClass(null);
          setError('ไม่พบรอบคลาสเรียนนี้ในระบบ');
        } else {
          setGymClass(parseClassSchedule(snap.data(), snap.id));
        }
        classLoaded = true;
        markReady();
      },
      (err) => {
        setError(err.message || 'ไม่สามารถโหลดข้อมูลรอบคลาสได้');
        classLoaded = true;
        markReady();
      }
    );

    const unsubRoster = subscribeRoster(
      classId,
      (items, status) => {
        setRoster(items);
        setSyncStatus(status);
        rosterLoaded = true;
        markReady();
      },
      (err) => {
        setError(err.message || 'ไม่สามารถโหลดรายชื่อผู้เรียนได้');
        rosterLoaded = true;
        markReady();
      }
    );

    return () => {
      unsubClass();
      unsubRoster();
    };
  }, [classId]);

  return { gymClass, roster, syncStatus, loading, error };
}
