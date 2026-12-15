import type { PreapproveParentInput } from '../types/auth';
import type {
  ChildInput,
  ChildRecord,
  ClassConflictWarning,
  ClassScheduleInput,
  ClassScheduleRecord,
  ClassTypeInput,
  ClassTypeRecord,
  CoursePackageInput,
  UpdateParentContactInput,
} from '../types/masterData';
import {
  calculateCompletedAgeYears,
  isEligibleGymnasticsAge,
  isFutureDateString,
  isValidCalendarDateString,
  MAX_GYM_AGE,
  MIN_GYM_AGE,
} from './ageCalculator';
import { bangkokDateTimeToDate, dateToBangkokDateString, isValidTimeString } from './dateUtils';

/**
 * Normalizes email conservatively: trims outer whitespace and lowercases.
 * Strictly preserves dots (.) and +tag segments to match verified Google identity
 * and Firestore deterministic rules lookups without silent collisions.
 */
export function normalizeEmailStrict(rawEmail: string): string {
  return rawEmail.trim().toLowerCase();
}

/**
 * Computes a deterministic 64-char lowercase SHA-256 hex key from the strictly normalized email.
 * Matches Firestore Rules `^[a-f0-9]{64}$` and avoids exposing raw PII emails in document paths.
 */
export async function computeEmailKey(rawEmail: string): Promise<string> {
  const normalized = normalizeEmailStrict(rawEmail);
  const data = new TextEncoder().encode(normalized);
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(hashBuffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function isValidEmailFormat(rawEmail: string): boolean {
  const email = normalizeEmailStrict(rawEmail);
  if (!email || email.length > 254 || /\s/.test(email)) return false;
  const parts = email.split('@');
  if (parts.length !== 2) return false;
  const [local, domain] = parts;
  if (!local || !domain || local.length > 64) return false;
  if (!domain.includes('.') || domain.startsWith('.') || domain.endsWith('.')) return false;
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

export function validateThaiPhone(rawPhone: string): {
  valid: boolean;
  normalized: string;
  message?: string;
} {
  const digits = rawPhone.replace(/[\s-]/g, '');
  if (!/^0\d{8,9}$/.test(digits)) {
    return {
      valid: false,
      normalized: digits,
      message: 'กรุณากรอกเบอร์โทรศัพท์ไทย 9–10 หลักที่ขึ้นต้นด้วย 0',
    };
  }
  return { valid: true, normalized: digits };
}

/**
 * Ensures post-login or role redirects remain strictly internal app paths.
 * Rejects protocol-relative (//), external URLs, and javascript: schemes.
 */
export function sanitizeInternalRedirect(
  candidate: string | null | undefined,
  fallback: string
): string {
  if (!candidate) return fallback;
  const trimmed = candidate.trim();
  if (!trimmed.startsWith('/') || trimmed.startsWith('//')) {
    return fallback;
  }
  if (/^\/[a-zA-Z0-9\-_/?=&#%]*$/.test(trimmed)) {
    return trimmed;
  }
  return fallback;
}

export function validatePreapprovalInput(
  input: PreapproveParentInput,
  existingNormalizedEmails: Set<string>
): { valid: boolean; errors: Record<string, string>; normalizedEmail: string; normalizedPhone: string } {
  const errors: Record<string, string> = {};
  const fullName = input.fullName.trim();
  const normalizedEmail = normalizeEmailStrict(input.email);
  const phoneCheck = validateThaiPhone(input.phone);

  if (fullName.length < 2 || fullName.length > 100) {
    errors.fullName = 'กรุณากรอกชื่อ-นามสกุลผู้ปกครอง (2–100 ตัวอักษร)';
  }

  if (!isValidEmailFormat(normalizedEmail)) {
    errors.email = 'รูปแบบอีเมล Google ไม่ถูกต้อง';
  } else if (existingNormalizedEmails.has(normalizedEmail)) {
    errors.email = 'อีเมลนี้ถูกเพิ่มในรายชื่อผู้ปกครองแล้ว ไม่สามารถสร้างซ้ำได้';
  }

  if (!phoneCheck.valid && phoneCheck.message) {
    errors.phone = phoneCheck.message;
  }

  const requiresOrg =
    input.guardianType === 'foundation' ||
    input.guardianType === 'school' ||
    input.guardianType === 'FOUNDATION' ||
    input.guardianType === 'SCHOOL';

  if (requiresOrg && (!input.organizationName || input.organizationName.trim().length < 2)) {
    errors.organizationName = 'กรุณาระบุชื่อองค์กร โรงเรียน หรือมูลนิธิ (อย่างน้อย 2 ตัวอักษร)';
  } else if (input.organizationName && input.organizationName.trim().length > 120) {
    errors.organizationName = 'ชื่อองค์กรต้องไม่เกิน 120 ตัวอักษร';
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
    normalizedEmail,
    normalizedPhone: phoneCheck.normalized,
  };
}

export function validateParentContactInput(
  input: UpdateParentContactInput,
  isAdminActor: boolean
): { valid: boolean; errors: Record<string, string>; normalizedPhone: string } {
  const errors: Record<string, string> = {};
  const fullName = input.fullName.trim();
  const phoneCheck = validateThaiPhone(input.phone);

  if (fullName.length < 2 || fullName.length > 100) {
    errors.fullName = 'กรุณากรอกชื่อ-นามสกุลผู้ปกครอง (2–100 ตัวอักษร)';
  }

  if (!phoneCheck.valid && phoneCheck.message) {
    errors.phone = phoneCheck.message;
  }

  if (isAdminActor && input.guardianType) {
    const requiresOrg =
      input.guardianType === 'FOUNDATION' ||
      input.guardianType === 'SCHOOL' ||
      input.guardianType === 'foundation' ||
      input.guardianType === 'school';
    if (requiresOrg && (!input.organizationName || input.organizationName.trim().length < 2)) {
      errors.organizationName = 'กรุณาระบุชื่อองค์กร โรงเรียน หรือมูลนิธิ (อย่างน้อย 2 ตัวอักษร)';
    } else if (input.organizationName && input.organizationName.trim().length > 120) {
      errors.organizationName = 'ชื่อองค์กรต้องไม่เกิน 120 ตัวอักษร';
    }
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
    normalizedPhone: phoneCheck.normalized,
  };
}

export function validateChildInput(
  input: ChildInput,
  options?: {
    existingChildrenSameParent?: ChildRecord[];
    editingChildId?: string;
    isCreation?: boolean;
    referenceDate?: Date;
  }
): {
  valid: boolean;
  errors: Record<string, string>;
  warnings: string[];
  computedAge: number | null;
} {
  const errors: Record<string, string> = {};
  const warnings: string[] = [];

  if (!input.parentId || input.parentId.trim().length === 0) {
    errors.parentId = 'กรุณาเลือกบัญชีผู้ปกครองก่อนบันทึกข้อมูลเด็ก';
  }

  const firstName = input.firstName.trim();
  const lastName = input.lastName.trim();
  const nickname = input.nickname.trim();
  const notes = (input.notes ?? '').trim();

  if (firstName.length < 1 || firstName.length > 80) {
    errors.firstName = 'กรุณากรอกชื่อจริงของเด็ก (1–80 ตัวอักษร)';
  }
  if (lastName.length < 1 || lastName.length > 80) {
    errors.lastName = 'กรุณากรอกนามสกุลของเด็ก (1–80 ตัวอักษร)';
  }
  if (nickname.length < 1 || nickname.length > 60) {
    errors.nickname = 'กรุณากรอกชื่อเล่นของเด็ก (1–60 ตัวอักษร)';
  }
  if (notes.length > 300) {
    errors.notes = 'หมายเหตุต้องไม่เกิน 300 ตัวอักษร';
  }

  let computedAge: number | null = null;
  if (!isValidCalendarDateString(input.dateOfBirth)) {
    errors.dateOfBirth = 'กรุณาระบุวันเดือนปีเกิดที่ถูกต้อง (ค.ศ. YYYY-MM-DD)';
  } else if (isFutureDateString(input.dateOfBirth, options?.referenceDate)) {
    errors.dateOfBirth = 'วันเดือนปีเกิดต้องไม่อยู่ในอนาคต';
  } else {
    computedAge = calculateCompletedAgeYears(input.dateOfBirth);
    const enforcePolicyOnCreate = options?.isCreation !== false;
    if (enforcePolicyOnCreate && !isEligibleGymnasticsAge(computedAge, MIN_GYM_AGE, MAX_GYM_AGE)) {
      errors.dateOfBirth = `เกณฑ์การรับสมัครเด็กใหม่อยู่ที่อายุ ${MIN_GYM_AGE}–${MAX_GYM_AGE} ปีเต็ม ณ วันเพิ่มข้อมูล (คำนวณได้ ${computedAge} ปี)`;
    } else if (!enforcePolicyOnCreate && !isEligibleGymnasticsAge(computedAge, MIN_GYM_AGE, MAX_GYM_AGE)) {
      warnings.push(
        `อายุปัจจุบันของน้องคือ ${computedAge} ปี (อยู่นอกช่วง ${MIN_GYM_AGE}–${MAX_GYM_AGE} ปี) ระบบยังเก็บประวัติได้ แต่จะตรวจเกณฑ์อีกครั้งเมื่อจองคลาส`
      );
    }
  }

  if (options?.existingChildrenSameParent && !errors.firstName && !errors.lastName && !errors.dateOfBirth) {
    const fNorm = firstName.toLowerCase();
    const lNorm = lastName.toLowerCase();
    const duplicate = options.existingChildrenSameParent.find(
      (ch) =>
        ch.childId !== options.editingChildId &&
        ch.firstName.trim().toLowerCase() === fNorm &&
        ch.lastName.trim().toLowerCase() === lNorm &&
        ch.dateOfBirth === input.dateOfBirth
    );
    if (duplicate) {
      warnings.push(
        `พบข้อมูลเด็กชื่อ "${duplicate.firstName} ${duplicate.lastName}" และวันเกิดเดียวกัน (${duplicate.childId}) ในบัญชีผู้ปกครองนี้แล้ว กรุณาตรวจสอบว่าเป็นคนละคนก่อนยืนยันบันทึก`
      );
    }
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
    warnings,
    computedAge,
  };
}

export function validateClassTypeInput(
  input: ClassTypeInput,
  existingClassTypes?: ClassTypeRecord[],
  editingId?: string
): { valid: boolean; errors: Record<string, string> } {
  const errors: Record<string, string> = {};
  const name = input.name.trim();
  const description = input.description.trim();

  if (name.length < 1 || name.length > 80) {
    errors.name = 'กรุณากรอกชื่อประเภทคลาส (1–80 ตัวอักษร)';
  } else if (existingClassTypes) {
    const dup = existingClassTypes.find(
      (ct) => ct.classTypeId !== editingId && ct.name.trim().toLowerCase() === name.toLowerCase()
    );
    if (dup) {
      errors.name = `มีประเภทคลาสชื่อ "${dup.name}" อยู่ในระบบแล้ว`;
    }
  }

  if (description.length > 300) {
    errors.description = 'คำอธิบายต้องไม่เกิน 300 ตัวอักษร';
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
}

export function validateCourseInput(
  input: CoursePackageInput,
  activeClassTypeIds?: Set<string>
): { valid: boolean; errors: Record<string, string>; normalizedAllowedIds: string[] } {
  const errors: Record<string, string> = {};
  const courseName = input.courseName.trim();
  const description = input.description.trim();

  if (courseName.length < 1 || courseName.length > 100) {
    errors.courseName = 'กรุณากรอกชื่อแพ็กเกจคอร์ส (1–100 ตัวอักษร)';
  }
  if (description.length > 300) {
    errors.description = 'คำอธิบายต้องไม่เกิน 300 ตัวอักษร';
  }
  if (!Number.isInteger(input.creditAmount) || input.creditAmount <= 0 || input.creditAmount > 10000) {
    errors.creditAmount = 'จำนวนครั้ง (เครดิต) ต้องเป็นจำนวนเต็มบวกตั้งแต่ 1 ถึง 10,000';
  }
  if (!Number.isInteger(input.priceSatang) || input.priceSatang < 0 || input.priceSatang > 100000000) {
    errors.priceSatang = 'ราคาแพ็กเกจต้องไม่ติดลบ (สูงสุด 1,000,000 บาท)';
  }
  if (!Number.isInteger(input.validityDays) || input.validityDays <= 0 || input.validityDays > 3650) {
    errors.validityDays = 'อายุการใช้งาน (วัน) ต้องเป็นจำนวนเต็มบวกตั้งแต่ 1 ถึง 3,650 วัน';
  }

  let normalizedAllowedIds: string[] = [];
  if (input.accessType === 'ALL_CLASSES') {
    normalizedAllowedIds = [];
  } else {
    normalizedAllowedIds = Array.from(
      new Set(input.allowedClassTypeIds.map((id) => id.trim()).filter(Boolean))
    );
    if (normalizedAllowedIds.length === 0) {
      errors.allowedClassTypeIds = 'กรุณาเลือกประเภทคลาสที่ใช้งานได้ (ACTIVE) อย่างน้อย 1 ประเภท';
    } else if (activeClassTypeIds) {
      const inactiveOrUnknown = normalizedAllowedIds.filter((id) => !activeClassTypeIds.has(id));
      if (inactiveOrUnknown.length > 0) {
        errors.allowedClassTypeIds = 'พบประเภทคลาสที่ปิดใช้งานหรือไม่ถูกต้องในรายการที่เลือก';
      }
    }
    if (normalizedAllowedIds.length > 20) {
      errors.allowedClassTypeIds = 'เลือกประเภทคลาสได้สูงสุด 20 ประเภทต่อแพ็กเกจ';
    }
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
    normalizedAllowedIds,
  };
}

export function validateClassScheduleInput(
  input: ClassScheduleInput,
  options?: {
    activeClassTypeIds?: Set<string>;
    originalClass?: ClassScheduleRecord;
  }
): {
  valid: boolean;
  errors: Record<string, string>;
  startAtDate: Date | null;
  endAtDate: Date | null;
} {
  const errors: Record<string, string> = {};
  const className = input.className.trim();
  const description = input.description.trim();
  const instructor = input.instructor.trim();
  const location = input.location.trim();

  if (!input.classTypeId.trim()) {
    errors.classTypeId = 'กรุณาเลือกประเภทคลาส';
  } else if (
    options?.activeClassTypeIds &&
    (!options.originalClass || options.originalClass.classTypeId !== input.classTypeId) &&
    !options.activeClassTypeIds.has(input.classTypeId)
  ) {
    errors.classTypeId = 'ไม่สามารถเลือกประเภทคลาสที่ปิดใช้งาน (INACTIVE) ได้';
  }

  if (className.length < 1 || className.length > 120) {
    errors.className = 'กรุณากรอกชื่อรอบคลาส (1–120 ตัวอักษร)';
  }
  if (description.length > 300) {
    errors.description = 'คำอธิบายต้องไม่เกิน 300 ตัวอักษร';
  }
  if (instructor.length < 1 || instructor.length > 80) {
    errors.instructor = 'กรุณาระบุชื่อโค้ชผู้สอน (1–80 ตัวอักษร)';
  }
  if (location.length < 1 || location.length > 80) {
    errors.location = 'กรุณาระบุสถานที่ / โซนฝึกสอน (1–80 ตัวอักษร)';
  }

  if (
    !Number.isInteger(input.minAge) ||
    !Number.isInteger(input.maxAge) ||
    input.minAge < MIN_GYM_AGE ||
    input.maxAge > MAX_GYM_AGE ||
    input.minAge > input.maxAge
  ) {
    errors.ageRange = `ช่วงอายุต้องเป็นจำนวนเต็มและอยู่ระหว่าง ${MIN_GYM_AGE}–${MAX_GYM_AGE} ปี (โดย minAge <= maxAge)`;
  }

  if (!isValidCalendarDateString(input.classDate)) {
    errors.classDate = 'กรุณาระบุวันที่เรียนที่ถูกต้อง (YYYY-MM-DD)';
  }
  if (!isValidTimeString(input.startTime)) {
    errors.startTime = 'รูปแบบเวลาเริ่มเรียนไม่ถูกต้อง (HH:mm)';
  }
  if (!isValidTimeString(input.endTime)) {
    errors.endTime = 'รูปแบบเวลาเลิกเรียนไม่ถูกต้อง (HH:mm)';
  }

  const startAtDate = bangkokDateTimeToDate(input.classDate, input.startTime);
  const endAtDate = bangkokDateTimeToDate(input.classDate, input.endTime);

  if (startAtDate && endAtDate) {
    if (endAtDate.getTime() <= startAtDate.getTime()) {
      errors.endTime = 'เวลาสิ้นสุดต้องมากกว่าเวลาเริ่มต้น';
    }
    if (dateToBangkokDateString(startAtDate) !== input.classDate) {
      errors.classDate = 'วันที่เรียนไม่สอดคล้องกับเวลาเริ่มเรียนในเขตเวลาไทย';
    }
  }

  if (!Number.isInteger(input.maxCapacity) || input.maxCapacity <= 0 || input.maxCapacity > 500) {
    errors.maxCapacity = 'จำนวนที่นั่งสูงสุดต้องเป็นจำนวนเต็มบวก (1–500 ที่นั่ง)';
  }

  const orig = options?.originalClass;
  if (orig) {
    if (Number.isInteger(input.maxCapacity) && input.maxCapacity < orig.bookedCount) {
      errors.maxCapacity = `ไม่สามารถลดความจุต่ำกว่าจำนวนที่จองแล้ว (${orig.bookedCount} ที่นั่ง)`;
    }

    if (orig.bookedCount > 0) {
      if (input.classTypeId !== orig.classTypeId) {
        errors.classTypeId = 'ห้ามเปลี่ยนประเภทคลาสเมื่อมีผู้จองแล้ว';
      }
      if (input.minAge !== orig.minAge || input.maxAge !== orig.maxAge) {
        errors.ageRange = 'ห้ามเปลี่ยนช่วงอายุเมื่อมีผู้จองแล้ว';
      }
      const origStartMs = new Date(orig.startAt).getTime();
      const origEndMs = new Date(orig.endAt).getTime();
      if (
        input.classDate !== orig.classDate ||
        (startAtDate && startAtDate.getTime() !== origStartMs) ||
        (endAtDate && endAtDate.getTime() !== origEndMs)
      ) {
        errors.startTime = 'ห้ามเปลี่ยนวันหรือเวลาเรียนโดยตรงเมื่อมีผู้จองแล้ว (ต้องจัดการผ่าน Module 05)';
      }
      if (input.status === 'CANCELLED') {
        errors.status = 'ห้ามยกเลิกคลาสที่มีผู้จองแล้วจากหน้าข้อมูลหลัก (ต้องคืนเครดิตใน Module 05)';
      }
    }
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
    startAtDate,
    endAtDate,
  };
}

export function detectClassScheduleConflicts(
  candidate: {
    classId?: string;
    classDate: string;
    startAtMs: number;
    endAtMs: number;
    instructor: string;
    location: string;
  },
  existingClasses: ClassScheduleRecord[]
): ClassConflictWarning[] {
  const warnings: ClassConflictWarning[] = [];
  const candInstructor = candidate.instructor.trim().toLowerCase();
  const candLocation = candidate.location.trim().toLowerCase();

  for (const existing of existingClasses) {
    if (existing.classId === candidate.classId) continue;
    if (existing.status === 'CANCELLED') continue;
    if (existing.classDate !== candidate.classDate) continue;

    const exStart = new Date(existing.startAt).getTime();
    const exEnd = new Date(existing.endAt).getTime();
    const overlaps = candidate.startAtMs < exEnd && candidate.endAtMs > exStart;
    if (!overlaps) continue;

    const sameInstructor =
      candInstructor.length > 0 && existing.instructor.trim().toLowerCase() === candInstructor;
    const sameLocation =
      candLocation.length > 0 && existing.location.trim().toLowerCase() === candLocation;

    if (!sameInstructor && !sameLocation) continue;

    const reason: ClassConflictWarning['reason'] =
      sameInstructor && sameLocation
        ? 'BOTH'
        : sameInstructor
          ? 'INSTRUCTOR_OVERLAP'
          : 'LOCATION_OVERLAP';

    const detail =
      reason === 'BOTH'
        ? 'เวลา โค้ชผู้สอน และสถานที่ทับซ้อนกัน'
        : reason === 'INSTRUCTOR_OVERLAP'
          ? `โค้ช "${existing.instructor}" มีตารางสอนซ้อนเวลา`
          : `สถานที่ "${existing.location}" มีรอบเรียนซ้อนเวลา`;

    warnings.push({
      conflictingClassId: existing.classId,
      conflictingClassName: existing.className,
      reason,
      message: `${detail} กับคลาส "${existing.className}"`,
    });
  }

  return warnings;
}

export async function computeSha256Hex(rawText: string): Promise<string> {
  const data = new TextEncoder().encode(rawText);
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(hashBuffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export async function computePayloadFingerprint(payload: Record<string, unknown>): Promise<string> {
  const sortedEntries = Object.keys(payload)
    .sort()
    .map((key) => [key, payload[key] ?? null]);
  return computeSha256Hex(JSON.stringify(sortedEntries));
}

export function validatePaymentInput(
  input: {
    parentId: string;
    courseId: string;
    paidDate: string;
    paymentMethod: 'CASH' | 'TRANSFER' | 'OTHER';
    amountSatang: number;
    paymentReference?: string;
  },
  coursePriceSatang?: number
): { valid: boolean; errors: Record<string, string> } {
  const errors: Record<string, string> = {};

  if (!input.parentId || !input.parentId.trim()) {
    errors.parentId = 'กรุณาเลือกบัญชีผู้ปกครองที่ใช้งานอยู่';
  }
  if (!input.courseId || !input.courseId.trim()) {
    errors.courseId = 'กรุณาเลือกแพ็กเกจคอร์สที่เปิดจำหน่าย';
  }
  if (!isValidCalendarDateString(input.paidDate)) {
    errors.paidDate = 'กรุณาระบุวันที่ชำระเงินที่ถูกต้อง (YYYY-MM-DD)';
  } else if (isFutureDateString(input.paidDate)) {
    errors.paidDate = 'วันที่ชำระเงินต้องไม่อยู่ในอนาคต';
  }
  if (!['CASH', 'TRANSFER', 'OTHER'].includes(input.paymentMethod)) {
    errors.paymentMethod = 'กรุณาเลือกวิธีชำระเงินให้ถูกต้อง';
  }
  if (!Number.isInteger(input.amountSatang) || input.amountSatang < 0 || input.amountSatang > 100000000) {
    errors.amountSatang = 'จำนวนเงินต้องเป็นจำนวนเต็มหน่วยสตางค์และไม่ติดลบ';
  } else if (typeof coursePriceSatang === 'number' && input.amountSatang !== coursePriceSatang) {
    errors.amountSatang =
      'จำนวนเงินที่รับไม่ตรงกับราคาแพ็กเกจ (ตามนโยบายปัจจุบันระบบปฏิเสธยอดที่ไม่ตรงราคาแพ็กเกจ)';
  }
  const ref = (input.paymentReference ?? '').trim();
  if (ref.length > 120) {
    errors.paymentReference = 'เลขอ้างอิงการชำระเงินต้องไม่เกิน 120 ตัวอักษร';
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
}


