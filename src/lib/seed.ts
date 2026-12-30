import Database from 'better-sqlite3';
import bcrypt from 'bcryptjs';

export function seedDatabase(db: Database.Database) {
  const userCount = db.prepare('SELECT COUNT(*) as count FROM users').get() as { count: number };
  if (userCount.count > 0) return;

  const insertUser = db.prepare(`
    INSERT INTO users (id, name, email, password_hash, role, nisn_nip, bio, avatar_tone, is_active, token_version)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, 1)
  `);

  const insertTerm = db.prepare(`
    INSERT INTO academic_terms (id, name, semester, start_date, end_date, is_active)
    VALUES (?, ?, ?, ?, ?, ?)
  `);

  const insertClass = db.prepare(`
    INSERT INTO classes (id, teacher_id, term_id, name, subject, grade_level, description, join_code, accent_tone, meeting_schedule, virtual_room_url)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const insertSchedule = db.prepare(`
    INSERT INTO class_schedules (id, class_id, day_of_week, start_time, end_time, topic, meeting_url)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);

  const insertEnrollment = db.prepare(`
    INSERT INTO enrollments (id, class_id, student_id) VALUES (?, ?, ?)
  `);

  const insertModule = db.prepare(`
    INSERT INTO modules (id, class_id, title, summary, content, resource_url, estimated_minutes, order_index, published)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const insertProgress = db.prepare(`
    INSERT INTO module_progress (id, module_id, student_id, completed, completed_at)
    VALUES (?, ?, ?, ?, ?)
  `);

  const insertAssignment = db.prepare(`
    INSERT INTO assignments (id, class_id, teacher_id, title, instructions, attachment_url, max_score, due_at, allow_late, status)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const insertSubmission = db.prepare(`
    INSERT INTO assignment_submissions (id, assignment_id, student_id, answer_text, attachment_url, status, score, teacher_feedback, submitted_at, graded_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const insertAttendanceSession = db.prepare(`
    INSERT INTO attendance_sessions (
      id, class_id, teacher_id, title, session_date, status,
      require_face, require_location, target_lat, target_lng, radius_meters,
      opened_at, closed_at
    )
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const insertAttendanceRecord = db.prepare(`
    INSERT INTO attendance_records (id, session_id, student_id, status, note, checked_in_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `);

  const insertAnnouncement = db.prepare(`
    INSERT INTO announcements (id, class_id, author_id, title, body, is_pinned, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);

  const insertTopic = db.prepare(`
    INSERT INTO discussion_topics (id, class_id, author_id, title, body, is_pinned, is_locked, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const insertReply = db.prepare(`
    INSERT INTO discussion_replies (id, topic_id, author_id, body, is_teacher_answer, created_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `);

  const insertExam = db.prepare(`
    INSERT INTO exams (id, class_id, teacher_id, title, description, duration_minutes, extra_minutes, late_grace_seconds, passing_score, status, scheduled_at, started_at, shuffle_questions)
    VALUES (?, ?, ?, ?, ?, ?, ?, 30, ?, ?, ?, ?, ?)
  `);

  const insertQuestion = db.prepare(`
    INSERT INTO questions (id, exam_id, order_index, type, difficulty, prompt, options_json, correct_option, explanation, points, approved)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const insertAttempt = db.prepare(`
    INSERT INTO exam_attempts (id, exam_id, student_id, status, started_at, submitted_at, auto_score, manual_score, total_score, max_score, proctor_status, question_seed, last_active_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const insertAnswer = db.prepare(`
    INSERT INTO attempt_answers (id, attempt_id, question_id, selected_option, essay_text, flagged, is_correct, points_awarded, teacher_feedback, graded_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const insertProctorEvent = db.prepare(`
    INSERT INTO proctor_events (id, attempt_id, event_type, message, acknowledged, created_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `);

  const insertAudit = db.prepare(`
    INSERT INTO audit_logs (id, user_id, action, target_type, target_id, ip_address, metadata_json, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const adminHash = bcrypt.hashSync('Admin1234!', 10);
  const teacherHash = bcrypt.hashSync('Guru1234!', 10);
  const studentHash = bcrypt.hashSync('Siswa1234!', 10);

  const now = new Date();
  const pastIso = (minsAgo: number) =>
    new Date(now.getTime() - minsAgo * 60_000).toISOString().replace('T', ' ').slice(0, 19);
  const futureIso = (minsAhead: number) =>
    new Date(now.getTime() + minsAhead * 60_000).toISOString().replace('T', ' ').slice(0, 19);
  const todayDate = now.toISOString().slice(0, 10);
  const pastDate = (daysAgo: number) =>
    new Date(now.getTime() - daysAgo * 86_400_000).toISOString().slice(0, 10);

  const tx = db.transaction(() => {
    // 1. Academic Terms
    insertTerm.run('term_2627_ganjil', 'Tahun Ajaran 2026/2027 — Ganjil', 'Ganjil', '2026-07-13', '2026-12-22', 1);
    insertTerm.run('term_2627_genap', 'Tahun Ajaran 2026/2027 — Genap', 'Genap', '2027-01-04', '2027-06-18', 0);

    // 2. Users (Admin + Teacher + 5 Students)
    insertUser.run(
      'usr_admin',
      'Bpk. Hendra Wijaya',
      'admin@lentera.id',
      adminHash,
      'admin',
      '19820412-200901-1-002',
      'Kepala Bidang Akademik & Operator LMS SMA Lentera.',
      'blue'
    );
    insertUser.run(
      'usr_nadia',
      'Ibu Nadia Pratama',
      'nadia@lentera.id',
      teacherHash,
      'teacher',
      '19890721-201502-2-008',
      'Guru Fisika & Sains Terapan — Koordinator Kurikulum SMA Lentera.',
      'teal'
    );
    insertUser.run('usr_raka', 'Raka Mahendra', 'raka@lentera.id', studentHash, 'student', '0084129901', 'Siswa Kelas X-A. Gemar mekanika dan astronomi.', 'blue');
    insertUser.run('usr_sinta', 'Sinta Dewi', 'sinta@lentera.id', studentHash, 'student', '0084129902', 'Siswa Kelas X-A. Anggota klub sains dan robotika.', 'amber');
    insertUser.run('usr_bagas', 'Bagas Saputra', 'bagas@lentera.id', studentHash, 'student', '0084129903', 'Siswa Kelas X-A. Fokus persiapan olimpiade fisika.', 'teal');
    insertUser.run('usr_aisyah', 'Aisyah Putri', 'aisyah@lentera.id', studentHash, 'student', '0084129904', 'Siswa Kelas X-A. Aktif dalam diskusi kelas.', 'rust');
    insertUser.run('usr_dimas', 'Dimas Prakoso', 'dimas@lentera.id', studentHash, 'student', '0095128812', 'Siswa Kelas IX-B. Menyukai praktikum kimia larutan.', 'blue');

    // 3. Classes linked to Active Term
    insertClass.run(
      'cls_fis10a',
      'usr_nadia',
      'term_2627_ganjil',
      'Fisika X-A: Mekanika & Gerak',
      'Fisika',
      'Kelas X',
      'Pembahasan komprehensif kinematika gerak lurus, dinamika Hukum Newton, serta hubungan usaha dan energi dalam fenomena sehari-hari.',
      'FIS-10A',
      'teal',
      'Senin & Rabu, 08:00–09:30 WIB',
      'https://meet.google.com/lentera-fisika-10a'
    );
    insertClass.run(
      'cls_mat10a',
      'usr_nadia',
      'term_2627_ganjil',
      'Matematika X-A: Aljabar & Fungsi',
      'Matematika',
      'Kelas X',
      'Penguasaan sistem persamaan linear, pemodelan grafik fungsi kuadrat, serta aplikasi titik puncak pada soal kontekstual.',
      'MAT-10A',
      'amber',
      'Selasa & Kamis, 10:00–11:30 WIB',
      'https://meet.google.com/lentera-mat-10a'
    );
    insertClass.run(
      'cls_kim09b',
      'usr_nadia',
      'term_2627_ganjil',
      'Kimia IX-B: Reaksi & Larutan',
      'Kimia',
      'Kelas IX',
      'Eksplorasi stoikiometri dasar, reaksi asam-basa, indikator pH alami, serta sifat koligatif larutan sederhana.',
      'KIM-09B',
      'rust',
      'Jumat, 08:00–09:40 WIB',
      'https://meet.google.com/lentera-kimia-9b'
    );

    // Schedules
    insertSchedule.run('sch_1', 'cls_fis10a', 'Senin', '08:00', '09:30', 'Pembahasan Soal Kinematika & Dinamika', 'https://meet.google.com/lentera-fisika-10a');
    insertSchedule.run('sch_2', 'cls_fis10a', 'Rabu', '08:00', '09:30', 'Praktikum Virtual & Diskusi Energi', 'https://meet.google.com/lentera-fisika-10a');
    insertSchedule.run('sch_3', 'cls_mat10a', 'Selasa', '10:00', '11:30', 'Grafik Fungsi Kuadrat', 'https://meet.google.com/lentera-mat-10a');
    insertSchedule.run('sch_4', 'cls_kim09b', 'Jumat', '08:00', '09:40', 'Asam-Basa & Indikator Alami', 'https://meet.google.com/lentera-kimia-9b');

    // 4. Enrollments
    ['usr_raka', 'usr_sinta', 'usr_bagas', 'usr_aisyah'].forEach((sid, i) =>
      insertEnrollment.run(`enr_fis_${i}`, 'cls_fis10a', sid)
    );
    ['usr_raka', 'usr_sinta', 'usr_aisyah'].forEach((sid, i) =>
      insertEnrollment.run(`enr_mat_${i}`, 'cls_mat10a', sid)
    );
    ['usr_dimas', 'usr_bagas', 'usr_raka'].forEach((sid, i) =>
      insertEnrollment.run(`enr_kim_${i}`, 'cls_kim09b', sid)
    );

    // 5. Modules
    insertModule.run(
      'mod_fis_1',
      'cls_fis10a',
      'Kinematika Gerak Lurus (GLB & GLBB)',
      'Memahami perbedaan kecepatan, kelajuan, percepatan rata-rata, dan grafik v-t pada gerak lurus.',
      `Pada fisika klasik, kinematika mempelajari bagaimana benda bergerak tanpa meninjau gaya penyebabnya.

• Jarak vs Perpindahan: Jarak adalah panjang lintasan total (skalar), sedangkan perpindahan adalah perubahan posisi dari titik awal ke titik akhir (vektor).
• Gerak Lurus Beraturan (GLB): Benda bergerak dengan kecepatan konstan (a = 0). Rumus utama: s = v × t.
• Gerak Lurus Berubah Beraturan (GLBB): Kecepatan berubah secara teratur dengan percepatan tetap. Gunakan tiga persamaan pokok:
  1) v_t = v_0 + a × t
  2) s = v_0 × t + ½ × a × t²
  3) v_t² = v_0² + 2 × a × s

Contoh Cepat:
Sebuah mobil dipercepat dari diam (v_0 = 0 m/s) hingga mencapai 20 m/s dalam waktu 5 detik. Percepatannya adalah a = (20 - 0) / 5 = 4 m/s².`,
      'https://phet.colorado.edu/in/simulations/forces-and-motion-basics',
      20,
      1,
      1
    );
    insertModule.run(
      'mod_fis_2',
      'cls_fis10a',
      'Hukum Newton tentang Gerak',
      'Analisis diagram benda bebas, resultan gaya, gaya gesek, dan hukum aksi-reaksi.',
      `Tiga Hukum Newton menjadi fondasi utama dinamika mekanika.

• Hukum I Newton (Inersia): Jika resultan gaya ΣF = 0, benda diam tetap diam dan benda bergerak lurus beraturan terus bergerak konstan.
• Hukum II Newton: Percepatan berbanding lurus dengan resultan gaya dan berbanding terbalik dengan massanya (ΣF = m × a).
• Hukum III Newton (Aksi-Reaksi): Setiap aksi menimbulkan reaksi sama besar namun berlawanan arah (F_aksi = -F_reaksi).`,
      'https://www.khanacademy.org/science/physics/forces-newtons-laws',
      25,
      2,
      1
    );
    insertModule.run(
      'mod_fis_3',
      'cls_fis10a',
      'Usaha, Energi Kinetik & Potensial',
      'Konsep kekekalan energi mekanik pada lintasan bidang miring dan benda jatuh bebas.',
      `Dalam fisika, usaha terjadi ketika gaya menyebabkan perpindahan searah komponen gaya tersebut.

• Usaha (W): W = F × s × cos θ, satuan Joule (J).
• Energi Kinetik (Ek): Ek = ½ × m × v².
• Energi Potensial (Ep): Ep = m × g × h.
• Kekekalan Energi Mekanik: Em_awal = Em_akhir jika gaya gesek diabaikan.`,
      '',
      18,
      3,
      1
    );
    insertModule.run(
      'mod_mat_1',
      'cls_mat10a',
      'Konsep & Grafik Fungsi Kuadrat',
      'Menentukan titik potong sumbu, sumbu simetri, dan nilai ekstrem parabola.',
      `Bentuk umum fungsi kuadrat adalah f(x) = ax² + bx + c dengan a ≠ 0. Sumbu simetri berada pada x_p = -b / (2a), sedangkan diskriminan D = b² - 4ac menentukan jumlah titik potong terhadap sumbu-X.`,
      '',
      22,
      1,
      1
    );
    insertModule.run(
      'mod_mat_2',
      'cls_mat10a',
      'Sistem Persamaan Linear Dua Variabel',
      'Strategi eliminasi, substitusi, dan pemodelan masalah kontekstual sehari-hari.',
      `SPLDV diselesaikan dengan eliminasi atau substitusi. Selalu periksa kembali nilai (x, y) ke kedua persamaan awal.`,
      '',
      15,
      2,
      1
    );
    insertModule.run(
      'mod_kim_1',
      'cls_kim09b',
      'Konsep Asam, Basa & Skala pH',
      'Mengenal sifat larutan asam-basa menurut Arrhenius dan pembacaan skala pH 0–14.',
      `Skala pH menyatakan tingkat keasaman atau kebasaan larutan. pH < 7 bersifat asam, pH = 7 netral, dan pH > 7 basa.`,
      '',
      16,
      1,
      1
    );
    insertModule.run(
      'mod_kim_2',
      'cls_kim09b',
      'Reaksi Netralisasi & Pembentukan Garam',
      'Persamaan reaksi asam + basa menghasilkan garam dan air.',
      `Pola umum: Asam + Basa → Garam + Air. Contoh: HCl + NaOH → NaCl + H₂O.`,
      '',
      18,
      2,
      1
    );

    // 6. Module Progress
    insertProgress.run('mp_1', 'mod_fis_1', 'usr_raka', 1, pastIso(1800));
    insertProgress.run('mp_2', 'mod_fis_2', 'usr_raka', 1, pastIso(600));
    insertProgress.run('mp_3', 'mod_fis_1', 'usr_sinta', 1, pastIso(2000));
    insertProgress.run('mp_4', 'mod_fis_2', 'usr_sinta', 1, pastIso(1200));
    insertProgress.run('mp_5', 'mod_fis_3', 'usr_sinta', 1, pastIso(400));
    insertProgress.run('mp_6', 'mod_fis_1', 'usr_bagas', 1, pastIso(2400));
    insertProgress.run('mp_7', 'mod_fis_2', 'usr_bagas', 1, pastIso(1400));
    insertProgress.run('mp_8', 'mod_fis_3', 'usr_bagas', 1, pastIso(300));
    insertProgress.run('mp_9', 'mod_fis_1', 'usr_aisyah', 1, pastIso(1600));
    insertProgress.run('mp_10', 'mod_mat_1', 'usr_raka', 1, pastIso(900));
    insertProgress.run('mp_11', 'mod_kim_1', 'usr_dimas', 1, pastIso(2200));

    // 7. Assignments / PR
    insertAssignment.run(
      'asg_fis_1',
      'cls_fis10a',
      'usr_nadia',
      'Tugas 1: Analisis Grafik Gerak Lurus',
      'Buat ringkasan perbandingan grafik s-t dan v-t untuk GLB dan GLBB beserta 1 contoh perjalanan dari rumah ke sekolah.',
      '',
      100,
      pastIso(1440),
      1,
      'published'
    );
    insertAssignment.run(
      'asg_fis_2',
      'cls_fis10a',
      'usr_nadia',
      'Tugas 2: Laporan Simulasi Hukum Newton',
      'Lakukan percobaan virtual di PhET Forces and Motion Basics, lalu tuliskan hubungan antara gaya dorong, massa benda, dan percepatan.',
      'https://phet.colorado.edu/in/simulations/forces-and-motion-basics',
      100,
      futureIso(2880),
      1,
      'published'
    );
    insertAssignment.run(
      'asg_mat_1',
      'cls_mat10a',
      'usr_nadia',
      'PR 1: Pemodelan Fungsi Kuadrat',
      'Selesaikan 3 contoh penentuan titik puncak parabola dan jelaskan maknanya pada soal tinggi maksimum bola.',
      '',
      100,
      futureIso(4320),
      1,
      'published'
    );
    insertAssignment.run(
      'asg_kim_1',
      'cls_kim09b',
      'usr_nadia',
      'Laporan Praktikum Indikator Kol Ungu',
      'Catat perubahan warna ekstrak kol ungu saat diuji pada 3 larutan rumah tangga (asam, netral, basa).',
      '',
      100,
      pastIso(720),
      1,
      'published'
    );

    // Submissions (Raka has NOT submitted asg_fis_2 yet so user can test submitting!)
    insertSubmission.run(
      'sub_fis1_raka',
      'asg_fis_1',
      'usr_raka',
      'Pada GLB grafik s-t miring lurus ke atas dan v-t mendatar. Pada GLBB grafik s-t melengkung parabola sedangkan v-t miring linier karena percepatan konstan.',
      '',
      'graded',
      88,
      'Penjelasan grafik sangat runtut. Tambahkan satuan pada sumbu saat menggambar manual.',
      pastIso(2800),
      pastIso(2100)
    );
    insertSubmission.run(
      'sub_fis1_sinta',
      'asg_fis_1',
      'usr_sinta',
      'GLB memiliki kecepatan tetap sehingga percepatannya nol, sedangkan GLBB kecepatannya bertambah atau berkurang beraturan setiap detik.',
      '',
      'graded',
      82,
      'Konsep inti sudah tepat. Sertakan contoh angka perjalanan agar lebih konkret.',
      pastIso(2600),
      pastIso(2100)
    );
    insertSubmission.run(
      'sub_fis1_bagas',
      'asg_fis_1',
      'usr_bagas',
      'Grafik v-t pada GLBB membentuk trapesium atau segitiga, luas di bawah kurva sama dengan perpindahan benda.',
      '',
      'graded',
      95,
      'Luar biasa, sangat lengkap dan akurat!',
      pastIso(2700),
      pastIso(2100)
    );
    insertSubmission.run(
      'sub_fis2_sinta',
      'asg_fis_2',
      'usr_sinta',
      'Ketika gaya diperbesar dua kali lipat pada massa 50 kg, percepatan juga meningkat dua kali lipat sesuai rumus a = F / m.',
      '',
      'submitted',
      null,
      '',
      pastIso(300),
      null
    );
    insertSubmission.run(
      'sub_kim1_dimas',
      'asg_kim_1',
      'usr_dimas',
      'Air cuka berubah merah muda, air mineral tetap ungu, dan larutan sabun berubah hijau kebiruan.',
      '',
      'graded',
      90,
      'Pengamatan tepat dan sistematis.',
      pastIso(1000),
      pastIso(800)
    );

    // 8. Online Attendance / Presensi (Session 3 in Fisika X-A is OPEN with face & GPS geofencing!)
    insertAttendanceSession.run('att_ses_1', 'cls_fis10a', 'usr_nadia', 'Pertemuan 1: Pengantar Kinematika', pastDate(14), 'closed', 0, 0, null, null, 150, pastIso(20160), pastIso(20070));
    insertAttendanceSession.run('att_ses_2', 'cls_fis10a', 'usr_nadia', 'Pertemuan 2: Hukum Newton I–III', pastDate(7), 'closed', 0, 0, null, null, 150, pastIso(10080), pastIso(9990));
    insertAttendanceSession.run('att_ses_3', 'cls_fis10a', 'usr_nadia', 'Pertemuan 3: Review & Persiapan UTS', todayDate, 'open', 1, 1, -6.2088, 106.8456, 200, pastIso(45), null);
    insertAttendanceSession.run('att_ses_m1', 'cls_mat10a', 'usr_nadia', 'Pertemuan 1: Grafik Fungsi Kuadrat', pastDate(5), 'closed', 0, 0, null, null, 150, pastIso(7200), pastIso(7110));

    // Attendance records
    ['usr_raka', 'usr_sinta', 'usr_bagas', 'usr_aisyah'].forEach((sid, i) => {
      insertAttendanceRecord.run(`ar_s1_${i}`, 'att_ses_1', sid, 'hadir', '', pastIso(20150));
      insertAttendanceRecord.run(`ar_s2_${i}`, 'att_ses_2', sid, sid === 'usr_aisyah' ? 'izin' : 'hadir', sid === 'usr_aisyah' ? 'Lomba karya ilmiah' : '', pastIso(10070));
    });
    insertAttendanceRecord.run('ar_s3_sinta', 'att_ses_3', 'usr_sinta', 'hadir', '', pastIso(30));
    insertAttendanceRecord.run('ar_s3_bagas', 'att_ses_3', 'usr_bagas', 'hadir', '', pastIso(28));
    // Raka has NOT checked in for att_ses_3 yet!
    ['usr_raka', 'usr_sinta', 'usr_aisyah'].forEach((sid, i) => {
      insertAttendanceRecord.run(`ar_m1_${i}`, 'att_ses_m1', sid, 'hadir', '', pastIso(7190));
    });

    // 9. School-wide & Class Announcements
    insertAnnouncement.run(
      'ann_sch_1',
      null,
      'usr_admin',
      'Jadwal Resmi UTS Semester Ganjil 2026/2027',
      'Seluruh siswa wajib login 10 menit sebelum ujian live dimulai. Pastikan koneksi stabil dan hindari berpindah tab selama ujian berlangsung.',
      1,
      pastIso(2880)
    );
    insertAnnouncement.run(
      'ann_sch_2',
      null,
      'usr_admin',
      'Pemeliharaan Sistem Mingguan',
      'Backup database otomatis dilakukan setiap Minggu pukul 23:00 WIB selama kurang lebih 5 menit tanpa mengganggu nilai atau progres belajar.',
      0,
      pastIso(7200)
    );
    insertAnnouncement.run(
      'ann_fis_1',
      'cls_fis10a',
      'usr_nadia',
      'Pengingat Presensi & Tugas Hukum Newton',
      'Jangan lupa melakukan presensi Pertemuan 3 hari ini dan mengumpulkan laporan simulasi PhET sebelum tenggat waktu.',
      1,
      pastIso(120)
    );

    // 10. Discussion Forum
    insertTopic.run(
      'top_fis_1',
      'cls_fis10a',
      'usr_raka',
      'Perbedaan gaya gesek statis dan kinetis?',
      'Bu, apakah besar gaya gesek statis maksimum selalu lebih besar daripada gaya gesek kinetis ketika benda sudah mulai bergerak?',
      1,
      0,
      pastIso(1440)
    );
    insertReply.run(
      'rep_fis_1',
      'top_fis_1',
      'usr_nadia',
      'Betul sekali, Raka! Koefisien gesek statis (μ_s) umumnya lebih besar dari kinetis (μ_k), sehingga mendorong lemari yang diam terasa lebih berat dibanding saat sudah meluncur.',
      1,
      pastIso(1380)
    );
    insertReply.run(
      'rep_fis_2',
      'top_fis_1',
      'usr_bagas',
      'Terima kasih Bu, penjelasan ini juga membantu menjawab soal latihan tentang gaya dorong kemarin.',
      0,
      pastIso(1200)
    );

    // 11. Exams
    insertExam.run(
      'exm_uts_fis',
      'cls_fis10a',
      'usr_nadia',
      'UTS Fisika: Gerak & Gaya',
      'Ujian tengah semester mencakup GLBB, Hukum II Newton, gaya gesek, serta satu soal esai analisis fenomena gerak.',
      45,
      0,
      75,
      'live',
      pastIso(15),
      pastIso(15),
      1
    );
    insertExam.run(
      'exm_kuis_kin',
      'cls_fis10a',
      'usr_nadia',
      'Kuis Kinematika Dasar',
      'Evaluasi singkat pemahaman jarak, perpindahan, kecepatan rata-rata, dan percepatan.',
      30,
      0,
      75,
      'closed',
      pastIso(4320),
      pastIso(4320),
      0
    );
    insertExam.run(
      'exm_mat_kuad',
      'cls_mat10a',
      'usr_nadia',
      'Evaluasi Fungsi Kuadrat',
      'Ujian terjadwal mengenai titik puncak, sumbu simetri, dan diskriminan parabola.',
      40,
      0,
      75,
      'scheduled',
      futureIso(1440),
      null,
      1
    );
    insertExam.run(
      'exm_mat_lin',
      'cls_mat10a',
      'usr_nadia',
      'Latihan Persamaan Linear',
      'Paket draf latihan mandiri sebelum ulangan harian SPLDV.',
      25,
      0,
      70,
      'draft',
      null,
      null,
      0
    );
    insertExam.run(
      'exm_kim_asam',
      'cls_kim09b',
      'usr_nadia',
      'Evaluasi Asam-Basa & pH',
      'Penilaian pemahaman sifat asam, basa, indikator alami, dan reaksi netralisasi.',
      35,
      0,
      75,
      'closed',
      pastIso(2880),
      pastIso(2880),
      0
    );

    // 12. Questions
    insertQuestion.run('q_uts_1', 'exm_uts_fis', 1, 'mcq', 'Mudah', 'Sebuah mobil dipercepat secara beraturan dari keadaan diam hingga 20 m/s dalam waktu 5 detik. Berapakah percepatan mobil tersebut?', JSON.stringify(['2 m/s²', '4 m/s²', '5 m/s²', '10 m/s²']), 1, 'Percepatan a = (v_t - v_0) / t = (20 - 0) / 5 = 4 m/s².', 20, 1);
    insertQuestion.run('q_uts_2', 'exm_uts_fis', 2, 'mcq', 'Sedang', 'Sebuah kotak bermassa 10 kg didorong di atas permukaan licin dengan gaya sebesar 50 N. Berapa percepatan yang dialami kotak?', JSON.stringify(['0,2 m/s²', '5 m/s²', '40 m/s²', '500 m/s²']), 1, 'Menurut Hukum II Newton, a = F / m = 50 / 10 = 5 m/s².', 20, 1);
    insertQuestion.run('q_uts_3', 'exm_uts_fis', 3, 'mcq', 'Sedang', 'Berapakah besar gaya yang diperlukan untuk memberikan percepatan 3 m/s² pada bola bermassa 4 kg?', JSON.stringify(['0,75 N', '7 N', '12 N', '43 N']), 2, 'F = m × a = 4 kg × 3 m/s² = 12 N.', 20, 1);
    insertQuestion.run('q_uts_4', 'exm_uts_fis', 4, 'mcq', 'Sulit', 'Sebuah batu bermassa 2 kg dilempar vertikal ke atas dengan energi mekanik tetap 100 J. Ketika ketinggiannya membuat Ep = 60 J, berapakah energi kinetiknya?', JSON.stringify(['20 J', '40 J', '60 J', '160 J']), 1, 'Em = Ek + Ep → Ek = Em - Ep = 100 - 60 = 40 J.', 20, 1);
    insertQuestion.run('q_uts_5', 'exm_uts_fis', 5, 'essay', 'Sulit', 'Jelaskan dengan bahasa sendiri mengapa penumpang terdorong ke depan saat bus direm mendadak, dan kaitkan dengan salah satu Hukum Newton!', JSON.stringify([]), null, 'Sebutkan Hukum I Newton (kelembaman/inersia), jelaskan tubuh penumpang cenderung mempertahankan keadaan gerak semula, beri contoh sabuk pengaman (skor maks 20).', 20, 1);

    insertQuestion.run('q_kin_1', 'exm_kuis_kin', 1, 'mcq', 'Mudah', 'Besaran manakah yang termasuk besaran vektor dalam kinematika?', JSON.stringify(['Jarak', 'Kelajuan', 'Perpindahan', 'Waktu']), 2, 'Perpindahan memiliki nilai sekaligus arah sehingga termasuk besaran vektor.', 25, 1);
    insertQuestion.run('q_kin_2', 'exm_kuis_kin', 2, 'mcq', 'Mudah', 'Seorang pelari menempuh lintasan lurus sejauh 120 meter dalam 15 detik dengan kecepatan konstan. Berapa kecepatannya?', JSON.stringify(['6 m/s', '8 m/s', '10 m/s', '12 m/s']), 1, 'v = s / t = 120 / 15 = 8 m/s.', 25, 1);
    insertQuestion.run('q_kin_3', 'exm_kuis_kin', 3, 'mcq', 'Sedang', 'Pada grafik kecepatan terhadap waktu (v-t), luas daerah di bawah kurva merepresentasikan...', JSON.stringify(['Percepatan', 'Gaya total', 'Jarak tempuh', 'Massa benda']), 2, 'Integral atau luas di bawah grafik v-t menunjukkan besar perpindahan/jarak.', 25, 1);
    insertQuestion.run('q_kin_4', 'exm_kuis_kin', 4, 'mcq', 'Sulit', 'Sebuah sepeda melaju 10 m/s lalu direm hingga berhenti dalam 4 detik. Besar perlambatannya adalah...', JSON.stringify(['2,5 m/s²', '4 m/s²', '14 m/s²', '40 m/s²']), 0, 'a = (0 - 10) / 4 = -2,5 m/s², jadi besar perlambatannya 2,5 m/s².', 25, 1);

    insertQuestion.run('q_mat_1', 'exm_mat_kuad', 1, 'mcq', 'Mudah', 'Persamaan sumbu simetri grafik fungsi f(x) = x² - 6x + 5 adalah...', JSON.stringify(['x = -3', 'x = 2', 'x = 3', 'x = 6']), 2, 'x_p = -b / (2a) = -(-6) / 2 = 3.', 25, 1);
    insertQuestion.run('q_mat_2', 'exm_mat_kuad', 2, 'mcq', 'Sedang', 'Jika nilai diskriminan D = 0 pada fungsi kuadrat, maka grafiknya...', JSON.stringify(['Memotong sumbu-X di 2 titik', 'Menyinggung sumbu-X di 1 titik', 'Tidak menyentuh sumbu-X', 'Selalu terbuka ke bawah']), 1, 'D = 0 menandakan dua akar kembar sehingga grafik menyinggung sumbu-X di tepat satu titik.', 25, 0);

    insertQuestion.run('q_lin_1', 'exm_mat_lin', 1, 'mcq', 'Mudah', 'Jika 2x + 4 = 12, berapakah nilai x?', JSON.stringify(['2', '4', '6', '8']), 1, '2x = 8 sehingga x = 4.', 50, 0);

    insertQuestion.run('q_kim_1', 'exm_kim_asam', 1, 'mcq', 'Mudah', 'Larutan dengan nilai pH = 3 diklasifikasikan sebagai larutan...', JSON.stringify(['Asam kuat', 'Netral', 'Basa lemah', 'Garam netral']), 0, 'Nilai pH di bawah 7 bersifat asam; semakin mendekati 0 semakin kuat sifat asamnya.', 30, 1);
    insertQuestion.run('q_kim_2', 'exm_kim_asam', 2, 'mcq', 'Sedang', 'Reaksi antara HCl dan NaOH menghasilkan air (H₂O) dan garam berupa...', JSON.stringify(['Na₂O', 'NaCl', 'H₂Cl', 'NaOH₂']), 1, 'Reaksi netralisasi: HCl + NaOH → NaCl + H₂O.', 30, 1);
    insertQuestion.run('q_kim_3', 'exm_kim_asam', 3, 'essay', 'Sedang', 'Mengapa ekstrak kol ungu dapat digunakan sebagai indikator asam-basa alami di rumah? Jelaskan perubahan warna yang teramati!', JSON.stringify([]), null, 'Sebutkan zat antosianin, warna merah/merah muda pada asam, ungu pada netral, hijau/kuning pada basa (maks 40).', 40, 1);

    // 13. Exam Attempts & Proctor Events
    insertAttempt.run('att_uts_sinta', 'exm_uts_fis', 'usr_sinta', 'in_progress', pastIso(14), null, 0, 0, 0, 100, 'flagged', 10293, pastIso(1));
    insertAnswer.run('ans_uts_s_1', 'att_uts_sinta', 'q_uts_1', 1, '', 0, null, null, '', null);
    insertAnswer.run('ans_uts_s_2', 'att_uts_sinta', 'q_uts_2', 1, '', 0, null, null, '', null);
    insertAnswer.run('ans_uts_s_3', 'att_uts_sinta', 'q_uts_3', 2, '', 1, null, null, '', null);
    insertProctorEvent.run('pe_1', 'att_uts_sinta', 'tab_switch', 'Berpindah dari tab ujian ke aplikasi lain (ke-1)', 0, pastIso(8));
    insertProctorEvent.run('pe_2', 'att_uts_sinta', 'copy_attempt', 'Mencoba menyalin teks soal nomor 2', 0, pastIso(5));
    insertProctorEvent.run('pe_3', 'att_uts_sinta', 'window_blur', 'Jendela browser kehilangan fokus selama 14 detik', 0, pastIso(2));

    insertAttempt.run('att_uts_aisyah', 'exm_uts_fis', 'usr_aisyah', 'in_progress', pastIso(13), null, 0, 0, 0, 100, 'ok', 29481, pastIso(1));
    insertAnswer.run('ans_uts_a_1', 'att_uts_aisyah', 'q_uts_1', 1, '', 0, null, null, '', null);
    insertAnswer.run('ans_uts_a_2', 'att_uts_aisyah', 'q_uts_2', 0, '', 0, null, null, '', null);

    insertAttempt.run('att_uts_bagas', 'exm_uts_fis', 'usr_bagas', 'submitted', pastIso(15), pastIso(3), 80, 0, 80, 100, 'ok', 55102, pastIso(3));
    insertAnswer.run('ans_uts_b_1', 'att_uts_bagas', 'q_uts_1', 1, '', 0, 1, 20, '', null);
    insertAnswer.run('ans_uts_b_2', 'att_uts_bagas', 'q_uts_2', 1, '', 0, 1, 20, '', null);
    insertAnswer.run('ans_uts_b_3', 'att_uts_bagas', 'q_uts_3', 2, '', 0, 1, 20, '', null);
    insertAnswer.run('ans_uts_b_4', 'att_uts_bagas', 'q_uts_4', 1, '', 0, 1, 20, '', null);
    insertAnswer.run('ans_uts_b_5', 'att_uts_bagas', 'q_uts_5', null, 'Ketika bus direm mendadak, gaya rem hanya bekerja pada lantai dan kursi bus. Menurut Hukum I Newton (inersia), tubuh penumpang cenderung mempertahankan keadaan geraknya semula yaitu terus melaju ke depan.', 0, null, null, '', null);

    const kinAttempts: Array<[string, string, number[], number]> = [
      ['att_kin_raka', 'usr_raka', [2, 1, 2, 1], 75],
      ['att_kin_sinta', 'usr_sinta', [2, 1, 0, 1], 50],
      ['att_kin_bagas', 'usr_bagas', [2, 1, 2, 0], 100],
      ['att_kin_aisyah', 'usr_aisyah', [2, 1, 2, 1], 75],
    ];
    const kinKeys = [2, 1, 2, 0];
    kinAttempts.forEach(([attId, sid, chosen, score], idx) => {
      insertAttempt.run(attId, 'exm_kuis_kin', sid, 'graded', pastIso(4310), pastIso(4285 - idx), score, 0, score, 100, 'ok', 1000 + idx, pastIso(4285 - idx));
      chosen.forEach((opt, qIdx) => {
        const correct = opt === kinKeys[qIdx] ? 1 : 0;
        insertAnswer.run(`ans_${attId}_${qIdx}`, attId, `q_kin_${qIdx + 1}`, opt, '', 0, correct, correct ? 25 : 0, '', pastIso(4280));
      });
    });

    insertAttempt.run('att_kim_dimas', 'exm_kim_asam', 'usr_dimas', 'submitted', pastIso(2870), pastIso(2845), 60, 0, 60, 100, 'ok', 7711, pastIso(2845));
    insertAnswer.run('ans_kim_d_1', 'att_kim_dimas', 'q_kim_1', 0, '', 0, 1, 30, '', null);
    insertAnswer.run('ans_kim_d_2', 'att_kim_dimas', 'q_kim_2', 1, '', 0, 1, 30, '', null);
    insertAnswer.run('ans_kim_d_3', 'att_kim_dimas', 'q_kim_3', null, 'Kol ungu mengandung pigmen antosianin yang peka terhadap ion H+ dan OH-. Saat asam berubah merah muda, basa menjadi hijau kebiruan, netral tetap ungu.', 0, null, null, '', null);

    // 14. Sample Audit Logs
    insertAudit.run('aud_init_1', 'usr_admin', 'term_activated', 'academic_term', 'term_2627_ganjil', 'system', JSON.stringify({ name: 'Tahun Ajaran 2026/2027 — Ganjil' }), pastIso(14400));
    insertAudit.run('aud_init_2', 'usr_nadia', 'exam_started_live', 'exam', 'exm_uts_fis', '10.10.2.15', JSON.stringify({ title: 'UTS Fisika: Gerak & Gaya' }), pastIso(15));
  });

  tx();
}
