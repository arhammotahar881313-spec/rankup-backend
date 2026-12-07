const express = require('express');
const jwt = require('jsonwebtoken');
const { pool } = require('../db');
const { requireAuth, requireAdmin } = require('../middleware/auth');
const router = express.Router();

const JWT_SECRET = process.env.JWT_SECRET || 'rankup-super-secret-key-change-me';

// ورود مدیر (توکن با نقش ادمین برمی‌گردونه)
router.post('/login', (req, res) => {
  const { password } = req.body;
  if (password !== 'admin123') return res.status(401).json({ error: 'رمز اشتباه است.' });
  
  const token = jwt.sign(
    { id: 'RU-ADMIN', username: 'admin', isAdmin: true },
    JWT_SECRET,
    { expiresIn: '7d' }
  );
  
  res.json({ ok: true, token });
});

// آمار کلی برای داشبورد ادمین
router.get('/stats', requireAuth, requireAdmin, async (req, res, next) => {
  try {
    const [[u]] = await pool.query('SELECT COUNT(*) AS c FROM users');
    const [[t]] = await pool.query('SELECT COUNT(*) AS c FROM tournaments');
    const [[tm]] = await pool.query('SELECT COUNT(*) AS c FROM teams');
    const [[p]] = await pool.query('SELECT COALESCE(SUM(points),0) AS s FROM users');
    res.json({ users: u.c, tournaments: t.c, teams: tm.c, points: p.s });
  } catch (e) { next(e); }
});

// حذف کاربر
router.delete('/users/:id', requireAuth, requireAdmin, async (req, res, next) => {
  try {
    await pool.query('DELETE FROM users WHERE id=?', [req.params.id]);
    res.json({ ok: true });
  } catch (e) { next(e); }
});

// حذف مسابقه
router.delete('/tournaments/:id', requireAuth, requireAdmin, async (req, res, next) => {
  try {
    await pool.query('DELETE FROM tournaments WHERE id=?', [req.params.id]);
    res.json({ ok: true });
  } catch (e) { next(e); }
});

// حذف تیم
router.delete('/teams/:id', requireAuth, requireAdmin, async (req, res, next) => {
  try {
    await pool.query('DELETE FROM teams WHERE id=?', [req.params.id]);
    res.json({ ok: true });
  } catch (e) { next(e); }
});

// حذف پاداش
router.delete('/rewards/:id', requireAuth, requireAdmin, async (req, res, next) => {
  try {
    await pool.query('DELETE FROM rewards WHERE id=?', [req.params.id]);
    res.json({ ok: true });
  } catch (e) { next(e); }
});

module.exports = router;
