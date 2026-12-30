import { NextResponse } from 'next/server';
import { generateJoinCode, getDb, newId } from '@/lib/db';
import { requireRole, requireUser } from '@/lib/auth';
import { createClassSchema, formatZodError } from '@/lib/validation';

export async function GET() {
  const auth = await requireUser();
  if (auth.response) return auth.response;

  const db = getDb();
  const user = auth.user;

  if (user.role === 'teacher' || user.role === 'admin') {
    const sql = `
        SELECT c.*, u.name as teacher_name,
               (SELECT COUNT(*) FROM enrollments e WHERE e.class_id = c.id) as student_count,
               (SELECT COUNT(*) FROM modules m WHERE m.class_id = c.id) as module_count,
               (SELECT COUNT(*) FROM exams ex WHERE ex.class_id = c.id) as exam_count,
               (SELECT COUNT(*) FROM exams ex WHERE ex.class_id = c.id AND ex.status = 'live') as live_exam_count
        FROM classes c
        JOIN users u ON u.id = c.teacher_id
        ${user.role === 'teacher' ? 'WHERE c.teacher_id = ?' : ''}
        ORDER BY c.created_at DESC
      `;
    const rows = user.role === 'teacher' ? db.prepare(sql).all(user.id) : db.prepare(sql).all();
    return NextResponse.json({ classes: rows });
  }

  const rows = db
    .prepare(`
      SELECT c.*, u.name as teacher_name,
             (SELECT COUNT(*) FROM modules m WHERE m.class_id = c.id AND m.published = 1) as module_count,
             (SELECT COUNT(*) FROM module_progress mp
              JOIN modules m ON m.id = mp.module_id
              WHERE m.class_id = c.id AND m.published = 1 AND mp.student_id = ? AND mp.completed = 1) as completed_modules,
             (SELECT COUNT(*) FROM exams ex WHERE ex.class_id = c.id AND ex.status = 'live') as live_exam_count,
             (SELECT COUNT(*) FROM exams ex WHERE ex.class_id = c.id AND ex.status IN ('live', 'scheduled', 'closed')) as exam_count
      FROM enrollments e
      JOIN classes c ON c.id = e.class_id
      JOIN users u ON u.id = c.teacher_id
      WHERE e.student_id = ?
      ORDER BY e.joined_at DESC
    `)
    .all(user.id, user.id);

  return NextResponse.json({ classes: rows });
}

export async function POST(request: Request) {
  const auth = await requireRole('teacher');
  if (auth.response) return auth.response;

  try {
    const body = await request.json();
    const parsed = createClassSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: formatZodError(parsed.error) }, { status: 400 });
    }

    const db = getDb();
    const id = newId('cls');
    let joinCode = generateJoinCode(parsed.data.subject);
    while (db.prepare('SELECT id FROM classes WHERE join_code = ?').get(joinCode)) {
      joinCode = generateJoinCode(parsed.data.subject);
    }
    const activeTerm = db.prepare('SELECT id FROM academic_terms WHERE is_active = 1 LIMIT 1').get() as
      | { id: string }
      | undefined;

    db.prepare(`
      INSERT INTO classes (id, teacher_id, term_id, name, subject, grade_level, description, join_code, accent_tone, meeting_schedule, virtual_room_url)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      auth.user.id,
      activeTerm?.id || null,
      parsed.data.name,
      parsed.data.subject,
      parsed.data.grade_level,
      parsed.data.description,
      joinCode,
      parsed.data.accent_tone,
      parsed.data.meeting_schedule || '',
      parsed.data.virtual_room_url || ''
    );

    const created = db.prepare('SELECT * FROM classes WHERE id = ?').get(id);
    return NextResponse.json({ class: created }, { status: 201 });
  } catch (err) {
    console.error('Create class error:', err);
    return NextResponse.json({ error: 'Gagal membuat kelas baru.' }, { status: 500 });
  }
}
