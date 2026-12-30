import { NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { requireRole } from '@/lib/auth';
import { csvSafeCell } from '@/lib/security';
import { slugify } from '@/lib/format';

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await requireRole('teacher');
  if (auth.response) return auth.response;

  const { id } = await context.params;
  const db = getDb();
  const exam = db
    .prepare('SELECT id, title, passing_score FROM exams WHERE id = ? AND teacher_id = ?')
    .get(id, auth.user.id) as { id: string; title: string; passing_score: number } | undefined;

  if (!exam) {
    return NextResponse.json({ error: 'Ujian tidak ditemukan.' }, { status: 404 });
  }

  const rows = db
    .prepare(`
      SELECT u.name, u.nisn_nip, u.email, a.status, a.auto_score, a.manual_score, a.total_score, a.max_score, a.submitted_at
      FROM exam_attempts a
      JOIN users u ON u.id = a.student_id
      WHERE a.exam_id = ?
      ORDER BY a.total_score DESC, u.name ASC
    `)
    .all(id) as Array<{
    name: string;
    nisn_nip: string;
    email: string;
    status: string;
    auto_score: number;
    manual_score: number;
    total_score: number;
    max_score: number;
    submitted_at: string | null;
  }>;

  const header = ['Nama Siswa', 'NISN', 'Email', 'Status', 'Skor PG', 'Skor Esai', 'Total Skor', 'Skor Maksimal', 'Persentase (%)', 'Keterangan', 'Waktu Kumpul'];
  const lines = [header.map(csvSafeCell).join(',')];

  rows.forEach((r) => {
    const pct = r.max_score > 0 ? Math.round((r.total_score / r.max_score) * 100) : 0;
    const statusText = r.status === 'graded' ? 'Dinilai' : r.status === 'submitted' ? 'Menunggu Koreksi' : 'Mengerjakan';
    const resultText = r.status === 'in_progress' ? '-' : pct >= exam.passing_score ? 'Lulus' : 'Remedial';
    lines.push(
      [r.name, r.nisn_nip || '-', r.email, statusText, r.auto_score, r.manual_score, r.total_score, r.max_score, pct, resultText, r.submitted_at || '-']
        .map(csvSafeCell)
        .join(',')
    );
  });

  const csvBody = '\uFEFF' + lines.join('\n');
  const filename = `nilai-${slugify(exam.title)}.csv`;

  return new NextResponse(csvBody, {
    status: 200,
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="${filename}"`,
      'Cache-Control': 'no-store',
    },
  });
}
