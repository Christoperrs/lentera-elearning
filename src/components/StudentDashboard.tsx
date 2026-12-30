'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  CalendarClock,
  CheckCircle2,
  Plus,
  Radio,
  Trophy,
} from 'lucide-react';
import { ModalDialog } from './ModalDialog';
import { StatusPill } from './StatusPill';
import { FormField, useFormValidationAnnouncer } from './FormField';
import { attemptStatusLabel, formatDateTime } from '@/lib/format';
import type { StudentDashboardData } from '@/lib/types';

export function StudentDashboard() {
  useFormValidationAnnouncer();
  const [data, setData] = useState<StudentDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [joinOpen, setJoinOpen] = useState(false);
  const [joinCode, setJoinCode] = useState('');
  const [joinMsg, setJoinMsg] = useState('');
  const [joinError, setJoinError] = useState('');
  const [joining, setJoining] = useState(false);

  const load = async () => {
    try {
      const res = await fetch('/api/dashboard', { cache: 'no-store' });
      const json = (await res.json()) as StudentDashboardData;
      setData(json);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    setJoinError('');
    setJoinMsg('');
    setJoining(true);
    try {
      const res = await fetch('/api/classes/join', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ join_code: joinCode }),
      });
      const json = await res.json();
      if (!res.ok) {
        setJoinError(json.error || 'Kode kelas tidak valid.');
        return;
      }
      setJoinMsg(
        json.alreadyJoined
          ? `Anda sudah terdaftar di kelas ${json.class.name}.`
          : `Berhasil bergabung ke ${json.class.name}!`
      );
      setJoinCode('');
      await load();
      setTimeout(() => setJoinOpen(false), 900);
    } finally {
      setJoining(false);
    }
  };

  if (loading || !data) {
    return (
      <div className="card" style={{ padding: '2rem', textAlign: 'center' }}>
        <p className="muted">Memuat beranda belajar Anda...</p>
      </div>
    );
  }

  const firstName = data.user.name.split(' ')[0];
  const progressPct =
    data.stats.totalModules > 0
      ? Math.round((data.stats.completedModules / data.stats.totalModules) * 100)
      : 0;

  return (
    <div className="stack-lg">
      <header className="page-head" style={{ marginBlockEnd: 0 }}>
        <div>
          {data.activeTerm ? (
            <span className="pill pill-teal" style={{ marginBlockEnd: '0.4rem' }}>
              {data.activeTerm.name}
            </span>
          ) : null}
          <h1>Halo, {firstName}</h1>
          <p>
            {data.liveExams.length > 0
              ? `Ada ${data.liveExams.length} ujian aktif. `
              : ''}
            {data.stats.openAttendance ? `${data.stats.openAttendance} presensi terbuka · ` : ''}
            {data.stats.pendingAssignments ? `${data.stats.pendingAssignments} tugas belum dikumpulkan.` : 'Lanjutkan progres belajar Anda hari ini.'}
          </p>
        </div>

        <div className="row-wrap">
          <button type="button" className="btn btn-primary" onClick={() => setJoinOpen(true)}>
            <Plus size={16} aria-hidden="true" />
            <span>Gabung Kelas</span>
          </button>
          <Link href="/report-card" className="btn">
            <Trophy size={16} aria-hidden="true" />
            <span>Rapor Semester</span>
          </Link>
        </div>
      </header>

      {data.schoolAnnouncements && data.schoolAnnouncements.length > 0 ? (
        <div className="alert alert-blue" role="status">
          <div className="text-sm">
            <strong>Pengumuman Sekolah — {data.schoolAnnouncements[0].title}:</strong>{' '}
            {data.schoolAnnouncements[0].body}
          </div>
        </div>
      ) : null}

      {/* Live Exam Callout */}
      {data.liveExams.map((exam) => (
        <section
          key={exam.id}
          className="card-dark between"
          style={{ flexWrap: 'wrap', gap: '1.25rem', padding: '1.5rem 1.75rem' }}
        >
          <div className="stack-xs">
            <div className="row" style={{ gap: '0.5rem' }}>
              <StatusPill label="Ujian Live" tone="blue" />
              <span className="text-sm muted">{exam.className}</span>
            </div>
            <h2 style={{ fontSize: 'clamp(1.35rem, 2.4vw, 1.85rem)', color: 'var(--ink-on-dark)' }}>
              {exam.title}
            </h2>
            <p className="text-sm muted">
              Sisa waktu: <strong className="mono">{exam.remainingMinutes} menit</strong> · Durasi total{' '}
              {exam.durationMinutes} menit
            </p>
          </div>

          {exam.attemptStatus === 'submitted' || exam.attemptStatus === 'graded' ? (
            <Link href={`/results/${exam.attemptId}`} className="btn btn-soft">
              <CheckCircle2 size={16} aria-hidden="true" />
              <span>Sudah Dikumpulkan — Lihat Hasil</span>
            </Link>
          ) : (
            <Link href={`/take/${exam.id}`} className="btn btn-primary btn-lg">
              <Radio size={17} aria-hidden="true" />
              <span>{exam.attemptStatus === 'in_progress' ? 'Lanjutkan Ujian' : 'Mulai Ujian Sekarang'}</span>
              <ArrowRight size={17} aria-hidden="true" />
            </Link>
          )}
        </section>
      ))}

      {/* KPI Strip */}
      <section className="grid-kpi" aria-label="Ringkasan belajar">
        <div className="card stack-xs">
          <span className="text-xs muted" style={{ fontWeight: 600 }}>
            Kelas Diikuti
          </span>
          <div className="bento-stat-val">{data.stats.enrolledClasses}</div>
          <span className="text-xs secondary">Semester berjalan</span>
        </div>
        <div className="card stack-xs">
          <span className="text-xs muted" style={{ fontWeight: 600 }}>
            Materi Selesai
          </span>
          <div className="bento-stat-val">
            {data.stats.completedModules}/{data.stats.totalModules}
          </div>
          <div className="meter" style={{ marginBlockStart: '0.2rem' }}>
            <i style={{ width: `${progressPct}%` }} />
          </div>
        </div>
        <div className="card stack-xs">
          <span className="text-xs muted" style={{ fontWeight: 600 }}>
            Rata-rata Nilai
          </span>
          <div className="bento-stat-val">{data.stats.averageScore}%</div>
          <span className="text-xs secondary">Dari {data.stats.examsTaken} ujian selesai</span>
        </div>
        <div className="card stack-xs">
          <span className="text-xs muted" style={{ fontWeight: 600 }}>
            Jadwal Berikutnya
          </span>
          <div className="bento-stat-val">{data.upcomingExams.length}</div>
          <span className="text-xs secondary">Ujian terjadwal</span>
        </div>
      </section>

      {/* Enrolled Classes */}
      <section className="stack">
        <div className="between">
          <h2 style={{ fontSize: '1.35rem' }}>Kelas Saya</h2>
          <Link href="/classes" className="text-sm" style={{ color: 'var(--accent-teal)', fontWeight: 600 }}>
            Lihat semua kelas →
          </Link>
        </div>

        <div className="grid-cards">
          {data.classes.length === 0 ? (
            <div className="card stack-sm">
              <p className="secondary">Anda belum tergabung di kelas mana pun.</p>
              <button type="button" className="btn btn-primary btn-sm" onClick={() => setJoinOpen(true)}>
                Gabung dengan Kode Kelas
              </button>
            </div>
          ) : (
            data.classes.map((cls) => (
              <Link key={cls.id} href={`/classes/${cls.id}`} className="card stack-sm">
                <div className="between">
                  <StatusPill label={cls.subject} tone={cls.accent_tone} />
                  <span className="mono text-xs muted">{cls.grade_level}</span>
                </div>
                <h3 className="font-sans-heading" style={{ fontSize: '1.05rem', fontWeight: 700 }}>
                  {cls.name}
                </h3>
                <p className="text-xs muted">{cls.teacherName}</p>
                <div className="stack-xs" style={{ marginBlockStart: '0.25rem' }}>
                  <div className="between text-xs">
                    <span className="secondary">
                      <BookOpen size={13} style={{ display: 'inline', verticalAlign: '-2px' }} aria-hidden="true" />{' '}
                      {cls.completedModules} dari {cls.totalModules} materi
                    </span>
                    <span className="mono" style={{ fontWeight: 600 }}>
                      {cls.percent}%
                    </span>
                  </div>
                  <div className="meter">
                    <i style={{ width: `${cls.percent}%` }} />
                  </div>
                </div>
              </Link>
            ))
          )}
        </div>
      </section>

      {/* Upcoming & Recent Results */}
      <div className="grid-two-aside">
        <section className="card stack">
          <h2 style={{ fontSize: '1.25rem' }}>Hasil Evaluasi Terbaru</h2>
          <div className="table-wrapper" tabIndex={0} role="region" aria-label="Hasil evaluasi terbaru">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Ujian</th>
                  <th>Kelas</th>
                  <th>Skor</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {data.recentResults.length === 0 ? (
                  <tr>
                    <td colSpan={4} style={{ textAlign: 'center', color: 'var(--ink-muted)' }}>
                      Belum ada hasil ujian yang dikumpulkan.
                    </td>
                  </tr>
                ) : (
                  data.recentResults.map((res) => {
                    const st = attemptStatusLabel(res.status);
                    return (
                      <tr key={res.attemptId}>
                        <th>
                          <Link
                            href={`/results/${res.attemptId}`}
                            style={{ textDecoration: 'underline', textDecorationColor: 'var(--border-strong)' }}
                          >
                            {res.examTitle}
                          </Link>
                        </th>
                        <td data-label="Kelas" className="secondary">
                          {res.className}
                        </td>
                        <td data-label="Skor" className="mono" style={{ fontWeight: 700 }}>
                          {res.percent}%
                        </td>
                        <td data-label="Status">
                          <StatusPill label={st.label} tone={st.tone} />
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>

        <aside className="card stack">
          <div className="row" style={{ gap: '0.5rem' }}>
            <CalendarClock size={18} color="var(--accent-amber)" aria-hidden="true" />
            <h2 style={{ fontSize: '1.15rem' }}>Ujian Terjadwal</h2>
          </div>
          {data.upcomingExams.length === 0 ? (
            <p className="text-sm muted">Belum ada jadwal ujian baru.</p>
          ) : (
            <div className="stack-sm">
              {data.upcomingExams.map((ex) => (
                <div key={ex.id} className="card-subtle stack-xs">
                  <div style={{ fontWeight: 700, fontSize: '0.92rem' }}>{ex.title}</div>
                  <div className="text-xs muted">{ex.className}</div>
                  <div className="text-xs mono secondary">
                    {formatDateTime(ex.scheduledAt)} · {ex.durationMinutes} mnt
                  </div>
                </div>
              ))}
            </div>
          )}
        </aside>
      </div>

      <ModalDialog open={joinOpen} title="Gabung Kelas Baru" onClose={() => setJoinOpen(false)}>
        <form onSubmit={handleJoin} className="dialog-body">
          <FormField
            label="Kode Kelas"
            hint="Minta kode kelas dari guru Anda, misalnya FIS-10A atau MAT-10A"
            errorText="Masukkan kode kelas minimal 4 karakter."
          >
            {(props) => (
              <input
                {...props}
                className="input mono"
                required
                minLength={4}
                autoFocus
                value={joinCode}
                onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                placeholder="FIS-10A"
              />
            )}
          </FormField>

          {joinError ? (
            <div className="alert alert-rust" role="alert">
              <span>{joinError}</span>
            </div>
          ) : null}
          {joinMsg ? (
            <div className="alert alert-teal" role="status">
              <span>{joinMsg}</span>
            </div>
          ) : null}

          <div className="dialog-foot" style={{ margin: '0 -1.4rem -1.35rem' }}>
            <button type="button" className="btn btn-soft" onClick={() => setJoinOpen(false)}>
              Batal
            </button>
            <button type="submit" className="btn btn-primary" disabled={joining}>
              {joining ? 'Memeriksa...' : 'Gabung Sekarang'}
            </button>
          </div>
        </form>
      </ModalDialog>
    </div>
  );
}
