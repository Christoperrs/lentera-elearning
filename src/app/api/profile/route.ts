import { NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { hashPassword, requireUser, setSessionCookie, signSessionToken, verifyPassword } from '@/lib/auth';
import { assertSameOrigin, logAudit } from '@/lib/security';
import { formatZodError, profileUpdateSchema } from '@/lib/validation';
import type { SessionUser } from '@/lib/types';

export async function PATCH(request: Request) {
  const csrfErr = assertSameOrigin(request);
  if (csrfErr) return csrfErr;

  const auth = await requireUser();
  if (auth.response) return auth.response;

  try {
    const body = await request.json();
    const parsed = profileUpdateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: formatZodError(parsed.error) }, { status: 400 });
    }

    const db = getDb();
    const data = parsed.data;
    let passwordChanged = false;
    let nextTokenVersion = auth.user.token_version ?? 1;

    if (data.new_password) {
      if (!data.current_password) {
        return NextResponse.json({ error: 'Masukkan kata sandi saat ini untuk mengganti kata sandi.' }, { status: 400 });
      }
      const row = db.prepare('SELECT password_hash FROM users WHERE id = ?').get(auth.user.id) as { password_hash: string };
      if (!verifyPassword(data.current_password, row.password_hash)) {
        return NextResponse.json({ error: 'Kata sandi saat ini tidak sesuai.' }, { status: 400 });
      }
      nextTokenVersion += 1;
      passwordChanged = true;
      db.prepare('UPDATE users SET password_hash = ?, token_version = ? WHERE id = ?').run(
        hashPassword(data.new_password),
        nextTokenVersion,
        auth.user.id
      );
      logAudit(auth.user.id, 'password_changed', 'user', auth.user.id, request);
    }

    const nextName = data.name ?? auth.user.name;
    const nextBio = data.bio ?? auth.user.bio;
    const nextNisn = data.nisn_nip ?? auth.user.nisn_nip ?? '';
    const nextTone = data.avatar_tone ?? auth.user.avatar_tone;

    db.prepare('UPDATE users SET name = ?, bio = ?, nisn_nip = ?, avatar_tone = ? WHERE id = ?').run(
      nextName,
      nextBio,
      nextNisn,
      nextTone,
      auth.user.id
    );

    const updated = db
      .prepare('SELECT id, name, email, role, nisn_nip, bio, avatar_tone FROM users WHERE id = ?')
      .get(auth.user.id) as SessionUser;

    const response = NextResponse.json({ user: updated });
    if (passwordChanged) {
      const freshToken = await signSessionToken({
        id: updated.id,
        email: updated.email,
        role: updated.role,
        token_version: nextTokenVersion,
      });
      setSessionCookie(response, freshToken);
    }
    return response;
  } catch (err) {
    console.error('Profile update error:', err);
    return NextResponse.json({ error: 'Gagal memperbarui profil.' }, { status: 500 });
  }
}
