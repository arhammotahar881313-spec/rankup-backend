const express = require('express');
const { pool } = require('../db');
const { requireAuth, requireAdmin } = require('../middleware/auth');
const router = express.Router();

// 1. گرفتن وضعیت صندلی‌های یک کنسول خاص در یک تاریخ و ساعت
router.get('/stations', async (req, res, next) => {
  try {
    const { consoleType, date, time } = req.query;
    if (!consoleType) return res.json([]);

    let query = "SELECT * FROM reservations WHERE console_type = ? AND status = 'active'";
    let params = [consoleType];

    // اگر تاریخ و ساعت مشخص شده بود، رزروهایی که با اون تداخل دارن رو پیدا کن
    if (date && time) {
      query += " AND reserve_date = ? AND start_time = ?";
      params.push(date, time);
    }

    const [rows] = await pool.query(query, params);
    res.json(rows);
  } catch (e) { next(e); }
});

// 2. رزرو یک صندلی
router.post('/book', requireAuth, async (req, res, next) => {
  try {
    const { stationId, consoleType, reserveDate, startTime, durationHours, isFlexible, notes } = req.body;
    const userId = req.user.id;

    // چک کنیم صندلی در اون تاریخ و ساعت خالی باشه
    const [existing] = await pool.query(
      "SELECT * FROM reservations WHERE station_id = ? AND console_type = ? AND reserve_date = ? AND start_time = ? AND status = 'active'",
      [stationId, consoleType, reserveDate, startTime]
    );

    if (existing.length > 0) {
      return res.status(400).json({ error: 'این صندلی در این تاریخ و ساعت رزرو شده است.' });
    }

    const [result] = await pool.query(
      `INSERT INTO reservations 
       (user_id, station_id, console_type, reserve_date, start_time, duration_hours, is_flexible, notes, payment_status) 
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending')`,
      [userId, stationId, consoleType, reserveDate, startTime, durationHours, isFlexible ? 1 : 0, notes || '']
    );

    res.json({ ok: true, message: 'رزرو ثبت شد. لطفاً بیعانه را پرداخت کنید.', reservationId: result.insertId });
  } catch (e) { next(e); }
});

// 3. پرداخت بیعانه (30 درصد)
router.post('/pay-deposit/:id', requireAuth, async (req, res, next) => {
  try {
    await pool.query(
      "UPDATE reservations SET payment_status = 'deposit_paid' WHERE id = ? AND user_id = ?",
      [req.params.id, req.user.id]
    );
    res.json({ ok: true, message: 'بیعانه با موفقیت پرداخت شد.' });
  } catch (e) { next(e); }
});

// 4. دریافت لیست همه رزروها (فقط ادمین)
router.get('/admin/list', requireAuth, requireAdmin, async (req, res, next) => {
  try {
    const [rows] = await pool.query(`
      SELECT r.*, u.first_name, u.last_name, u.username, u.contact 
      FROM reservations r
      JOIN users u ON r.user_id = u.id
      WHERE r.status = 'active'
      ORDER BY r.reserve_date DESC, r.start_time DESC
    `);
    res.json(rows);
  } catch (e) { next(e); }
});

module.exports = router;