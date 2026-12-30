'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { ArrowRight, GraduationCap, UserCheck } from 'lucide-react';
import { BrandMark } from '@/components/BrandMark';
import { FormField, useFormValidationAnnouncer } from '@/components/FormField';

export default function LoginPage() {
  useFormValidationAnnouncer();
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const submitLogin = async (targetEmail: string, targetPassword: string) => {
    setError('');
    setLoading(true);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: targetEmail, password: targetPassword }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Gagal masuk ke akun.');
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

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    submitLogin(email, password);
  };

  const fillDemo = (role: 'admin' | 'teacher' | 'student') => {
    if (role === 'admin') {
      setEmail('admin@lentera.id');
      setPassword('Admin1234!');
    } else if (role === 'teacher') {
      setEmail('nadia@lentera.id');
      setPassword('Guru1234!');
    } else {
      setEmail('raka@lentera.id');
      setPassword('Siswa1234!');
    }
    setError('');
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
            Satu ruang kerja untuk mengajar, belajar, dan mengevaluasi.
          </h1>
          <p style={{ color: 'var(--ink-on-dark-muted)', maxInlineSize: '42ch', lineHeight: 1.65 }}>
            Admin mengelola tahun ajaran dan akun. Guru menyusun modul, tugas, presensi, dan ujian
            live. Siswa mengikuti kelas, berdiskusi, ujian, hingga mencetak rapor semester.
          </p>
        </div>

        <div className="stack-xs text-sm" style={{ color: 'var(--ink-on-dark-muted)' }}>
          <span className="mono text-xs">AKUN DEMO PENGUJIAN</span>
          <span>Admin: admin@lentera.id · Admin1234!</span>
          <span>Guru: nadia@lentera.id · Guru1234!</span>
          <span>Siswa: raka@lentera.id · Siswa1234!</span>
        </div>
      </aside>

      <main className="auth-form-panel">
        <div className="card stack-lg" style={{ inlineSize: '100%', maxInlineSize: '450px', padding: '2rem' }}>
          <div className="stack-xs">
            <h2 style={{ fontSize: '1.65rem' }}>Masuk ke akun Anda</h2>
            <p className="muted text-sm">Gunakan email terdaftar atau coba dengan akun demo di bawah.</p>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '0.5rem' }}>
            <button
              type="button"
              className="btn btn-soft btn-sm"
              onClick={() => fillDemo('admin')}
            >
              <span>Admin</span>
            </button>
            <button
              type="button"
              className="btn btn-soft btn-sm"
              onClick={() => fillDemo('teacher')}
            >
              <UserCheck size={14} aria-hidden="true" />
              <span>Guru</span>
            </button>
            <button
              type="button"
              className="btn btn-soft btn-sm"
              onClick={() => fillDemo('student')}
            >
              <GraduationCap size={14} aria-hidden="true" />
              <span>Siswa</span>
            </button>
          </div>

          {error ? (
            <div className="alert alert-rust" role="alert">
              <span>{error}</span>
            </div>
          ) : null}

          <form onSubmit={handleSubmit} className="stack">
            <FormField
              label="Alamat Email"
              hint="Format: nama@sekolah.id"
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
                  placeholder="nadia@lentera.id"
                />
              )}
            </FormField>

            <FormField
              label="Kata Sandi"
              hint="Minimal 6 karakter"
              errorText="Kata sandi minimal terdiri dari 6 karakter."
            >
              {(props) => (
                <input
                  {...props}
                  className="input"
                  type="password"
                  name="password"
                  required
                  minLength={6}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Masukkan kata sandi"
                />
              )}
            </FormField>

            <button type="submit" className="btn btn-primary btn-lg" disabled={loading}>
              <span>{loading ? 'Memeriksa...' : 'Masuk'}</span>
              <ArrowRight size={17} aria-hidden="true" />
            </button>
          </form>

          <p className="text-sm secondary" style={{ textAlign: 'center' }}>
            Belum punya akun?{' '}
            <Link href="/register" style={{ color: 'var(--accent-teal)', fontWeight: 700 }}>
              Daftar sekarang
            </Link>
          </p>
        </div>
      </main>
    </div>
  );
}
