import { NextResponse } from 'next/server';
import { getDb, newId } from '@/lib/db';
import { requireRole } from '@/lib/auth';
import { assertSameOrigin, logAudit } from '@/lib/security';
import { calculateDistanceMeters, formatDistance, isSafeFaceDataUrl, isValidCoord } from '@/lib/geo';
import { checkinAttendanceSchema, formatZodError } from '@/lib/validation';

interface SessionRow {
  id: string;
  class_id: string;
  status: string;
  require_face: number;
  require_location: number;
  target_lat: number | null;
  target_lng: number | null;
  radius_meters: number;
}

export async function POST(request: Request, context: { params: Promise<{ sessionId: string }> }) {
  const csrfErr = assertSameOrigin(request);
  if (csrfErr) return csrfErr;

  const auth = await requireRole('student');
  if (auth.response) return auth.response;

  const { sessionId } = await context.params;
  const db = getDb();
  const ses = db
    .prepare(
      `SELECT id, class_id, status, require_face, require_location, target_lat, target_lng, radius_meters
       FROM attendance_sessions
       WHERE id = ?`
    )
    .get(sessionId) as SessionRow | undefined;

  if (!ses) return NextResponse.json({ error: 'Sesi presensi tidak ditemukan.' }, { status: 404 });
  if (ses.status !== 'open') {
    return NextResponse.json({ error: 'Sesi presensi sudah ditutup.' }, { status: 400 });
  }

  const enr = db
    .prepare('SELECT id FROM enrollments WHERE class_id = ? AND student_id = ?')
    .get(ses.class_id, auth.user.id);
  if (!enr) return NextResponse.json({ error: 'Anda belum terdaftar di kelas ini.' }, { status: 403 });

  let rawBody: unknown = {};
  try {
    const text = await request.text();
    if (text.trim()) rawBody = JSON.parse(text);
  } catch {
    return NextResponse.json({ error: 'Format payload JSON tidak valid.' }, { status: 400 });
  }

  const parsed = checkinAttendanceSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json({ error: formatZodError(parsed.error) }, { status: 400 });
  }

  const { latitude, longitude, accuracy_meters, face_detected, face_photo_data } = parsed.data;
  const needFace = ses.require_face === 1;
  const needLoc = ses.require_location === 1;

  // 1. Validate Face Verification if required
  let faceVerified = 0;
  let storedPhoto = '';
  if (face_photo_data) {
    if (!isSafeFaceDataUrl(face_photo_data)) {
      return NextResponse.json(
        { error: 'Format foto wajah tidak valid (wajib JPEG/WebP terkompresi maksimal ~110 KB).' },
        { status: 400 }
      );
    }
    storedPhoto = face_photo_data;
  }

  if (needFace) {
    if (!storedPhoto) {
      return NextResponse.json(
        { error: 'Sesi ini mewajibkan foto verifikasi wajah dari kamera.' },
        { status: 400 }
      );
    }
    if (!face_detected) {
      return NextResponse.json(
        { error: 'Wajah tidak terdeteksi di kamera. Pastikan pencahayaan cukup dan wajah berada di dalam bingkai.' },
        { status: 400 }
      );
    }
    faceVerified = 1;
  } else if (storedPhoto && face_detected) {
    faceVerified = 1;
  }

  // 2. Validate GPS Geofencing if required
  let distMeters: number | null = null;
  let locStatus = '';
  const hasCoords = isValidCoord(latitude, longitude);
  const validLat = hasCoords ? (latitude as number) : null;
  const validLng = hasCoords ? (longitude as number) : null;

  if (needLoc) {
    if (!isValidCoord(ses.target_lat, ses.target_lng)) {
      return NextResponse.json(
        { error: 'Koordinat lokasi sesi presensi belum diatur oleh guru.' },
        { status: 400 }
      );
    }
    if (validLat === null || validLng === null) {
      return NextResponse.json(
        { error: 'Sesi ini mewajibkan lokasi GPS. Izinkan akses lokasi di browser Anda lalu coba lagi.' },
        { status: 400 }
      );
    }
    distMeters = calculateDistanceMeters(validLat, validLng, ses.target_lat as number, ses.target_lng as number);
    const maxRadius = ses.radius_meters > 0 ? ses.radius_meters : 150;
    if (distMeters > maxRadius) {
      return NextResponse.json(
        {
          error: `Lokasi Anda berada di luar radius presensi (${formatDistance(distMeters)} dari titik sekolah, batas maksimal ${maxRadius} m).`,
          distance_meters: distMeters,
          radius_meters: maxRadius,
        },
        { status: 400 }
      );
    }
    locStatus = 'in_range';
  } else if (validLat !== null && validLng !== null && isValidCoord(ses.target_lat, ses.target_lng)) {
    distMeters = calculateDistanceMeters(validLat, validLng, ses.target_lat as number, ses.target_lng as number);
    locStatus = distMeters <= (ses.radius_meters || 150) ? 'in_range' : 'out_of_range';
  }

  // 3. Determine verification method & note
  let verificationMethod = 'online';
  let note = 'Presensi mandiri online';
  if (needFace && needLoc) {
    verificationMethod = 'face_geo';
    note = `Terverifikasi wajah & lokasi (${formatDistance(distMeters)})`;
  } else if (needFace) {
    verificationMethod = 'face';
    note = 'Terverifikasi wajah (kamera)';
  } else if (needLoc) {
    verificationMethod = 'geo';
    note = `Terverifikasi lokasi (${formatDistance(distMeters)})`;
  }

  db.prepare(`
    INSERT INTO attendance_records (
      id, session_id, student_id, status, note,
      latitude, longitude, accuracy_meters, distance_meters,
      face_verified, face_photo_data, verification_method, location_status, checked_in_at
    )
    VALUES (?, ?, ?, 'hadir', ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
    ON CONFLICT(session_id, student_id) DO UPDATE SET
      status = 'hadir',
      note = excluded.note,
      latitude = excluded.latitude,
      longitude = excluded.longitude,
      accuracy_meters = excluded.accuracy_meters,
      distance_meters = excluded.distance_meters,
      face_verified = excluded.face_verified,
      face_photo_data = excluded.face_photo_data,
      verification_method = excluded.verification_method,
      location_status = excluded.location_status,
      checked_in_at = datetime('now')
  `).run(
    newId('ar'),
    sessionId,
    auth.user.id,
    note,
    hasCoords ? latitude : null,
    hasCoords ? longitude : null,
    typeof accuracy_meters === 'number' ? Math.round(accuracy_meters) : null,
    distMeters,
    faceVerified,
    storedPhoto,
    verificationMethod,
    locStatus
  );

  logAudit(auth.user.id, 'attendance.checkin', 'attendance_session', sessionId, request, {
    verification_method: verificationMethod,
    face_verified: Boolean(faceVerified),
    distance_meters: distMeters,
    accuracy_meters: typeof accuracy_meters === 'number' ? Math.round(accuracy_meters) : null,
    location_status: locStatus,
  });

  return NextResponse.json({
    ok: true,
    status: 'hadir',
    verification_method: verificationMethod,
    face_verified: Boolean(faceVerified),
    distance_meters: distMeters,
    location_status: locStatus,
  });
}
