import { NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { requireRole } from '@/lib/auth';

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await requireRole('teacher');
  if (auth.response) return auth.response;

  const { id } = await context.params;
  const db = getDb();
  const exam = db
    .prepare(`
      SELECT ex.*, c.name as class_name
      FROM exams ex
      JOIN classes c ON c.id = ex.class_id
      WHERE ex.id = ? AND ex.teacher_id = ?
    `)
    .get(id, auth.user.id) as Record<string, unknown> | undefined;

  if (!exam) {
    return NextResponse.json({ error: 'Ujian tidak ditemukan.' }, { status: 404 });
  }

  const passingScore = Number(exam.passing_score);
  const gradebookRows = db
    .prepare(`
      SELECT a.id as attempt_id, u.id as student_id, u.name as student_name, u.email as student_email,
             u.avatar_tone, a.status, a.auto_score, a.manual_score, a.total_score, a.max_score,
             a.proctor_status, a.submitted_at
      FROM exam_attempts a
      JOIN users u ON u.id = a.student_id
      WHERE a.exam_id = ?
      ORDER BY a.total_score DESC, u.name ASC
    `)
    .all(id) as Array<{
    attempt_id: string;
    student_id: string;
    student_name: string;
    student_email: string;
    avatar_tone: string;
    status: string;
    auto_score: number;
    manual_score: number;
    total_score: number;
    max_score: number;
    proctor_status: string;
    submitted_at: string | null;
  }>;

  const completed = gradebookRows.filter((r) => r.status === 'submitted' || r.status === 'graded');
  const percentages = completed.map((r) => (r.max_score > 0 ? Math.round((r.total_score / r.max_score) * 100) : 0));

  const average = percentages.length ? Math.round(percentages.reduce((a, b) => a + b, 0) / percentages.length) : 0;
  const highest = percentages.length ? Math.max(...percentages) : 0;
  const lowest = percentages.length ? Math.min(...percentages) : 0;
  const passed = percentages.filter((p) => p >= passingScore).length;
  const passRate = percentages.length ? Math.round((passed / percentages.length) * 100) : 0;

  const buckets = [
    { label: '0–49', min: 0, max: 49, count: 0 },
    { label: '50–59', min: 50, max: 59, count: 0 },
    { label: '60–69', min: 60, max: 69, count: 0 },
    { label: '70–79', min: 70, max: 79, count: 0 },
    { label: '80–89', min: 80, max: 89, count: 0 },
    { label: '90–100', min: 90, max: 100, count: 0 },
  ];
  percentages.forEach((p) => {
    const b = buckets.find((bucket) => p >= bucket.min && p <= bucket.max);
    if (b) b.count += 1;
  });

  const itemAnalysis = db
    .prepare(`
      SELECT q.id, q.order_index, q.type, q.difficulty, q.prompt, q.points,
             COUNT(aa.id) as answered_count,
             SUM(CASE WHEN aa.is_correct = 1 THEN 1 ELSE 0 END) as correct_count,
             AVG(CASE WHEN aa.points_awarded IS NOT NULL THEN aa.points_awarded END) as avg_points
      FROM questions q
      LEFT JOIN attempt_answers aa ON aa.question_id = q.id
      WHERE q.exam_id = ?
      GROUP BY q.id
      ORDER BY q.order_index ASC
    `)
    .all(id) as Array<{
    id: string;
    order_index: number;
    type: string;
    difficulty: string;
    prompt: string;
    points: number;
    answered_count: number;
    correct_count: number;
    avg_points: number | null;
  }>;

  return NextResponse.json({
    exam: {
      id: exam.id,
      title: exam.title,
      class_name: exam.class_name,
      passing_score: passingScore,
      status: exam.status,
    },
    summary: {
      totalAttempts: gradebookRows.length,
      completedCount: completed.length,
      average,
      highest,
      lowest,
      passRate,
      passedCount: passed,
    },
    distribution: buckets.map((b) => ({ label: b.label, count: b.count })),
    itemAnalysis: itemAnalysis.map((q) => ({
      ...q,
      accuracy:
        q.type === 'mcq' && q.answered_count > 0
          ? Math.round((q.correct_count / q.answered_count) * 100)
          : q.avg_points !== null && q.points > 0
          ? Math.round((q.avg_points / q.points) * 100)
          : null,
    })),
    gradebook: gradebookRows.map((r) => {
      const percent = r.max_score > 0 ? Math.round((r.total_score / r.max_score) * 100) : 0;
      return {
        ...r,
        percent,
        passed: percent >= passingScore,
      };
    }),
  });
}
