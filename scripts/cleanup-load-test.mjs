import { DatabaseSync } from 'node:sqlite';
// Standalone cleanup helper to remove synthetic loadtest_*@lentera.test accounts from SQLite after load test
const dbPath = process.env.DATABASE_PATH || './data/lentera.db';
const db = new DatabaseSync(dbPath);
const res = db.prepare("DELETE FROM users WHERE email LIKE 'loadtest_%@lentera.test'").run();
const aud = db.prepare("DELETE FROM audit_logs WHERE action = 'exam_submitted' AND target_id NOT IN (SELECT id FROM exam_attempts)").run();
console.log(`Cleaned ${res.changes} loadtest users and ${aud.changes} orphan audit entries.`);
