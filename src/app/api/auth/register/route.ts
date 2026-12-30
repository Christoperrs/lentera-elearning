import { NextResponse } from 'next/server';
import { getDb, newId } from '@/lib/db';
import { hashPassword, setSessionCookie, signSessionToken } from '@/lib/auth';
import { rateLimit } from '@/lib/rate-limit';
import { assertSameOrigin, getClientIp, logAudit } from '@/lib/security';
import { formatZodError, registerSchema } from '@/lib/validation';
import type { AvatarTone } from '@/lib/types';

const TONES: AvatarTone[] = ['teal', 'amber', 'rust', 'blue'];

export async function POST(request: Request) {
  const csrfErr = assertSameOrigin(request);
  if (csrfErr) return csrfErr;

  const ip = getClientIp(request);
  const ipLimit = rateLimit(`register:ip:${ip}`, 30, 10 * 60_000);
  if (!ipLimit.allowed) {
    return NextResponse.json(
      { error: `Terlalu banyak pendaftaran. Coba lagi dalam ${ipLimit.retryAfterSeconds} detik.` },
      { status: 429, headers: { 'Retry-After': String(ipLimit.retryAfterSeconds) } }
    );
  }

  try {
    const body = await request.json();
    const parsed = registerSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: formatZodError(parsed.error) }, { status: 400 });
    }

    const db = getDb();
    const email = parsed.data.email.toLowerCase();
    const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
    if (existing) {
      return NextResponse.json({ error: 'Email tersebut sudah terdaftar. Silakan masuk.' }, { status: 409 });
    }

    const id = newId('usr');
    const tone = TONES[Math.floor(Math.random() * TONES.length)];
    const passwordHash = hashPassword(parsed.data.password);

    db.prepare(`
      INSERT INTO users (id, name, email, password_hash, role, nisn_nip, bio, avatar_tone, is_active, token_version)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, 1)
    `).run(id, parsed.data.name, email, passwordHash, parsed.data.role, parsed.data.nisn_nip || '', parsed.data.bio || '', tone);

    const token = await signSessionToken({ id, email, role: parsed.data.role, token_version: 1 });
    logAudit(id, 'register_success', 'user', id, request, { role: parsed.data.role });

    const response = NextResponse.json(
      {
        user: {
          id,
          name: parsed.data.name,
          email,
          role: parsed.data.role,
          nisn_nip: parsed.data.nisn_nip || '',
          bio: parsed.data.bio || '',
          avatar_tone: tone,
        },
      },
      { status: 201 }
    );
    setSessionCookie(response, token);
    return response;
  } catch (err) {
    console.error('Register error:', err);
    return NextResponse.json({ error: 'Gagal mendaftarkan akun baru.' }, { status: 500 });
  }
}
