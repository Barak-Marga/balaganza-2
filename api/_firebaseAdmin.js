// Firebase Admin — רץ רק בשרת (Vercel). המפתח מגיע ממשתנה הסביבה FIREBASE_SERVICE_ACCOUNT ולעולם לא מגיע לדפדפן.
import admin from 'firebase-admin';

const DB_URL = process.env.FIREBASE_DATABASE_URL || 'https://balaganza-default-rtdb.firebaseio.com';

export function getAdmin() {
  if (!admin.apps.length) {
    if (process.env.FIREBASE_AUTH_EMULATOR_HOST || process.env.FIREBASE_DATABASE_EMULATOR_HOST) {
      admin.initializeApp({ projectId: process.env.GCLOUD_PROJECT || 'balaganza', databaseURL: DB_URL });
    } else {
      const raw = process.env.FIREBASE_SERVICE_ACCOUNT;
      if (!raw) throw new Error('Missing FIREBASE_SERVICE_ACCOUNT env var');
      const sa = JSON.parse(raw);
      admin.initializeApp({ credential: admin.credential.cert(sa), databaseURL: DB_URL });
    }
  }
  return admin;
}

export function readBody(req) {
  const b = req.body;
  if (!b) return {};
  if (typeof b === 'string') { try { return JSON.parse(b); } catch { return {}; } }
  return b;
}

export function sameOrigin(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') { res.status(405).json({ error: 'method' }); return false; }
  return true;
}

// השוואה בזמן קבוע (לא מדליפה כמה תווים נכונים)
import { timingSafeEqual, createHash } from 'crypto';
export function safeEqual(a, b) {
  const ha = createHash('sha256').update(String(a)).digest();
  const hb = createHash('sha256').update(String(b)).digest();
  return timingSafeEqual(ha, hb);
}

// נעילה אחרי ניסיונות כושלים — נשמר ב-secure/ (אין גישה מהדפדפן)
export async function checkLock(db, key, max, windowMs) {
  const ref = db.ref('secure/loginAttempts/' + key);
  const v = (await ref.get()).val() || {};
  if (v.lockUntil && Date.now() < v.lockUntil) return { locked: true, minutes: Math.ceil((v.lockUntil - Date.now()) / 60000) };
  return { locked: false, ref, v, max, windowMs };
}
export async function recordFail(lock) {
  const count = (lock.v.count || 0) + 1;
  if (count >= lock.max) { await lock.ref.set({ count: 0, lockUntil: Date.now() + lock.windowMs }); return { count, locked: true }; }
  await lock.ref.set({ count, lockUntil: null, last: Date.now() });
  return { count, locked: false };
}
export async function clearFails(lock) { await lock.ref.remove(); }
