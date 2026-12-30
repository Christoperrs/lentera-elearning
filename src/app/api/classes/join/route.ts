import { NextResponse } from 'next/server';
import { getDb, newId } from '@/lib/db';
import { requireRole } from '@/lib/auth';
import { formatZodError, joinClassSchema } from '@/lib/validation';

export async function POST(request: Request) {
  const auth = await requireRole('student');
  if (auth.response) return auth.response;

  try {
    const body = await request.json();
    const parsed = joinClassSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: formatZodError(parsed.error) }, { status: 400 });
    }

    const db = getDb();
    const code = parsed.data.join_code.toUpperCase();
    const cls = db
      .prepare('SELECT id, name, subject, grade_level, join_code FROM classes WHERE UPPER(join_code) = ?')
      .get(code) as { id: string; name: string; subject: string; grade_level: string; join_code: string } | undefined;

    if (!cls) {
      return NextResponse.json({ error: `Kode kelas "${code}" tidak ditemukan.` }, { status: 404 });
    }

    const existing = db
      .prepare('SELECT id FROM enrollments WHERE class_id = ? AND student_id = ?')
      .get(cls.id, auth.user.id);

    if (existing) {
      return NextResponse.json({ class: cls, alreadyJoined: true });
    }

    db.prepare('INSERT INTO enrollments (id, class_id, student_id) VALUES (?, ?, ?)').run(
      newId('enr'),
      cls.id,
      auth.user.id
    );

    return NextResponse.json({ class: cls, alreadyJoined: false }, { status: 201 });
  } catch (err) {
    console.error('Join class error:', err);
    return NextResponse.json({ error: 'Gagal bergabung ke kelas.' }, { status: 500 });
  }
}
