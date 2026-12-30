import { NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { DUMMY_BCRYPT_HASH, setSessionCookie, signSessionToken, verifyPassword } from '@/lib/auth';
import { rateLimit } from '@/lib/rate-limit';
import { assertSameOrigin, getClientIp, logAudit } from '@/lib/security';
import { formatZodError, loginSchema } from '@/lib/validation';
import type { SessionUser } from '@/lib/types';

export async function POST(request: Request) {
  const csrfErr = assertSameOrigin(request);
  if (csrfErr) return csrfErr;

  try {
    const ip = getClientIp(request);
    // School-NAT-safe: allow 60 requests / 5 min per IP so a full classroom can log in together
    const ipLimit = rateLimit(`login:ip:${ip}`, 60, 5 * 60_000);
    if (!ipLimit.allowed) {
      return NextResponse.json(
        { error: `Terlalu banyak percobaan login. Coba lagi dalam ${ipLimit.retryAfterSeconds} detik.` },
        { status: 429, headers: { 'Retry-After': String(ipLimit.retryAfterSeconds) } }
      );
    }

    const body = await request.json();
    const parsed = loginSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: formatZodError(parsed.error) }, { status: 400 });
    }

    const email = parsed.data.email.toLowerCase();
    // Strict per-account brute force defense: 10 attempts / 5 min per email
    const emailLimit = rateLimit(`login:email:${email}`, 10, 5 * 60_000);
    if (!emailLimit.allowed) {
      logAudit(null, 'login_rate_limited', 'user', email, request);
      return NextResponse.json(
        { error: `Akun dibatasi sementara karena percobaan gagal. Coba lagi dalam ${emailLimit.retryAfterSeconds} detik.` },
        { status: 429, headers: { 'Retry-After': String(emailLimit.retryAfterSeconds) } }
      );
    }

    const db = getDb();
    const row = db
      .prepare(
        'SELECT id, name, email, password_hash, role, nisn_nip, bio, avatar_tone, is_active, token_version FROM users WHERE email = ?'
      )
      .get(email) as (SessionUser & { password_hash: string }) | undefined;

    // Constant-time bcrypt check even when email does not exist
    const passwordMatches = verifyPassword(parsed.data.password, row ? row.password_hash : DUMMY_BCRYPT_HASH);

    if (!row || !passwordMatches) {
      logAudit(row?.id ?? null, 'login_failed', 'user', email, request);
      return NextResponse.json({ error: 'Email atau kata sandi tidak cocok.' }, { status: 401 });
    }

    if (row.is_active === 0) {
      logAudit(row.id, 'login_blocked_inactive', 'user', row.id, request);
      return NextResponse.json(
        { error: 'Akun Anda sedang dinonaktifkan oleh admin sekolah.' },
        { status: 403 }
      );
    }

    const token = await signSessionToken({
      id: row.id,
      email: row.email,
      role: row.role,
      token_version: row.token_version ?? 1,
    });
    logAudit(row.id, 'login_success', 'user', row.id, request, { role: row.role });

    const response = NextResponse.json({
      user: {
        id: row.id,
        name: row.name,
        email: row.email,
        role: row.role,
        nisn_nip: row.nisn_nip,
        bio: row.bio,
        avatar_tone: row.avatar_tone,
      },
    });
    setSessionCookie(response, token);
    return response;
  } catch (err) {
    console.error('Login error:', err);
    return NextResponse.json({ error: 'Gagal memproses login.' }, { status: 500 });
  }
}
