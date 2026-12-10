import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  User,
} from 'firebase/auth';
import { doc, getDocFromServer, getFirestore } from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';

export const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);

const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: Array<{
      providerId?: string | null;
      email?: string | null;
    }>;
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) ?? [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function testConnection(): Promise<void> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

void testConnection();

const GUEST_UID_STORAGE_KEY = 'kurash_guest_uid_v1';
let memoryGuestUid: string | null = null;

export function getGuestPlayerId(): string {
  if (memoryGuestUid) return memoryGuestUid;
  try {
    const existing = window.localStorage.getItem(GUEST_UID_STORAGE_KEY);
    if (existing && /^guest_[a-zA-Z0-9_-]{6,64}$/.test(existing)) {
      memoryGuestUid = existing;
      return existing;
    }
  } catch {
    // Ignore storage access errors in restricted webviews
  }

  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 16)
      : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
  const created = `guest_${rand}`;
  memoryGuestUid = created;
  try {
    window.localStorage.setItem(GUEST_UID_STORAGE_KEY, created);
  } catch {
    // Ignore storage write errors
  }
  return created;
}

export function formatFirebaseAuthError(error: unknown): string {
  const errObj = error as { code?: string; message?: string } | null;
  const code = errObj?.code ?? '';
  const message = error instanceof Error ? error.message : String(error ?? '');
  const host = typeof window !== 'undefined' ? window.location.hostname : '';

  if (code === 'auth/unauthorized-domain' || message.includes('auth/unauthorized-domain')) {
    return `"${host}" domeni Firebase Google kirish ro‘yxatiga qo‘shilmagan. Firebase Console → Authentication → Settings → Authorized domains ga "${host}" ni qo‘shing (yoki Google-siz mehmon sifatida o‘ynang).`;
  }
  if (code === 'auth/popup-blocked' || message.includes('auth/popup-blocked')) {
    return 'Brauzer Google kirish oynasini blokladi. Pop-up oynalarga ruxsat bering yoki Google-siz mehmon sifatida o‘ynang.';
  }
  if (
    code === 'auth/popup-closed-by-user' ||
    code === 'auth/cancelled-popup-request' ||
    message.includes('popup-closed-by-user')
  ) {
    return 'Google kirish oynasi yopildi. Qayta urinib ko‘ring yoki Google-siz mehmon sifatida o‘ynang.';
  }
  if (
    code === 'auth/operation-not-supported-in-this-environment' ||
    message.includes('operation-not-supported-in-this-environment')
  ) {
    return 'Bu ichki brauzer Google kirishni qo‘llamaydi. Chrome/Safari da oching yoki Google-siz mehmon sifatida o‘ynang.';
  }
  if (code === 'auth/network-request-failed' || message.includes('network-request-failed')) {
    return 'Tarmoq xatosi: internet aloqasini tekshiring.';
  }
  return message || 'Google bilan kirishda xatolik yuz berdi';
}

export async function signInWithGoogle(): Promise<User> {
  const cred = await signInWithPopup(auth, googleProvider);
  return cred.user;
}

export async function signOutUser(): Promise<void> {
  await signOut(auth);
}

export function subscribeAuth(cb: (user: User | null) => void): () => void {
  return onAuthStateChanged(auth, cb);
}
