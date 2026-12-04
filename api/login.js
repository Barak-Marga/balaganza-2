// כניסת DJ / בעלים: הסיסמה נבדקת כאן בשרת, והדפדפן מקבל טוקן כניסה של Firebase.
import { getAdmin, readBody, sameOrigin, safeEqual, checkLock, recordFail, clearFails } from './_firebaseAdmin.js';

const MAX_ATTEMPTS = 10;
const LOCK_MS = 60 * 60 * 1000;

export default async function handler(req, res) {
  if (!sameOrigin(req, res)) return;
  const { user, password } = readBody(req);
  const u = String(user || '');
  if (!/^(owner|dj\d{1,3})$/.test(u) || typeof password !== 'string' || !password || password.length > 200) {
    return res.status(400).json({ error: 'bad_request' });
  }
  try {
    const admin = getAdmin();
    const db = admin.database();
    const lock = await checkLock(db, u, MAX_ATTEMPTS, LOCK_MS);
    if (lock.locked) return res.status(429).json({ error: 'locked', minutes: lock.minutes });

    const stored = (await db.ref('config/passwords/' + u).get()).val();
    if (typeof stored !== 'string' || !stored || !safeEqual(stored, password)) {
      const r = await recordFail(lock);
      return res.status(401).json({ error: r.locked ? 'locked' : 'wrong', attempts: r.count, max: MAX_ATTEMPTS, minutes: r.locked ? 60 : undefined });
    }
    await clearFails(lock);
    const role = u === 'owner' ? 'owner' : 'dj';
    const token = await admin.auth().createCustomToken('staff_' + u, { role, djId: u });
    return res.status(200).json({ token, role, djId: u });
  } catch (e) {
    console.error('login error', e);
    return res.status(500).json({ error: 'server' });
  }
}
