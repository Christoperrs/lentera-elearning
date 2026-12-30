import { NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { requireRole } from '@/lib/auth';
import { formatZodError, updateQuestionSchema } from '@/lib/validation';

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string; questionId: string }> }
) {
  const auth = await requireRole('teacher');
  if (auth.response) return auth.response;

  const { id, questionId } = await context.params;
  const db = getDb();
  const existing = db
    .prepare(`
      SELECT q.* FROM questions q
      JOIN exams ex ON ex.id = q.exam_id
      WHERE q.id = ? AND q.exam_id = ? AND ex.teacher_id = ?
    `)
    .get(questionId, id, auth.user.id) as Record<string, unknown> | undefined;

  if (!existing) {
    return NextResponse.json({ error: 'Soal tidak ditemukan.' }, { status: 404 });
  }

  try {
    const body = await request.json();
    const parsed = updateQuestionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: formatZodError(parsed.error) }, { status: 400 });
    }
    const d = parsed.data;
    const nextType = d.type ?? String(existing.type);
    const nextOptionsJson =
      d.options !== undefined
        ? JSON.stringify(nextType === 'mcq' ? d.options.filter((o) => o.trim().length > 0) : [])
        : String(existing.options_json);

    db.prepare(`
      UPDATE questions
      SET type = ?, difficulty = ?, prompt = ?, options_json = ?, correct_option = ?,
          explanation = ?, points = ?, approved = ?, order_index = ?
      WHERE id = ?
    `).run(
      nextType,
      d.difficulty ?? existing.difficulty,
      d.prompt ?? existing.prompt,
      nextOptionsJson,
      nextType === 'essay' ? null : d.correct_option === undefined ? existing.correct_option : d.correct_option,
      d.explanation ?? existing.explanation,
      d.points ?? existing.points,
      d.approved === undefined ? existing.approved : d.approved ? 1 : 0,
      d.order_index ?? existing.order_index,
      questionId
    );

    const updated = db.prepare('SELECT * FROM questions WHERE id = ?').get(questionId) as Record<string, unknown>;
    return NextResponse.json({
      question: {
        ...updated,
        options: JSON.parse(String(updated.options_json || '[]')),
        approved: Boolean(updated.approved),
      },
    });
  } catch (err) {
    console.error('Update question error:', err);
    return NextResponse.json({ error: 'Gagal memperbarui soal.' }, { status: 500 });
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string; questionId: string }> }
) {
  const auth = await requireRole('teacher');
  if (auth.response) return auth.response;

  const { id, questionId } = await context.params;
  const db = getDb();
  const existing = db
    .prepare(`
      SELECT q.id FROM questions q
      JOIN exams ex ON ex.id = q.exam_id
      WHERE q.id = ? AND q.exam_id = ? AND ex.teacher_id = ?
    `)
    .get(questionId, id, auth.user.id);

  if (!existing) {
    return NextResponse.json({ error: 'Soal tidak ditemukan.' }, { status: 404 });
  }

  db.prepare('DELETE FROM questions WHERE id = ?').run(questionId);
  return NextResponse.json({ ok: true });
}
