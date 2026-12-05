const express = require('express');
const { pool } = require('../db');
const { publicUser } = require('./auth');
const { requireAuth, requireAdmin } = require('../middleware/auth');
const router = express.Router();

// 1. دریافت لیست همه کاربران (برای رتبه‌بندی)
router.get('/', async (req, res, next) => {
  try {
    const [rows] = await pool.query('SELECT * FROM users ORDER BY points DESC');
    res.json(rows.map(publicUser));
  } catch (e) { 
    next(e); 
  }
});

// 2. دریافت اطلاعات یک کاربر با اسکن QR (فقط ادمین)
// این مسیر باید قبل از /:id باشه تا با اون تداخل نداشته باشه
router.get('/scan/:id', requireAuth, requireAdmin, async (req, res, next) => {
  try {
    const [rows] = await pool.query('SELECT * FROM users WHERE id=?', [req.params.id]);
    if (!rows.length) return res.status(404).json({ error: 'بازیکن یافت نشد.' });
    res.json(publicUser(rows[0]));
  } catch (e) { next(e); }
});

// 3. دریافت اطلاعات یک کاربر خاص (عمومی)
router.get('/:id', async (req, res, next) => {
  try {
    const [rows] = await pool.query('SELECT * FROM users WHERE id=?', [req.params.id]);
    if (!rows.length) return res.status(404).json({ error: 'کاربر یافت نشد.' });
    
    const u = rows[0];
    const [rankRows] = await pool.query('SELECT COUNT(*) AS c FROM users WHERE points > ?', [u.points]);
    
    res.json({ ...publicUser(u), rank: rankRows[0].c + 1 });
  } catch (e) { 
    next(e); 
  }
});

// 4. ویرایش پروفایل (ذخیره تغییرات)
router.put('/:id', requireAuth, async (req, res, next) => {
  try {
    const { firstName, lastName, contact } = req.body;
    
    // اعتبارسنجی
    if (!firstName || !lastName || !contact) {
      return res.status(400).json({ error: 'همه فیلدها الزامی است.' });
    }

    // آپدیت در دیتابیس
    await pool.query(
      'UPDATE users SET first_name=?, last_name=?, contact=?, avatar=? WHERE id=?',
      [firstName, lastName, contact, firstName.charAt(0), req.params.id]
    );
    
    // گرفتن اطلاعات جدید برای ارسال به فرانت‌اند
    const [rows] = await pool.query('SELECT * FROM users WHERE id=?', [req.params.id]);
    res.json({ ok: true, user: publicUser(rows[0]) });

  } catch (e) { 
    next(e); 
  }
});

module.exports = router;