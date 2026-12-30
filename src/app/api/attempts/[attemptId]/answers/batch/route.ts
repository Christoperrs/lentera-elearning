import { NextResponse } from 'next/server';
import { getDb, newId, runImmediateTx } from '@/lib/db';
import { requireRole } from '@/lib/auth';
import { rateLimit } from '@/lib/rate-limit';
import { assertSameOrigin } from '@/lib/security';
import { batchSaveAnswersSchema, formatZodError } from '@/lib/validation';

export async function PUT(request: Request, context: { params: Promise<{ attemptId: string }> }) {
  const csrfErr = assertSameOrigin(request);
  if (csrfErr) return csrfErr;

  const auth = await requireRole('student');
  if (auth.response) return auth.response;

  // Per-user limit (school-NAT safe): max 120 batch saves / min
  const rl = rateLimit(`batchsave:${auth.user.id}`, 120, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: 'Terlalu sering menyimpan jawaban, tunggu sesaat.' },
      { status: 429, headers: { 'Retry-After': String(rl.retryAfterSeconds) } }
    );
  }

  const { attemptId } = await context.params;
  const db = getDb();

  const attempt = db
    .prepare('SELECT id, exam_id, status FROM exam_attempts WHERE id = ? AND student_id = ?')
    .get(attemptId, auth.user.id) as { id: string; exam_id: string; status: string } | undefined;

  if (!attempt) {
    return NextResponse.json({ error: 'Sesi ujian tidak ditemukan.' }, { status: 404 });
  }
  if (attempt.status !== 'in_progress') {
    return NextResponse.json({ error: 'Ujian sudah dikumpulkan.' }, { status: 400 });
  }

  try {
    const body = await request.json();
    const parsed = batchSaveAnswersSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: formatZodError(parsed.error) }, { status: 400 });
    }

    const validQIds = new Set(
      (db.prepare('SELECT id FROM questions WHERE exam_id = ?').all(attempt.exam_id) as Array<{ id: string }>).map(
        (r) => r.id
      )
    );

    const selectExisting = db.prepare(
      'SELECT selected_option, essay_text, flagged FROM attempt_answers WHERE attempt_id = ? AND question_id = ?'
    );
    const upsertStmt = db.prepare(`
      INSERT INTO attempt_answers (id, attempt_id, question_id, selected_option, essay_text, flagged, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, datetime('now'))
      ON CONFLICT(attempt_id, question_id) DO UPDATE SET
        selected_option = excluded.selected_option,
        essay_text = excluded.essay_text,
        flagged = excluded.flagged,
        updated_at = datetime('now')
    `);
    const touchAttempt = db.prepare("UPDATE exam_attempts SET last_active_at = datetime('now') WHERE id = ? AND status = 'in_progress'");

    let savedCount = 0;
    runImmediateTx(db, () => {
      for (const item of parsed.data.answers) {
        if (!validQIds.has(item.question_id)) continue;
        const existing = selectExisting.get(attemptId, item.question_id) as
          | { selected_option: number | null; essay_text: string; flagged: number }
          | undefined;

        const nextSelected = item.selected_option === undefined ? existing?.selected_option ?? null : item.selected_option;
        const nextEssay = item.essay_text === undefined ? existing?.essay_text ?? '' : item.essay_text;
        const nextFlagged = item.flagged === undefined ? existing?.flagged ?? 0 : item.flagged ? 1 : 0;

        upsertStmt.run(newId('ans'), attemptId, item.question_id, nextSelected, nextEssay, nextFlagged);
        savedCount += 1;
      }
      touchAttempt.run(attemptId);
    });

    return NextResponse.json({ ok: true, savedCount, savedAt: new Date().toISOString() });
  } catch (err) {
    console.error('Batch autosave error:', err);
    return NextResponse.json({ error: 'Gagal menyimpan batch jawaban.' }, { status: 500 });
  }
}
