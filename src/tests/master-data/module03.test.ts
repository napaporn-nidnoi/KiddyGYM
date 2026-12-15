import { describe, expect, it } from 'vitest';
import type { ChildRecord, ClassScheduleRecord, ClassTypeRecord } from '../../types/masterData';
import {
  calculateCompletedAgeYears,
  isEligibleGymnasticsAge,
  isFutureDateString,
  isValidCalendarDateString,
} from '../../utils/ageCalculator';
import {
  bangkokDateTimeToDate,
  formatSatangToThb,
  thbInputToSatang,
} from '../../utils/dateUtils';
import {
  detectClassScheduleConflicts,
  validateChildInput,
  validateClassScheduleInput,
  validateClassTypeInput,
  validateCourseInput,
  validateParentContactInput,
} from '../../utils/validators';

describe('Module 03 — Age Calculator & Asia/Bangkok Date Rules (AC06–AC07)', () => {
  it('AC06: validates real calendar dates including leap years and rejects future dates', () => {
    expect(isValidCalendarDateString('2020-02-29')).toBe(true);
    expect(isValidCalendarDateString('2021-02-29')).toBe(false);
    expect(isValidCalendarDateString('2020-13-01')).toBe(false);
    expect(isValidCalendarDateString('2020-04-31')).toBe(false);

    const refNow = new Date('2026-12-15T10:00:00+07:00');
    expect(isFutureDateString('2026-12-16', refNow)).toBe(true);
    expect(isFutureDateString('2026-12-15', refNow)).toBe(false);
  });

  it('AC07: computes exact completed years on exact birthday transition', () => {
    expect(calculateCompletedAgeYears('2021-05-10', '2026-05-09')).toBe(4);
    expect(calculateCompletedAgeYears('2021-05-10', '2026-05-10')).toBe(5);
    expect(isEligibleGymnasticsAge(4)).toBe(false);
    expect(isEligibleGymnasticsAge(5)).toBe(true);
    expect(isEligibleGymnasticsAge(15)).toBe(true);
    expect(isEligibleGymnasticsAge(16)).toBe(false);
  });
});

describe('Module 03 — Child Management & 1/30/50+ Scale Validation (AC05–AC08)', () => {
  it('AC05 & AC06: enforces 5-15 policy on creation and warns on duplicate name+DOB in same parent', () => {
    const existingChildren: ChildRecord[] = Array.from({ length: 50 }, (_, idx) => ({
      childId: `chd-${idx + 1}`,
      parentId: 'parent-school-01',
      firstName: idx === 0 ? 'มินตรา' : `นักเรียน${idx + 1}`,
      lastName: 'สุขใจ',
      nickname: idx === 0 ? 'มิ้นท์' : `น้อง${idx + 1}`,
      dateOfBirth: '2018-06-15',
      status: 'ACTIVE',
      notes: '',
      createdAt: '2026-12-01T00:00:00Z',
      updatedAt: '2026-12-01T00:00:00Z',
    }));

    expect(existingChildren.length).toBe(50);

    // Too young (under 5) rejected on creation
    const tooYoung = validateChildInput(
      {
        parentId: 'parent-school-01',
        firstName: 'ตัวเล็ก',
        lastName: 'สุขใจ',
        nickname: 'เล็ก',
        dateOfBirth: '2024-01-01',
      },
      { existingChildrenSameParent: existingChildren, isCreation: true }
    );
    expect(tooYoung.valid).toBe(false);
    expect(tooYoung.errors.dateOfBirth).toBeDefined();

    // Duplicate name + DOB warns without blocking valid schema check
    const dupCheck = validateChildInput(
      {
        parentId: 'parent-school-01',
        firstName: 'มินตรา',
        lastName: 'สุขใจ',
        nickname: 'มิ้นท์สอง',
        dateOfBirth: '2018-06-15',
      },
      { existingChildrenSameParent: existingChildren, isCreation: true }
    );
    expect(dupCheck.valid).toBe(true);
    expect(dupCheck.warnings.some((w) => w.includes('พบข้อมูลเด็กชื่อ'))).toBe(true);

    // Editing older child (>15) preserves history with warning instead of hard error
    const editOlder = validateChildInput(
      {
        parentId: 'parent-school-01',
        firstName: 'โตแล้ว',
        lastName: 'สุขใจ',
        nickname: 'พี่โต',
        dateOfBirth: '2009-01-10',
      },
      { isCreation: false }
    );
    expect(editOlder.valid).toBe(true);
    expect(editOlder.warnings.length).toBeGreaterThan(0);
  });
});

describe('Module 03 — Class Types & Course Packages (AC09–AC13)', () => {
  it('AC09–AC11 & AC13: validates satang integer conversion, credits, and SPECIFIC_CLASSES vs ALL_CLASSES', () => {
    expect(thbInputToSatang('4500')).toBe(450000);
    expect(thbInputToSatang('1299.50')).toBe(129950);
    expect(thbInputToSatang('-100')).toBeNull();
    expect(formatSatangToThb(450000)).toBe('4,500');

    const activeSet = new Set(['ct-little', 'ct-junior']);

    // AC09: reject 0, negative, or decimal credits
    const zeroCredit = validateCourseInput(
      {
        courseName: 'Bad Credit',
        description: '',
        creditAmount: 0,
        priceSatang: 100000,
        validityDays: 90,
        accessType: 'ALL_CLASSES',
        allowedClassTypeIds: [],
      },
      activeSet
    );
    expect(zeroCredit.valid).toBe(false);
    expect(zeroCredit.errors.creditAmount).toBeDefined();

    const decimalCredit = validateCourseInput(
      {
        courseName: 'Decimal Credit',
        description: '',
        creditAmount: 10.5,
        priceSatang: 100000,
        validityDays: 90,
        accessType: 'ALL_CLASSES',
        allowedClassTypeIds: [],
      },
      activeSet
    );
    expect(decimalCredit.valid).toBe(false);

    // AC10: SPECIFIC_CLASSES requires >= 1 active class type
    const missingSpecific = validateCourseInput(
      {
        courseName: 'Specific Empty',
        description: '',
        creditAmount: 10,
        priceSatang: 350000,
        validityDays: 90,
        accessType: 'SPECIFIC_CLASSES',
        allowedClassTypeIds: [],
      },
      activeSet
    );
    expect(missingSpecific.valid).toBe(false);
    expect(missingSpecific.errors.allowedClassTypeIds).toBeDefined();

    // AC13: reject selecting INACTIVE class type
    const inactiveSpecific = validateCourseInput(
      {
        courseName: 'Specific Inactive',
        description: '',
        creditAmount: 10,
        priceSatang: 350000,
        validityDays: 90,
        accessType: 'SPECIFIC_CLASSES',
        allowedClassTypeIds: ['ct-inactive'],
      },
      activeSet
    );
    expect(inactiveSpecific.valid).toBe(false);

    // AC11: ALL_CLASSES clears allowed list cleanly
    const allAccess = validateCourseInput(
      {
        courseName: 'All Access 30',
        description: 'ใช้ได้ทุกประเภท',
        creditAmount: 30,
        priceSatang: 1200000,
        validityDays: 180,
        accessType: 'ALL_CLASSES',
        allowedClassTypeIds: ['ct-little'],
      },
      activeSet
    );
    expect(allAccess.valid).toBe(true);
    expect(allAccess.normalizedAllowedIds).toEqual([]);
  });

  it('prevents duplicate class type names case-insensitively', () => {
    const existing: ClassTypeRecord[] = [
      {
        classTypeId: 'ct-1',
        name: 'Little Gymnast',
        description: 'Basic balance',
        status: 'ACTIVE',
        createdAt: '2026-12-01T00:00:00Z',
        updatedAt: '2026-12-01T00:00:00Z',
      },
    ];
    const dup = validateClassTypeInput({ name: ' little gymnast ', description: '' }, existing);
    expect(dup.valid).toBe(false);
    expect(dup.errors.name).toBeDefined();
  });
});

describe('Module 03 — Class Schedule, Capacity Lock & Conflict Detection (AC14–AC19)', () => {
  const activeTypes = new Set(['ct-little', 'ct-junior']);

  it('AC14 & AC15: rejects invalid age range (outside 5-15 or minAge > maxAge) and endAt <= startAt', () => {
    const badAge = validateClassScheduleInput(
      {
        classTypeId: 'ct-little',
        className: 'Bad Age',
        description: '',
        minAge: 10,
        maxAge: 7,
        classDate: '2026-12-20',
        startTime: '09:30',
        endTime: '10:30',
        maxCapacity: 10,
        instructor: 'โค้ชเมย์',
        location: 'โซน A',
        status: 'OPEN',
      },
      { activeClassTypeIds: activeTypes }
    );
    expect(badAge.valid).toBe(false);
    expect(badAge.errors.ageRange).toBeDefined();

    const badTime = validateClassScheduleInput(
      {
        classTypeId: 'ct-little',
        className: 'Bad Time',
        description: '',
        minAge: 5,
        maxAge: 7,
        classDate: '2026-12-20',
        startTime: '10:30',
        endTime: '10:30',
        maxCapacity: 10,
        instructor: 'โค้ชเมย์',
        location: 'โซน A',
        status: 'OPEN',
      },
      { activeClassTypeIds: activeTypes }
    );
    expect(badTime.valid).toBe(false);
    expect(badTime.errors.endTime).toBeDefined();
  });

  it('AC16 & AC18: rejects decreasing maxCapacity < bookedCount and locks time/age/classType/cancel when bookedCount > 0', () => {
    const startDt = bangkokDateTimeToDate('2026-12-20', '09:30')!;
    const endDt = bangkokDateTimeToDate('2026-12-20', '10:30')!;

    const bookedClass: ClassScheduleRecord = {
      classId: 'cls-booked-1',
      classTypeId: 'ct-little',
      className: 'Morning Little Gymnast',
      description: '',
      minAge: 5,
      maxAge: 7,
      classDate: '2026-12-20',
      startAt: startDt.toISOString(),
      endAt: endDt.toISOString(),
      maxCapacity: 10,
      bookedCount: 4,
      instructor: 'โค้ชเมย์',
      location: 'โซน A',
      status: 'OPEN',
      createdBy: 'uid-admin',
      createdAt: '2026-12-01T00:00:00Z',
      updatedAt: '2026-12-01T00:00:00Z',
    };

    const lowerCap = validateClassScheduleInput(
      {
        classTypeId: 'ct-little',
        className: 'Morning Little Gymnast',
        description: '',
        minAge: 5,
        maxAge: 7,
        classDate: '2026-12-20',
        startTime: '09:30',
        endTime: '10:30',
        maxCapacity: 3,
        instructor: 'โค้ชเมย์',
        location: 'โซน A',
        status: 'OPEN',
      },
      { activeClassTypeIds: activeTypes, originalClass: bookedClass }
    );
    expect(lowerCap.valid).toBe(false);
    expect(lowerCap.errors.maxCapacity).toBeDefined();

    const mutateProtected = validateClassScheduleInput(
      {
        classTypeId: 'ct-junior',
        className: 'Morning Little Gymnast',
        description: '',
        minAge: 6,
        maxAge: 8,
        classDate: '2026-12-20',
        startTime: '10:00',
        endTime: '11:00',
        maxCapacity: 12,
        instructor: 'โค้ชเมย์',
        location: 'โซน A',
        status: 'CANCELLED',
      },
      { activeClassTypeIds: activeTypes, originalClass: bookedClass }
    );
    expect(mutateProtected.valid).toBe(false);
    expect(mutateProtected.errors.classTypeId).toBeDefined();
    expect(mutateProtected.errors.ageRange).toBeDefined();
    expect(mutateProtected.errors.startTime).toBeDefined();
    expect(mutateProtected.errors.status).toBeDefined();
  });

  it('detects instructor and location overlap conflicts on the same Bangkok date', () => {
    const startDt = bangkokDateTimeToDate('2026-12-20', '09:30')!;
    const endDt = bangkokDateTimeToDate('2026-12-20', '10:30')!;

    const existing: ClassScheduleRecord[] = [
      {
        classId: 'cls-1',
        classTypeId: 'ct-little',
        className: 'Little A',
        description: '',
        minAge: 5,
        maxAge: 7,
        classDate: '2026-12-20',
        startAt: startDt.toISOString(),
        endAt: endDt.toISOString(),
        maxCapacity: 10,
        bookedCount: 0,
        instructor: 'โค้ชเมย์',
        location: 'โซน A',
        status: 'OPEN',
        createdBy: 'uid-admin',
        createdAt: '2026-12-01T00:00:00Z',
        updatedAt: '2026-12-01T00:00:00Z',
      },
    ];

    const warnings = detectClassScheduleConflicts(
      {
        classDate: '2026-12-20',
        startAtMs: bangkokDateTimeToDate('2026-12-20', '10:00')!.getTime(),
        endAtMs: bangkokDateTimeToDate('2026-12-20', '11:00')!.getTime(),
        instructor: 'โค้ชเมย์',
        location: 'โซน B',
      },
      existing
    );
    expect(warnings.length).toBe(1);
    expect(warnings[0].reason).toBe('INSTRUCTOR_OVERLAP');
  });

  it('validates parent contact update requirements for organization guardian types', () => {
    const missingOrg = validateParentContactInput(
      {
        fullName: 'โรงเรียนทดสอบ',
        phone: '0812345678',
        guardianType: 'SCHOOL',
        organizationName: '',
      },
      true
    );
    expect(missingOrg.valid).toBe(false);
    expect(missingOrg.errors.organizationName).toBeDefined();
  });
});
