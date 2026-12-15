# Security Specification — KiddyGym Firestore Rules (Module 02 Auth & Accounts)

## 1. Data Invariants
1. **Default-Deny Catch-All**: Every collection or subcollection not explicitly permitted is denied.
2. **Email Verification Mandate**: Unverified Google identities (`email_verified != true`) cannot read allowlist entries or activate/write any record.
3. **No Self-Assigned Admin**: Only the runtime bootstrapped Admin (`napaporn.pu@bu.ac.th` with verified email) or an existing active Admin in `users/{uid}` can possess or grant `role == 'admin'`.
4. **Single-Use Atomic UID Binding**: First-login activation MUST atomically update `emailAllowlist/{emailKey}.claimedUid`, `parents/{parentId}.authUid`, and create `users/{uid}` in a single batch (`getAfter` / `exists` verification). No second UID can overwrite a claimed account.
5. **PII Isolation & Anti-Enumeration**: Parents can never `list` `users`, `parents`, or `emailAllowlist`; they can only `get` their own records.
6. **Instant Suspension Enforcement**: Suspended users (`status == 'suspended'`) are denied access to `parents` and all operational writes even while their Auth token remains valid.

## 2. "Dirty Dozen" Adversarial Payloads (Must Return PERMISSION_DENIED)
1. **Unauthenticated read**: `get(/users/uid123)` with `auth == null`.
2. **Self-admin escalation**: Parent creates `/users/{uid}` with `{ role: 'admin', status: 'active' }`.
3. **Shadow ghost field**: Parent creates `/users/{uid}` with extra field `{ isVerified: true }`.
4. **Unverified email spoof**: Request with `token.email == 'napaporn.pu@bu.ac.th'` and `token.email_verified == false`.
5. **Allowlist enumeration**: Parent calls `list(/emailAllowlist)` or `list(/parents)`.
6. **Account takeover**: Second UID attempts to update `emailAllowlist/{emailKey}.claimedUid` when `claimedUid != null`.
7. **Orphaned parent binding**: Parent creates `/users/{uid}` with random `parentId` without atomic allowlist & parent doc update (`getAfter` fails).
8. **Role mutation**: Parent updates own `/users/{uid}` to change `role` or `status` or `parentId`.
9. **Cross-parent PII read**: Parent A calls `get(/parents/parentB)`.
10. **ID poisoning**: Write to `/parents/` with 200-char invalid ID containing `/$#`.
11. **Timestamp spoofing**: Client supplies hardcoded `createdAt` instead of `request.time`.
12. **Suspended write/read**: Suspended parent (`status == 'suspended'`) attempts to read `/parents/{parentId}` or update `/parents/{parentId}`.
