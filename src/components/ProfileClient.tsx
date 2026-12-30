'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Check, Save } from 'lucide-react';
import { AvatarBadge } from './AvatarBadge';
import { FormField, useFormValidationAnnouncer } from './FormField';
import type { AvatarTone, SessionUser } from '@/lib/types';

export function ProfileClient({ initialUser }: { initialUser: SessionUser }) {
  useFormValidationAnnouncer();
  const router = useRouter();
  const [name, setName] = useState(initialUser.name);
  const [bio, setBio] = useState(initialUser.bio);
  const [tone, setTone] = useState<AvatarTone>(initialUser.avatar_tone);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg('');
    setError('');
    setSaving(true);
    try {
      const res = await fetch('/api/profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name,
          bio,
          avatar_tone: tone,
          ...(newPassword ? { current_password: currentPassword, new_password: newPassword } : {}),
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || 'Gagal menyimpan profil.');
        return;
      }
      setCurrentPassword('');
      setNewPassword('');
      setMsg('Profil berhasil diperbarui.');
      router.refresh();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="stack-lg" style={{ maxInlineSize: '680px' }}>
      <header className="page-head" style={{ marginBlockEnd: 0 }}>
        <div>
          <h1>Pengaturan Profil</h1>
          <p>Perbarui identitas tampilan, bio singkat, dan keamanan akun Anda.</p>
        </div>
      </header>

      <form onSubmit={handleSave} className="card stack-lg">
        <div className="row" style={{ gap: '1rem' }}>
          <AvatarBadge name={name} tone={tone} size="lg" />
          <div>
            <div style={{ fontWeight: 700, fontSize: '1.1rem' }}>{name}</div>
            <div className="text-sm muted">
              {initialUser.email} · {initialUser.role === 'teacher' ? 'Akun Guru' : 'Akun Siswa'}
            </div>
          </div>
        </div>

        {error ? <div className="alert alert-rust">{error}</div> : null}
        {msg ? (
          <div className="alert alert-teal">
            <Check size={16} aria-hidden="true" />
            <span>{msg}</span>
          </div>
        ) : null}

        <FormField label="Nama Lengkap" errorText="Minimal 2 karakter.">
          {(props) => (
            <input
              {...props}
              className="input"
              required
              minLength={2}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          )}
        </FormField>

        <div className="field">
          <label htmlFor="pf-tone">Warna Inisial Avatar</label>
          <select id="pf-tone" className="select" value={tone} onChange={(e) => setTone(e.target.value as AvatarTone)}>
            <option value="teal">Biru Cobalt</option>
            <option value="amber">Kuning Amber</option>
            <option value="blue">Biru Langit</option>
            <option value="rust">Terracotta</option>
          </select>
        </div>

        <div className="field">
          <label htmlFor="pf-bio">Bio Singkat</label>
          <textarea
            id="pf-bio"
            className="textarea"
            value={bio}
            onChange={(e) => setBio(e.target.value)}
            placeholder="Mata pelajaran atau minat belajar..."
          />
        </div>

        <div className="card-subtle stack-sm">
          <h2 style={{ fontSize: '1rem' }}>Ubah Kata Sandi (Opsional)</h2>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
            <div className="field">
              <label htmlFor="pf-old">Kata Sandi Saat Ini</label>
              <input
                id="pf-old"
                type="password"
                className="input"
                autoComplete="current-password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="pf-new">Kata Sandi Baru</label>
              <input
                id="pf-new"
                type="password"
                className="input"
                autoComplete="new-password"
                minLength={8}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Min. 8 karakter"
              />
            </div>
          </div>
        </div>

        <div>
          <button type="submit" className="btn btn-primary" disabled={saving}>
            <Save size={16} aria-hidden="true" />
            <span>{saving ? 'Menyimpan...' : 'Simpan Perubahan'}</span>
          </button>
        </div>
      </form>
    </div>
  );
}
