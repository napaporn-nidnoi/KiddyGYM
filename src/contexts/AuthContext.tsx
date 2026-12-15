import React, { createContext, useCallback, useEffect, useRef, useState } from 'react';
import {
  resolveAccess,
  subscribeUserAccess,
} from '../services/accountService';
import {
  signInWithGoogle,
  signOutUser,
  subscribeAuthState,
} from '../services/authService';
import type {
  AccessState,
  AuthIdentity,
  AuthRole,
  ParentDoc,
  UserDoc,
} from '../types/auth';

export interface AuthContextValue {
  user: AuthIdentity | null;
  profile: UserDoc | null;
  parentRecord: ParentDoc | null;
  role: AuthRole | null;
  accessState: AccessState;
  error: string | null;
  login: () => Promise<void>;
  logout: () => Promise<void>;
}

export const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthIdentity | null>(null);
  const [profile, setProfile] = useState<UserDoc | null>(null);
  const [parentRecord, setParentRecord] = useState<ParentDoc | null>(null);
  const [accessState, setAccessState] = useState<AccessState>('initializing');
  const [error, setError] = useState<string | null>(null);

  const accessUnsubRef = useRef<(() => void) | null>(null);

  const clearAuthorizedState = useCallback(() => {
    if (accessUnsubRef.current) {
      accessUnsubRef.current();
      accessUnsubRef.current = null;
    }
    setProfile(null);
    setParentRecord(null);
  }, []);

  useEffect(() => {
    const unsubAuth = subscribeAuthState(
      async (identity) => {
        clearAuthorizedState();

        if (!identity) {
          setUser(null);
          setError(null);
          setAccessState('signedOut');
          return;
        }

        setUser(identity);
        setError(null);
        setAccessState('resolvingAccess');

        try {
          if (typeof navigator !== 'undefined' && navigator.onLine === false) {
            setAccessState('error');
            setError('ไม่สามารถเชื่อมต่อระบบได้ กรุณาลองใหม่ (อุปกรณ์ออฟไลน์)');
            return;
          }

          const result = await resolveAccess(identity);
          setProfile(result.profile);
          setParentRecord(result.parentRecord);
          setError(result.reasonMessage ?? null);
          setAccessState(result.accessState);

          if (result.accessState === 'authorized' && result.profile) {
            accessUnsubRef.current = subscribeUserAccess(result.profile.uid, (update) => {
              setProfile((prev) => update.profile ?? prev);
              setError(update.reasonMessage ?? null);
              setAccessState(update.accessState);
              if (update.accessState !== 'authorized') {
                setProfile(null);
                setParentRecord(null);
              }
            });
          }
        } catch (err: unknown) {
          const msg =
            err instanceof Error
              ? err.message
              : 'ไม่สามารถเชื่อมต่อระบบได้ กรุณาลองใหม่';
          setProfile(null);
          setParentRecord(null);
          setError(msg);
          setAccessState('error');
        }
      },
      (authErr) => {
        clearAuthorizedState();
        setUser(null);
        setError(authErr.message || 'ไม่สามารถเชื่อมต่อระบบได้ กรุณาลองใหม่');
        setAccessState('error');
      }
    );

    return () => {
      unsubAuth();
      clearAuthorizedState();
    };
  }, [clearAuthorizedState]);

  const login = useCallback(async () => {
    setError(null);
    try {
      await signInWithGoogle();
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
          : 'ไม่สามารถเชื่อมต่อระบบได้ กรุณาลองใหม่';
      setError(msg);
      throw err;
    }
  }, []);

  const logout = useCallback(async () => {
    clearAuthorizedState();
    setUser(null);
    setError(null);
    await signOutUser();
    setAccessState('signedOut');
  }, [clearAuthorizedState]);

  const role: AuthRole | null =
    accessState === 'authorized' && profile?.status === 'active' ? profile.role : null;

  return (
    <AuthContext.Provider
      value={{
        user,
        profile,
        parentRecord,
        role,
        accessState,
        error,
        login,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}
