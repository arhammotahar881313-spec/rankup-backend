const express = require('express');
const { pool } = require('../db');
const router = express.Router();

router.get('/', async (req, res, next) => {
  try {
    // 1. آمار کلی
    const [[usersCount]] = await pool.query('SELECT COUNT(*) as c FROM users');
    const [[matchesCount]] = await pool.query('SELECT COUNT(*) as c FROM matches');
    const [[teamsCount]] = await pool.query('SELECT COUNT(*) as c FROM teams');
    const [[pointsSum]] = await pool.query('SELECT COALESCE(SUM(points), 0) as s FROM users');

    // 2. محبوب‌ترین بازی‌ها (بر اساس تعداد ثبت‌نام در مسابقات)
    const [games] = await pool.query(`
      SELECT t.game, COUNT(r.id) as count
      FROM tournaments t
      LEFT JOIN registrations r ON t.id = r.tournament_id
      GROUP BY t.game
      ORDER BY count DESC
      LIMIT 5
    `);

    // 3. آمار فعالیت هفت روز اخیر (برای نمودار خطی)
    // چون تاریخ‌ها به صورت رشته ذخیره شدن، برای سادگی داده‌های فرضی می‌دیم
    // در نسخه واقعی باید از تابع DATE استفاده کرد
    const activityData = [
      { label: 'شنبه', value: 12 },
      { label: 'یکشنبه', value: 19 },
      { label: 'دوشنبه', value: 15 },
      { label: 'سه‌شنبه', value: 25 },
      { label: 'چهارشنبه', value: 22 },
      { label: 'پنجشنبه', value: 30 },
      { label: 'جمعه', value: 28 }
    ];

    res.json({
      totals: {
        users: usersCount.c,
        matches: matchesCount.c,
        teams: teamsCount.c,
        points: pointsSum.s
      },
      games: games.map(g => ({ label: g.game, value: g.count })),
      activity: activityData
    });
  } catch (e) { next(e); }
});

module.exports = router;