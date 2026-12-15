import { beforeEach, describe, expect, it } from 'vitest';
import { devAccountStore } from '../../services/accountService';
import {
  computeEmailKey,
  isValidEmailFormat,
  normalizeEmailStrict,
  sanitizeInternalRedirect,
  validatePreapprovalInput,
} from '../../utils/validators';

describe('Module 02 — Validators, SHA-256 Email Key & Strict Normalization', () => {
  it('normalizes email without stripping dots or +tag segments and computes deterministic 64-char SHA-256 key', async () => {
    expect(normalizeEmailStrict('  Meena.Wong+Gym@Gmail.com  ')).toBe(
      'meena.wong+gym@gmail.com'
    );
    expect(isValidEmailFormat('tana.club+gym@example.com')).toBe(true);
    expect(isValidEmailFormat('invalid-email')).toBe(false);

    const k1 = await computeEmailKey('Meena.Wong+Gym@Gmail.com');
    const k2 = await computeEmailKey('  meena.wong+gym@gmail.com ');
    expect(k1).toBe(k2);
    expect(k1).toMatch(/^[a-f0-9]{64}$/);
  });

  it('prevents open redirects and allows safe internal paths', () => {
    expect(sanitizeInternalRedirect('/parent/classes', '/parent')).toBe('/parent/classes');
    expect(sanitizeInternalRedirect('//evil.example.com', '/parent')).toBe('/parent');
    expect(sanitizeInternalRedirect('https://evil.example.com', '/parent')).toBe('/parent');
    expect(sanitizeInternalRedirect('javascript:alert(1)', '/login')).toBe('/login');
  });
});

describe('Module 02 — Auth Access Resolution, UID Binding & Suspension (AC01–AC12)', () => {
  beforeEach(() => {
    devAccountStore.reset();
  });

  it('AC01: resolves active admin account to authorized admin role', async () => {
    const res = await devAccountStore.resolveOrActivate({
      uid: 'uid-admin-ploy',
      email: 'admin.ploy.demo@example.com',
      emailVerified: true,
      displayName: 'แอดมินพลอย',
    });
    expect(res.accessState).toBe('authorized');
    expect(res.profile?.role).toBe('admin');
  });

  it('AC02 & AC03: binds pre-approved parent UID once on first login and reuses parentId on return', async () => {
    const first = await devAccountStore.resolveOrActivate({
      uid: 'uid-tana-new',
      email: 'Tana.Club+Gym@Example.com',
      emailVerified: true,
      displayName: 'คุณธนา',
    });
    expect(first.accessState).toBe('authorized');
    expect(first.profile?.role).toBe('parent');
    expect(first.profile?.parentId).toBe('parent-002');
    expect(first.parentRecord?.authUid).toBe('uid-tana-new');

    const second = await devAccountStore.resolveOrActivate({
      uid: 'uid-tana-new',
      email: 'tana.club+gym@example.com',
      emailVerified: true,
      displayName: 'คุณธนา',
    });
    expect(second.accessState).toBe('authorized');
    expect(second.profile?.parentId).toBe('parent-002');
  });

  it('AC04 & AC05: denies unapproved email or unverified email identity', async () => {
    const unapproved = await devAccountStore.resolveOrActivate({
      uid: 'uid-stranger',
      email: 'stranger@example.com',
      emailVerified: true,
      displayName: 'Stranger',
    });
    expect(unapproved.accessState).toBe('denied');

    const unverified = await devAccountStore.resolveOrActivate({
      uid: 'uid-tana-unverified',
      email: 'tana.club+gym@example.com',
      emailVerified: false,
      displayName: 'Unverified',
    });
    expect(unverified.accessState).toBe('denied');
  });

  it('AC09 & AC10: blocks account takeover and concurrent duplicate activation for same email', async () => {
    const first = await devAccountStore.resolveOrActivate({
      uid: 'uid-owner-1',
      email: 'tana.club+gym@example.com',
      emailVerified: true,
      displayName: 'Owner',
    });
    expect(first.accessState).toBe('authorized');

    const attacker = await devAccountStore.resolveOrActivate({
      uid: 'uid-attacker-2',
      email: 'tana.club+gym@example.com',
      emailVerified: true,
      displayName: 'Attacker',
    });
    expect(attacker.accessState).toBe('denied');
  });

  it('AC11: rejects duplicate email pre-approval and non-admin pre-approval attempts', () => {
    const nonAdmin = devAccountStore.preapproveParent('uid-parent-meena', {
      fullName: 'ผู้ปกครองใหม่',
      phone: '0812345678',
      email: 'new.parent@example.com',
      guardianType: 'parent',
    });
    expect(nonAdmin.ok).toBe(false);

    const duplicate = devAccountStore.preapproveParent('uid-admin-ploy', {
      fullName: 'ซ้ำอีเมล',
      phone: '0812345678',
      email: 'meena.demo@example.com',
      guardianType: 'parent',
    });
    expect(duplicate.ok).toBe(false);
    expect(duplicate.errors?.email).toBeDefined();

    const validCheck = validatePreapprovalInput(
      {
        fullName: 'คุณนภา ใจดีสมมติ',
        phone: '089-123-4567',
        email: 'Napa.Jaidee+gym@example.com',
        guardianType: 'parent',
      },
      new Set(['meena.demo@example.com'])
    );
    expect(validCheck.valid).toBe(true);
    expect(validCheck.normalizedEmail).toBe('napa.jaidee+gym@example.com');
  });

  it('AC12: suspending an active parent immediately notifies session subscribers and blocks subsequent access', async () => {
    const events: string[] = [];
    const unsub = devAccountStore.subscribeUid('uid-parent-meena', (res) => {
      events.push(res.accessState);
    });

    const suspendRes = devAccountStore.setParentStatus(
      'uid-admin-ploy',
      'parent-001',
      'suspended'
    );
    expect(suspendRes.ok).toBe(true);
    expect(events).toContain('suspended');

    const recheck = await devAccountStore.resolveOrActivate({
      uid: 'uid-parent-meena',
      email: 'meena.demo@example.com',
      emailVerified: true,
      displayName: 'คุณมีนา',
    });
    expect(recheck.accessState).toBe('suspended');

    unsub();
  });
});
