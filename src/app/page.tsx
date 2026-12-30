import Link from 'next/link';
import { redirect } from 'next/navigation';
import {
  ArrowRight,
  BarChart3,
  BookOpen,
  CheckCircle2,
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
      <header className="site-header is-wide">
        <div className="header-inner">
          <Link href="/" className="brand-link">
            <span className="brand-badge">
              <BrandMark size={19} />
            </span>
            <span>Lentera</span>
          </Link>

          <div className="header-actions">
            <Link href="/login" className="btn btn-ghost">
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
                  fontSize: 'clamp(2.35rem, 5vw, 3.8rem)',
                  lineHeight: 1.06,
                  letterSpacing: '-0.03em',
                }}
              >
                Ruang belajar dan evaluasi kelas yang tenang, modular, dan siap pakai.
              </h1>
              <p
                className="secondary"
                style={{ fontSize: '1.08rem', maxInlineSize: '54ch', lineHeight: 1.65 }}
              >
                Kelola kelas dengan kode gabung unik, terbitkan materi bacaan terstruktur,
                susun ujian pilihan ganda maupun esai, awasi ujian berlangsung secara langsung,
                dan rekap nilai ke CSV dari satu platform mandiri.
              </p>
            </div>

            <div className="row-wrap">
              <Link href="/login" className="btn btn-primary btn-lg">
                <span>Masuk ke Lentera</span>
                <ArrowRight size={18} aria-hidden="true" />
              </Link>
              <Link href="/register" className="btn btn-lg">
                Buat Akun Guru / Siswa
              </Link>
            </div>

            <div className="row-wrap text-sm muted" style={{ gap: '1.25rem' }}>
              <span className="row" style={{ gap: '0.4rem' }}>
                <CheckCircle2 size={16} color="var(--accent-teal)" aria-hidden="true" />
                Multi-peran Guru &amp; Siswa
              </span>
              <span className="row" style={{ gap: '0.4rem' }}>
                <CheckCircle2 size={16} color="var(--accent-teal)" aria-hidden="true" />
                Dashboard widget bisa disusun
              </span>
              <span className="row" style={{ gap: '0.4rem' }}>
                <CheckCircle2 size={16} color="var(--accent-teal)" aria-hidden="true" />
                Siap deploy dengan Docker
              </span>
            </div>
          </div>

          <div className="card-dark stack-lg" style={{ padding: '1.75rem' }}>
            <div className="between">
              <span className="pill" style={{ background: 'rgba(125, 211, 252, 0.16)', color: 'var(--accent-sky)' }}>
                Alur Lengkap E-Learning
              </span>
              <span className="mono text-xs muted">SQLite · Next.js</span>
            </div>

            <div className="stack-sm">
              {[
                {
                  icon: BookOpen,
                  title: 'Kelas & Modul Materi',
                  desc: 'Buat kelas dengan kode gabung unik, tulis modul terstruktur, dan pantau progres baca siswa.',
                },
                {
                  icon: ClipboardCheck,
                  title: 'Pembuat Ujian & Koreksi Esai',
                  desc: 'Dukungan pilihan ganda (dinilai otomatis) serta esai dengan rubrik dan umpan balik guru.',
                },
                {
                  icon: Radio,
                  title: 'Ujian & Pengawasan Live',
                  desc: 'Timer tersinkron server, autosave jawaban, deteksi pindah tab, dan kirim peringatan langsung.',
                },
                {
                  icon: BarChart3,
                  title: 'Analitik & Ekspor Nilai',
                  desc: 'Distribusi skor kelas, analisis butir soal tersulit, serta unduhan rekap nilai format CSV.',
                },
              ].map((item) => {
                const Icon = item.icon;
                return (
                  <div key={item.title} className="insight-item" style={{ padding: '0.95rem 1rem' }}>
                    <div className="row" style={{ gap: '0.65rem' }}>
                      <span
                        style={{
                          inlineSize: 34,
                          blockSize: 34,
                          borderRadius: 10,
                          background: 'rgba(125, 211, 252, 0.14)',
                          color: 'var(--accent-sky)',
                          display: 'grid',
                          placeItems: 'center',
                          flexShrink: 0,
                        }}
                      >
                        <Icon size={17} aria-hidden="true" />
                      </span>
                      <div>
                        <div className="font-sans-heading" style={{ fontSize: '0.95rem' }}>
                          {item.title}
                        </div>
                        <p className="text-xs muted" style={{ marginBlockStart: '0.15rem' }}>
                          {item.desc}
                        </p>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            <div
              className="between"
              style={{
                paddingBlockStart: '0.85rem',
                borderBlockStart: '1px solid rgba(255,255,255,0.1)',
              }}
            >
              <span className="row text-xs muted" style={{ gap: '0.4rem' }}>
                <ShieldCheck size={15} color="var(--accent-sky)" aria-hidden="true" />
                Tersedia akun demo Guru &amp; Siswa di halaman masuk
              </span>
            </div>
          </div>
        </section>
      </main>

      <footer
        style={{
          borderBlockStart: '1px solid var(--border-subtle)',
          paddingBlock: '1.25rem',
          color: 'var(--ink-muted)',
          fontSize: '0.84rem',
        }}
      >
        <div className="container between" style={{ flexWrap: 'wrap' }}>
          <span>Lentera — Platform E-Learning &amp; Evaluasi Mandiri</span>
          <span>100% portabel dengan Docker, VPS, Railway, atau Render.</span>
        </div>
      </footer>
    </div>
  );
}
