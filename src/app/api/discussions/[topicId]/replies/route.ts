import { NextResponse } from 'next/server';
import { getDb, newId } from '@/lib/db';
import { requireUser } from '@/lib/auth';
import { assertSameOrigin } from '@/lib/security';
import { createReplySchema, formatZodError } from '@/lib/validation';

export async function GET(_request: Request, context: { params: Promise<{ topicId: string }> }) {
  const auth = await requireUser();
  if (auth.response) return auth.response;

  const { topicId } = await context.params;
  const db = getDb();
  const topic = db
    .prepare('SELECT t.id, t.class_id, t.is_locked, c.teacher_id FROM discussion_topics t JOIN classes c ON c.id = t.class_id WHERE t.id = ?')
    .get(topicId) as { id: string; class_id: string; is_locked: number; teacher_id: string } | undefined;
  if (!topic) return NextResponse.json({ error: 'Topik tidak ditemukan.' }, { status: 404 });

  const isManager = auth.user.role === 'admin' || (auth.user.role === 'teacher' && topic.teacher_id === auth.user.id);
  if (!isManager) {
    const enr = db.prepare('SELECT id FROM enrollments WHERE class_id = ? AND student_id = ?').get(topic.class_id, auth.user.id);
    if (!enr) return NextResponse.json({ error: 'Akses ditolak.' }, { status: 403 });
  }

  const replies = db
    .prepare(`
      SELECT r.*, u.name as author_name, u.role as author_role, u.avatar_tone
      FROM discussion_replies r
      JOIN users u ON u.id = r.author_id
      WHERE r.topic_id = ?
      ORDER BY r.created_at ASC
    `)
    .all(topicId);

  return NextResponse.json({ replies });
}

export async function POST(request: Request, context: { params: Promise<{ topicId: string }> }) {
  const csrfErr = assertSameOrigin(request);
  if (csrfErr) return csrfErr;

  const auth = await requireUser();
  if (auth.response) return auth.response;

  const { topicId } = await context.params;
  const db = getDb();
  const topic = db
    .prepare('SELECT t.id, t.class_id, t.is_locked, c.teacher_id FROM discussion_topics t JOIN classes c ON c.id = t.class_id WHERE t.id = ?')
    .get(topicId) as { id: string; class_id: string; is_locked: number; teacher_id: string } | undefined;
  if (!topic) return NextResponse.json({ error: 'Topik tidak ditemukan.' }, { status: 404 });

  const isManager = auth.user.role === 'admin' || (auth.user.role === 'teacher' && topic.teacher_id === auth.user.id);
  if (!isManager) {
    const enr = db.prepare('SELECT id FROM enrollments WHERE class_id = ? AND student_id = ?').get(topic.class_id, auth.user.id);
    if (!enr) return NextResponse.json({ error: 'Akses ditolak.' }, { status: 403 });
    if (topic.is_locked === 1) {
      return NextResponse.json({ error: 'Topik diskusi telah dikunci oleh guru.' }, { status: 400 });
    }
  }

  try {
    const body = await request.json();
    const parsed = createReplySchema.safeParse(body);
    if (!parsed.success) return NextResponse.json({ error: formatZodError(parsed.error) }, { status: 400 });

    const repId = newId('rep');
    const isTeacherAnswer = auth.user.role === 'teacher' || auth.user.role === 'admin' ? 1 : 0;
    db.prepare(`
      INSERT INTO discussion_replies (id, topic_id, author_id, body, is_teacher_answer)
      VALUES (?, ?, ?, ?, ?)
    `).run(repId, topicId, auth.user.id, parsed.data.body, isTeacherAnswer);

    const created = db
      .prepare('SELECT r.*, u.name as author_name, u.role as author_role, u.avatar_tone FROM discussion_replies r JOIN users u ON u.id = r.author_id WHERE r.id = ?')
      .get(repId);
    return NextResponse.json({ reply: created }, { status: 201 });
  } catch (err) {
    console.error('Create reply error:', err);
    return NextResponse.json({ error: 'Gagal mengirim balasan.' }, { status: 500 });
  }
}
