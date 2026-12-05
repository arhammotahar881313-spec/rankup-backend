const { pool } = require('../db');

/**
 * بررسی و اعطای دستاوردهای جدید به کاربر
 * این تابع بعد از هر مسابقه یا تغییر آمار صدا زده می‌شود.
 */
async function checkAchievements(userId) {
  try {
    // 1. گرفتن اطلاعات فعلی کاربر
    const [userRows] = await pool.query('SELECT * FROM users WHERE id=?', [userId]);
    if (!userRows.length) return;
    const u = userRows[0];

    // 2. گرفتن لیست همه دستاوردهای تعریف‌شده در سیستم
    const [allAch] = await pool.query('SELECT * FROM achievements');

    // 3. گرفتن لیست دستاوردهایی که کاربر قبلاً گرفته
    const [ownedRows] = await pool.query(
      'SELECT achievement_id FROM user_achievements WHERE user_id=?', 
      [userId]
    );
    const ownedSet = new Set(ownedRows.map(o => o.achievement_id));

    // 4. بررسی تک‌تک دستاوردها
    for (const a of allAch) {
      if (ownedSet.has(a.id)) continue; // اگه قبلاً گرفته، رد شو

      let earned = false;

      // بررسی شرط‌ها بر اساس نوع دستاورد
      if (a.condition_type === 'wins' && u.wins >= a.condition_value) earned = true;
      if (a.condition_type === 'matches' && u.matches >= a.condition_value) earned = true;
      if (a.condition_type === 'points' && u.points >= a.condition_value) earned = true;
      if (a.condition_type === 'elo' && u.elo >= a.condition_value) earned = true;
      // if (a.condition_type === 'tournaments' && ...) // بعداً اضافه می‌شه

      // 5. اگه شرط برقرار بود، دستاورد رو ثبت کن
      if (earned) {
        // ثبت در جدول کاربر
        await pool.query(
          'INSERT INTO user_achievements (user_id, achievement_id) VALUES (?,?)',
          [userId, a.id]
        );

        // دادن امتیاز جایزه
        await pool.query(
          'UPDATE users SET points = points + ? WHERE id=?',
          [a.reward_points, userId]
        );

        // ثبت تاریخچه امتیاز
        await pool.query(
          'INSERT INTO point_history (user_id, amount, reason, date) VALUES (?,?,?,?)',
          [userId, a.reward_points, 'دستاورد: ' + a.title, new Date().toLocaleDateString('fa-IR')]
        );

        console.log(`🏅 کاربر ${u.username} دستاورد "${a.title}" را دریافت کرد!`);
      }
    }
  } catch (e) {
    console.error('❌ خطا در بررسی دستاوردها:', e.message);
  }
}

module.exports = { checkAchievements };