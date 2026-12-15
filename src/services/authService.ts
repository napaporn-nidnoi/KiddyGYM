import {
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signInWithRedirect,
  signOut,
} from 'firebase/auth';
import type { AuthIdentity } from '../types/auth';
import { auth } from './firebase';

export const IS_DEV_AUTH_SIMULATION_ENABLED = false;

export async function signInWithGoogle(): Promise<AuthIdentity | null> {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });

  try {
    const credential = await signInWithPopup(auth, provider);
    return {
      uid: credential.user.uid,
      email: credential.user.email ?? '',
      emailVerified: credential.user.emailVerified,
      displayName: credential.user.displayName ?? '',
      photoURL: credential.user.photoURL,
    };
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code ?? '';
    if (
      code === 'auth/popup-blocked' ||
      code === 'auth/operation-not-supported-in-this-environment'
    ) {
      await signInWithRedirect(auth, provider);
      return null;
    }
    throw err;
  }
}

export async function signOutUser(): Promise<void> {
  await signOut(auth);
}

export function subscribeAuthState(
  callback: (identity: AuthIdentity | null) => void,
  onError?: (err: Error) => void
): () => void {
  return onAuthStateChanged(
    auth,
    (fbUser) => {
      if (!fbUser) {
        callback(null);
        return;
      }
      callback({
        uid: fbUser.uid,
        email: fbUser.email ?? '',
        emailVerified: fbUser.emailVerified,
        displayName: fbUser.displayName ?? '',
        photoURL: fbUser.photoURL,
      });
    },
    (err) => {
      if (onError) onError(err);
    }
  );
}
