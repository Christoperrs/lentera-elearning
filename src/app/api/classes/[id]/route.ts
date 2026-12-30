import { NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { requireRole, requireUser } from '@/lib/auth';
import { formatZodError, updateClassSchema } from '@/lib/validation';

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await requireUser();
  if (auth.response) return auth.response;

  const { id } = await context.params;
  const db = getDb();
  const cls = db
    .prepare(`
      SELECT c.*, u.name as teacher_name, u.email as teacher_email
      FROM classes c
      JOIN users u ON u.id = c.teacher_id
      WHERE c.id = ?
    `)
    .get(id) as Record<string, unknown> | undefined;

  if (!cls) {
    return NextResponse.json({ error: 'Kelas tidak ditemukan.' }, { status: 404 });
  }

  const isTeacherOwner = auth.user.role === 'admin' || (auth.user.role === 'teacher' && cls.teacher_id === auth.user.id);
  if (!isTeacherOwner) {
    const enrolled = db
      .prepare('SELECT id FROM enrollments WHERE class_id = ? AND student_id = ?')
      .get(id, auth.user.id);
    if (!enrolled) {
      return NextResponse.json({ error: 'Anda belum terdaftar di kelas ini.' }, { status: 403 });
    }
  }

  const schedules = db
    .prepare('SELECT * FROM class_schedules WHERE class_id = ? ORDER BY created_at ASC')
    .all(id);

  const modules = isTeacherOwner
    ? db
        .prepare(`
          SELECT m.*,
                 (SELECT COUNT(*) FROM module_progress mp WHERE mp.module_id = m.id AND mp.completed = 1) as completed_count
          FROM modules m
          WHERE m.class_id = ?
          ORDER BY m.order_index ASC, m.created_at ASC
        `)
        .all(id)
    : db
        .prepare(`
          SELECT m.*,
                 COALESCE((SELECT mp.completed FROM module_progress mp WHERE mp.module_id = m.id AND mp.student_id = ?), 0) as completed
          FROM modules m
          WHERE m.class_id = ? AND m.published = 1
          ORDER BY m.order_index ASC, m.created_at ASC
        `)
        .all(auth.user.id, id);

  const students = isTeacherOwner
    ? db
        .prepare(`
          SELECT u.id, u.name, u.email, u.nisn_nip, u.avatar_tone, e.joined_at,
                 (SELECT COUNT(*) FROM module_progress mp
                  JOIN modules m ON m.id = mp.module_id
                  WHERE m.class_id = ? AND m.published = 1 AND mp.student_id = u.id AND mp.completed = 1) as completed_modules,
                 (SELECT AVG(CASE WHEN a.max_score > 0 THEN (a.total_score * 100.0 / a.max_score) ELSE 0 END)
                  FROM exam_attempts a
                  JOIN exams ex ON ex.id = a.exam_id
                  WHERE ex.class_id = ? AND a.student_id = u.id AND a.status IN ('submitted', 'graded')) as avg_score
          FROM enrollments e
          JOIN users u ON u.id = e.student_id
          WHERE e.class_id = ?
          ORDER BY u.name ASC
        `)
        .all(id, id, id)
    : [];

  const exams = isTeacherOwner
    ? db
        .prepare(`
          SELECT ex.*,
                 (SELECT COUNT(*) FROM questions q WHERE q.exam_id = ex.id) as question_count,
                 (SELECT COUNT(*) FROM exam_attempts a WHERE a.exam_id = ex.id AND a.status IN ('submitted', 'graded')) as submitted_count
          FROM exams ex
          WHERE ex.class_id = ?
          ORDER BY ex.created_at DESC
        `)
        .all(id)
    : db
        .prepare(`
          SELECT ex.id, ex.title, ex.description, ex.duration_minutes, ex.extra_minutes, ex.passing_score, ex.status, ex.scheduled_at,
                 (SELECT COUNT(*) FROM questions q WHERE q.exam_id = ex.id) as question_count,
                 a.id as attempt_id, a.status as attempt_status, a.total_score, a.max_score
          FROM exams ex
          LEFT JOIN exam_attempts a ON a.exam_id = ex.id AND a.student_id = ?
          WHERE ex.class_id = ? AND ex.status IN ('live', 'scheduled', 'closed')
          ORDER BY CASE ex.status WHEN 'live' THEN 0 WHEN 'scheduled' THEN 1 ELSE 2 END, ex.created_at DESC
        `)
        .all(auth.user.id, id);

  return NextResponse.json({
    class: cls,
    schedules,
    modules,
    students,
    exams,
  });
}

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await requireRole('teacher');
  if (auth.response) return auth.response;

  const { id } = await context.params;
  const db = getDb();
  const existing = db.prepare('SELECT * FROM classes WHERE id = ? AND teacher_id = ?').get(id, auth.user.id) as
    | Record<string, string>
    | undefined;
  if (!existing) {
    return NextResponse.json({ error: 'Kelas tidak ditemukan.' }, { status: 404 });
  }

  try {
    const body = await request.json();
    const parsed = updateClassSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: formatZodError(parsed.error) }, { status: 400 });
    }
    const d = parsed.data;
    db.prepare(`
      UPDATE classes SET name = ?, subject = ?, grade_level = ?, description = ?, accent_tone = ?
      WHERE id = ?
    `).run(
      d.name ?? existing.name,
      d.subject ?? existing.subject,
      d.grade_level ?? existing.grade_level,
      d.description ?? existing.description,
      d.accent_tone ?? existing.accent_tone,
      id
    );
    const updated = db.prepare('SELECT * FROM classes WHERE id = ?').get(id);
    return NextResponse.json({ class: updated });
  } catch (err) {
    console.error('Update class error:', err);
    return NextResponse.json({ error: 'Gagal memperbarui kelas.' }, { status: 500 });
  }
}

export async function DELETE(_request: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await requireRole('teacher');
  if (auth.response) return auth.response;

  const { id } = await context.params;
  const db = getDb();
  const info = db.prepare('DELETE FROM classes WHERE id = ? AND teacher_id = ?').run(id, auth.user.id);
  if (info.changes === 0) {
    return NextResponse.json({ error: 'Kelas tidak ditemukan.' }, { status: 404 });
  }
  return NextResponse.json({ ok: true });
}
