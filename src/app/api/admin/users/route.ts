import { NextResponse } from 'next/server';
import { getDb, newId } from '@/lib/db';
import { hashPassword, requireRole } from '@/lib/auth';
import { assertSameOrigin, logAudit } from '@/lib/security';
import { adminCreateUserSchema, adminUpdateUserSchema, formatZodError } from '@/lib/validation';

export async function GET(request: Request) {
  const auth = await requireRole('admin');
  if (auth.response) return auth.response;

  const db = getDb();
  const { searchParams } = new URL(request.url);
  const q = (searchParams.get('q') || '').trim().toLowerCase();

  let users;
  if (q) {
    const like = `%${q}%`;
    users = db
      .prepare(`
        SELECT id, name, email, role, nisn_nip, is_active, token_version, avatar_tone, created_at
        FROM users
        WHERE LOWER(name) LIKE ? OR LOWER(email) LIKE ? OR LOWER(nisn_nip) LIKE ?
        ORDER BY role ASC, name ASC
      `)
      .all(like, like, like);
  } else {
    users = db
      .prepare(`
        SELECT id, name, email, role, nisn_nip, is_active, token_version, avatar_tone, created_at
        FROM users
        ORDER BY role ASC, name ASC
      `)
      .all();
  }
  return NextResponse.json({ users });
}

export async function POST(request: Request) {
  const csrfErr = assertSameOrigin(request);
  if (csrfErr) return csrfErr;

  const auth = await requireRole('admin');
  if (auth.response) return auth.response;

  try {
    const body = await request.json();
    const parsed = adminCreateUserSchema.safeParse(body);
    if (!parsed.success) return NextResponse.json({ error: formatZodError(parsed.error) }, { status: 400 });

    const db = getDb();
    const email = parsed.data.email.toLowerCase();
    if (db.prepare('SELECT id FROM users WHERE email = ?').get(email)) {
      return NextResponse.json({ error: 'Email sudah terdaftar.' }, { status: 409 });
    }
    const id = newId('usr');
    db.prepare(`
      INSERT INTO users (id, name, email, password_hash, role, nisn_nip, avatar_tone, is_active, token_version)
      VALUES (?, ?, ?, ?, ?, ?, 'blue', 1, 1)
    `).run(id, parsed.data.name, email, hashPassword(parsed.data.password), parsed.data.role, parsed.data.nisn_nip);

    logAudit(auth.user.id, 'user_created_by_admin', 'user', id, request, { role: parsed.data.role });
    const user = db.prepare('SELECT id, name, email, role, nisn_nip, is_active, avatar_tone, created_at FROM users WHERE id = ?').get(id);
    return NextResponse.json({ user }, { status: 201 });
  } catch (err) {
    console.error('Admin create user error:', err);
    return NextResponse.json({ error: 'Gagal menambahkan pengguna.' }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  const csrfErr = assertSameOrigin(request);
  if (csrfErr) return csrfErr;

  const auth = await requireRole('admin');
  if (auth.response) return auth.response;

  try {
    const body = await request.json();
    const parsed = adminUpdateUserSchema.safeParse(body);
    if (!parsed.success) return NextResponse.json({ error: formatZodError(parsed.error) }, { status: 400 });

    const db = getDb();
    const existing = db.prepare('SELECT id, role, is_active, nisn_nip, token_version FROM users WHERE id = ?').get(parsed.data.id) as
      | { id: string; role: string; is_active: number; nisn_nip: string; token_version: number }
      | undefined;
    if (!existing) return NextResponse.json({ error: 'Pengguna tidak ditemukan.' }, { status: 404 });

    if (existing.id === auth.user.id && parsed.data.is_active === false) {
      return NextResponse.json({ error: 'Tidak dapat menonaktifkan akun Anda sendiri.' }, { status: 400 });
    }

    const nextRole = parsed.data.role ?? existing.role;
    const nextActive = parsed.data.is_active === undefined ? existing.is_active : parsed.data.is_active ? 1 : 0;
    const nextNisn = parsed.data.nisn_nip ?? existing.nisn_nip;
    const shouldRevoke = nextRole !== existing.role || nextActive !== existing.is_active;
    const nextTv = shouldRevoke ? existing.token_version + 1 : existing.token_version;

    db.prepare('UPDATE users SET role = ?, is_active = ?, nisn_nip = ?, token_version = ? WHERE id = ?').run(
      nextRole,
      nextActive,
      nextNisn,
      nextTv,
      existing.id
    );

    logAudit(auth.user.id, 'user_updated_by_admin', 'user', existing.id, request, {
      role: nextRole,
      is_active: nextActive,
      revoked_sessions: shouldRevoke,
    });
    return NextResponse.json({ ok: true, revokedSessions: shouldRevoke });
  } catch (err) {
    console.error('Admin update user error:', err);
    return NextResponse.json({ error: 'Gagal memperbarui pengguna.' }, { status: 500 });
  }
}
