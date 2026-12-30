import { z } from 'zod';

const optionalSafeUrl = z
  .string()
  .trim()
  .max(500)
  .optional()
  .default('')
  .refine(
    (v) => v === '' || v.startsWith('https://') || v.startsWith('http://'),
    'Tautan harus diawali https:// atau http://'
  );

export const loginSchema = z.object({
  email: z.string().trim().email('Masukkan alamat email yang valid.'),
  password: z.string().min(6, 'Kata sandi minimal 6 karakter.'),
});

export const registerSchema = z.object({
  name: z.string().trim().min(2, 'Nama lengkap minimal 2 karakter.').max(80),
  email: z.string().trim().email('Masukkan alamat email yang valid.').max(120),
  password: z.string().min(8, 'Kata sandi minimal 8 karakter.').max(100),
  role: z.enum(['teacher', 'student']),
  nisn_nip: z.string().trim().max(40).optional().default(''),
  bio: z.string().trim().max(300).optional().default(''),
});

export const profileUpdateSchema = z.object({
  name: z.string().trim().min(2, 'Nama minimal 2 karakter.').max(80).optional(),
  bio: z.string().trim().max(300).optional(),
  nisn_nip: z.string().trim().max(40).optional(),
  avatar_tone: z.enum(['teal', 'amber', 'rust', 'blue']).optional(),
  current_password: z.string().optional(),
  new_password: z.string().min(8, 'Kata sandi baru minimal 8 karakter.').max(100).optional(),
});

export const layoutItemSchema = z.object({
  id: z.string().min(1).max(40),
  x: z.number().int().min(0).max(11),
  y: z.number().int().min(0).max(50),
  w: z.number().int().min(2).max(12),
  h: z.number().int().min(1).max(10),
});

export const saveLayoutSchema = z.object({
  layout: z.array(layoutItemSchema).min(1).max(20),
});

export const createClassSchema = z.object({
  name: z.string().trim().min(3, 'Nama kelas minimal 3 karakter.').max(100),
  subject: z.string().trim().min(2, 'Mata pelajaran minimal 2 karakter.').max(50),
  grade_level: z.string().trim().min(1, 'Tingkat kelas wajib diisi.').max(30),
  description: z.string().trim().max(500).optional().default(''),
  accent_tone: z.enum(['teal', 'amber', 'rust', 'blue']).optional().default('teal'),
  meeting_schedule: z.string().trim().max(120).optional().default(''),
  virtual_room_url: optionalSafeUrl,
});

export const updateClassSchema = createClassSchema.partial();

export const joinClassSchema = z.object({
  join_code: z.string().trim().min(4, 'Masukkan kode kelas yang valid.').max(20),
});

export const createModuleSchema = z.object({
  title: z.string().trim().min(3, 'Judul materi minimal 3 karakter.').max(140),
  summary: z.string().trim().max(300).optional().default(''),
  content: z.string().trim().min(10, 'Isi materi minimal 10 karakter.').max(20000),
  resource_url: optionalSafeUrl,
  estimated_minutes: z.coerce.number().int().min(1).max(300).optional().default(15),
  published: z.boolean().optional().default(true),
  order_index: z.coerce.number().int().min(1).max(999).optional(),
});

export const updateModuleSchema = createModuleSchema.partial();

export const createExamSchema = z.object({
  class_id: z.string().min(1, 'Pilih kelas untuk ujian ini.'),
  title: z.string().trim().min(3, 'Judul ujian minimal 3 karakter.').max(140),
  description: z.string().trim().max(600).optional().default(''),
  duration_minutes: z.coerce.number().int().min(5, 'Durasi minimal 5 menit.').max(300),
  late_grace_seconds: z.coerce.number().int().min(0).max(300).optional().default(30),
  passing_score: z.coerce.number().int().min(1).max(100).optional().default(75),
  status: z.enum(['draft', 'scheduled', 'live', 'closed']).optional().default('draft'),
  scheduled_at: z.string().nullable().optional(),
  shuffle_questions: z.boolean().optional().default(false),
});

export const updateExamSchema = createExamSchema.partial();

export const createQuestionSchema = z
  .object({
    type: z.enum(['mcq', 'essay']),
    difficulty: z.enum(['Mudah', 'Sedang', 'Sulit']).optional().default('Sedang'),
    prompt: z.string().trim().min(5, 'Pertanyaan minimal 5 karakter.').max(2000),
    options: z.array(z.string().trim().max(500)).optional().default([]),
    correct_option: z.number().int().min(0).max(5).nullable().optional(),
    explanation: z.string().trim().max(1500).optional().default(''),
    points: z.coerce.number().int().min(1, 'Bobot minimal 1 poin.').max(100).default(20),
    approved: z.boolean().optional().default(false),
  })
  .superRefine((data, ctx) => {
    if (data.type === 'mcq') {
      const filled = data.options.filter((o) => o.trim().length > 0);
      if (filled.length < 2) {
        ctx.addIssue({
          code: 'custom',
          message: 'Soal pilihan ganda membutuhkan minimal 2 opsi jawaban.',
          path: ['options'],
        });
      }
      if (
        data.correct_option === null ||
        data.correct_option === undefined ||
        data.correct_option >= data.options.length
      ) {
        ctx.addIssue({
          code: 'custom',
          message: 'Pilih kunci jawaban yang valid untuk pilihan ganda.',
          path: ['correct_option'],
        });
      }
    }
  });

export const updateQuestionSchema = z.object({
  type: z.enum(['mcq', 'essay']).optional(),
  difficulty: z.enum(['Mudah', 'Sedang', 'Sulit']).optional(),
  prompt: z.string().trim().min(5).max(2000).optional(),
  options: z.array(z.string().trim().max(500)).optional(),
  correct_option: z.number().int().min(0).max(5).nullable().optional(),
  explanation: z.string().trim().max(1500).optional(),
  points: z.coerce.number().int().min(1).max(100).optional(),
  approved: z.boolean().optional(),
  order_index: z.coerce.number().int().min(1).max(999).optional(),
});

export const extendExamSchema = z.object({
  minutes: z.coerce.number().int().min(1).max(120).optional().default(10),
});

export const saveAnswerSchema = z.object({
  question_id: z.string().min(1),
  selected_option: z.number().int().min(0).max(5).nullable().optional(),
  essay_text: z.string().max(10000).optional(),
  flagged: z.boolean().optional(),
});

export const batchSaveAnswersSchema = z.object({
  answers: z.array(saveAnswerSchema).min(1).max(150),
});

export const submitExamSchema = z.object({
  answers: z.array(saveAnswerSchema).max(150).optional(),
  idempotency_key: z.string().trim().max(100).optional(),
});

export const proctorEventSchema = z.object({
  event_type: z.enum([
    'tab_switch',
    'window_blur',
    'copy_attempt',
    'teacher_warning',
    'dismissed',
    'ack_warning',
  ]),
  message: z.string().trim().max(400).optional().default(''),
  event_id: z.string().optional(),
});

export const gradeEssaySchema = z.object({
  question_id: z.string().min(1),
  points_awarded: z.coerce.number().min(0, 'Skor tidak boleh negatif.'),
  teacher_feedback: z.string().trim().max(1500).optional().default(''),
});

// Full-Online School LMS Validation Schemas
export const createAssignmentSchema = z.object({
  title: z.string().trim().min(3, 'Judul tugas minimal 3 karakter.').max(140),
  instructions: z.string().trim().min(5, 'Instruksi tugas minimal 5 karakter.').max(5000),
  attachment_url: optionalSafeUrl,
  max_score: z.coerce.number().int().min(10).max(100).optional().default(100),
  due_at: z.string().trim().nullable().optional(),
  allow_late: z.boolean().optional().default(true),
  status: z.enum(['draft', 'published', 'closed']).optional().default('published'),
});

export const submitAssignmentSchema = z.object({
  answer_text: z.string().trim().min(3, 'Tuliskan jawaban tugas Anda.').max(10000),
  attachment_url: optionalSafeUrl,
});

export const gradeAssignmentSchema = z.object({
  student_id: z.string().min(1),
  score: z.coerce.number().min(0, 'Skor minimal 0.').max(100, 'Skor maksimal 100.'),
  teacher_feedback: z.string().trim().max(1500).optional().default(''),
  status: z.enum(['graded', 'returned']).optional().default('graded'),
});

export const createAttendanceSessionSchema = z
  .object({
    title: z.string().trim().min(3, 'Judul sesi presensi minimal 3 karakter.').max(120),
    session_date: z.string().trim().min(4).max(30),
    require_face: z.boolean().optional().default(false),
    require_location: z.boolean().optional().default(false),
    target_lat: z.coerce.number().min(-90).max(90).nullable().optional(),
    target_lng: z.coerce.number().min(-180).max(180).nullable().optional(),
    radius_meters: z.coerce.number().int().min(20, 'Radius minimal 20 meter.').max(5000, 'Radius maksimal 5000 meter.').optional().default(150),
  })
  .superRefine((d, ctx) => {
    if (d.require_location) {
      if (d.target_lat === null || d.target_lat === undefined || d.target_lng === null || d.target_lng === undefined) {
        ctx.addIssue({
          code: 'custom',
          message: 'Tentukan koordinat lokasi (Latitude & Longitude) jika verifikasi lokasi diaktifkan.',
          path: ['target_lat'],
        });
      }
    }
  });

export const checkinAttendanceSchema = z.object({
  latitude: z.number().min(-90).max(90).nullable().optional(),
  longitude: z.number().min(-180).max(180).nullable().optional(),
  accuracy_meters: z.number().min(0).max(10000).nullable().optional(),
  face_detected: z.boolean().optional().default(false),
  face_photo_data: z.string().max(150_000).optional().default(''),
});

export const updateAttendanceSchema = z.object({
  action: z.enum(['close', 'reopen', 'mark']),
  student_id: z.string().optional(),
  status: z.enum(['hadir', 'izin', 'sakit', 'alpa']).optional(),
  note: z.string().trim().max(300).optional().default(''),
});

export const createAnnouncementSchema = z.object({
  title: z.string().trim().min(3, 'Judul pengumuman minimal 3 karakter.').max(140),
  body: z.string().trim().min(5, 'Isi pengumuman minimal 5 karakter.').max(4000),
  is_pinned: z.boolean().optional().default(false),
});

export const createDiscussionSchema = z.object({
  title: z.string().trim().min(3, 'Judul topik minimal 3 karakter.').max(140),
  body: z.string().trim().min(5, 'Isi pertanyaan/topik minimal 5 karakter.').max(4000),
  is_pinned: z.boolean().optional().default(false),
});

export const createReplySchema = z.object({
  body: z.string().trim().min(2, 'Balasan minimal 2 karakter.').max(3000),
});

export const createTermSchema = z.object({
  name: z.string().trim().min(4, 'Nama tahun ajaran wajib diisi.').max(80),
  semester: z.enum(['Ganjil', 'Genap']),
  start_date: z.string().trim().min(4),
  end_date: z.string().trim().min(4),
  is_active: z.boolean().optional().default(false),
});

export const updateTermSchema = z.object({
  id: z.string().min(1),
  is_active: z.boolean().optional(),
  name: z.string().trim().min(4).max(80).optional(),
});

export const adminCreateUserSchema = z.object({
  name: z.string().trim().min(2).max(80),
  email: z.string().trim().email().max(120),
  password: z.string().min(8).max(100),
  role: z.enum(['admin', 'teacher', 'student']),
  nisn_nip: z.string().trim().max(40).optional().default(''),
});

export const adminUpdateUserSchema = z.object({
  id: z.string().min(1),
  role: z.enum(['admin', 'teacher', 'student']).optional(),
  is_active: z.boolean().optional(),
  nisn_nip: z.string().trim().max(40).optional(),
});

export function formatZodError(error: z.ZodError): string {
  return error.issues[0]?.message || 'Data yang dikirim tidak valid.';
}
