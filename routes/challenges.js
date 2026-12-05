const express = require('express');
const { pool } = require('../db');
const { requireAuth } = require('../middleware/auth');
const router = express.Router();

// 1. دریافت لیست چالش‌ها
router.get('/', requireAuth, async (req, res, next) => {
  try {
    const myId = req.user.id;
    const [received] = await pool.query(`
      SELECT c.*, u.first_name, u.last_name, u.username, u.avatar, u.elo
      FROM challenges c JOIN users u ON c.challenger_id = u.id
      WHERE c.opponent_id = ? AND c.status = 'pending' ORDER BY c.created_at DESC
    `, [myId]);
    const [sent] = await pool.query(`
      SELECT c.*, u.first_name, u.last_name, u.username, u.avatar, u.elo
      FROM challenges c JOIN users u ON c.opponent_id = u.id
      WHERE c.challenger_id = ? AND c.status = 'pending' ORDER BY c.created_at DESC
    `, [myId]);
    res.json({ received, sent });
  } catch (e) { next(e); }
});

// 2. ارسال چالش جدید
router.post('/', requireAuth, async (req, res, next) => {
  try {
    const myId = req.user.id;
    const { opponentId, game, message } = req.body;
    if (!opponentId || !game) return res.status(400).json({ error: 'اطلاعات ناقص است.' });
    if (myId === opponentId) return res.status(400).json({ error: 'نمی‌توانید به خودتان چالش بدهید.' });

    const [existing] = await pool.query(
      "SELECT id FROM challenges WHERE challenger_id=? AND opponent_id=? AND status='pending'", [myId, opponentId]
    );
    if (existing.length > 0) return res.status(400).json({ error: 'شما قبلاً به این کاربر چالش داده‌اید.' });

    await pool.query(
      "INSERT INTO challenges (challenger_id, opponent_id, game, message) VALUES (?, ?, ?, ?)",
      [myId, opponentId, game, message || '']
    );
    res.json({ ok: true, message: 'چالش ارسال شد.' });
  } catch (e) { next(e); }
});

// 3. پاسخ به چالش (پذیرش یا رد) - اینجا مسابقه ساخته می‌شود
router.post('/:id/respond', requireAuth, async (req, res, next) => {
  const conn = await pool.getConnection();
  try {
    const myId = req.user.id;
    const challengeId = req.params.id;
    const { action } = req.body;

    await conn.beginTransaction();

    const [chRows] = await conn.query('SELECT * FROM challenges WHERE id = ? FOR UPDATE', [challengeId]);
    if (!chRows.length) { await conn.rollback(); return res.status(404).json({ error: 'چالش یافت نشد.' }); }
    const ch = chRows[0];

    if (ch.opponent_id !== myId) { await conn.rollback(); return res.status(403).json({ error: 'دسترسی غیرمجاز.' }); }
    if (ch.status !== 'pending') { await conn.rollback(); return res.status(400).json({ error: 'این چالش قبلاً پاسخ داده شده.' }); }

    if (action === 'reject') {
      await conn.query("UPDATE challenges SET status = 'rejected' WHERE id = ?", [challengeId]);
      await conn.commit();
      return res.json({ ok: true, message: 'چالش رد شد.' });
    }

    if (action === 'accept') {
      // تغییر وضعیت چالش
      await conn.query("UPDATE challenges SET status = 'accepted' WHERE id = ?", [challengeId]);
      
      // ساخت مسابقه جدید و اتصال به چالش (مهم‌ترین بخش)
      const [matchRes] = await conn.query(`
        INSERT INTO matches (player1_id, player2_id, winner_id, score1, score2, elo_change, challenge_id, played_at) 
        VALUES (?, ?, NULL, 0, 0, 0, ?, NOW())
      `, [ch.challenger_id, ch.opponent_id, challengeId]);

      await conn.query("UPDATE challenges SET match_id = ? WHERE id = ?", [matchRes.insertId, challengeId]);
      await conn.commit();
      
      return res.json({ ok: true, message: 'چالش پذیرفته شد! مسابقه ساخته شد.', matchId: matchRes.insertId });
    }
  } catch (e) { 
    await conn.rollback(); 
    next(e); 
  } finally { conn.release(); }
});

module.exports = router;