'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { StatusPill } from './StatusPill';
import { attemptStatusLabel, formatDateTime } from '@/lib/format';

interface AttemptRow {
  id: string;
  exam_id: string;
  exam_title: string;
  class_name: string;
  status: string;
  auto_score: number;
  manual_score: number;
  total_score: number;
  max_score: number;
  passing_score: number;
  submitted_at: string | null;
}

export function ResultsListClient() {
  const [attempts, setAttempts] = useState<AttemptRow[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch('/api/attempts', { cache: 'no-store' })
      .then((r) => r.json())
      .then((json) => setAttempts(json.attempts || []))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="stack-lg">
      <header className="page-head" style={{ marginBlockEnd: 0 }}>
        <div>
          <h1>Hasil &amp; Pembahasan Ujian</h1>
          <p>Tinjau riwayat skor, kunci jawaban, pembahasan soal, dan umpan balik dari guru.</p>
        </div>
      </header>

      <section className="card">
        {loading ? (
          <p className="muted" style={{ padding: '1rem', textAlign: 'center' }}>
            Memuat riwayat ujian...
          </p>
        ) : (
          <div className="table-wrapper" tabIndex={0} role="region" aria-label="Riwayat hasil ujian">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Ujian</th>
                  <th>Kelas</th>
                  <th>Dikumpulkan</th>
                  <th>Skor</th>
                  <th>Status</th>
                  <th>Aksi</th>
                </tr>
              </thead>
              <tbody>
                {attempts.length === 0 ? (
                  <tr>
                    <td colSpan={6} style={{ textAlign: 'center', color: 'var(--ink-muted)' }}>
                      Belum ada ujian yang dikerjakan.
                    </td>
                  </tr>
                ) : (
                  attempts.map((att) => {
                    const pct = att.max_score > 0 ? Math.round((att.total_score / att.max_score) * 100) : 0;
                    const st = attemptStatusLabel(att.status);
                    return (
                      <tr key={att.id}>
                        <th>{att.exam_title}</th>
                        <td data-label="Kelas" className="secondary">
                          {att.class_name}
                        </td>
                        <td data-label="Dikumpulkan" className="text-xs muted">
                          {formatDateTime(att.submitted_at)}
                        </td>
                        <td data-label="Skor" className="mono" style={{ fontWeight: 600 }}>
                          {att.status === 'in_progress' ? '-' : `${pct}% (${att.total_score}/${att.max_score})`}
                        </td>
                        <td data-label="Status">
                          <StatusPill label={st.label} tone={st.tone} />
                        </td>
                        <td data-label="Aksi">
                          {att.status === 'in_progress' ? (
                            <Link href={`/take/${att.exam_id}`} className="btn btn-sm btn-primary">
                              Lanjutkan
                            </Link>
                          ) : (
                            <Link href={`/results/${att.id}`} className="btn btn-sm btn-soft">
                              Lihat Pembahasan
                            </Link>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
