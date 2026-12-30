import { NextResponse } from 'next/server';
import { getDb, newId } from '@/lib/db';
import { requireUser } from '@/lib/auth';
import { assertSameOrigin } from '@/lib/security';
import { createDiscussionSchema, formatZodError } from '@/lib/validation';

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

  const topics = db
    .prepare(`
      SELECT t.*, u.name as author_name, u.role as author_role, u.avatar_tone,
             (SELECT COUNT(*) FROM discussion_replies r WHERE r.topic_id = t.id) as reply_count
      FROM discussion_topics t
      JOIN users u ON u.id = t.author_id
      WHERE t.class_id = ?
      ORDER BY t.is_pinned DESC, t.created_at DESC
    `)
    .all(id);

  return NextResponse.json({ topics });
}

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const csrfErr = assertSameOrigin(request);
  if (csrfErr) return csrfErr;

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

  try {
    const body = await request.json();
    const parsed = createDiscussionSchema.safeParse(body);
    if (!parsed.success) return NextResponse.json({ error: formatZodError(parsed.error) }, { status: 400 });

    const topId = newId('top');
    const pinned = isManager && parsed.data.is_pinned ? 1 : 0;
    db.prepare(`
      INSERT INTO discussion_topics (id, class_id, author_id, title, body, is_pinned)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(topId, id, auth.user.id, parsed.data.title, parsed.data.body, pinned);

    const created = db
      .prepare(`
        SELECT t.*, u.name as author_name, u.role as author_role, u.avatar_tone, 0 as reply_count
        FROM discussion_topics t JOIN users u ON u.id = t.author_id WHERE t.id = ?
      `)
      .get(topId);

    return NextResponse.json({ topic: created }, { status: 201 });
  } catch (err) {
    console.error('Create discussion error:', err);
    return NextResponse.json({ error: 'Gagal membuat topik diskusi.' }, { status: 500 });
  }
}
