import { NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { invalidateCache } from '@/lib/cache';
import { requireRole, requireUser } from '@/lib/auth';
import { assertSameOrigin, logAudit } from '@/lib/security';
import { formatZodError, updateExamSchema } from '@/lib/validation';

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await requireUser();
  if (auth.response) return auth.response;

  const { id } = await context.params;
  const db = getDb();

  const exam = db
    .prepare(`
      SELECT ex.*, c.name as class_name, c.grade_level, c.subject
      FROM exams ex
      JOIN classes c ON c.id = ex.class_id
      WHERE ex.id = ?
    `)
    .get(id) as Record<string, unknown> | undefined;

  if (!exam) {
    return NextResponse.json({ error: 'Ujian tidak ditemukan.' }, { status: 404 });
  }

  if (auth.user.role === 'teacher' || auth.user.role === 'admin') {
    if (auth.user.role === 'teacher' && exam.teacher_id !== auth.user.id) {
      return NextResponse.json({ error: 'Anda tidak memiliki akses ke ujian ini.' }, { status: 403 });
    }
    const questions = db
      .prepare('SELECT * FROM questions WHERE exam_id = ? ORDER BY order_index ASC, created_at ASC')
      .all(id)
      .map((q) => {
        const row = q as Record<string, unknown>;
        return {
          ...row,
          options: JSON.parse(String(row.options_json || '[]')),
          approved: Boolean(row.approved),
        };
      });
    return NextResponse.json({ exam, questions });
  }

  const enrolled = db
    .prepare('SELECT id FROM enrollments WHERE class_id = ? AND student_id = ?')
    .get(String(exam.class_id), auth.user.id);
  if (!enrolled) {
    return NextResponse.json({ error: 'Anda tidak terdaftar di kelas ujian ini.' }, { status: 403 });
  }

  const qCount = db
    .prepare('SELECT COUNT(*) as count, COALESCE(SUM(points), 0) as total_points FROM questions WHERE exam_id = ?')
    .get(id) as { count: number; total_points: number };
  const attempt = db
    .prepare('SELECT id, status, started_at, submitted_at, total_score, max_score FROM exam_attempts WHERE exam_id = ? AND student_id = ?')
    .get(id, auth.user.id);

  return NextResponse.json({
    exam: {
      id: exam.id,
      class_id: exam.class_id,
      class_name: exam.class_name,
      grade_level: exam.grade_level,
      title: exam.title,
      description: exam.description,
      duration_minutes: exam.duration_minutes,
      extra_minutes: exam.extra_minutes,
      passing_score: exam.passing_score,
      status: exam.status,
      scheduled_at: exam.scheduled_at,
      started_at: exam.started_at,
      question_count: qCount.count,
      total_points: qCount.total_points,
    },
    attempt: attempt ?? null,
  });
}

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  const csrfErr = assertSameOrigin(request);
  if (csrfErr) return csrfErr;

  const auth = await requireRole('teacher');
  if (auth.response) return auth.response;

  const { id } = await context.params;
  const db = getDb();
  const existing = db.prepare('SELECT * FROM exams WHERE id = ? AND teacher_id = ?').get(id, auth.user.id) as
    | Record<string, unknown>
    | undefined;

  if (!existing) {
    return NextResponse.json({ error: 'Ujian tidak ditemukan.' }, { status: 404 });
  }

  try {
    const body = await request.json();
    const parsed = updateExamSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: formatZodError(parsed.error) }, { status: 400 });
    }

    const d = parsed.data;
    const nextStatus = d.status ?? String(existing.status);
    let startedAt = existing.started_at as string | null;
    if (nextStatus === 'live' && !startedAt) {
      startedAt = new Date().toISOString().replace('T', ' ').slice(0, 19);
    }

    if (nextStatus === 'live') {
      const qCount = db.prepare('SELECT COUNT(*) as count FROM questions WHERE exam_id = ?').get(id) as { count: number };
      if (qCount.count === 0) {
        return NextResponse.json({ error: 'Tambahkan minimal 1 soal sebelum memulai ujian live.' }, { status: 400 });
      }
    }

    db.prepare(`
      UPDATE exams
      SET class_id = ?, title = ?, description = ?, duration_minutes = ?, late_grace_seconds = ?, passing_score = ?,
          status = ?, scheduled_at = ?, started_at = ?, shuffle_questions = ?
      WHERE id = ?
    `).run(
      d.class_id ?? existing.class_id,
      d.title ?? existing.title,
      d.description ?? existing.description,
      d.duration_minutes ?? existing.duration_minutes,
      d.late_grace_seconds ?? existing.late_grace_seconds ?? 30,
      d.passing_score ?? existing.passing_score,
      nextStatus,
      d.scheduled_at === undefined ? existing.scheduled_at : d.scheduled_at,
      startedAt,
      d.shuffle_questions === undefined ? existing.shuffle_questions : d.shuffle_questions ? 1 : 0,
      id
    );

    invalidateCache(`exam:meta:${id}`);
    if (nextStatus !== existing.status) {
      logAudit(auth.user.id, `exam_status_${nextStatus}`, 'exam', id, request);
    }
    const updated = db.prepare('SELECT * FROM exams WHERE id = ?').get(id);
    return NextResponse.json({ exam: updated });
  } catch (err) {
    console.error('Update exam error:', err);
    return NextResponse.json({ error: 'Gagal memperbarui ujian.' }, { status: 500 });
  }
}

export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
  const csrfErr = assertSameOrigin(request);
  if (csrfErr) return csrfErr;

  const auth = await requireRole('teacher');
  if (auth.response) return auth.response;

  const { id } = await context.params;
  const db = getDb();
  const info = db.prepare('DELETE FROM exams WHERE id = ? AND teacher_id = ?').run(id, auth.user.id);
  if (info.changes === 0) {
    return NextResponse.json({ error: 'Ujian tidak ditemukan.' }, { status: 404 });
  }
  invalidateCache(`exam:meta:${id}`);
  logAudit(auth.user.id, 'exam_deleted', 'exam', id, request);
  return NextResponse.json({ ok: true });
}
