export type UserRole = 'parent' | 'admin';

export type UiViewState = 'ready' | 'loading' | 'empty' | 'error' | 'offline' | 'permission-denied';

export type ChildDatasetSize = 1 | 30 | 50;

export type EraFormat = 'BE' | 'AD';

export type BookingStatus = 'Booked' | 'Completed' | 'Absent' | 'Cancelled';

export type ClassStatus = 'Open' | 'Full' | 'Closed';

export type TimeOfDayFilter = 'all' | 'morning' | 'afternoon' | 'evening';

export interface Guardian {
  id: string;
  name: string;
  email: string;
  phone: string;
  status: 'Approved' | 'Pending';
  childCount: number;
  totalAvailableCredits: number;
  joinedAt: string;
  avatarVariant: 'parent-a' | 'parent-b' | 'parent-c';
}

export interface Child {
  id: string;
  guardianId: string;
  firstName: string;
  lastName: string;
  nickname: string;
  dateOfBirth: string; // YYYY-MM-DD
  gender: 'หญิง' | 'ชาย';
  skillLevel: 'พื้นฐาน' | 'ระดับกลาง' | 'ทักษะพิเศษ';
  active: boolean;
  medicalNote?: string;
}

export interface CourseType {
  id: string;
  name: string;
  shortName: string;
  description: string;
  ageRangeLabel: string;
  accentBg: string;
  accentColor: string;
}

export interface CreditBasket {
  id: string;
  guardianId: string;
  courseTypeId: string;
  courseName: string;
  batchLabel: string;
  eligibleClassTypes: string[];
  purchasedAt: string;
  expiresAt: string;
  totalPurchased: number;
  available: number;
  reserved: number;
  used: number;
  expired: number;
}

export interface GymClass {
  id: string;
  name: string;
  courseTypeId: string;
  courseName: string;
  coachName: string;
  studioRoom: string;
  minAge: number;
  maxAge: number;
  startAt: string; // ISO with +07:00
  endAt: string;   // ISO with +07:00
  capacity: number;
  bookedCount: number;
  status: ClassStatus;
  cancellationDeadlineAt: string;
  highlightNote?: string;
}

export interface Booking {
  id: string;
  classId: string;
  className: string;
  courseTypeId: string;
  courseName: string;
  childId: string;
  childDisplayName: string;
  guardianId: string;
  startAt: string;
  endAt: string;
  cancellationDeadlineAt: string;
  status: BookingStatus;
  creditUsed: number;
  basketBatchLabel: string;
}

export interface AbsenceCase {
  id: string;
  bookingId: string;
  childName: string;
  guardianName: string;
  className: string;
  classDate: string;
  reason: string;
  decision: 'PendingReview' | 'Refunded' | 'NoRefund';
}

export interface AuditActivity {
  id: string;
  actorLabel: string;
  actionTitle: string;
  detail: string;
  timestamp: string;
  category: 'credit' | 'booking' | 'attendance' | 'access';
}
