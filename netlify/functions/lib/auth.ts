import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export interface VerifiedTokenClaims {
  uid: string;
  email: string;
  emailVerified: boolean;
  signInProvider: string;
  exp: number;
  iat: number;
  aud: string;
  iss: string;
}

export interface VerifiedCallerAccount {
  uid: string;
  email: string;
  role: 'admin' | 'parent';
  status: 'active' | 'suspended';
  parentId: string | null;
}

export class AuthError extends Error {
  statusCode: number;
  code: string;

  constructor(statusCode: number, code: string, message: string) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
  }
}

interface CertCache {
  certs: Record<string, string>;
  expiresAtMs: number;
}

let certCache: CertCache | null = null;

const GOOGLE_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

function resolveDefaultFirebaseConfig(): { projectId: string; firestoreDatabaseId: string } {
  const envProjectId = process.env.VITE_FIREBASE_PROJECT_ID || process.env.FIREBASE_PROJECT_ID;
  const envDatabaseId =
    process.env.VITE_FIREBASE_DATABASE_ID || process.env.FIREBASE_DATABASE_ID;

  if (envProjectId && envDatabaseId) {
    return { projectId: envProjectId, firestoreDatabaseId: envDatabaseId };
  }

  try {
    const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    if (fs.existsSync(configPath)) {
      const parsed = JSON.parse(fs.readFileSync(configPath, 'utf8')) as {
        projectId?: string;
        firestoreDatabaseId?: string;
      };
      if (parsed.projectId) {
        return {
          projectId: envProjectId || parsed.projectId,
          firestoreDatabaseId: envDatabaseId || parsed.firestoreDatabaseId || '(default)',
        };
      }
    }
  } catch {
    // Fall through to missing config error when caller validates
  }

  return {
    projectId: envProjectId || '',
    firestoreDatabaseId: envDatabaseId || '(default)',
  };
}

export function extractBearerToken(authHeader?: string | null): string | null {
  if (!authHeader || typeof authHeader !== 'string') return null;
  const trimmed = authHeader.trim();
  if (!trimmed.toLowerCase().startsWith('bearer ')) return null;
  const token = trimmed.slice(7).trim();
  return token.length > 20 ? token : null;
}

function decodeBase64UrlJson<T>(segment: string): T {
  const normalized = segment.replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalized.padEnd(normalized.length + ((4 - (normalized.length % 4)) % 4), '=');
  const raw = Buffer.from(padded, 'base64').toString('utf8');
  return JSON.parse(raw) as T;
}

function decodeBase64UrlBuffer(segment: string): Buffer {
  const normalized = segment.replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalized.padEnd(normalized.length + ((4 - (normalized.length % 4)) % 4), '=');
  return Buffer.from(padded, 'base64');
}

async function fetchGoogleCerts(fetchFn: typeof fetch): Promise<Record<string, string>> {
  const now = Date.now();
  if (certCache && now < certCache.expiresAtMs) {
    return certCache.certs;
  }

  const res = await fetchFn(GOOGLE_CERTS_URL);
  if (!res.ok) {
    throw new AuthError(503, 'AUTH_CERTS_UNAVAILABLE', 'ไม่สามารถตรวจสอบสิทธิ์ผู้ใช้ได้ชั่วคราว');
  }

  const certs = (await res.json()) as Record<string, string>;
  const cacheControl = res.headers.get('cache-control') || '';
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/i);
  const maxAgeSec = maxAgeMatch ? Number(maxAgeMatch[1]) : 3600;
  certCache = {
    certs,
    expiresAtMs: now + Math.max(60, maxAgeSec) * 1000,
  };
  return certs;
}

export function clearGoogleCertCache(): void {
  certCache = null;
}

export async function verifyFirebaseIdToken(
  idToken: string,
  options?: {
    projectId?: string;
    fetchFn?: typeof fetch;
    nowSec?: number;
  }
): Promise<VerifiedTokenClaims> {
  const parts = idToken.split('.');
  if (parts.length !== 3) {
    throw new AuthError(401, 'INVALID_TOKEN', 'โทเคนยืนยันตัวตนไม่ถูกต้อง');
  }

  let header: { alg?: string; kid?: string };
  let payload: Record<string, unknown>;
  try {
    header = decodeBase64UrlJson<{ alg?: string; kid?: string }>(parts[0]);
    payload = decodeBase64UrlJson<Record<string, unknown>>(parts[1]);
  } catch {
    throw new AuthError(401, 'INVALID_TOKEN', 'รูปแบบโทเคนไม่ถูกต้อง');
  }

  if (header.alg !== 'RS256' || !header.kid || typeof header.kid !== 'string') {
    throw new AuthError(401, 'INVALID_TOKEN', 'รูปแบบการลงนามโทเคนไม่ถูกต้อง');
  }

  const resolvedConfig = resolveDefaultFirebaseConfig();
  const projectId = options?.projectId || resolvedConfig.projectId;
  if (!projectId) {
    throw new AuthError(503, 'AUTH_NOT_CONFIGURED', 'ยังไม่ได้ตั้งค่า Firebase Project ID');
  }

  const fetchFn = options?.fetchFn ?? fetch;
  const certs = await fetchGoogleCerts(fetchFn);
  const certPem = certs[header.kid];
  if (!certPem) {
    throw new AuthError(401, 'INVALID_TOKEN_KID', 'ไม่พบใบรับรองสำหรับโทเคนนี้');
  }

  const signingInput = `${parts[0]}.${parts[1]}`;
  const signature = decodeBase64UrlBuffer(parts[2]);
  const verifier = crypto.createVerify('RSA-SHA256');
  verifier.update(signingInput);
  verifier.end();

  const isSignatureValid = verifier.verify(certPem, signature);
  if (!isSignatureValid) {
    throw new AuthError(401, 'INVALID_TOKEN_SIGNATURE', 'ลายเซ็นโทเคนไม่ถูกต้อง');
  }

  const nowSec = options?.nowSec ?? Math.floor(Date.now() / 1000);
  const exp = typeof payload.exp === 'number' ? payload.exp : 0;
  const iat = typeof payload.iat === 'number' ? payload.iat : 0;
  const authTime = typeof payload.auth_time === 'number' ? payload.auth_time : 0;
  const aud = typeof payload.aud === 'string' ? payload.aud : '';
  const iss = typeof payload.iss === 'string' ? payload.iss : '';
  const sub = typeof payload.sub === 'string' ? payload.sub : '';
  const email = typeof payload.email === 'string' ? payload.email.trim().toLowerCase() : '';
  const emailVerified = payload.email_verified === true;
  const firebaseClaim = (payload.firebase as { sign_in_provider?: string } | undefined) ?? {};
  const signInProvider =
    typeof firebaseClaim.sign_in_provider === 'string' ? firebaseClaim.sign_in_provider : '';

  if (exp <= nowSec) {
    throw new AuthError(401, 'TOKEN_EXPIRED', 'เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่');
  }
  if (iat > nowSec + 300 || authTime > nowSec + 300) {
    throw new AuthError(401, 'TOKEN_NOT_YET_VALID', 'เวลาของโทเคนไม่ถูกต้อง');
  }
  if (aud !== projectId) {
    throw new AuthError(401, 'INVALID_TOKEN_AUDIENCE', 'โทเคนไม่ตรงกับโปรเจกต์ของระบบ');
  }
  if (iss !== `https://securetoken.google.com/${projectId}`) {
    throw new AuthError(401, 'INVALID_TOKEN_ISSUER', 'ผู้สร้างโทเคนไม่ถูกต้อง');
  }
  if (!sub || sub.length > 128) {
    throw new AuthError(401, 'INVALID_TOKEN_SUBJECT', 'ไม่พบรหัสผู้ใช้ในโทเคน');
  }
  if (!emailVerified || !email) {
    throw new AuthError(403, 'EMAIL_NOT_VERIFIED', 'บัญชีนี้ยังไม่ได้ยืนยันอีเมล');
  }
  if (signInProvider === 'anonymous') {
    throw new AuthError(403, 'ANONYMOUS_DENIED', 'ไม่อนุญาตให้ใช้งานแบบไม่ระบุตัวตน');
  }

  return {
    uid: sub,
    email,
    emailVerified,
    signInProvider,
    exp,
    iat,
    aud,
    iss,
  };
}

export async function verifyActiveUserViaFirestoreRest(
  idToken: string,
  uid: string,
  options?: {
    projectId?: string;
    databaseId?: string;
    fetchFn?: typeof fetch;
  }
): Promise<VerifiedCallerAccount> {
  const resolvedConfig = resolveDefaultFirebaseConfig();
  const projectId = options?.projectId || resolvedConfig.projectId;
  const databaseId = options?.databaseId || resolvedConfig.firestoreDatabaseId || '(default)';
  const fetchFn = options?.fetchFn ?? fetch;

  if (!projectId) {
    throw new AuthError(503, 'FIRESTORE_NOT_CONFIGURED', 'ยังไม่ได้ตั้งค่าโปรเจกต์ฐานข้อมูล');
  }

  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    projectId
  )}/databases/${encodeURIComponent(databaseId)}/documents/users/${encodeURIComponent(uid)}`;

  const res = await fetchFn(url, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${idToken}`,
      Accept: 'application/json',
    },
  });

  if (res.status === 401) {
    throw new AuthError(401, 'FIRESTORE_AUTH_FAILED', 'การยืนยันตัวตนกับฐานข้อมูลไม่สำเร็จ');
  }
  if (res.status === 403 || res.status === 404) {
    throw new AuthError(403, 'ACCOUNT_NOT_AUTHORIZED', 'ไม่พบบัญชีที่ได้รับอนุญาตในระบบ');
  }
  if (!res.ok) {
    throw new AuthError(503, 'ACCOUNT_CHECK_UNAVAILABLE', 'ไม่สามารถตรวจสอบสถานะบัญชีได้ชั่วคราว');
  }

  const docJson = (await res.json()) as {
    fields?: {
      role?: { stringValue?: string };
      status?: { stringValue?: string };
      parentId?: { stringValue?: string; nullValue?: string };
      email?: { stringValue?: string };
    };
  };

  const fields = docJson.fields;
  const role = fields?.role?.stringValue;
  const status = fields?.status?.stringValue;
  const parentId = fields?.parentId?.stringValue ?? null;
  const email = fields?.email?.stringValue ?? '';

  if (status !== 'active') {
    throw new AuthError(403, 'ACCOUNT_SUSPENDED', 'บัญชีของคุณถูกระงับการใช้งานชั่วคราว');
  }
  if (role !== 'admin' && role !== 'parent') {
    throw new AuthError(403, 'ROLE_NOT_AUTHORIZED', 'บทบาทบัญชีไม่ได้รับอนุญาตให้ใช้งาน');
  }
  if (role === 'parent' && !parentId) {
    throw new AuthError(403, 'PARENT_ID_MISSING', 'บัญชีผู้ปกครองยังไม่ได้เชื่อมโยงรหัสครอบครัว');
  }

  return {
    uid,
    email,
    role,
    status,
    parentId,
  };
}

export async function authenticateCaller(
  authHeader?: string | null,
  options?: {
    projectId?: string;
    databaseId?: string;
    fetchFn?: typeof fetch;
    nowSec?: number;
  }
): Promise<VerifiedCallerAccount> {
  const token = extractBearerToken(authHeader);
  if (!token) {
    throw new AuthError(401, 'MISSING_AUTH_TOKEN', 'กรุณาเข้าสู่ระบบก่อนใช้งานผู้ช่วย');
  }
  const claims = await verifyFirebaseIdToken(token, options);
  return verifyActiveUserViaFirestoreRest(token, claims.uid, options);
}
