import { NextResponse } from 'next/server';
import { getDb, newId } from '@/lib/db';
import { requireRoles, requireUser } from '@/lib/auth';
import { assertSameOrigin } from '@/lib/security';
import { createAnnouncementSchema, formatZodError } from '@/lib/validation';

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await requireUser();
  if (auth.response) return auth.response;

  const { id } = await context.params;
  const db = getDb();
  const cls = db.prepare('SELECT id, teacher_id FROM classes WHERE id = ?').get(id) as
    | { id: string; teacher_id: string }
    | undefined;
  if (!cls) return NextResponse.json({ error: 'Kelas tidak ditemukan.' }, { status: 404 });

  const isManager = auth.user.role === 'admin' || (auth.user.role === 'teacher' && cls.teacher_id === auth.user.id);
  if (!isManager) {
    const enr = db.prepare('SELECT id FROM enrollments WHERE class_id = ? AND student_id = ?').get(id, auth.user.id);
    if (!enr) return NextResponse.json({ error: 'Akses ditolak.' }, { status: 403 });
  }

  const announcements = db
    .prepare(`
      SELECT a.*, u.name as author_name, u.role as author_role
      FROM announcements a
      JOIN users u ON u.id = a.author_id
      WHERE a.class_id = ?
      ORDER BY a.is_pinned DESC, a.created_at DESC
    `)
    .all(id);

  return NextResponse.json({ announcements });
}

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const csrfErr = assertSameOrigin(request);
  if (csrfErr) return csrfErr;

  const auth = await requireRoles(['teacher', 'admin']);
  if (auth.response) return auth.response;

  const { id } = await context.params;
  const db = getDb();
  const cls = db.prepare('SELECT id, teacher_id FROM classes WHERE id = ?').get(id) as
    | { id: string; teacher_id: string }
    | undefined;
  if (!cls) return NextResponse.json({ error: 'Kelas tidak ditemukan.' }, { status: 404 });
  if (auth.user.role === 'teacher' && cls.teacher_id !== auth.user.id) {
    return NextResponse.json({ error: 'Akses ditolak.' }, { status: 403 });
  }

  try {
    const body = await request.json();
    const parsed = createAnnouncementSchema.safeParse(body);
    if (!parsed.success) return NextResponse.json({ error: formatZodError(parsed.error) }, { status: 400 });

    const annId = newId('ann');
    db.prepare(`
      INSERT INTO announcements (id, class_id, author_id, title, body, is_pinned)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(annId, id, auth.user.id, parsed.data.title, parsed.data.body, parsed.data.is_pinned ? 1 : 0);

    const created = db
      .prepare('SELECT a.*, u.name as author_name, u.role as author_role FROM announcements a JOIN users u ON u.id = a.author_id WHERE a.id = ?')
      .get(annId);
    return NextResponse.json({ announcement: created }, { status: 201 });
  } catch (err) {
    console.error('Create class announcement error:', err);
    return NextResponse.json({ error: 'Gagal membuat pengumuman.' }, { status: 500 });
  }
}
