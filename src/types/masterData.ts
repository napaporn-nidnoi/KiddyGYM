import type { AccountStatus, AuthRole, GuardianType } from './auth';

export type MasterStatus = 'ACTIVE' | 'INACTIVE';

export type CourseAccessType = 'ALL_CLASSES' | 'SPECIFIC_CLASSES';

export type ClassScheduleStatus =
  | 'DRAFT'
  | 'OPEN'
  | 'CLOSED'
  | 'IN_PROGRESS'
  | 'COMPLETED'
  | 'CANCELLED';

export const GUARDIAN_TYPE_OPTIONS: Array<{
  value: Extract<GuardianType, 'FAMILY' | 'FRIEND_GROUP' | 'SCHOOL' | 'FOUNDATION' | 'OTHER'>;
  label: string;
  requiresOrg?: boolean;
}> = [
  { value: 'FAMILY', label: 'ครอบครัว (Family)' },
  { value: 'FRIEND_GROUP', label: 'กลุ่มเพื่อน / ชมรม (Friend Group)' },
  { value: 'SCHOOL', label: 'โรงเรียน (School)', requiresOrg: true },
  { value: 'FOUNDATION', label: 'มูลนิธิ (Foundation)', requiresOrg: true },
  { value: 'OTHER', label: 'อื่นๆ (Other)' },
];

export function formatGuardianTypeLabel(type: GuardianType): string {
  switch (type) {
    case 'FAMILY':
    case 'parent':
      return 'ครอบครัว';
    case 'FRIEND_GROUP':
    case 'relative':
      return 'กลุ่มเพื่อน / ญาติผู้ดูแล';
    case 'SCHOOL':
    case 'school':
      return 'โรงเรียน';
    case 'FOUNDATION':
    case 'foundation':
      return 'มูลนิธิ';
    case 'OTHER':
    default:
      return 'อื่นๆ';
  }
}

export function normalizeGuardianType(
  raw: unknown
): Extract<GuardianType, 'FAMILY' | 'FRIEND_GROUP' | 'SCHOOL' | 'FOUNDATION' | 'OTHER'> {
  if (raw === 'FAMILY' || raw === 'parent') return 'FAMILY';
  if (raw === 'FRIEND_GROUP' || raw === 'relative') return 'FRIEND_GROUP';
  if (raw === 'SCHOOL' || raw === 'school') return 'SCHOOL';
  if (raw === 'FOUNDATION' || raw === 'foundation') return 'FOUNDATION';
  if (raw === 'OTHER') return 'OTHER';
  return 'FAMILY';
}

export interface ChildRecord {
  childId: string;
  parentId: string;
  firstName: string;
  lastName: string;
  nickname: string;
  dateOfBirth: string; // YYYY-MM-DD (Common Era)
  status: MasterStatus;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface ChildInput {
  parentId: string;
  firstName: string;
  lastName: string;
  nickname: string;
  dateOfBirth: string;
  notes?: string;
}

export interface ClassTypeRecord {
  classTypeId: string;
  name: string;
  description: string;
  status: MasterStatus;
  createdAt: string;
  updatedAt: string;
}

export interface ClassTypeInput {
  name: string;
  description: string;
}

export interface CoursePackageRecord {
  courseId: string;
  courseName: string;
  description: string;
  creditAmount: number;
  priceSatang: number;
  validityDays: number;
  accessType: CourseAccessType;
  allowedClassTypeIds: string[];
  status: MasterStatus;
  createdAt: string;
  updatedAt: string;
}

export interface CoursePackageInput {
  courseName: string;
  description: string;
  creditAmount: number;
  priceSatang: number;
  validityDays: number;
  accessType: CourseAccessType;
  allowedClassTypeIds: string[];
}

export interface ClassScheduleRecord {
  classId: string;
  classTypeId: string;
  className: string;
  description: string;
  minAge: number;
  maxAge: number;
  classDate: string; // YYYY-MM-DD in Asia/Bangkok
  startAt: string; // ISO string
  endAt: string; // ISO string
  maxCapacity: number;
  bookedCount: number;
  instructor: string;
  location: string;
  status: ClassScheduleStatus;
  lastOperationId?: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface ClassScheduleInput {
  classTypeId: string;
  className: string;
  description: string;
  minAge: number;
  maxAge: number;
  classDate: string;
  startTime: string; // HH:mm in Asia/Bangkok
  endTime: string; // HH:mm in Asia/Bangkok
  maxCapacity: number;
  instructor: string;
  location: string;
  status: 'DRAFT' | 'OPEN' | 'CLOSED' | 'CANCELLED';
}

export interface ClassConflictWarning {
  conflictingClassId: string;
  conflictingClassName: string;
  reason: 'INSTRUCTOR_OVERLAP' | 'LOCATION_OVERLAP' | 'BOTH';
  message: string;
}

export type AuditAction =
  | 'PREAPPROVE_PARENT'
  | 'ACTIVATE_PARENT_UID'
  | 'SUSPEND_PARENT'
  | 'REACTIVATE_PARENT'
  | 'PARENT_CREATED'
  | 'PARENT_UPDATED'
  | 'PARENT_STATUS_CHANGED'
  | 'CHILD_CREATED'
  | 'CHILD_UPDATED'
  | 'CHILD_STATUS_CHANGED'
  | 'CLASS_TYPE_CREATED'
  | 'CLASS_TYPE_UPDATED'
  | 'CLASS_TYPE_STATUS_CHANGED'
  | 'COURSE_CREATED'
  | 'COURSE_UPDATED'
  | 'COURSE_STATUS_CHANGED'
  | 'CLASS_CREATED'
  | 'CLASS_UPDATED'
  | 'CLASS_STATUS_CHANGED'
  | 'PAYMENT_CONFIRMED'
  | 'PAYMENT_REVERSED'
  | 'CREDIT_EXPIRY_RECONCILED'
  | 'BOOKING_CREATED'
  | 'BOOKING_CANCELLED'
  | 'CLASS_CANCELLED_WITH_BOOKINGS'
  | 'ATTENDANCE_CHECKED_IN'
  | 'ABSENCE_MARKED'
  | 'ABSENCE_REFUNDED'
  | 'ABSENCE_FORFEITED';

export interface AuditLogRecord {
  id: string;
  actorUid: string;
  actorRole?: AuthRole;
  action: AuditAction;
  entityType?: string;
  targetId: string;
  operationId?: string;
  summary: string;
  reason?: string;
  createdAt: string;
}

export interface UpdateParentContactInput {
  fullName: string;
  phone: string;
  guardianType?: GuardianType;
  organizationName?: string;
  expectedUpdatedAt?: string;
}

export interface ActorContext {
  uid: string;
  role: AuthRole;
  parentId?: string | null;
}

export interface ServiceResult<T> {
  ok: boolean;
  data?: T;
  error?: string;
  fieldErrors?: Record<string, string>;
  warnings?: string[];
  conflict?: boolean;
}

export interface ParentListFilters {
  search?: string;
  status?: 'ALL' | AccountStatus;
  guardianType?: 'ALL' | GuardianType;
}
