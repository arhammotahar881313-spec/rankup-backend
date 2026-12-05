const express = require('express');
const { pool } = require('../db');
const { requireAuth } = require('../middleware/auth');
const router = express.Router();

// تابع کمکی برای اضافه کردن ثبت‌نام‌ها
async function withRegistrations(t) {
  const [regs] = await pool.query('SELECT user_id FROM registrations WHERE tournament_id=?', [t.id]);
  return { ...t, registered: regs.map(r => r.user_id) };
}

// 1. دریافت لیست همه مسابقات
router.get('/', async (req, res, next) => {
  try {
    const [rows] = await pool.query('SELECT * FROM tournaments ORDER BY date DESC');
    const list = await Promise.all(rows.map(withRegistrations));
    res.json(list);
  } catch (e) { next(e); }
});

// 2. دریافت اطلاعات یک مسابقه
router.get('/:id', async (req, res, next) => {
  try {
    const [rows] = await pool.query('SELECT * FROM tournaments WHERE id=?', [req.params.id]);
    if (!rows.length) return res.status(404).json({ error: 'مسابقه یافت نشد.' });
    res.json(await withRegistrations(rows[0]));
  } catch (e) { next(e); }
});

// 3. ثبت‌نام کاربر در مسابقه (جدید!)
router.post('/:id/register', requireAuth, async (req, res, next) => {
  const conn = await pool.getConnection();
  try {
    const tournamentId = req.params.id;
    const userId = req.user.id; // از توکن JWT گرفته می‌شه

    await conn.beginTransaction();

    // قفل کردن رکورد برای جلوگیری از ثبت‌نام همزمان
    const [tRows] = await conn.query('SELECT * FROM tournaments WHERE id=? FOR UPDATE', [tournamentId]);
    if (!tRows.length) { await conn.rollback(); return res.status(404).json({ error: 'مسابقه یافت نشد.' }); }
    const t = tRows[0];

    if (t.status === 'finished') { await conn.rollback(); return res.status(400).json({ error: 'مسابقه پایان یافته است.' }); }

    // چک کردن ظرفیت
    const [countRows] = await conn.query('SELECT COUNT(*) AS c FROM registrations WHERE tournament_id=?', [tournamentId]);
    if (countRows[0].c >= t.capacity) { await conn.rollback(); return res.status(400).json({ error: 'ظرفیت مسابقه تکمیل است.' }); }

    // ثبت‌نام
    try {
      await conn.query(
        'INSERT INTO registrations (tournament_id, user_id, registered_at) VALUES (?,?,?)',
        [tournamentId, userId, new Date().toLocaleDateString('fa-IR')]
      );
    } catch (err) {
      if (err.code === 'ER_DUP_ENTRY') {
        await conn.rollback();
        return res.status(409).json({ error: 'شما قبلاً در این مسابقه ثبت‌نام کرده‌اید.' });
      }
      throw err;
    }

    // دادن ۵۰ امتیاز به کاربر
    await conn.query('UPDATE users SET points = points + 50 WHERE id=?', [userId]);
    await conn.query(
      'INSERT INTO point_history (user_id, amount, reason, date) VALUES (?,?,?,?)',
      [userId, 50, 'شرکت در مسابقه', new Date().toLocaleDateString('fa-IR')]
    );

    await conn.commit();
    res.json({ ok: true });
  } catch (e) {
    await conn.rollback();
    next(e);
  } finally {
    conn.release();
  }
});

module.exports = router;