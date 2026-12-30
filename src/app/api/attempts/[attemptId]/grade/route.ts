import { NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { requireRole } from '@/lib/auth';
import { formatZodError, gradeEssaySchema } from '@/lib/validation';

export async function POST(request: Request, context: { params: Promise<{ attemptId: string }> }) {
  const auth = await requireRole('teacher');
  if (auth.response) return auth.response;

  const { attemptId } = await context.params;
  const db = getDb();

  const attempt = db
    .prepare(`
      SELECT a.id, a.exam_id, a.auto_score, a.max_score, ex.teacher_id
      FROM exam_attempts a
      JOIN exams ex ON ex.id = a.exam_id
      WHERE a.id = ? AND ex.teacher_id = ?
    `)
    .get(attemptId, auth.user.id) as
    | { id: string; exam_id: string; auto_score: number; max_score: number; teacher_id: string }
    | undefined;

  if (!attempt) {
    return NextResponse.json({ error: 'Sesi siswa tidak ditemukan.' }, { status: 404 });
  }

  try {
    const body = await request.json();
    const parsed = gradeEssaySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: formatZodError(parsed.error) }, { status: 400 });
    }

    const question = db
      .prepare('SELECT id, points, type FROM questions WHERE id = ? AND exam_id = ?')
      .get(parsed.data.question_id, attempt.exam_id) as { id: string; points: number; type: string } | undefined;

    if (!question || question.type !== 'essay') {
      return NextResponse.json({ error: 'Soal esai tidak ditemukan.' }, { status: 404 });
    }

    const clampedPoints = Math.min(question.points, Math.max(0, parsed.data.points_awarded));

    const tx = db.transaction(() => {
      db.prepare(`
        UPDATE attempt_answers
        SET points_awarded = ?, teacher_feedback = ?, graded_at = datetime('now')
        WHERE attempt_id = ? AND question_id = ?
      `).run(clampedPoints, parsed.data.teacher_feedback, attemptId, question.id);

      const manualRow = db
        .prepare(`
          SELECT COALESCE(SUM(aa.points_awarded), 0) as sum_manual
          FROM attempt_answers aa
          JOIN questions q ON q.id = aa.question_id
          WHERE aa.attempt_id = ? AND q.type = 'essay' AND aa.points_awarded IS NOT NULL
        `)
        .get(attemptId) as { sum_manual: number };

      const ungradedRow = db
        .prepare(`
          SELECT COUNT(*) as pending
          FROM attempt_answers aa
          JOIN questions q ON q.id = aa.question_id
          WHERE aa.attempt_id = ? AND q.type = 'essay' AND aa.points_awarded IS NULL
        `)
        .get(attemptId) as { pending: number };

      const totalScore = attempt.auto_score + manualRow.sum_manual;
      const nextStatus = ungradedRow.pending === 0 ? 'graded' : 'submitted';

      db.prepare(`
        UPDATE exam_attempts
        SET manual_score = ?, total_score = ?, status = ?
        WHERE id = ?
      `).run(manualRow.sum_manual, totalScore, nextStatus, attemptId);

      return { manualScore: manualRow.sum_manual, totalScore, status: nextStatus, pending: ungradedRow.pending };
    });

    const result = tx();
    return NextResponse.json({ ok: true, points_awarded: clampedPoints, ...result });
  } catch (err) {
    console.error('Grade essay error:', err);
    return NextResponse.json({ error: 'Gagal menyimpan nilai esai.' }, { status: 500 });
  }
}
