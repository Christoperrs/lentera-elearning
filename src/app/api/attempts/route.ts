import { NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { requireUser } from '@/lib/auth';

export async function GET(request: Request) {
  const auth = await requireUser();
  if (auth.response) return auth.response;

  const db = getDb();
  const { searchParams } = new URL(request.url);

  if (auth.user.role === 'student') {
    const attempts = db
      .prepare(`
        SELECT a.id, a.exam_id, a.status, a.auto_score, a.manual_score, a.total_score, a.max_score,
               a.started_at, a.submitted_at,
               ex.title as exam_title, ex.passing_score, c.name as class_name
        FROM exam_attempts a
        JOIN exams ex ON ex.id = a.exam_id
        JOIN classes c ON c.id = ex.class_id
        WHERE a.student_id = ?
        ORDER BY COALESCE(a.submitted_at, a.started_at) DESC
      `)
      .all(auth.user.id);

    return NextResponse.json({ attempts });
  }

  // Teacher: essay grading queue
  const filter = searchParams.get('filter') || 'pending';
  let sql = `
    SELECT aa.id as answer_id, aa.attempt_id, aa.question_id, aa.essay_text, aa.points_awarded,
           aa.teacher_feedback, aa.graded_at,
           q.prompt, q.explanation as rubric, q.points as max_points, q.difficulty,
           a.status as attempt_status, a.submitted_at,
           ex.id as exam_id, ex.title as exam_title,
           c.name as class_name,
           u.id as student_id, u.name as student_name, u.avatar_tone
    FROM attempt_answers aa
    JOIN exam_attempts a ON a.id = aa.attempt_id
    JOIN questions q ON q.id = aa.question_id
    JOIN exams ex ON ex.id = a.exam_id
    JOIN classes c ON c.id = ex.class_id
    JOIN users u ON u.id = a.student_id
    WHERE ex.teacher_id = ? AND q.type = 'essay' AND a.status IN ('submitted', 'graded')
  `;
  if (filter === 'pending') {
    sql += ' AND aa.points_awarded IS NULL';
  }
  sql += ' ORDER BY (CASE WHEN aa.points_awarded IS NULL THEN 0 ELSE 1 END), a.submitted_at DESC';

  const queue = db.prepare(sql).all(auth.user.id);
  const exams = db
    .prepare(`
      SELECT ex.id, ex.title, c.name as class_name, ex.status
      FROM exams ex
      JOIN classes c ON c.id = ex.class_id
      WHERE ex.teacher_id = ?
      ORDER BY ex.created_at DESC
    `)
    .all(auth.user.id);

  return NextResponse.json({ queue, exams });
}
