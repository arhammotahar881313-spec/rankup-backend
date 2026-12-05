const express = require('express');
const { pool } = require('../db');
const router = express.Router();

// دریافت لیست همه دستاوردهای سیستم
router.get('/', async (req, res, next) => {
  try {
    const [rows] = await pool.query('SELECT * FROM achievements');
    res.json(rows);
  } catch (e) { next(e); }
});

// دریافت دستاوردهای یک کاربر خاص
router.get('/user/:id', async (req, res, next) => {
  try {
    const [rows] = await pool.query(`
      SELECT a.*, ua.unlocked_at 
      FROM user_achievements ua
      JOIN achievements a ON ua.achievement_id = a.id
      WHERE ua.user_id = ?
      ORDER BY ua.unlocked_at DESC
    `, [req.params.id]);
    res.json(rows);
  } catch (e) { next(e); }
});

module.exports = router;