// כניסת חוגג/ת: הקוד נבדק בשרת מול celebrantPasses/{room} (לא קריא לאורחים), ומחזיר טוקן שמוגבל לאירוע הזה בלבד.
import { getAdmin, readBody, sameOrigin, safeEqual, checkLock, recordFail, clearFails } from './_firebaseAdmin.js';

const MAX_ATTEMPTS = 15;
const LOCK_MS = 15 * 60 * 1000;

export default async function handler(req, res) {
  if (!sameOrigin(req, res)) return;
  const { room, code } = readBody(req);
  const r = String(room || '');
  const c = String(code || '').trim();
  if (!r || r.length > 120 || /[.#$\[\]\/]/.test(r) || !c || c.length > 60) return res.status(400).json({ error: 'bad_request' });
  try {
    const admin = getAdmin();
    const db = admin.database();
    const lockKey = 'celeb_' + Buffer.from(r).toString('hex').slice(0, 120);
    const lock = await checkLock(db, lockKey, MAX_ATTEMPTS, LOCK_MS);
    if (lock.locked) return res.status(429).json({ error: 'locked', minutes: lock.minutes });

    let stored = (await db.ref('celebrantPasses/' + r).get()).val();
    if (stored == null) stored = (await db.ref('events/' + r + '/celebrantPass').get()).val(); // תאימות לאירועים ישנים לפני ההעברה
    if (stored == null || stored === '') return res.status(404).json({ error: 'no_code' });
    if (!safeEqual(String(stored).trim(), c)) { await recordFail(lock); return res.status(401).json({ error: 'wrong' }); }
    await clearFails(lock);
    const uid = 'celeb_' + createUidPart(r);
    const token = await admin.auth().createCustomToken(uid, { role: 'celebrant', room: r });
    return res.status(200).json({ token });
  } catch (e) {
    console.error('celebrant error', e);
    return res.status(500).json({ error: 'server' });
  }
}
import { createHash } from 'crypto';
function createUidPart(r) { return createHash('sha256').update(r).digest('hex').slice(0, 24); }
