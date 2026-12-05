const express = require('express');
const { pool } = require('../db');
const { requireAuth, requireAdmin } = require('../middleware/auth');
const router = express.Router();

// 1. دریافت اطلاعات فصل جاری
router.get('/current', async (req, res, next) => {
  try {
    const [rows] = await pool.query("SELECT * FROM seasons WHERE status = 'active' ORDER BY id DESC LIMIT 1");
    if (!rows.length) return res.status(404).json({ error: 'فصل فعالی وجود ندارد.' });
    res.json(rows[0]);
  } catch (e) { next(e); }
});

// 2. دریافت رتبه‌بندی فصل جاری
router.get('/leaderboard', async (req, res, next) => {
  try {
    const [sRows] = await pool.query("SELECT id FROM seasons WHERE status = 'active' LIMIT 1");
    if (!sRows.length) return res.status(404).json({ error: 'فصل فعالی وجود ندارد.' });

    const [users] = await pool.query(`
      SELECT id, first_name, last_name, username, avatar, points, elo, tier, wins, losses
      FROM users 
      ORDER BY points DESC 
      LIMIT 10
    `);
    
    // اضافه کردن رتبه به هر کاربر
    const rankedUsers = users.map((u, index) => ({ ...u, rank: index + 1 }));

    res.json({ seasonId: sRows[0].id, users: rankedUsers });
  } catch (e) { next(e); }
});

// 3. پایان دادن به فصل (فقط ادمین)
router.post('/end', requireAuth, async (req, res, next) => {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    // 1. پیدا کردن فصل فعال
    const [sRows] = await conn.query("SELECT * FROM seasons WHERE `status` = 'active' LIMIT 1 FOR UPDATE");
    if (!sRows.length) { await conn.rollback(); return res.status(404).json({ error: 'فصل فعالی وجود ندارد.' }); }
    const season = sRows[0];

    // 2. گرفتن همه کاربران به ترتیب امتیاز (برای ثبت اسنپ‌شات)
    const [allUsers] = await conn.query('SELECT * FROM users ORDER BY points DESC');

    // 3. ثبت اسنپ‌شات برای همه کاربران (با بک‌تیک برای rank)
    for (let i = 0; i < allUsers.length; i++) {
      const u = allUsers[i];
      await conn.query(`
        INSERT INTO season_snapshots (season_id, user_id, \`rank\`, points, elo, tier)
        VALUES (?, ?, ?, ?, ?, ?)
      `, [season.id, u.id, i + 1, u.points, u.elo, u.tier]);
    }

    // 4. بستن فصل فعلی
    await conn.query("UPDATE seasons SET `status` = 'finished' WHERE id = ?", [season.id]);

    // 5. ساخت فصل جدید
    const nextSeasonId = season.id + 1;
    await conn.query(`
      INSERT INTO seasons (id, name, start_date, end_date, \`status\`)
      VALUES (?, ?, CURDATE(), DATE_ADD(CURDATE(), INTERVAL 90 DAY), 'active')
    `, [nextSeasonId, `فصل ${nextSeasonId} - رقابت جدید`]);

    // 6. ریست کردن Elo
    await conn.query('UPDATE users SET elo = 1000, tier = "برنز"');
    
    await conn.commit();
    res.json({ ok: true, message: 'فصل قبلی بسته شد و فصل جدید آغاز شد.', newSeasonId: nextSeasonId });

  } catch (e) {
    await conn.rollback();
    next(e);
  } finally {
    conn.release();
  }
});

module.exports = router;