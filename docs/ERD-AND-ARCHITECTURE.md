# Arsitektur, ERD (21 Tabel), Keamanan & Benchmark — Lentera v2

Dokumen ini merangkum rancangan lengkap platform e-learning sekolah online **Lentera v2** (`/home/antigravity/lentera-elearning`), mencakup Entity Relationship Diagram (**21 tabel relasional + 23 indeks komposit**), alur proses sekolah penuh dari awal tahun ajaran hingga cetak rapor, perlindungan keamanan berlapis, serta hasil nyata uji beban **60 siswa submit serentak**.

---

## 1. Entity Relationship Diagram (ERD — 21 Tabel)

```mermaid
erDiagram
    ACADEMIC_TERMS ||--o{ CLASSES : "menaungi"
    USERS ||--o| DASHBOARD_LAYOUTS : "menyimpan_tata_letak"
    USERS ||--o{ AUDIT_LOGS : "mencatat_aksi"
    USERS ||--o{ CLASSES : "mengajar"
    USERS ||--o{ ENROLLMENTS : "mengikuti"
    CLASSES ||--o{ ENROLLMENTS : "memiliki_siswa"
    CLASSES ||--o{ CLASS_SCHEDULES : "memiliki_jadwal"
    CLASSES ||--o{ MODULES : "berisi_materi"
    MODULES ||--o{ MODULE_PROGRESS : "dilacak"
    USERS ||--o{ MODULE_PROGRESS : "menyelesaikan"

    CLASSES ||--o{ ASSIGNMENTS : "memberikan_tugas"
    USERS ||--o{ ASSIGNMENTS : "membuat_tugas"
    ASSIGNMENTS ||--o{ ASSIGNMENT_SUBMISSIONS : "menerima_kumpulan"
    USERS ||--o{ ASSIGNMENT_SUBMISSIONS : "mengumpulkan"

    CLASSES ||--o{ ATTENDANCE_SESSIONS : "membuka_presensi"
    USERS ||--o{ ATTENDANCE_SESSIONS : "memimpin_sesi"
    ATTENDANCE_SESSIONS ||--o{ ATTENDANCE_RECORDS : "mencatat_hadir"
    USERS ||--o{ ATTENDANCE_RECORDS : "melakukan_presensi"

    CLASSES ||--o{ ANNOUNCEMENTS : "pengumuman_kelas"
    USERS ||--o{ ANNOUNCEMENTS : "menerbitkan"
    CLASSES ||--o{ DISCUSSION_TOPICS : "memiliki_forum"
    USERS ||--o{ DISCUSSION_TOPICS : "memulai_topik"
    DISCUSSION_TOPICS ||--o{ DISCUSSION_REPLIES : "memiliki_balasan"
    USERS ||--o{ DISCUSSION_REPLIES : "membalas"

    CLASSES ||--o{ EXAMS : "mengadakan_ujian"
    USERS ||--o{ EXAMS : "menyusun_ujian"
    EXAMS ||--o{ QUESTIONS : "terdiri_dari"
    EXAMS ||--o{ EXAM_ATTEMPTS : "dikerjakan"
    USERS ||--o{ EXAM_ATTEMPTS : "peserta_ujian"
    EXAM_ATTEMPTS ||--o{ ATTEMPT_ANSWERS : "menyimpan_jawaban"
    QUESTIONS ||--o{ ATTEMPT_ANSWERS : "dijawab"
    EXAM_ATTEMPTS ||--o{ PROCTOR_EVENTS : "mencatat_log"

    USERS {
        text id PK
        text name
        text email UK
        text password_hash
        text role "admin | teacher | student"
        text nisn_nip
        integer is_active
        integer token_version
    }
    ACADEMIC_TERMS {
        text id PK
        text name
        text semester "Ganjil | Genap"
        text start_date
        text end_date
        integer is_active
    }
    AUDIT_LOGS {
        text id PK
        text user_id FK
        text action
        text target_type
        text target_id
        text ip_address
        text metadata_json
    }
    CLASSES {
        text id PK
        text teacher_id FK
        text term_id FK
        text name
        text subject
        text grade_level
        text join_code UK
        text meeting_schedule
        text virtual_room_url
    }
    EXAMS {
        text id PK
        text class_id FK
        text teacher_id FK
        text title
        integer duration_minutes
        integer extra_minutes
        integer late_grace_seconds
        integer passing_score
        text status "draft | scheduled | live | closed"
        integer shuffle_questions
    }
    EXAM_ATTEMPTS {
        text id PK
        text exam_id FK
        text student_id FK
        text status "in_progress | submitted | graded"
        real auto_score
        real manual_score
        real total_score
        real max_score
        text proctor_status "ok | flagged | dismissed"
        text submit_idempotency_key
        integer question_seed
    }
    ASSIGNMENTS {
        text id PK
        text class_id FK
        text title
        integer max_score
        text due_at
        integer allow_late
        text status "draft | published | closed"
    }
    ATTENDANCE_SESSIONS {
        text id PK
        text class_id FK
        text title
        text session_date
        text status "open | closed"
    }
```

---

## 2. Alur Proses Sekolah Online Penuh (End-to-End Lifecycle)

```mermaid
flowchart TD
    A["1. Admin Sekolah: Atur Tahun Ajaran Aktif"] --> B["2. Admin: Kelola Akun & Pengumuman Global"]
    B --> C["3. Guru: Buat Kelas, Jadwal & Kode Gabung Unik"]
    C --> D["4. Siswa: Gabung Kelas dengan Kode Unik"]
    D --> E["5. Pembelajaran Harian"]
    E --> E1["Baca Modul & Tandai Selesai"]
    E --> E2["Presensi Mandiri Online"]
    E --> E3["Tugas / PR & Penilaian Guru"]
    E --> E4["Forum Diskusi & Pengumuman"]
    E1 & E2 & E3 & E4 --> F["6. Ujian Online Terjadwal / Live"]
    F --> G["Pengawasan Live: Log Pindah Tab, Peringatan & +10 Menit"]
    F --> H["Batch Autosave + LocalStorage + Submit Serentak Atomik"]
    H --> I["Auto-Grading PG + Antrean Koreksi Esai Guru"]
    I --> J["7. Analitik Butir Soal & Ekspor CSV Aman"]
    E2 & E3 & I --> K["8. Rapor Semester Terbobot (20% Presensi · 30% Tugas · 50% Ujian) & Cetak PDF"]
```

---

## 3. Keamanan Berlapis (Defense-in-Depth)

| Lapisan | Implementasi | Tujuan |
| :--- | :--- | :--- |
| **HTTP Headers** | `CSP`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`, tanpa `X-Powered-By` | Cegah XSS, clickjacking, MIME sniffing |
| **CSRF Defense** | Pemeriksaan `Origin` vs `Host` (`assertSameOrigin`) + cookie `SameSite=Lax; HttpOnly` | Tolak mutasi lintas domain (`403`) |
| **Anti Brute-Force Ramah Sekolah** | Rate limit sliding window: **60 req / 5 mnt per IP** dan **10 req / 5 mnt per email** | Blokir brute-force 1 akun tanpa memblokir siswa lain di Wi-Fi sekolah yang sama |
| **Pencabutan Sesi Instan** | Klaim `tv` (`token_version`) pada JWT dicek ke DB di setiap request; naik otomatis saat ganti sandi/peran/nonaktif | Token lama langsung `401` |
| **Anti Enumerasi Email** | Constant-time bcrypt dummy check saat email tidak ditemukan | Waktu respons login seragam |
| **Integritas Ujian** | Strip `correct_option` & `explanation` selama `in_progress`, pengacakan soal deterministik per `question_seed`, deadline + `late_grace_seconds` | Cegah kebocoran kunci jawaban via DevTools |
| **Anti CSV Formula Injection** | `csvSafeCell` meng-escape awalan `=`, `+`, `-`, `@`, `\t`, `\r` | Aman dibuka di Excel / Google Sheets |
| **Audit Trail** | Tabel `audit_logs` mencatat login gagal/berhasil, rate-limit, perubahan akun, submit ujian, perubahan status ujian | Pelacakan insiden oleh Admin |

---

## 4. Performa & Hasil Uji Beban 60 Siswa Submit Serentak

Optimasi arsitektur:
- **SQLite PRAGMAs**: `journal_mode=WAL`, `busy_timeout=10000`, `synchronous=NORMAL`, `temp_store=MEMORY`, `cache_size=-64000`, `mmap_size=268435456`.
- **23 Indeks Komposit** pada seluruh kolom join & filter panas.
- **Zero N+1 Query** pada `/api/exams/[id]/live` dan **TTL Cache 3 detik** pada metadata ujian untuk heartbeat `/sync`.
- **Transaksi `BEGIN IMMEDIATE` + Jittered Exponential Retry Backoff** pada `PUT /answers/batch` dan `POST /submit`.
- **Client Resilience**: `localStorage` backup instan, batch flush tiap 1,5 detik, jitter auto-submit `0–2500ms` saat `00:00`, idempotensi atomik, dan hingga 4x retry otomatis.

### Hasil Benchmark Aktual (`scripts/load-test-submit.mjs`)

Dijalankan terhadap build produksi standalone (`node .next/standalone/server.js`):

| Skenario (60 Siswa Simultan) | Keberhasilan | Total Wall | p50 | p95 | max | Error `SQLITE_BUSY` / 5xx |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| Start Ujian Serentak (`POST /start`) | **60 / 60** | — | 122 ms | 239 ms | 248 ms | **0** |
| Batch Autosave (`360 jawaban`) | **60 / 60** | — | 157 ms | 218 ms | 223 ms | **0** |
| Heartbeat Ringan (`GET /sync`) | **60 / 60** | — | 130 ms | 150 ms | 153 ms | **0** |
| **Submit Serentak (`POST /submit`)** | **60 / 60** (`auto_score=80`) | **194 ms** | **135 ms** | **168 ms** | **172 ms** | **0** |
| Retry Duplikat Idempoten | **60 / 60** (`alreadySubmitted=true`) | — | — | — | — | **0** |

> [!TIP]
> **Rekomendasi Skala Besar (>500 siswa serentak di banyak server):** SQLite WAL + Next.js standalone sudah sangat cepat dan bebas konflik untuk 1 sekolah (puluhan hingga ratusan siswa dalam 1 server). Jika kelak sekolah berkembang ke multi-container/multi-region dengan ribuan siswa serentak, lapisan query terpusat di `src/lib/db.ts` dan `src/app/api/**` dapat langsung dimigrasikan ke PostgreSQL (dengan connection pooling PgBouncer) tanpa mengubah komponen antarmuka.
