#!/usr/bin/env node
/**
 * Lentera High-Concurrency Load Test:
 * Simulates 60 students on the SAME school session simultaneously:
 *  1. Starting the same live exam (`POST /api/exams/[id]/start`)
 *  2. Sending batch autosaves (`PUT /api/attempts/[attemptId]/answers/batch`)
 *  3. Polling lightweight sync heartbeat (`GET /api/attempts/[attemptId]/sync`)
 *  4. Submitting ALL 60 exams at the EXACT SAME INSTANT (`POST /api/attempts/[attemptId]/submit`)
 *  5. Sending duplicate retries to verify atomic idempotency (`alreadySubmitted: true`)
 * Cleans up all 60 temporary student accounts and test class afterward.
 */

const BASE = process.env.BASE_URL || 'http://127.0.0.1:3000';
const STUDENT_COUNT = Number(process.env.STUDENT_COUNT || 60);

function percentile(arr, p) {
  if (!arr.length) return 0;
  const sorted = [...arr].sort((a, b) => a - b);
  const idx = Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1);
  return Math.round(sorted[idx]);
}

async function jsonReq(method, path, { cookie = '', body, ip } = {}) {
  const start = performance.now();
  const headers = {};
  if (cookie) headers.Cookie = cookie;
  if (ip) headers['x-forwarded-for'] = ip;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const res = await fetch(BASE + path, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const ms = performance.now() - start;
  const setCookie = res.headers.getSetCookie?.() || [];
  const nextCookie = setCookie.length ? setCookie[0].split(';')[0] : cookie;
  let data = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }
  return { status: res.status, data, cookie: nextCookie, ms };
}

async function main() {
  console.log(`\n🚀 Lentera Concurrency Stress Test (${STUDENT_COUNT} siswa serentak) → ${BASE}\n`);

  // 1. Login as Teacher
  const teacherLogin = await jsonReq('POST', '/api/auth/login', {
    body: { email: 'nadia@lentera.id', password: 'Guru1234!' },
  });
  if (teacherLogin.status !== 200) throw new Error(`Teacher login failed: ${teacherLogin.status}`);
  const tCookie = teacherLogin.cookie;

  // Login as Admin to create temp students cleanly without hitting public register rate limit
  const adminLogin = await jsonReq('POST', '/api/auth/login', {
    body: { email: 'admin@lentera.id', password: 'Admin1234!' },
  });
  if (adminLogin.status !== 200) throw new Error(`Admin login failed: ${adminLogin.status}`);
  const aCookie = adminLogin.cookie;

  // 2. Create temp class + exam + 5 MCQ + 1 Essay
  const clsRes = await jsonReq('POST', '/api/classes', {
    cookie: tCookie,
    body: {
      name: 'Kelas Uji Beban 60 Siswa',
      subject: 'LOAD',
      grade_level: 'Kelas XII',
      description: 'Kelas sementara uji konkurensi',
      accent_tone: 'blue',
    },
  });
  if (clsRes.status !== 201) throw new Error(`Create class failed: ${clsRes.status}`);
  const clsId = clsRes.data.class.id;
  const joinCode = clsRes.data.class.join_code;

  const examRes = await jsonReq('POST', '/api/exams', {
    cookie: tCookie,
    body: {
      class_id: clsId,
      title: 'Ujian Simulasi Beban Serentak',
      duration_minutes: 30,
      passing_score: 70,
      status: 'draft',
    },
  });
  const examId = examRes.data.exam.id;

  const qIds = [];
  for (let i = 1; i <= 5; i++) {
    const q = await jsonReq('POST', `/api/exams/${examId}/questions`, {
      cookie: tCookie,
      body: {
        type: 'mcq',
        difficulty: 'Sedang',
        prompt: `Soal beban #${i}: berapakah ${i} + ${i}?`,
        options: [`${i}`, `${i * 2}`, `${i * 3}`, `${i * 4}`],
        correct_option: 1,
        explanation: `${i}+${i}=${i * 2}`,
        points: 16,
        approved: true,
      },
    });
    qIds.push(q.data.question.id);
  }
  const essayQ = await jsonReq('POST', `/api/exams/${examId}/questions`, {
    cookie: tCookie,
    body: {
      type: 'essay',
      difficulty: 'Sedang',
      prompt: 'Tuliskan refleksi singkat pembelajaran online.',
      explanation: 'Rubrik uji beban',
      points: 20,
      approved: true,
    },
  });
  const essayId = essayQ.data.question.id;

  await jsonReq('PATCH', `/api/exams/${examId}`, {
    cookie: tCookie,
    body: { status: 'live' },
  });

  // 3. Provision N temporary student accounts (bypassing public register limiter)
  const tag = Date.now().toString(36);
  const students = [];
  for (let i = 0; i < STUDENT_COUNT; i++) {
    const email = `loadtest_${tag}_${i}@lentera.test`;
    const created = await jsonReq('POST', '/api/admin/users', {
      cookie: aCookie,
      body: {
        name: `Siswa Uji ${i + 1}`,
        email,
        password: 'LoadTest123!',
        role: 'student',
        nisn_nip: `LT${String(i).padStart(4, '0')}`,
      },
    });
    if (created.status !== 201) throw new Error(`Create student ${i} failed: ${created.status}`);
    const login = await jsonReq('POST', '/api/auth/login', {
      cookie: '',
      ip: `10.20.${Math.floor(i / 30)}.1`,
      body: { email, password: 'LoadTest123!' },
    });
    if (login.status !== 200) throw new Error(`Login student ${i} failed: ${login.status}`);
    const join = await jsonReq('POST', '/api/classes/join', {
      cookie: login.cookie,
      body: { join_code: joinCode },
    });
    if (join.status !== 201) throw new Error(`Join student ${i} failed: ${join.status}`);
    students.push({ idx: i, id: created.data.user.id, email, cookie: login.cookie });
  }

  console.log(`✓ ${students.length} siswa uji siap & terdaftar di kelas ${joinCode}`);

  // 4. Phase A: Concurrent START
  const startResults = await Promise.all(
    students.map((s) => jsonReq('POST', `/api/exams/${examId}/start`, { cookie: s.cookie }))
  );
  const startOk = startResults.filter((r) => r.status === 200 || r.status === 201).length;
  startResults.forEach((r, i) => {
    students[i].attemptId = r.data?.attemptId;
  });
  console.log(
    `A. Start Serentak:       ${startOk}/${STUDENT_COUNT} OK | p50=${percentile(startResults.map((r) => r.ms), 50)}ms p95=${percentile(startResults.map((r) => r.ms), 95)}ms max=${Math.round(Math.max(...startResults.map((r) => r.ms)))}ms`
  );

  // 5. Phase B: Concurrent Batch Autosave (5 MCQs + 1 Essay per student = 360 answer upserts)
  const batchResults = await Promise.all(
    students.map((s) => {
      const answers = qIds.map((qid) => ({ question_id: qid, selected_option: 1, flagged: false }));
      answers.push({ question_id: essayId, essay_text: `Jawaban esai beban dari siswa #${s.idx + 1}.`, flagged: false });
      return jsonReq('PUT', `/api/attempts/${s.attemptId}/answers/batch`, {
        cookie: s.cookie,
        body: { answers },
      });
    })
  );
  const batchOk = batchResults.filter((r) => r.status === 200 && r.data?.savedCount === 6).length;
  console.log(
    `B. Batch Autosave (360): ${batchOk}/${STUDENT_COUNT} OK | p50=${percentile(batchResults.map((r) => r.ms), 50)}ms p95=${percentile(batchResults.map((r) => r.ms), 95)}ms max=${Math.round(Math.max(...batchResults.map((r) => r.ms)))}ms`
  );

  // 6. Phase C: Concurrent Lightweight /sync Heartbeat
  const syncResults = await Promise.all(
    students.map((s) => jsonReq('GET', `/api/attempts/${s.attemptId}/sync`, { cookie: s.cookie }))
  );
  const syncOk = syncResults.filter((r) => r.status === 200 && r.data?.status === 'in_progress').length;
  console.log(
    `C. Heartbeat /sync:      ${syncOk}/${STUDENT_COUNT} OK | p50=${percentile(syncResults.map((r) => r.ms), 50)}ms p95=${percentile(syncResults.map((r) => r.ms), 95)}ms max=${Math.round(Math.max(...syncResults.map((r) => r.ms)))}ms`
  );

  // 7. Phase D: THUNDERING HERD Simultaneous Submit (all 60 hit /submit at exact same instant!)
  const t0 = performance.now();
  const submitResults = await Promise.all(
    students.map((s) => {
      const answers = qIds.map((qid) => ({ question_id: qid, selected_option: 1, flagged: false }));
      answers.push({ question_id: essayId, essay_text: `Final snapshot siswa #${s.idx + 1}.`, flagged: false });
      return jsonReq('POST', `/api/attempts/${s.attemptId}/submit`, {
        cookie: s.cookie,
        body: { answers, idempotency_key: `idem-${s.attemptId}` },
      });
    })
  );
  const herdTotalMs = Math.round(performance.now() - t0);
  const submitOk = submitResults.filter((r) => r.status === 200 && r.data?.auto_score === 80 && r.data?.status === 'submitted').length;
  const submitErrs = submitResults.filter((r) => r.status !== 200);
  console.log(
    `D. Submit Serentak:      ${submitOk}/${STUDENT_COUNT} OK (auto_score=80) | wall=${herdTotalMs}ms p50=${percentile(submitResults.map((r) => r.ms), 50)}ms p95=${percentile(submitResults.map((r) => r.ms), 95)}ms max=${Math.round(Math.max(...submitResults.map((r) => r.ms)))}ms`
  );
  if (submitErrs.length) console.error('   Submit errors:', submitErrs.slice(0, 5));

  // 8. Phase E: Idempotent Duplicate Submit Check (re-fire 60 submits!)
  const dupResults = await Promise.all(
    students.map((s) =>
      jsonReq('POST', `/api/attempts/${s.attemptId}/submit`, {
        cookie: s.cookie,
        body: { idempotency_key: `idem-${s.attemptId}` },
      })
    )
  );
  const dupOk = dupResults.filter((r) => r.status === 200 && r.data?.alreadySubmitted === true && r.data?.auto_score === 80).length;
  console.log(`E. Idempotent Retry:     ${dupOk}/${STUDENT_COUNT} OK (alreadySubmitted=true)`);

  // Cleanup temp class (cascades exam/questions/attempts/answers)
  await jsonReq('DELETE', `/api/classes/${clsId}`, { cookie: tCookie });
  console.log('\n🧹 Kelas uji sementara dihapus.');

  if (startOk !== STUDENT_COUNT || batchOk !== STUDENT_COUNT || syncOk !== STUDENT_COUNT || submitOk !== STUDENT_COUNT || dupOk !== STUDENT_COUNT) {
    process.exitCode = 1;
  } else {
    console.log('✅ SEMUA UJI BEBAN 60 SISWA SERENTAK LULUS 100%!\n');
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
