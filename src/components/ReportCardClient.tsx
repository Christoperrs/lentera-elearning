'use client';

import { useEffect, useState } from 'react';
import { Printer } from 'lucide-react';
import { StatusPill } from './StatusPill';

interface ReportCardRow {
  classId: string;
  className: string;
  subject: string;
  gradeLevel: string;
  teacherName: string;
  attendancePresent: number;
  attendanceTotal: number;
  attendancePct: number;
  modulesCompleted: number;
  modulesTotal: number;
  modulePct: number;
  assignmentAvg: number | null;
  examAvg: number | null;
  finalScore: number;
  predicate: string;
}

interface ReportCardPayload {
  term: { name: string; semester: string } | null;
  student: { name: string; email: string; nisn_nip: string };
  weights: { attendance: number; assignments: number; exams: number };
  overallAverage: number;
  overallPredicate: string;
  rows: ReportCardRow[];
}

export function ReportCardClient() {
  const [data, setData] = useState<ReportCardPayload | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch('/api/report-card', { cache: 'no-store' })
      .then((r) => r.json())
      .then((json) => setData(json))
      .finally(() => setLoading(false));
  }, []);

  if (loading || !data) {
    return (
      <div className="card" style={{ padding: '2rem', textAlign: 'center' }}>
        <p className="muted">Menghitung rapor semester Anda...</p>
      </div>
    );
  }

  return (
    <div className="stack-lg">
      <header className="page-head no-print" style={{ marginBlockEnd: 0 }}>
        <div>
          <h1>Rapor Hasil Belajar Online</h1>
          <p>
            Rekap otomatis terbobot: {data.weights.attendance}% Kehadiran · {data.weights.assignments}% Tugas ·{' '}
            {data.weights.exams}% Ujian.
          </p>
        </div>
        <button type="button" className="btn btn-dark" onClick={() => window.print()}>
          <Printer size={16} aria-hidden="true" />
          <span>Cetak Rapor (PDF)</span>
        </button>
      </header>

      <section className="card stack-lg" style={{ padding: '2rem' }}>
        <div
          className="between"
          style={{
            flexWrap: 'wrap',
            gap: '1rem',
            paddingBlockEnd: '1.25rem',
            borderBlockEnd: '2px solid var(--surface-dark)',
          }}
        >
          <div className="stack-xs">
            <span className="mono text-xs muted">LAPORAN CAPAIAN AKADEMIK · SMA LENTERA</span>
            <h2 style={{ fontSize: '1.5rem' }}>{data.student.name}</h2>
            <span className="text-sm secondary">
              NISN: <strong className="mono">{data.student.nisn_nip}</strong> · {data.student.email}
            </span>
            {data.term ? <span className="text-xs muted">{data.term.name}</span> : null}
          </div>

          <div className="card-subtle" style={{ textAlign: 'end', minInlineSize: '180px' }}>
            <span className="text-xs muted">Rata-rata Nilai Akhir</span>
            <div className="font-display" style={{ fontSize: '2.4rem', lineHeight: 1.05, color: 'var(--accent-teal)' }}>
              {data.overallAverage}
            </div>
            <StatusPill label={data.overallPredicate} tone={data.overallAverage >= 80 ? 'teal' : 'amber'} />
          </div>
        </div>

        <div className="table-wrapper" tabIndex={0} role="region" aria-label="Tabel rapor semester">
          <table className="data-table">
            <thead>
              <tr>
                <th>Mata Pelajaran &amp; Kelas</th>
                <th>Pengajar</th>
                <th>Presensi (20%)</th>
                <th>Progres Materi</th>
                <th>Tugas (30%)</th>
                <th>Ujian (50%)</th>
                <th>Nilai Akhir</th>
                <th>Predikat</th>
              </tr>
            </thead>
            <tbody>
              {data.rows.length === 0 ? (
                <tr>
                  <td colSpan={8} style={{ textAlign: 'center', color: 'var(--ink-muted)' }}>
                    Belum ada kelas yang diikuti.
                  </td>
                </tr>
              ) : (
                data.rows.map((r) => (
                  <tr key={r.classId}>
                    <th>
                      <div>{r.subject}</div>
                      <div className="text-xs muted" style={{ fontWeight: 400 }}>{r.className}</div>
                    </th>
                    <td data-label="Pengajar" className="text-xs secondary">{r.teacherName}</td>
                    <td data-label="Presensi" className="mono">{r.attendancePct}% ({r.attendancePresent}/{r.attendanceTotal})</td>
                    <td data-label="Materi" className="mono">{r.modulePct}% ({r.modulesCompleted}/{r.modulesTotal})</td>
                    <td data-label="Tugas" className="mono">{r.assignmentAvg !== null ? `${r.assignmentAvg}` : '0'}</td>
                    <td data-label="Ujian" className="mono">{r.examAvg !== null ? `${r.examAvg}` : '0'}</td>
                    <td data-label="Nilai Akhir" className="mono" style={{ fontWeight: 700, fontSize: '1rem' }}>
                      {r.finalScore}
                    </td>
                    <td data-label="Predikat">
                      <StatusPill label={r.predicate} tone={r.finalScore >= 80 ? 'teal' : r.finalScore >= 70 ? 'amber' : 'rust'} />
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="between text-xs muted" style={{ paddingBlockStart: '1rem', borderBlockStart: '1px solid var(--border-subtle)', flexWrap: 'wrap' }}>
          <span>Predikat: A (≥90) · B (80–89) · C (70–79) · D (&lt;70)</span>
          <span>Dokumen dihasilkan otomatis oleh sistem Lentera.</span>
        </div>
      </section>
    </div>
  );
}
