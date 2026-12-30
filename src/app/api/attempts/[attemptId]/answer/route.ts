import { NextResponse } from 'next/server';
import { getDb, newId } from '@/lib/db';
import { requireRole } from '@/lib/auth';
import { formatZodError, saveAnswerSchema } from '@/lib/validation';

export async function PUT(request: Request, context: { params: Promise<{ attemptId: string }> }) {
  const auth = await requireRole('student');
  if (auth.response) return auth.response;

  const { attemptId } = await context.params;
  const db = getDb();

  const attempt = db
    .prepare('SELECT id, exam_id, status FROM exam_attempts WHERE id = ? AND student_id = ?')
    .get(attemptId, auth.user.id) as { id: string; exam_id: string; status: string } | undefined;

  if (!attempt) {
    return NextResponse.json({ error: 'Sesi ujian tidak ditemukan.' }, { status: 404 });
  }
  if (attempt.status !== 'in_progress') {
    return NextResponse.json({ error: 'Ujian sudah dikumpulkan dan tidak dapat diubah.' }, { status: 400 });
  }

  try {
    const body = await request.json();
    const parsed = saveAnswerSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: formatZodError(parsed.error) }, { status: 400 });
    }

    const d = parsed.data;
    const question = db
      .prepare('SELECT id FROM questions WHERE id = ? AND exam_id = ?')
      .get(d.question_id, attempt.exam_id);
    if (!question) {
      return NextResponse.json({ error: 'Soal tidak valid untuk ujian ini.' }, { status: 404 });
    }

    const existing = db
      .prepare('SELECT selected_option, essay_text, flagged FROM attempt_answers WHERE attempt_id = ? AND question_id = ?')
      .get(attemptId, d.question_id) as
      | { selected_option: number | null; essay_text: string; flagged: number }
      | undefined;

    const nextSelected = d.selected_option === undefined ? existing?.selected_option ?? null : d.selected_option;
    const nextEssay = d.essay_text === undefined ? existing?.essay_text ?? '' : d.essay_text;
    const nextFlagged = d.flagged === undefined ? existing?.flagged ?? 0 : d.flagged ? 1 : 0;

    db.prepare(`
      INSERT INTO attempt_answers (id, attempt_id, question_id, selected_option, essay_text, flagged, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, datetime('now'))
      ON CONFLICT(attempt_id, question_id) DO UPDATE SET
        selected_option = excluded.selected_option,
        essay_text = excluded.essay_text,
        flagged = excluded.flagged,
        updated_at = datetime('now')
    `).run(newId('ans'), attemptId, d.question_id, nextSelected, nextEssay, nextFlagged);

    db.prepare("UPDATE exam_attempts SET last_active_at = datetime('now') WHERE id = ?").run(attemptId);

    return NextResponse.json({ ok: true, savedAt: new Date().toISOString() });
  } catch (err) {
    console.error('Autosave error:', err);
    return NextResponse.json({ error: 'Gagal menyimpan jawaban.' }, { status: 500 });
  }
}
