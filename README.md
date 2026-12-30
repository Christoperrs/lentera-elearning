# Lentera — Platform E-Learning Sekolah Online Terpadu

Aplikasi e-learning sekolah full-stack mandiri (*standalone*) berbasis **Next.js 16 (App Router, TypeScript)**, **Vanilla CSS Design System (Oxford Navy & Cobalt Blue)**, dan **SQLite WAL berkonkurensi tinggi (`better-sqlite3`)** — siap dijalankan lokal maupun di-deploy ke **Docker / VPS / Railway / Render**.

## Akun Demo (Otomatis Tersedia)

| Peran | Email | Kata Sandi | Keterangan |
| :--- | :--- | :--- | :--- |
| **Admin Sekolah** | `admin@lentera.id` | `Admin1234!` | Panel manajemen tahun ajaran, akun guru/siswa, pengumuman global, kesehatan DB & log audit |
| **Guru** | `nadia@lentera.id` | `Guru1234!` | Dashboard bento modular, 3 kelas, modul, tugas/PR, presensi, forum, ujian live & rapor |
| **Siswa** | `raka@lentera.id` | `Siswa1234!` | Terdaftar di 3 kelas, presensi terbuka di Fisika X-A, tugas siap kumpul, ujian UTS Live siap dikerjakan & rapor semester |

Kode gabung kelas demo: `FIS-10A`, `MAT-10A`, `KIM-09B`.

## Fitur Sekolah Online Lengkap (21 Tabel Relasional + 23 Indeks)

### 1. Operator / Admin Sekolah (`/admin`)
- Pengaturan **Tahun Ajaran & Semester** aktif.
- Manajemen **Pengguna (Admin / Guru / Siswa)** dengan pencarian NISN/NIP, tambah akun, ubah peran, dan nonaktifkan akun (*langsung mencabut sesi login aktif via `token_version`*).
- **Pengumuman Global Sekolah** yang tampil di beranda guru dan siswa.
- **Kesehatan Database & Log Audit Keamanan** (mencatat login, perubahan peran/sandi, submit ujian, perubahan status ujian).

### 2. Guru & Pengajar
- **Dashboard Bento Modular** (`/dashboard`): Widget 12 kolom (*drag, resize*, keyboard arrow, **Kelola Widget**, simpan/reset tata letak).
- **Ruang Kelas 6-Tab** (`/classes/[id]`): Materi bacaan, **Tugas & PR** (buat tugas & beri nilai + umpan balik), **Presensi Online** (buka/tutup sesi & ubah status hadir/izin/sakit/alpa), **Diskusi & Pengumuman Kelas**, **Ujian**, serta **Rekap Rapor Kelas (20% Presensi · 30% Tugas · 50% Ujian)** dengan ekspor CSV aman.
- **Pembuat Ujian** (`/exams/[id]/edit`): Pilihan ganda (acak urutan deterministik per siswa) dan esai, cek kualitas otomatis, serta `late_grace_seconds`.
- **Pengawasan Live & Koreksi** (`/live`, `/grading`): Feed real-time tanpa N+1 query, peringatan langsung ke siswa, `+10 menit`, koreksi esai, analisis butir soal, dan ekspor CSV tahan formula injection.

### 3. Siswa / Pelajar
- **Beranda Belajar** (`/dashboard`), **Kelas 6-Tab** (baca materi + tandai selesai, kumpulkan tugas/PR, **Presensi Mandiri Online**, forum diskusi), **Ruang Ujian Berketahanan Tinggi** (`/take/[examId]`), **Hasil & Pembahasan** (`/results`), serta **Rapor Semester Cetak PDF** (`/report-card`).

## Keamanan & Ketahanan Submit Serentak
- **SQLite WAL Concurrency**: `journal_mode=WAL`, `busy_timeout=10000`, `synchronous=NORMAL`, 23 composite indexes, dan `BEGIN IMMEDIATE` dengan jittered exponential retry backoff.
- **Submit Ujian Tahan Lonjakan**: Backup instan di `localStorage`, batch autosave (`PUT /answers/batch`), heartbeat ringan ter-cache (`GET /sync` 3s TTL), jittered auto-submit saat `00:00`, idempotensi atomik di dalam transaksi, dan retry backoff otomatis.
- **Keamanan Berlapis**: Header HTTP (`CSP`, `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy`, `Permissions-Policy`), pemeriksaan `Origin` CSRF, rate limiting aman untuk Wi-Fi sekolah (per-email + per-IP), constant-time dummy bcrypt check, pencabutan sesi instan via `token_version`, strip kunci jawaban saat ujian aktif, dan penetralan formula injection CSV.

Dokumentasi ERD lengkap (Mermaid 21 tabel) dan hasil stress test tersedia di [docs/ERD-AND-ARCHITECTURE.md](docs/ERD-AND-ARCHITECTURE.md).

## Menjalankan Lokal & Uji Beban

```bash
npm install
cp .env.example .env.local
npm run dev
```

Untuk menjalankan uji beban **60 siswa submit serentak** terhadap server yang sedang berjalan:

```bash
node scripts/load-test-submit.mjs
node scripts/cleanup-load-test.mjs
```

## Deploy via Docker Compose / Railway / Render

```bash
export JWT_SECRET=$(openssl rand -hex 32)
export COOKIE_SECURE=true
docker compose up -d --build
```
