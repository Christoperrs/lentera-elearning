import Link from 'next/link';
import { redirect } from 'next/navigation';
import {
  ArrowRight,
  BarChart3,
  BookOpen,
  Check,
  ClipboardCheck,
  Radio,
  ShieldCheck,
} from 'lucide-react';
import { getSessionUser } from '@/lib/auth';
import { BrandMark } from '@/components/BrandMark';

export default async function HomePage() {
  const user = await getSessionUser();
  if (user) {
    redirect('/dashboard');
  }

  return (
    <div className="landing-wrap">
      <header className="site-header">
        <div className="header-inner">
          <Link href="/" className="brand-link">
            <span className="brand-badge">
              <BrandMark size={22} />
            </span>
            <span>Lentera</span>
          </Link>

          <div className="header-actions">
            <Link href="/login" className="btn btn-soft">
              Masuk
            </Link>
            <Link href="/register" className="btn btn-dark">
              Daftar Akun
            </Link>
          </div>
        </div>
      </header>

      <main className="container" style={{ flex: 1 }}>
        <section className="landing-hero">
          <div className="stack-lg">
            <div className="stack">
              <h1
                style={{
                  fontSize: 'clamp(2.2rem, 4.6vw, 3.5rem)',
                  lineHeight: 1.12,
                  fontWeight: 500,
                  letterSpacing: '-0.03em',
                }}
              >
                Ruang belajar dan evaluasi kelas yang{' '}
                <span className="hero-pill" style={{ background: '#ffffff', paddingInline: '20px' }}>
                  terpadu &amp; modular
                </span>
              </h1>
              <p
                className="muted"
                style={{ fontSize: '16px', maxInlineSize: '52ch', lineHeight: 1.6 }}
              >
                Kelola kelas dengan kode gabung unik, terbitkan materi bacaan terstruktur,
                presensi wajah &amp; GPS, susun ujian pilihan ganda maupun esai, awasi ujian live,
                hingga rekap nilai dan rapor dari satu platform mandiri.
              </p>
            </div>

            <div className="row-wrap" style={{ gap: 10 }}>
              <Link href="/login" className="btn btn-dark btn-lg">
                <span>Masuk ke Lentera</span>
                <ArrowRight size={18} aria-hidden="true" />
              </Link>
              <Link href="/register" className="btn btn-lg">
                Buat Akun Guru / Siswa
              </Link>
            </div>

            <div className="row-wrap text-sm muted" style={{ gap: '12px 20px' }}>
              {[
                'Multi-peran Admin, Guru & Siswa',
                'Presensi otomatis wajah & GPS',
                'Dashboard widget bisa disusun',
              ].map((item) => (
                <span key={item} className="row" style={{ gap: 8 }}>
                  <span className="dot dot-xs" style={{ background: 'var(--accent-teal-soft)', color: 'var(--accent-teal-ink)' }}>
                    <Check size={15} strokeWidth={2.2} aria-hidden="true" />
                  </span>
                  <span>{item}</span>
                </span>
              ))}
            </div>
          </div>

          <div className="card-dark stack" style={{ padding: 24 }}>
            <div className="between">
              <span className="pill" style={{ background: 'var(--blue-pop)', color: 'var(--ink)' }}>
                Alur Lengkap E-Learning
              </span>
              <span className="text-xs muted">Next.js · SQLite</span>
            </div>

            <div className="stack-sm">
              {[
                {
                  icon: BookOpen,
                  title: 'Kelas, Modul & Tugas',
                  desc: 'Buat kelas dengan kode gabung unik, tulis modul terstruktur, dan nilai tugas/PR.',
                },
                {
                  icon: ClipboardCheck,
                  title: 'Pembuat Ujian & Koreksi Esai',
                  desc: 'Pilihan ganda otomatis serta esai lengkap dengan rubrik dan umpan balik guru.',
                },
                {
                  icon: Radio,
                  title: 'Ujian & Pengawasan Live',
                  desc: 'Timer tersinkron server, autosave jawaban, deteksi pindah tab, dan peringatan langsung.',
                },
                {
                  icon: BarChart3,
                  title: 'Analitik, Rapor & Ekspor',
                  desc: 'Distribusi skor kelas, presensi wajah & GPS, rapor cetak, dan unduhan CSV.',
                },
              ].map((item) => {
                const Icon = item.icon;
                return (
                  <div key={item.title} className="insight-item" style={{ padding: '14px 16px' }}>
                    <div className="row" style={{ gap: 12 }}>
                      <span className="dot dot-sm dot-accent">
                        <Icon size={17} strokeWidth={1.7} aria-hidden="true" />
                      </span>
                      <div>
                        <div style={{ fontSize: 15, fontWeight: 500, color: '#ffffff' }}>
                          {item.title}
                        </div>
                        <p className="text-xs muted" style={{ marginBlockStart: 2 }}>
                          {item.desc}
                        </p>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="row text-xs muted" style={{ gap: 8, paddingBlockStart: 8, borderBlockStart: '1px solid rgba(255,255,255,0.1)' }}>
              <ShieldCheck size={15} color="var(--blue-pop)" aria-hidden="true" />
              <span>Tersedia akun demo Admin, Guru &amp; Siswa di halaman masuk</span>
            </div>
          </div>
        </section>
      </main>

      <footer
        style={{
          paddingBlock: 20,
          color: 'var(--muted)',
          fontSize: 13.5,
        }}
      >
        <div className="container between" style={{ flexWrap: 'wrap' }}>
          <span>Lentera — Platform E-Learning &amp; Evaluasi Mandiri</span>
          <span>Siap deploy dengan Docker, VPS, Railway, atau Render.</span>
        </div>
      </footer>
    </div>
  );
}
