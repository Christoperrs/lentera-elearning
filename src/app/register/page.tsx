'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { ArrowRight, GraduationCap, UserCheck } from 'lucide-react';
import { BrandMark } from '@/components/BrandMark';
import { FormField, useFormValidationAnnouncer } from '@/components/FormField';
import type { UserRole } from '@/lib/types';

export default function RegisterPage() {
  useFormValidationAnnouncer();
  const router = useRouter();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<UserRole>('student');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, email, password, role }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Gagal mendaftarkan akun.');
        return;
      }
      router.push('/dashboard');
      router.refresh();
    } catch {
      setError('Tidak dapat terhubung ke server.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-shell">
      <aside className="auth-brand-panel">
        <Link href="/" className="brand-link" style={{ color: 'var(--ink-on-dark)' }}>
          <span className="brand-badge" style={{ background: 'var(--surface-dark-elev)', color: 'var(--accent-sky)' }}>
            <BrandMark size={19} />
          </span>
          <span>Lentera</span>
        </Link>

        <div className="stack">
          <h1 style={{ fontSize: 'clamp(1.9rem, 3.2vw, 2.75rem)', lineHeight: 1.12 }}>
            Mulai kelas digital Anda dalam hitungan menit.
          </h1>
          <p style={{ color: 'var(--ink-on-dark-muted)', maxInlineSize: '42ch', lineHeight: 1.65 }}>
            Pilih peran sesuai kebutuhan Anda. Akun guru dapat membuat kelas, materi, dan ujian;
            akun siswa dapat langsung bergabung ke kelas menggunakan kode unik.
          </p>
        </div>

        <span className="text-xs muted">Data tersimpan aman dengan enkripsi bcrypt &amp; sesi cookie HTTP-only.</span>
      </aside>

      <main className="auth-form-panel">
        <div className="card stack-lg" style={{ inlineSize: '100%', maxInlineSize: '450px', padding: '2rem' }}>
          <div className="stack-xs">
            <h2 style={{ fontSize: '1.65rem' }}>Daftar akun baru</h2>
            <p className="muted text-sm">Lengkapi data di bawah untuk mulai menggunakan Lentera.</p>
          </div>

          {error ? (
            <div className="alert alert-rust" role="alert">
              <span>{error}</span>
            </div>
          ) : null}

          <form onSubmit={handleSubmit} className="stack">
            <div className="field">
              <span style={{ fontSize: '0.85rem', fontWeight: 600 }}>Daftar sebagai</span>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.6rem' }}>
                <button
                  type="button"
                  className="option-choice"
                  aria-pressed={role === 'student'}
                  onClick={() => setRole('student')}
                >
                  <GraduationCap size={18} aria-hidden="true" />
                  <span>Siswa</span>
                </button>
                <button
                  type="button"
                  className="option-choice"
                  aria-pressed={role === 'teacher'}
                  onClick={() => setRole('teacher')}
                >
                  <UserCheck size={18} aria-hidden="true" />
                  <span>Guru</span>
                </button>
              </div>
            </div>

            <FormField
              label="Nama Lengkap"
              hint="Akan tampil pada kelas dan rekap nilai"
              errorText="Nama lengkap minimal 2 karakter."
            >
              {(props) => (
                <input
                  {...props}
                  className="input"
                  type="text"
                  name="name"
                  required
                  minLength={2}
                  autoComplete="name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Contoh: Nadia Pratama"
                />
              )}
            </FormField>

            <FormField
              label="Alamat Email"
              hint="Gunakan email aktif Anda"
              errorText="Masukkan alamat email yang valid."
            >
              {(props) => (
                <input
                  {...props}
                  className="input"
                  type="email"
                  name="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="nama@sekolah.id"
                />
              )}
            </FormField>

            <FormField
              label="Kata Sandi"
              hint="Minimal 8 karakter"
              errorText="Kata sandi minimal terdiri dari 8 karakter."
            >
              {(props) => (
                <input
                  {...props}
                  className="input"
                  type="password"
                  name="password"
                  required
                  minLength={8}
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Buat kata sandi aman"
                />
              )}
            </FormField>

            <button type="submit" className="btn btn-primary btn-lg" disabled={loading}>
              <span>{loading ? 'Membuat akun...' : 'Buat Akun'}</span>
              <ArrowRight size={17} aria-hidden="true" />
            </button>
          </form>

          <p className="text-sm secondary" style={{ textAlign: 'center' }}>
            Sudah memiliki akun?{' '}
            <Link href="/login" style={{ color: 'var(--accent-teal)', fontWeight: 700 }}>
              Masuk di sini
            </Link>
          </p>
        </div>
      </main>
    </div>
  );
}
