import { NextResponse } from 'next/server';
import { getDb, newId } from '@/lib/db';
import { requireRoles, requireUser } from '@/lib/auth';
import { assertSameOrigin } from '@/lib/security';
import { createAttendanceSessionSchema, formatZodError } from '@/lib/validation';

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await requireUser();
  if (auth.response) return auth.response;

  const { id } = await context.params;
  const db = getDb();
  const cls = db.prepare('SELECT id, teacher_id FROM classes WHERE id = ?').get(id) as
    | { id: string; teacher_id: string }
    | undefined;
  if (!cls) return NextResponse.json({ error: 'Kelas tidak ditemukan.' }, { status: 404 });

  const isManager = auth.user.role === 'admin' || (auth.user.role === 'teacher' && cls.teacher_id === auth.user.id);
  if (!isManager) {
    const enr = db.prepare('SELECT id FROM enrollments WHERE class_id = ? AND student_id = ?').get(id, auth.user.id);
    if (!enr) return NextResponse.json({ error: 'Akses ditolak.' }, { status: 403 });
  }

  const sessions = db
    .prepare(`
      SELECT s.*,
             (SELECT COUNT(*) FROM attendance_records r WHERE r.session_id = s.id AND r.status = 'hadir') as hadir_count,
             (SELECT COUNT(*) FROM attendance_records r WHERE r.session_id = s.id) as total_recorded,
             (SELECT COUNT(*) FROM enrollments e WHERE e.class_id = s.class_id) as enrolled_count
      FROM attendance_sessions s
      WHERE s.class_id = ?
      ORDER BY s.session_date DESC, s.opened_at DESC
    `)
    .all(id) as Array<Record<string, unknown>>;

  if (isManager) {
    const allRecords = db
      .prepare(`
        SELECT r.*, u.name as student_name, u.avatar_tone
        FROM attendance_records r
        JOIN attendance_sessions s ON s.id = r.session_id
        JOIN users u ON u.id = r.student_id
        WHERE s.class_id = ?
      `)
      .all(id) as Array<Record<string, unknown>>;

    const bySession = new Map<string, Array<Record<string, unknown>>>();
    for (const rec of allRecords) {
      const k = String(rec.session_id);
      const arr = bySession.get(k);
      if (arr) arr.push(rec);
      else bySession.set(k, [rec]);
    }

    return NextResponse.json({
      sessions: sessions.map((s) => ({ ...s, records: bySession.get(String(s.id)) || [] })),
    });
  }

  const myRecords = db
    .prepare(`
      SELECT r.session_id, r.status, r.note, r.checked_in_at,
             r.distance_meters, r.accuracy_meters, r.face_verified,
             r.verification_method, r.location_status
      FROM attendance_records r
      JOIN attendance_sessions s ON s.id = r.session_id
      WHERE s.class_id = ? AND r.student_id = ?
    `)
    .all(id, auth.user.id) as Array<Record<string, unknown>>;
  const myMap = new Map(myRecords.map((r) => [String(r.session_id), r]));

  return NextResponse.json({
    sessions: sessions.map((s) => ({ ...s, my_record: myMap.get(String(s.id)) || null })),
  });
}

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const csrfErr = assertSameOrigin(request);
  if (csrfErr) return csrfErr;

  const auth = await requireRoles(['teacher', 'admin']);
  if (auth.response) return auth.response;

  const { id } = await context.params;
  const db = getDb();
  const cls = db.prepare('SELECT id, teacher_id FROM classes WHERE id = ?').get(id) as
    | { id: string; teacher_id: string }
    | undefined;
  if (!cls) return NextResponse.json({ error: 'Kelas tidak ditemukan.' }, { status: 404 });
  if (auth.user.role === 'teacher' && cls.teacher_id !== auth.user.id) {
    return NextResponse.json({ error: 'Akses ditolak.' }, { status: 403 });
  }

  try {
    const body = await request.json();
    const parsed = createAttendanceSessionSchema.safeParse(body);
    if (!parsed.success) return NextResponse.json({ error: formatZodError(parsed.error) }, { status: 400 });

    const {
      title,
      session_date,
      require_face,
      require_location,
      target_lat,
      target_lng,
      radius_meters,
    } = parsed.data;

    const sesId = newId('att_ses');
    db.prepare(`
      INSERT INTO attendance_sessions (
        id, class_id, teacher_id, title, session_date, status,
        require_face, require_location, target_lat, target_lng, radius_meters, opened_at
      )
      VALUES (?, ?, ?, ?, ?, 'open', ?, ?, ?, ?, ?, datetime('now'))
    `).run(
      sesId,
      id,
      auth.user.id,
      title,
      session_date,
      require_face ? 1 : 0,
      require_location ? 1 : 0,
      require_location ? (target_lat ?? null) : null,
      require_location ? (target_lng ?? null) : null,
      radius_meters ?? 150
    );

    const created = db.prepare('SELECT * FROM attendance_sessions WHERE id = ?').get(sesId);
    return NextResponse.json({ session: created }, { status: 201 });
  } catch (err) {
    console.error('Create attendance session error:', err);
    return NextResponse.json({ error: 'Gagal membuka sesi presensi.' }, { status: 500 });
  }
}
