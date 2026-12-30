import { NextResponse } from 'next/server';
import { getDb, newId } from '@/lib/db';
import { requireRole } from '@/lib/auth';
import { createQuestionSchema, formatZodError } from '@/lib/validation';

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await requireRole('teacher');
  if (auth.response) return auth.response;

  const { id } = await context.params;
  const db = getDb();
  const exam = db.prepare('SELECT id FROM exams WHERE id = ? AND teacher_id = ?').get(id, auth.user.id);
  if (!exam) {
    return NextResponse.json({ error: 'Ujian tidak ditemukan.' }, { status: 404 });
  }

  try {
    const body = await request.json();
    const parsed = createQuestionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: formatZodError(parsed.error) }, { status: 400 });
    }

    const maxOrder = db
      .prepare('SELECT COALESCE(MAX(order_index), 0) as max_idx FROM questions WHERE exam_id = ?')
      .get(id) as { max_idx: number };

    const qId = newId('q');
    const options = parsed.data.type === 'mcq' ? parsed.data.options.filter((o) => o.trim().length > 0) : [];
    const correctOption = parsed.data.type === 'mcq' ? parsed.data.correct_option ?? 0 : null;

    db.prepare(`
      INSERT INTO questions (id, exam_id, order_index, type, difficulty, prompt, options_json, correct_option, explanation, points, approved)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      qId,
      id,
      maxOrder.max_idx + 1,
      parsed.data.type,
      parsed.data.difficulty,
      parsed.data.prompt,
      JSON.stringify(options),
      correctOption,
      parsed.data.explanation,
      parsed.data.points,
      parsed.data.approved ? 1 : 0
    );

    const created = db.prepare('SELECT * FROM questions WHERE id = ?').get(qId) as Record<string, unknown>;
    return NextResponse.json(
      {
        question: {
          ...created,
          options: JSON.parse(String(created.options_json || '[]')),
          approved: Boolean(created.approved),
        },
      },
      { status: 201 }
    );
  } catch (err) {
    console.error('Create question error:', err);
    return NextResponse.json({ error: 'Gagal menambahkan soal.' }, { status: 500 });
  }
}
