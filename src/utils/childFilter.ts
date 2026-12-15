import type { Child } from '../types/domain';
import { calculateAgeAtDate } from './dateTime';

export interface ChildWithEligibility {
  child: Child;
  ageAtTargetDate: number;
  isAgeEligible: boolean;
  isAlreadyBooked: boolean;
  isEligible: boolean;
}

export function evaluateChildrenForClass(params: {
  children: Child[];
  targetDateIso: string;
  minAge?: number;
  maxAge?: number;
  bookedChildIds?: Set<string>;
}): ChildWithEligibility[] {
  const { children, targetDateIso, minAge = 5, maxAge = 15, bookedChildIds = new Set() } = params;
  return children.map((child) => {
    const ageAtTargetDate = calculateAgeAtDate(child.dateOfBirth, targetDateIso);
    const isAgeEligible = ageAtTargetDate >= minAge && ageAtTargetDate <= maxAge;
    const isAlreadyBooked = bookedChildIds.has(child.id);
    return {
      child,
      ageAtTargetDate,
      isAgeEligible,
      isAlreadyBooked,
      isEligible: child.active && isAgeEligible && !isAlreadyBooked,
    };
  });
}

export function filterEvaluatedChildren(
  items: ChildWithEligibility[],
  options: {
    searchQuery: string;
    ageFilter: 'all' | '5-7' | '8-10' | '11-15';
    eligibilityOnly: boolean;
  }
): ChildWithEligibility[] {
  const q = options.searchQuery.trim().toLowerCase();

  return items.filter((item) => {
    if (options.eligibilityOnly && !item.isEligible) {
      return false;
    }

    if (options.ageFilter === '5-7' && (item.ageAtTargetDate < 5 || item.ageAtTargetDate > 7)) {
      return false;
    }
    if (options.ageFilter === '8-10' && (item.ageAtTargetDate < 8 || item.ageAtTargetDate > 10)) {
      return false;
    }
    if (options.ageFilter === '11-15' && (item.ageAtTargetDate < 11 || item.ageAtTargetDate > 15)) {
      return false;
    }

    if (!q) return true;

    const haystack = `${item.child.id} ${item.child.nickname} ${item.child.firstName} ${item.child.lastName} ${item.child.skillLevel}`.toLowerCase();
    return haystack.includes(q);
  });
}

/**
 * Merges newly selected eligible IDs without duplicates.
 */
export function mergeUniqueChildIds(currentIds: string[], additions: string[]): string[] {
  return Array.from(new Set([...currentIds, ...additions]));
}
