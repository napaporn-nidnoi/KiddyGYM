import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Calendar, Clock, MapPin, Users } from 'lucide-react';
import { useNavigate, useParams } from 'react-router-dom';
import { BookingConfirmation } from '../../components/booking/BookingConfirmation';
import { BookingSummary } from '../../components/booking/BookingSummary';
import { ChildSelector } from '../../components/booking/ChildSelector';
import { ProgressBar } from '../../components/common/ProgressBar';
import { StatusBadge } from '../../components/common/StatusBadge';
import { ErrorState, LoadingSkeleton } from '../../components/common/UiStates';
import { usePrototypeApp } from '../../contexts/PrototypeAppContext';
import { useAuth } from '../../hooks/useAuth';
import { useBookings } from '../../hooks/useBookings';
import { useClassAvailability } from '../../hooks/useClassAvailability';
import { useCreditBaskets } from '../../hooks/useCreditBaskets';
import { confirmBooking, createBookingOperationId } from '../../services/bookingService';
import { listChildren } from '../../services/childService';
import { listClassTypes } from '../../services/classTypeService';
import type { ConfirmBookingResult } from '../../types/booking';
import type { ChildRecord, ClassTypeRecord } from '../../types/masterData';
import { previewBookingAllOrNothing } from '../../utils/bookingValidation';
import { formatThaiDate, formatThaiTimeRange } from '../../utils/dateTime';

export function ClassBookingPage() {
  const { classId = '' } = useParams<{ classId: string }>();
  const navigate = useNavigate();
  const { profile } = useAuth();
  const { eraFormat, pushToast } = usePrototypeApp();
  const parentId = profile?.parentId ?? '';

  const {
    gymClass,
    seatsLeft,
    loading: classLoading,
    error: classError,
    syncStatus: classSync,
  } = useClassAvailability(classId);

  const {
    baskets,
    loading: basketsLoading,
    error: basketsError,
    syncStatus: basketSync,
  } = useCreditBaskets(parentId);

  const {
    bookings,
    loading: bookingsLoading,
    error: bookingsError,
    syncStatus: bookingsSync,
  } = useBookings({ parentId, enabled: Boolean(parentId), limitCount: 250 });

  const [children, setChildren] = useState<ChildRecord[]>([]);
  const [classTypes, setClassTypes] = useState<ClassTypeRecord[]>([]);
  const [staticLoading, setStaticLoading] = useState(true);
  const [staticError, setStaticError] = useState<string | null>(null);

  const [selectedChildIds, setSelectedChildIds] = useState<string[]>([]);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [operationId, setOperationId] = useState<string>(() => createBookingOperationId());
  const [submitting, setSubmitting] = useState(false);
  const [commitError, setCommitError] = useState<string | null>(null);
  const [commitResult, setCommitResult] = useState<ConfirmBookingResult | null>(null);

  useEffect(() => {
    let active = true;
    setStaticLoading(true);
    setStaticError(null);
    Promise.all([
      parentId ? listChildren({ parentId, limitCount: 300 }) : Promise.resolve([]),
      listClassTypes(100),
    ])
      .then(([kids, types]) => {
        if (!active) return;
        setChildren(kids);
        setClassTypes(types);
        setStaticLoading(false);
      })
      .catch((err) => {
        if (!active) return;
        setStaticError(err instanceof Error ? err.message : 'ไม่สามารถโหลดข้อมูลเด็กและประเภทคลาสได้');
        setStaticLoading(false);
      });
    return () => {
      active = false;
    };
  }, [parentId]);

  const classTypeName = useMemo(() => {
    if (!gymClass) return '';
    return classTypes.find((ct) => ct.classTypeId === gymClass.classTypeId)?.name ?? 'คลาสยิมนาสติก';
  }, [classTypes, gymClass]);

  const selectionSignature = useMemo(
    () => `${classId}::${[...selectedChildIds].sort((a, b) => a.localeCompare(b)).join(',')}`,
    [classId, selectedChildIds]
  );

  // Generate fresh stable operationId ONLY when class or child selection changes
  useEffect(() => {
    setOperationId(createBookingOperationId());
    setCommitError(null);
    setCommitResult(null);
  }, [selectionSignature]);

  const preview = useMemo(() => {
    if (!gymClass) return null;
    return previewBookingAllOrNothing({
      gymClass,
      children,
      selectedChildIds,
      baskets,
      existingBookings: bookings,
    });
  }, [gymClass, children, selectedChildIds, baskets, bookings]);

  const mergedSyncStatus = useMemo(
    () => ({
      fromCache: classSync.fromCache || basketSync.fromCache || bookingsSync.fromCache,
      hasPendingWrites:
        classSync.hasPendingWrites || basketSync.hasPendingWrites || bookingsSync.hasPendingWrites,
      lastSyncedAt: classSync.lastSyncedAt ?? basketSync.lastSyncedAt ?? bookingsSync.lastSyncedAt,
      isOnline: classSync.isOnline && basketSync.isOnline && bookingsSync.isOnline,
    }),
    [classSync, basketSync, bookingsSync]
  );

  const handleOpenConfirm = () => {
    setCommitError(null);
    setCommitResult(null);
    setConfirmOpen(true);
  };

  const handleConfirmBooking = async () => {
    if (!gymClass || !profile || !parentId || !preview?.ok) return;
    setSubmitting(true);
    setCommitError(null);

    try {
      const res = await confirmBooking(
        {
          uid: profile.uid,
          role: 'parent',
          parentId,
        },
        {
          parentId,
          classId: gymClass.classId,
          childIds: selectedChildIds,
        },
        operationId
      );

      if (!res.ok || !res.data) {
        setCommitError(res.error ?? 'ไม่สามารถบันทึกการจองได้ กรุณาลองใหม่อีกครั้ง');
        return;
      }

      setCommitResult(res.data);
      setSelectedChildIds([]);
      pushToast({
        tone: 'success',
        title: 'จองคลาสเรียนสำเร็จ',
        description: `ยืนยันสิทธิ์ให้ ${res.data.bookings.length} คนเรียบร้อยแล้ว`,
      });
    } catch (err) {
      setCommitError(err instanceof Error ? err.message : 'เกิดข้อผิดพลาดระหว่างเชื่อมต่อเซิร์ฟเวอร์');
    } finally {
      setSubmitting(false);
    }
  };

  if (classLoading || basketsLoading || bookingsLoading || staticLoading) {
    return <LoadingSkeleton rows={5} />;
  }

  const anyError = classError || basketsError || bookingsError || staticError;
  if (anyError || !gymClass || !preview) {
    return (
      <ErrorState
        variant={!mergedSyncStatus.isOnline ? 'offline' : 'error'}
        title="ไม่สามารถเปิดหน้าจองคลาสนี้ได้"
        description={anyError ?? 'ไม่พบข้อมูลรอบคลาสที่ระบุ'}
        onRetry={() => navigate('/parent/classes')}
      />
    );
  }

  return (
    <div className="space-y-5 pb-24 lg:pb-6">
      {/* Top Breadcrumb + Class Header */}
      <section className="clay-card rounded-[24px] p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => navigate('/parent/classes')}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-2xl bg-[#F5F9F8] px-4 py-2 text-[13px] font-semibold text-[#24594B] ring-1 ring-[#D4EDE3] hover:bg-[#D4EDE3]"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>กลับไปตารางคลาส</span>
          </button>

          <StatusBadge
            status={
              gymClass.status !== 'OPEN'
                ? 'Closed'
                : seatsLeft <= 0
                  ? 'Full'
                  : 'Open'
            }
            customLabel={
              gymClass.status !== 'OPEN'
                ? gymClass.status
                : seatsLeft <= 0
                  ? 'ที่นั่งเต็ม'
                  : `เปิดรับ · ว่าง ${seatsLeft} ที่`
            }
          />
        </div>

        <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-12 md:items-end">
          <div className="md:col-span-8">
            <span className="inline-block rounded-xl bg-[#D4EDE3] px-3 py-1 text-[12px] font-semibold text-[#24594B]">
              {classTypeName}
            </span>
            <h1 className="mt-2 font-display text-[24px] font-bold text-[#243B35]">
              {gymClass.className}
            </h1>
            <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1.5 text-[14px] text-[#64748B]">
              <span className="inline-flex items-center gap-1.5 font-semibold text-[#24594B] tabular-nums">
                <Calendar className="h-4 w-4 text-[#428D78]" aria-hidden="true" />
                {formatThaiDate(gymClass.startAt, eraFormat)}
              </span>
              <span className="inline-flex items-center gap-1.5 font-semibold text-[#24594B] tabular-nums">
                <Clock className="h-4 w-4 text-[#428D78]" aria-hidden="true" />
                {formatThaiTimeRange(gymClass.startAt, gymClass.endAt)}
              </span>
              <span className="inline-flex items-center gap-1.5 tabular-nums">
                <Users className="h-4 w-4 text-[#428D78]" aria-hidden="true" />
                ช่วงอายุ {gymClass.minAge}–{gymClass.maxAge} ปี
              </span>
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="h-4 w-4 text-[#428D78]" aria-hidden="true" />
                {gymClass.instructor} · {gymClass.location}
              </span>
            </div>
          </div>

          <div className="md:col-span-4">
            <ProgressBar value={gymClass.bookedCount} max={gymClass.maxCapacity} />
            <p className="mt-1.5 text-right text-[12px] font-semibold text-[#64748B] tabular-nums">
              จองแล้ว {gymClass.bookedCount}/{gymClass.maxCapacity} ที่นั่ง
            </p>
          </div>
        </div>
      </section>

      {/* Two-Column Desktop Booking Workspace */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <ChildSelector
            evaluations={preview.childEvaluations}
            selectedChildIds={selectedChildIds}
            onChangeSelectedIds={setSelectedChildIds}
            minAge={gymClass.minAge}
            maxAge={gymClass.maxAge}
            disabled={submitting || gymClass.status !== 'OPEN'}
          />
        </div>

        <div className="lg:col-span-5">
          <BookingSummary
            preview={preview}
            gymClass={gymClass}
            seatsLeft={seatsLeft}
            eraFormat={eraFormat}
            syncStatus={mergedSyncStatus}
            submitting={submitting}
            onOpenConfirm={handleOpenConfirm}
            onGoBackToClasses={() => navigate('/parent/classes')}
          />
        </div>
      </div>

      <BookingConfirmation
        open={confirmOpen}
        onClose={() => {
          setConfirmOpen(false);
          if (commitResult) {
            setCommitResult(null);
          }
        }}
        gymClass={gymClass}
        preview={preview}
        eraFormat={eraFormat}
        operationId={operationId}
        submitting={submitting}
        errorMsg={commitError}
        result={commitResult}
        isOnline={mergedSyncStatus.isOnline}
        onConfirm={() => void handleConfirmBooking()}
        onGoToBookings={() => {
          setConfirmOpen(false);
          navigate('/parent/bookings');
        }}
      />
    </div>
  );
}
