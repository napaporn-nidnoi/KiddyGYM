export type AuthRole = 'admin' | 'parent';

export type AccountStatus = 'active' | 'suspended';

export type AccessState =
  | 'initializing'
  | 'signedOut'
  | 'resolvingAccess'
  | 'authorized'
  | 'denied'
  | 'suspended'
  | 'error';

export type GuardianType =
  | 'FAMILY'
  | 'FRIEND_GROUP'
  | 'SCHOOL'
  | 'FOUNDATION'
  | 'OTHER'
  | 'parent'
  | 'relative'
  | 'foundation'
  | 'school';

export interface AuthIdentity {
  uid: string;
  email: string;
  emailVerified: boolean;
  displayName: string;
  photoURL?: string | null;
}

export interface UserDoc {
  uid: string;
  email: string;
  displayName: string;
  role: AuthRole;
  status: AccountStatus;
  parentId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ParentDoc {
  parentId: string;
  authUid: string | null;
  email: string;
  fullName: string;
  phone: string;
  guardianType: GuardianType;
  organizationName?: string;
  status: AccountStatus;
  createdAt: string;
  updatedAt: string;
}

export interface PreapprovedEmailRecord {
  emailNormalized: string;
  parentId: string;
  status: AccountStatus;
  claimedUid: string | null;
  createdByUid: string;
  createdAt: string;
}

export interface AuthAuditRecord {
  id: string;
  actorUid: string;
  action: 'PREAPPROVE_PARENT' | 'ACTIVATE_PARENT_UID' | 'SUSPEND_PARENT' | 'REACTIVATE_PARENT';
  targetId: string;
  summary: string;
  createdAt: string;
}

export interface AccessResolutionResult {
  accessState: Exclude<AccessState, 'initializing' | 'signedOut' | 'resolvingAccess'>;
  profile: UserDoc | null;
  parentRecord: ParentDoc | null;
  reasonMessage?: string;
}

export interface PreapproveParentInput {
  fullName: string;
  phone: string;
  email: string;
  guardianType: GuardianType;
  organizationName?: string;
}

export type CompatibilityStatus = 'Compatible' | 'Conditional' | 'Blocked';

export interface CompatibilityMatrixRow {
  area: string;
  proposedPath: string;
  status: CompatibilityStatus;
  evidence: string;
}
