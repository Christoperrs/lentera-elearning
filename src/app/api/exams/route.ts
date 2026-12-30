import { NextResponse } from 'next/server';
import { getDb, newId } from '@/lib/db';
import { requireRole, requireUser } from '@/lib/auth';
import { createExamSchema, formatZodError } from '@/lib/validation';

export async function GET(request: Request) {
  const auth = await requireUser();
  if (auth.response) return auth.response;

  const db = getDb();
  const { searchParams } = new URL(request.url);
  const statusFilter = searchParams.get('status');

  if (auth.user.role === 'teacher') {
    const params: unknown[] = [auth.user.id];
    let sql = `
      SELECT ex.*, c.name as class_name, c.grade_level, c.subject,
             (SELECT COUNT(*) FROM questions q WHERE q.exam_id = ex.id) as question_count,
             (SELECT COUNT(*) FROM questions q WHERE q.exam_id = ex.id AND q.approved = 1) as approved_count,
             (SELECT COUNT(*) FROM enrollments e WHERE e.class_id = ex.class_id) as enrolled_count,
             (SELECT COUNT(*) FROM exam_attempts a WHERE a.exam_id = ex.id AND a.status IN ('submitted', 'graded')) as submitted_count,
             (SELECT AVG(CASE WHEN a.max_score > 0 THEN (a.total_score * 100.0 / a.max_score) ELSE 0 END)
              FROM exam_attempts a WHERE a.exam_id = ex.id AND a.status = 'graded') as average_score
      FROM exams ex
      JOIN classes c ON c.id = ex.class_id
      WHERE ex.teacher_id = ?
    `;
    if (statusFilter && ['draft', 'scheduled', 'live', 'closed'].includes(statusFilter)) {
      sql += ' AND ex.status = ?';
      params.push(statusFilter);
    }
    sql += ` ORDER BY CASE ex.status WHEN 'live' THEN 0 WHEN 'scheduled' THEN 1 WHEN 'draft' THEN 2 ELSE 3 END, ex.created_at DESC`;
    const exams = db.prepare(sql).all(...params);
    return NextResponse.json({ exams });
  }

  const exams = db
    .prepare(`
      SELECT ex.id, ex.class_id, ex.title, ex.description, ex.duration_minutes, ex.extra_minutes,
             ex.passing_score, ex.status, ex.scheduled_at, ex.started_at,
             c.name as class_name, c.grade_level,
             (SELECT COUNT(*) FROM questions q WHERE q.exam_id = ex.id) as question_count,
             a.id as attempt_id, a.status as attempt_status, a.total_score, a.max_score
      FROM enrollments e
      JOIN exams ex ON ex.class_id = e.class_id
      JOIN classes c ON c.id = ex.class_id
      LEFT JOIN exam_attempts a ON a.exam_id = ex.id AND a.student_id = ?
      WHERE e.student_id = ? AND ex.status IN ('live', 'scheduled', 'closed')
      ORDER BY CASE ex.status WHEN 'live' THEN 0 WHEN 'scheduled' THEN 1 ELSE 2 END, ex.created_at DESC
    `)
    .all(auth.user.id, auth.user.id);

  return NextResponse.json({ exams });
}

export async function POST(request: Request) {
  const auth = await requireRole('teacher');
  if (auth.response) return auth.response;

  try {
    const body = await request.json();
    const parsed = createExamSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: formatZodError(parsed.error) }, { status: 400 });
    }

    const db = getDb();
    const cls = db
      .prepare('SELECT id FROM classes WHERE id = ? AND teacher_id = ?')
      .get(parsed.data.class_id, auth.user.id);
    if (!cls) {
      return NextResponse.json({ error: 'Kelas yang dipilih tidak valid.' }, { status: 404 });
    }

    const id = newId('exm');
    const startedAt = parsed.data.status === 'live' ? new Date().toISOString().replace('T', ' ').slice(0, 19) : null;

    db.prepare(`
      INSERT INTO exams (id, class_id, teacher_id, title, description, duration_minutes, passing_score, status, scheduled_at, started_at, shuffle_questions)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      parsed.data.class_id,
      auth.user.id,
      parsed.data.title,
      parsed.data.description,
      parsed.data.duration_minutes,
      parsed.data.passing_score,
      parsed.data.status,
      parsed.data.scheduled_at ?? null,
      startedAt,
      parsed.data.shuffle_questions ? 1 : 0
    );

    const exam = db.prepare('SELECT * FROM exams WHERE id = ?').get(id);
    return NextResponse.json({ exam }, { status: 201 });
  } catch (err) {
    console.error('Create exam error:', err);
    return NextResponse.json({ error: 'Gagal membuat ujian.' }, { status: 500 });
  }
}
