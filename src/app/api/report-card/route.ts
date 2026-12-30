import { NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { getCached, setCached } from '@/lib/cache';
import { requireUser } from '@/lib/auth';
import { csvSafeCell } from '@/lib/security';
import { slugify } from '@/lib/format';

function predicateFor(score: number): string {
  if (score >= 90) return 'A (Sangat Baik)';
  if (score >= 80) return 'B (Baik)';
  if (score >= 70) return 'C (Cukup)';
  return 'D (Perlu Bimbingan)';
}

function getActiveTerm(db: ReturnType<typeof getDb>) {
  const cached = getCached<{ id: string; name: string; semester: string } | null>('term:active');
  if (cached !== null) return cached;
  const term = (db
    .prepare('SELECT id, name, semester FROM academic_terms WHERE is_active = 1 LIMIT 1')
    .get() as { id: string; name: string; semester: string } | undefined) || null;
  setCached('term:active', term, 10_000);
  return term;
}

function computeStudentClassRow(db: ReturnType<typeof getDb>, classId: string, studentId: string) {
  const attTotal = (
    db.prepare('SELECT COUNT(*) as c FROM attendance_sessions WHERE class_id = ?').get(classId) as { c: number }
  ).c;
  const attPresent = (
    db
      .prepare(`
        SELECT COUNT(*) as c FROM attendance_records r
        JOIN attendance_sessions s ON s.id = r.session_id
        WHERE s.class_id = ? AND r.student_id = ? AND r.status = 'hadir'
      `)
      .get(classId, studentId) as { c: number }
  ).c;
  const attendancePct = attTotal > 0 ? Math.round((attPresent / attTotal) * 100) : 100;

  const modTotal = (
    db.prepare('SELECT COUNT(*) as c FROM modules WHERE class_id = ? AND published = 1').get(classId) as { c: number }
  ).c;
  const modDone = (
    db
      .prepare(`
        SELECT COUNT(*) as c FROM module_progress mp
        JOIN modules m ON m.id = mp.module_id
        WHERE m.class_id = ? AND m.published = 1 AND mp.student_id = ? AND mp.completed = 1
      `)
      .get(classId, studentId) as { c: number }
  ).c;
  const modulePct = modTotal > 0 ? Math.round((modDone / modTotal) * 100) : 0;

  const asgRow = db
    .prepare(`
      SELECT AVG(CASE WHEN a.max_score > 0 THEN (s.score * 100.0 / a.max_score) ELSE 0 END) as avg_pct,
             COUNT(s.id) as graded_count
      FROM assignment_submissions s
      JOIN assignments a ON a.id = s.assignment_id
      WHERE a.class_id = ? AND s.student_id = ? AND s.score IS NOT NULL
    `)
    .get(classId, studentId) as { avg_pct: number | null; graded_count: number };
  const assignmentAvg = asgRow.avg_pct !== null ? Math.round(asgRow.avg_pct) : null;

  const examRow = db
    .prepare(`
      SELECT AVG(CASE WHEN a.max_score > 0 THEN (a.total_score * 100.0 / a.max_score) ELSE 0 END) as avg_pct,
             COUNT(a.id) as taken_count
      FROM exam_attempts a
      JOIN exams ex ON ex.id = a.exam_id
      WHERE ex.class_id = ? AND a.student_id = ? AND a.status IN ('submitted', 'graded')
    `)
    .get(classId, studentId) as { avg_pct: number | null; taken_count: number };
  const examAvg = examRow.avg_pct !== null ? Math.round(examRow.avg_pct) : null;

  // Weighted final score: 20% Attendance + 30% Assignments + 50% Exams
  const wAtt = attendancePct * 0.2;
  const wAsg = (assignmentAvg ?? 0) * 0.3;
  const wExam = (examAvg ?? 0) * 0.5;
  const finalScore = Math.round(wAtt + wAsg + wExam);

  return {
    attendancePresent: attPresent,
    attendanceTotal: attTotal,
    attendancePct,
    modulesCompleted: modDone,
    modulesTotal: modTotal,
    modulePct,
    assignmentAvg,
    assignmentsGraded: asgRow.graded_count,
    examAvg,
    examsTaken: examRow.taken_count,
    finalScore,
    predicate: predicateFor(finalScore),
  };
}

export async function GET(request: Request) {
  const auth = await requireUser();
  if (auth.response) return auth.response;

  const db = getDb();
  const term = getActiveTerm(db);
  const { searchParams } = new URL(request.url);
  const classId = searchParams.get('classId');
  const format = searchParams.get('format');

  if (auth.user.role === 'student') {
    const enrolledClasses = db
      .prepare(`
        SELECT c.id, c.name, c.subject, c.grade_level, u.name as teacher_name
        FROM enrollments e
        JOIN classes c ON c.id = e.class_id
        JOIN users u ON u.id = c.teacher_id
        WHERE e.student_id = ?
        ORDER BY c.subject ASC
      `)
      .all(auth.user.id) as Array<{ id: string; name: string; subject: string; grade_level: string; teacher_name: string }>;

    const rows = enrolledClasses.map((c) => ({
      classId: c.id,
      className: c.name,
      subject: c.subject,
      gradeLevel: c.grade_level,
      teacherName: c.teacher_name,
      ...computeStudentClassRow(db, c.id, auth.user.id),
    }));

    const overallAvg = rows.length ? Math.round(rows.reduce((s, r) => s + r.finalScore, 0) / rows.length) : 0;

    return NextResponse.json({
      term,
      student: {
        id: auth.user.id,
        name: auth.user.name,
        email: auth.user.email,
        nisn_nip: auth.user.nisn_nip || '-',
      },
      weights: { attendance: 20, assignments: 30, exams: 50 },
      overallAverage: overallAvg,
      overallPredicate: predicateFor(overallAvg),
      rows,
    });
  }

  // Teacher / Admin class report card
  if (!classId) {
    return NextResponse.json({ error: 'Parameter classId wajib diisi untuk guru/admin.' }, { status: 400 });
  }
  const cls = db
    .prepare('SELECT id, name, subject, grade_level, teacher_id FROM classes WHERE id = ?')
    .get(classId) as { id: string; name: string; subject: string; grade_level: string; teacher_id: string } | undefined;
  if (!cls) return NextResponse.json({ error: 'Kelas tidak ditemukan.' }, { status: 404 });
  if (auth.user.role === 'teacher' && cls.teacher_id !== auth.user.id) {
    return NextResponse.json({ error: 'Akses ditolak.' }, { status: 403 });
  }

  const students = db
    .prepare(`
      SELECT u.id, u.name, u.email, u.nisn_nip, u.avatar_tone
      FROM enrollments e
      JOIN users u ON u.id = e.student_id
      WHERE e.class_id = ?
      ORDER BY u.name ASC
    `)
    .all(classId) as Array<{ id: string; name: string; email: string; nisn_nip: string; avatar_tone: string }>;

  const rows = students.map((s) => ({
    studentId: s.id,
    name: s.name,
    email: s.email,
    nisn: s.nisn_nip || '-',
    avatar_tone: s.avatar_tone,
    ...computeStudentClassRow(db, classId, s.id),
  }));

  if (format === 'csv') {
    const header = ['Nama Siswa', 'NISN', 'Email', 'Kehadiran (%)', 'Materi (%)', 'Rata Tugas', 'Rata Ujian', 'Nilai Akhir (20/30/50)', 'Predikat'];
    const lines = [header.map(csvSafeCell).join(',')];
    rows.forEach((r) => {
      lines.push(
        [
          r.name,
          r.nisn,
          r.email,
          r.attendancePct,
          r.modulePct,
          r.assignmentAvg ?? '-',
          r.examAvg ?? '-',
          r.finalScore,
          r.predicate,
        ]
          .map(csvSafeCell)
          .join(',')
      );
    });
    return new NextResponse('\uFEFF' + lines.join('\n'), {
      status: 200,
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="rapor-${slugify(cls.name)}.csv"`,
        'Cache-Control': 'no-store',
      },
    });
  }

  return NextResponse.json({ term, class: cls, weights: { attendance: 20, assignments: 30, exams: 50 }, rows });
}
