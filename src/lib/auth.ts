import bcrypt from 'bcryptjs';
import { SignJWT, jwtVerify } from 'jose';
import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { getDb } from './db';
import type { SessionUser, UserRole } from './types';

export const SESSION_COOKIE = 'lentera_session';
const SESSION_MAX_AGE = 60 * 60 * 24 * 7; // 7 days

// Precomputed valid bcrypt hash used for constant-time dummy verification on unknown emails
export const DUMMY_BCRYPT_HASH = '$2b$10$CwTycUXWue0Thq9StjUM0uJ8uZ5r6r5R0o7g7i9Y4w7f9fQ6jF6mG';

function getJwtSecret(): Uint8Array {
  const secret = process.env.JWT_SECRET || 'lentera-dev-secret-change-in-production';
  return new TextEncoder().encode(secret);
}

export function hashPassword(password: string): string {
  return bcrypt.hashSync(password, 10);
}

export function verifyPassword(password: string, hash: string): boolean {
  return bcrypt.compareSync(password, hash);
}

export async function signSessionToken(
  user: Pick<SessionUser, 'id' | 'role' | 'email'> & { token_version?: number }
): Promise<string> {
  return new SignJWT({
    sub: user.id,
    role: user.role,
    email: user.email,
    tv: user.token_version ?? 1,
  })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime(`${SESSION_MAX_AGE}s`)
    .sign(getJwtSecret());
}

export async function verifySessionToken(
  token: string
): Promise<{ sub: string; role: UserRole; email: string; tv: number } | null> {
  try {
    const { payload } = await jwtVerify(token, getJwtSecret());
    if (
      typeof payload.sub !== 'string' ||
      (payload.role !== 'admin' && payload.role !== 'teacher' && payload.role !== 'student')
    ) {
      return null;
    }
    return {
      sub: payload.sub,
      role: payload.role,
      email: typeof payload.email === 'string' ? payload.email : '',
      tv: typeof payload.tv === 'number' ? payload.tv : 1,
    };
  } catch {
    return null;
  }
}

export function setSessionCookie(response: NextResponse, token: string): void {
  response.cookies.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    maxAge: SESSION_MAX_AGE,
    secure: process.env.NODE_ENV === 'production' && process.env.COOKIE_SECURE === 'true',
  });
}

export function clearSessionCookie(response: NextResponse): void {
  response.cookies.set(SESSION_COOKIE, '', {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    maxAge: 0,
  });
}

export async function getSessionUser(): Promise<SessionUser | null> {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (!token) return null;

  const payload = await verifySessionToken(token);
  if (!payload) return null;

  const db = getDb();
  const row = db
    .prepare(
      'SELECT id, name, email, role, nisn_nip, bio, avatar_tone, is_active, token_version FROM users WHERE id = ?'
    )
    .get(payload.sub) as SessionUser | undefined;

  if (!row) return null;
  // Revoke session immediately if deactivated or token_version changed
  if (row.is_active === 0) return null;
  if ((row.token_version ?? 1) !== payload.tv) return null;

  return row;
}

export async function requireUser(): Promise<
  { user: SessionUser; response?: never } | { user?: never; response: NextResponse }
> {
  const user = await getSessionUser();
  if (!user) {
    return {
      response: NextResponse.json({ error: 'Silakan masuk terlebih dahulu.' }, { status: 401 }),
    };
  }
  return { user };
}

export async function requireRole(role: UserRole): Promise<
  { user: SessionUser; response?: never } | { user?: never; response: NextResponse }
> {
  return requireRoles([role]);
}

export async function requireRoles(roles: UserRole[]): Promise<
  { user: SessionUser; response?: never } | { user?: never; response: NextResponse }
> {
  const auth = await requireUser();
  if (auth.response) return auth;
  if (!roles.includes(auth.user.role)) {
    const labelMap: Record<UserRole, string> = {
      admin: 'admin sekolah',
      teacher: 'guru',
      student: 'siswa',
    };
    const label = roles.map((r) => labelMap[r]).join(' atau ');
    return {
      response: NextResponse.json({ error: `Akses ini hanya tersedia untuk akun ${label}.` }, { status: 403 }),
    };
  }
  return auth;
}
