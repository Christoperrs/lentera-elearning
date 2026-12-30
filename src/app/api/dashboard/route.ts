import { NextResponse } from 'next/server';
import { getDb, parseSqliteDate } from '@/lib/db';
import { requireUser } from '@/lib/auth';
import type {
  AvatarTone,
  AttemptStatus,
  BentoLayoutItem,
  ExamStatus,
  SmartInsight,
  StudentDashboardData,
  TeacherDashboardData,
} from '@/lib/types';

export async function GET() {
  const auth = await requireUser();
  if (auth.response) return auth.response;

  const db = getDb();
  const user = auth.user;

  const activeTerm =
    (db.prepare('SELECT id, name, semester FROM academic_terms WHERE is_active = 1 LIMIT 1').get() as
      | { id: string; name: string; semester: string }
      | undefined) || null;
  const schoolAnnouncements = db
    .prepare(`
      SELECT a.*, u.name as author_name, u.role as author_role
      FROM announcements a
      JOIN users u ON u.id = a.author_id
      WHERE a.class_id IS NULL
      ORDER BY a.is_pinned DESC, a.created_at DESC
      LIMIT 3
    `)
    .all() as TeacherDashboardData['schoolAnnouncements'];

  if (user.role === 'teacher') {
    const teacherId = user.id;

    const studentRow = db
      .prepare(`
        SELECT COUNT(DISTINCT e.student_id) as count
        FROM enrollments e
        JOIN classes c ON c.id = e.class_id
        WHERE c.teacher_id = ?
      `)
      .get(teacherId) as { count: number };

    const classRow = db
      .prepare('SELECT COUNT(*) as count FROM classes WHERE teacher_id = ?')
      .get(teacherId) as { count: number };

    const moduleRow = db
      .prepare(`
        SELECT COUNT(*) as count
        FROM modules m
        JOIN classes c ON c.id = m.class_id
        WHERE c.teacher_id = ? AND m.published = 1
      `)
      .get(teacherId) as { count: number };

    const examsCountRow = db
      .prepare('SELECT COUNT(*) as count FROM exams WHERE teacher_id = ?')
      .get(teacherId) as { count: number };

    const avgRow = db
      .prepare(`
        SELECT AVG(CASE WHEN a.max_score > 0 THEN (a.total_score * 100.0 / a.max_score) ELSE 0 END) as avg_pct
        FROM exam_attempts a
        JOIN exams ex ON ex.id = a.exam_id
        WHERE ex.teacher_id = ? AND a.status IN ('submitted', 'graded')
      `)
      .get(teacherId) as { avg_pct: number | null };

    const pendingEssayRow = db
      .prepare(`
        SELECT COUNT(*) as count
        FROM attempt_answers aa
        JOIN exam_attempts a ON a.id = aa.attempt_id
        JOIN questions q ON q.id = aa.question_id
        JOIN exams ex ON ex.id = a.exam_id
        WHERE ex.teacher_id = ?
          AND q.type = 'essay'
          AND a.status IN ('submitted', 'graded')
          AND aa.points_awarded IS NULL
      `)
      .get(teacherId) as { count: number };

    // Active Live Exam
    const liveRow = db
      .prepare(`
        SELECT ex.id, ex.title, ex.duration_minutes, ex.extra_minutes, ex.started_at, ex.class_id,
               c.name as class_name
        FROM exams ex
        JOIN classes c ON c.id = ex.class_id
        WHERE ex.teacher_id = ? AND ex.status = 'live'
        ORDER BY ex.started_at DESC
        LIMIT 1
      `)
      .get(teacherId) as
      | {
          id: string;
          title: string;
          duration_minutes: number;
          extra_minutes: number;
          started_at: string | null;
          class_id: string;
          class_name: string;
        }
      | undefined;

    let liveExam: TeacherDashboardData['liveExam'] = null;
    if (liveRow) {
      const enrolledRow = db
        .prepare('SELECT COUNT(*) as count FROM enrollments WHERE class_id = ?')
        .get(liveRow.class_id) as { count: number };
      const attemptRows = db
        .prepare(`
          SELECT a.status, a.proctor_status, u.id, u.name, u.avatar_tone
          FROM exam_attempts a
          JOIN users u ON u.id = a.student_id
          WHERE a.exam_id = ?
        `)
        .all(liveRow.id) as Array<{
        status: string;
        proctor_status: string;
        id: string;
        name: string;
        avatar_tone: AvatarTone;
      }>;

      const totalMinutes = liveRow.duration_minutes + liveRow.extra_minutes;
      const startedMs = parseSqliteDate(liveRow.started_at);
      const elapsedMinutes = Math.max(0, (Date.now() - startedMs) / 60_000);
      const remainingMinutes = Math.max(0, Math.round(totalMinutes - elapsedMinutes));
      const progressPercent = Math.min(100, Math.max(4, Math.round((elapsedMinutes / Math.max(1, totalMinutes)) * 100)));

      liveExam = {
        id: liveRow.id,
        title: liveRow.title,
        className: liveRow.class_name,
        enrolledCount: enrolledRow.count,
        writingCount: attemptRows.filter((r) => r.status === 'in_progress').length,
        finishedCount: attemptRows.filter((r) => r.status === 'submitted' || r.status === 'graded').length,
        flaggedCount: attemptRows.filter((r) => r.proctor_status === 'flagged').length,
        remainingMinutes,
        totalMinutes,
        progressPercent,
        participants: attemptRows.slice(0, 5).map((r) => ({
          id: r.id,
          name: r.name,
          avatar_tone: r.avatar_tone,
          status: r.status,
        })),
      };
    }

    // Recent Exams
    const examRows = db
      .prepare(`
        SELECT ex.id, ex.title, ex.status, ex.scheduled_at, ex.class_id, c.name as class_name,
               (SELECT COUNT(*) FROM enrollments e WHERE e.class_id = ex.class_id) as enrolled_count,
               (SELECT COUNT(*) FROM exam_attempts a WHERE a.exam_id = ex.id AND a.status IN ('submitted', 'graded')) as done_count,
               (SELECT AVG(CASE WHEN a.max_score > 0 THEN (a.total_score * 100.0 / a.max_score) ELSE 0 END)
                FROM exam_attempts a WHERE a.exam_id = ex.id AND a.status = 'graded') as graded_avg,
               (SELECT COUNT(*) FROM attempt_answers aa
                JOIN exam_attempts a ON a.id = aa.attempt_id
                JOIN questions q ON q.id = aa.question_id
                WHERE a.exam_id = ex.id AND q.type = 'essay' AND a.status IN ('submitted', 'graded') AND aa.points_awarded IS NULL) as pending_count
        FROM exams ex
        JOIN classes c ON c.id = ex.class_id
        WHERE ex.teacher_id = ?
        ORDER BY CASE ex.status WHEN 'live' THEN 0 WHEN 'scheduled' THEN 1 WHEN 'draft' THEN 2 ELSE 3 END, ex.created_at DESC
        LIMIT 8
      `)
      .all(teacherId) as Array<{
      id: string;
      title: string;
      status: ExamStatus;
      scheduled_at: string | null;
      class_id: string;
      class_name: string;
      enrolled_count: number;
      done_count: number;
      graded_avg: number | null;
      pending_count: number;
    }>;

    const recentExams = examRows.map((e) => {
      let averageLabel = 'Belum ada nilai';
      if (e.status === 'live') {
        averageLabel = `${e.done_count} selesai`;
      } else if (e.status === 'scheduled') {
        averageLabel = 'Belum dimulai';
      } else if (e.status === 'draft') {
        averageLabel = 'Masih disusun';
      } else if (e.pending_count > 0) {
        averageLabel = `${e.pending_count} esai perlu nilai`;
      } else if (e.graded_avg !== null) {
        averageLabel = `${Math.round(e.graded_avg)}%`;
      }
      return {
        id: e.id,
        title: e.title,
        className: e.class_name,
        studentCount: e.enrolled_count,
        averageLabel,
        status: e.status,
        scheduledAt: e.scheduled_at,
        pendingCount: e.pending_count,
      };
    });

    // Score distribution across all graded/submitted attempts
    const scoreRows = db
      .prepare(`
        SELECT CASE WHEN a.max_score > 0 THEN (a.total_score * 100.0 / a.max_score) ELSE 0 END as pct
        FROM exam_attempts a
        JOIN exams ex ON ex.id = a.exam_id
        WHERE ex.teacher_id = ? AND a.status IN ('submitted', 'graded')
      `)
      .all(teacherId) as Array<{ pct: number }>;

    const buckets = [
      { label: '0–49', min: 0, max: 49.99, count: 0 },
      { label: '50–59', min: 50, max: 59.99, count: 0 },
      { label: '60–69', min: 60, max: 69.99, count: 0 },
      { label: '70–79', min: 70, max: 79.99, count: 0 },
      { label: '80–89', min: 80, max: 89.99, count: 0 },
      { label: '90–100', min: 90, max: 100.01, count: 0 },
    ];
    scoreRows.forEach(({ pct }) => {
      const b = buckets.find((bucket) => pct >= bucket.min && pct <= bucket.max);
      if (b) b.count += 1;
    });

    // Top students
    const topStudents = db
      .prepare(`
        SELECT u.id, u.name, u.avatar_tone,
               COUNT(a.id) as attempts,
               AVG(CASE WHEN a.max_score > 0 THEN (a.total_score * 100.0 / a.max_score) ELSE 0 END) as avg_pct,
               (SELECT c.grade_level FROM enrollments e JOIN classes c ON c.id = e.class_id WHERE e.student_id = u.id LIMIT 1) as class_name
        FROM exam_attempts a
        JOIN exams ex ON ex.id = a.exam_id
        JOIN users u ON u.id = a.student_id
        WHERE ex.teacher_id = ? AND a.status IN ('submitted', 'graded')
        GROUP BY u.id
        ORDER BY avg_pct DESC
        LIMIT 5
      `)
      .all(teacherId) as Array<{
      id: string;
      name: string;
      avatar_tone: AvatarTone;
      attempts: number;
      avg_pct: number;
      class_name: string | null;
    }>;

    // Module progress per class
    const classProgressRows = db
      .prepare(`
        SELECT c.id as class_id, c.name as class_name,
               (SELECT COUNT(*) FROM modules m WHERE m.class_id = c.id AND m.published = 1) as mod_count,
               (SELECT COUNT(*) FROM enrollments e WHERE e.class_id = c.id) as stu_count,
               (SELECT COUNT(*) FROM module_progress mp
                JOIN modules m ON m.id = mp.module_id
                WHERE m.class_id = c.id AND m.published = 1 AND mp.completed = 1) as completed_slots
        FROM classes c
        WHERE c.teacher_id = ?
        ORDER BY c.created_at ASC
      `)
      .all(teacherId) as Array<{
      class_id: string;
      class_name: string;
      mod_count: number;
      stu_count: number;
      completed_slots: number;
    }>;

    const moduleProgress = classProgressRows.map((row) => {
      const totalSlots = row.mod_count * row.stu_count;
      return {
        classId: row.class_id,
        className: row.class_name,
        completedSlots: row.completed_slots,
        totalSlots,
        percent: totalSlots > 0 ? Math.round((row.completed_slots / totalSlots) * 100) : 0,
      };
    });

    // Flagged Snapshot
    const flaggedRow = db
      .prepare(`
        SELECT a.id as attempt_id, a.exam_id, u.name as student_name, u.avatar_tone,
               (SELECT COUNT(*) FROM proctor_events pe WHERE pe.attempt_id = a.id AND pe.event_type NOT IN ('teacher_warning', 'dismissed', 'ack_warning')) as event_count,
               (SELECT pe.message FROM proctor_events pe WHERE pe.attempt_id = a.id ORDER BY pe.created_at DESC LIMIT 1) as last_message
        FROM exam_attempts a
        JOIN exams ex ON ex.id = a.exam_id
        JOIN users u ON u.id = a.student_id
        WHERE ex.teacher_id = ? AND a.proctor_status = 'flagged'
        ORDER BY a.last_active_at DESC
        LIMIT 1
      `)
      .get(teacherId) as
      | {
          attempt_id: string;
          exam_id: string;
          student_name: string;
          avatar_tone: AvatarTone;
          event_count: number;
          last_message: string | null;
        }
      | undefined;

    // Dynamic Smart Insights
    const insights: SmartInsight[] = [];
    if (pendingEssayRow.count > 0) {
      insights.push({
        id: 'pending-essays',
        title: `${pendingEssayRow.count} jawaban esai menunggu koreksi`,
        description: 'Segera beri skor dan umpan balik agar nilai akhir siswa segera terbit.',
        tone: 'amber',
        href: '/grading',
        cta: 'Koreksi sekarang',
      });
    }
    if (flaggedRow) {
      insights.push({
        id: 'proctor-alert',
        title: `${flaggedRow.student_name} perlu perhatian pengawas`,
        description: flaggedRow.last_message || 'Terdeteksi aktivitas perpindahan fokus saat ujian live.',
        tone: 'rust',
        href: '/live',
        cta: 'Tinjau live',
      });
    }

    const hardestQ = db
      .prepare(`
        SELECT q.prompt, ex.title as exam_title,
               COUNT(*) as total,
               SUM(CASE WHEN aa.is_correct = 0 THEN 1 ELSE 0 END) as wrong_count
        FROM attempt_answers aa
        JOIN questions q ON q.id = aa.question_id
        JOIN exams ex ON ex.id = q.exam_id
        WHERE ex.teacher_id = ? AND q.type = 'mcq' AND aa.is_correct IS NOT NULL
        GROUP BY q.id
        HAVING total >= 2 AND wrong_count > 0
        ORDER BY (wrong_count * 1.0 / total) DESC
        LIMIT 1
      `)
      .get(teacherId) as { prompt: string; exam_title: string; total: number; wrong_count: number } | undefined;

    if (hardestQ) {
      const pct = Math.round((hardestQ.wrong_count / hardestQ.total) * 100);
      insights.push({
        id: 'hard-question',
        title: `${pct}% siswa keliru pada 1 soal ${hardestQ.exam_title}`,
        description: hardestQ.prompt.slice(0, 88) + (hardestQ.prompt.length > 88 ? '…' : ''),
        tone: 'blue',
        href: '/grading?tab=analytics',
        cta: 'Analisis butir',
      });
    }

    const draftRow = db
      .prepare("SELECT id, title FROM exams WHERE teacher_id = ? AND status = 'draft' LIMIT 1")
      .get(teacherId) as { id: string; title: string } | undefined;
    if (draftRow) {
      insights.push({
        id: 'draft-exam',
        title: `Draf siap dilengkapi: ${draftRow.title}`,
        description: 'Tambahkan soal pilihan ganda atau esai lalu jadwalkan untuk kelas.',
        tone: 'teal',
        href: `/exams/${draftRow.id}/edit`,
        cta: 'Lanjutkan susun',
      });
    }

    const layoutRow = db
      .prepare('SELECT layout_json FROM dashboard_layouts WHERE user_id = ?')
      .get(teacherId) as { layout_json: string } | undefined;
    let layout: BentoLayoutItem[] | null = null;
    if (layoutRow) {
      try {
        layout = JSON.parse(layoutRow.layout_json);
      } catch {
        layout = null;
      }
    }

    const data: TeacherDashboardData = {
      role: 'teacher',
      user,
      activeTerm,
      schoolAnnouncements,
      stats: {
        totalStudents: studentRow.count,
        totalClasses: classRow.count,
        totalModules: moduleRow.count,
        averageScore: avgRow.avg_pct ? Math.round(avgRow.avg_pct) : 0,
        pendingEssays: pendingEssayRow.count,
        examsThisMonth: examsCountRow.count,
      },
      liveExam,
      recentExams,
      insights,
      scoreDistribution: buckets.map((b) => ({ label: b.label, count: b.count })),
      topStudents: topStudents.map((s) => ({
        id: s.id,
        name: s.name,
        avatar_tone: s.avatar_tone,
        className: s.class_name || 'Kelas',
        averageScore: Math.round(s.avg_pct),
        attempts: s.attempts,
      })),
      moduleProgress,
      flaggedSnapshot: flaggedRow
        ? {
            attemptId: flaggedRow.attempt_id,
            examId: flaggedRow.exam_id,
            studentName: flaggedRow.student_name,
            avatar_tone: flaggedRow.avatar_tone,
            eventCount: flaggedRow.event_count,
            lastMessage: flaggedRow.last_message || 'Perlu verifikasi pengawas',
          }
        : null,
      layout,
    };

    return NextResponse.json(data);
  }

  // Student dashboard
  const studentId = user.id;
  const classRows = db
    .prepare(`
      SELECT c.id, c.name, c.subject, c.grade_level, c.join_code, c.accent_tone,
             u.name as teacher_name,
             (SELECT COUNT(*) FROM modules m WHERE m.class_id = c.id AND m.published = 1) as total_modules,
             (SELECT COUNT(*) FROM module_progress mp
              JOIN modules m ON m.id = mp.module_id
              WHERE m.class_id = c.id AND m.published = 1 AND mp.student_id = ? AND mp.completed = 1) as completed_modules
      FROM enrollments e
      JOIN classes c ON c.id = e.class_id
      JOIN users u ON u.id = c.teacher_id
      WHERE e.student_id = ?
      ORDER BY e.joined_at DESC
    `)
    .all(studentId, studentId) as Array<{
    id: string;
    name: string;
    subject: string;
    grade_level: string;
    join_code: string;
    accent_tone: AvatarTone;
    teacher_name: string;
    total_modules: number;
    completed_modules: number;
  }>;

  const liveExamRows = db
    .prepare(`
      SELECT ex.id, ex.title, ex.duration_minutes, ex.extra_minutes, ex.started_at, c.name as class_name,
             a.id as attempt_id, a.status as attempt_status
      FROM enrollments e
      JOIN exams ex ON ex.class_id = e.class_id
      JOIN classes c ON c.id = ex.class_id
      LEFT JOIN exam_attempts a ON a.exam_id = ex.id AND a.student_id = ?
      WHERE e.student_id = ? AND ex.status = 'live'
      ORDER BY ex.started_at DESC
    `)
    .all(studentId, studentId) as Array<{
    id: string;
    title: string;
    duration_minutes: number;
    extra_minutes: number;
    started_at: string | null;
    class_name: string;
    attempt_id: string | null;
    attempt_status: AttemptStatus | null;
  }>;

  const upcomingRows = db
    .prepare(`
      SELECT ex.id, ex.title, ex.duration_minutes, ex.scheduled_at, c.name as class_name
      FROM enrollments e
      JOIN exams ex ON ex.class_id = e.class_id
      JOIN classes c ON c.id = ex.class_id
      WHERE e.student_id = ? AND ex.status = 'scheduled'
      ORDER BY ex.scheduled_at ASC
      LIMIT 6
    `)
    .all(studentId) as Array<{
    id: string;
    title: string;
    duration_minutes: number;
    scheduled_at: string | null;
    class_name: string;
  }>;

  const resultRows = db
    .prepare(`
      SELECT a.id as attempt_id, a.exam_id, ex.title as exam_title, c.name as class_name,
             a.status, a.total_score, a.max_score, ex.passing_score, a.submitted_at
      FROM exam_attempts a
      JOIN exams ex ON ex.id = a.exam_id
      JOIN classes c ON c.id = ex.class_id
      WHERE a.student_id = ? AND a.status IN ('submitted', 'graded')
      ORDER BY a.submitted_at DESC
      LIMIT 8
    `)
    .all(studentId) as Array<{
    attempt_id: string;
    exam_id: string;
    exam_title: string;
    class_name: string;
    status: AttemptStatus;
    total_score: number;
    max_score: number;
    passing_score: number;
    submitted_at: string | null;
  }>;

  const completedModules = classRows.reduce((sum, c) => sum + c.completed_modules, 0);
  const totalModules = classRows.reduce((sum, c) => sum + c.total_modules, 0);
  const avgPct =
    resultRows.length > 0
      ? Math.round(
          resultRows.reduce((sum, r) => sum + (r.max_score > 0 ? (r.total_score / r.max_score) * 100 : 0), 0) /
            resultRows.length
        )
      : 0;

  const pendingAssignmentsRow = db
    .prepare(`
      SELECT COUNT(*) as c
      FROM assignments a
      JOIN enrollments e ON e.class_id = a.class_id
      LEFT JOIN assignment_submissions s ON s.assignment_id = a.id AND s.student_id = ?
      WHERE e.student_id = ? AND a.status = 'published' AND s.id IS NULL
    `)
    .get(studentId, studentId) as { c: number };

  const openAttendanceRow = db
    .prepare(`
      SELECT COUNT(*) as c
      FROM attendance_sessions att
      JOIN enrollments e ON e.class_id = att.class_id
      LEFT JOIN attendance_records r ON r.session_id = att.id AND r.student_id = ?
      WHERE e.student_id = ? AND att.status = 'open' AND r.id IS NULL
    `)
    .get(studentId, studentId) as { c: number };

  const studentData: StudentDashboardData = {
    role: 'student',
    user,
    activeTerm,
    schoolAnnouncements,
    stats: {
      enrolledClasses: classRows.length,
      completedModules,
      totalModules,
      averageScore: avgPct,
      examsTaken: resultRows.length,
      pendingAssignments: pendingAssignmentsRow.c,
      openAttendance: openAttendanceRow.c,
    },
    liveExams: liveExamRows.map((row) => {
      const totalMin = row.duration_minutes + row.extra_minutes;
      const elapsedMin = Math.max(0, (Date.now() - parseSqliteDate(row.started_at)) / 60_000);
      return {
        id: row.id,
        title: row.title,
        className: row.class_name,
        durationMinutes: totalMin,
        remainingMinutes: Math.max(0, Math.round(totalMin - elapsedMin)),
        attemptStatus: row.attempt_status,
        attemptId: row.attempt_id,
      };
    }),
    upcomingExams: upcomingRows.map((r) => ({
      id: r.id,
      title: r.title,
      className: r.class_name,
      durationMinutes: r.duration_minutes,
      scheduledAt: r.scheduled_at,
    })),
    classes: classRows.map((c) => ({
      id: c.id,
      name: c.name,
      subject: c.subject,
      grade_level: c.grade_level,
      join_code: c.join_code,
      accent_tone: c.accent_tone,
      teacherName: c.teacher_name,
      completedModules: c.completed_modules,
      totalModules: c.total_modules,
      percent: c.total_modules > 0 ? Math.round((c.completed_modules / c.total_modules) * 100) : 0,
    })),
    recentResults: resultRows.map((r) => ({
      attemptId: r.attempt_id,
      examId: r.exam_id,
      examTitle: r.exam_title,
      className: r.class_name,
      status: r.status,
      totalScore: r.total_score,
      maxScore: r.max_score,
      percent: r.max_score > 0 ? Math.round((r.total_score / r.max_score) * 100) : 0,
      passingScore: r.passing_score,
      submittedAt: r.submitted_at,
    })),
  };

  return NextResponse.json(studentData);
}
