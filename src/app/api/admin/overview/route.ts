import { NextResponse } from 'next/server';
import { getDb, getDbStats } from '@/lib/db';
import { requireRole } from '@/lib/auth';

export async function GET() {
  const auth = await requireRole('admin');
  if (auth.response) return auth.response;

  const db = getDb();
  const dbStats = getDbStats();

  const counts = {
    admins: (db.prepare("SELECT COUNT(*) as c FROM users WHERE role = 'admin'").get() as { c: number }).c,
    teachers: (db.prepare("SELECT COUNT(*) as c FROM users WHERE role = 'teacher'").get() as { c: number }).c,
    students: (db.prepare("SELECT COUNT(*) as c FROM users WHERE role = 'student'").get() as { c: number }).c,
    activeUsers: (db.prepare('SELECT COUNT(*) as c FROM users WHERE is_active = 1').get() as { c: number }).c,
    classes: (db.prepare('SELECT COUNT(*) as c FROM classes').get() as { c: number }).c,
    modules: (db.prepare('SELECT COUNT(*) as c FROM modules').get() as { c: number }).c,
    assignments: (db.prepare('SELECT COUNT(*) as c FROM assignments').get() as { c: number }).c,
    exams: (db.prepare('SELECT COUNT(*) as c FROM exams').get() as { c: number }).c,
    liveExams: (db.prepare("SELECT COUNT(*) as c FROM exams WHERE status = 'live'").get() as { c: number }).c,
    attempts: (db.prepare('SELECT COUNT(*) as c FROM exam_attempts').get() as { c: number }).c,
  };

  const activeTerm = db.prepare('SELECT * FROM academic_terms WHERE is_active = 1 LIMIT 1').get() || null;

  const announcements = db
    .prepare(`
      SELECT a.*, u.name as author_name, u.role as author_role
      FROM announcements a
      JOIN users u ON u.id = a.author_id
      WHERE a.class_id IS NULL
      ORDER BY a.is_pinned DESC, a.created_at DESC
    `)
    .all();

  const auditLogs = db
    .prepare(`
      SELECT l.*, u.name as user_name, u.email as user_email
      FROM audit_logs l
      LEFT JOIN users u ON u.id = l.user_id
      ORDER BY l.created_at DESC
      LIMIT 40
    `)
    .all();

  return NextResponse.json({ counts, dbStats, activeTerm, announcements, auditLogs });
}
