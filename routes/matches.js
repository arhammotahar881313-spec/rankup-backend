const express = require('express');
const { pool } = require('../db');
const { calculateElo, eloToTier } = require('../services/elo');
const { checkAchievements } = require('../services/achievements');
const { requireAuth } = require('../middleware/auth');
const router = express.Router();

// ==========================================
// 1) ثبت نتیجه یک مسابقه (دستی)
// ==========================================
router.post('/', requireAuth, async (req, res, next) => {
  const conn = await pool.getConnection();
  try {
    const { player1Id, player2Id, winnerId, score1, score2, tournamentId } = req.body;
    
    if (!player1Id || !player2Id || !winnerId)
      return res.status(400).json({ error: 'اطلاعات مسابقه ناقص است.' });
    if (player1Id === player2Id)
      return res.status(400).json({ error: 'بازیکنان نمی‌توانند یکی باشند.' });
    if (winnerId !== player1Id && winnerId !== player2Id)
      return res.status(400).json({ error: 'برنده باید یکی از دو بازیکن باشد.' });

    await conn.beginTransaction();

    const [p1] = await conn.query('SELECT elo FROM users WHERE id=? FOR UPDATE', [player1Id]);
    const [p2] = await conn.query('SELECT elo FROM users WHERE id=? FOR UPDATE', [player2Id]);
    
    if (!p1.length || !p2.length) {
      await conn.rollback();
      return res.status(404).json({ error: 'یکی از بازیکنان یافت نشد.' });
    }

    const eloA = p1[0].elo;
    const eloB = p2[0].elo;
    const scoreA = winnerId === player1Id ? 1 : 0;
    const { newA, newB, deltaA } = calculateElo(eloA, eloB, scoreA);

    await conn.query('UPDATE users SET elo=?, tier=? WHERE id=?', [newA, eloToTier(newA), player1Id]);
    await conn.query('UPDATE users SET elo=?, tier=? WHERE id=?', [newB, eloToTier(newB), player2Id]);

    const loserId = winnerId === player1Id ? player2Id : player1Id;
    
    await conn.query('UPDATE users SET points = points + 100, wins = wins + 1, matches = matches + 1 WHERE id=?', [winnerId]);
    await conn.query('UPDATE users SET points = points + 20, losses = losses + 1, matches = matches + 1 WHERE id=?', [loserId]);

    const [matchRes] = await conn.query(
      `INSERT INTO matches 
       (tournament_id, player1_id, player2_id, winner_id, score1, score2, elo_change, elo_before_p1, elo_before_p2)
       VALUES (?,?,?,?,?,?,?,?,?)`,
      [tournamentId || null, player1Id, player2Id, winnerId, score1 || 0, score2 || 0, deltaA, eloA, eloB]
    );

    const today = new Date().toLocaleDateString('fa-IR');
    await conn.query('INSERT INTO point_history (user_id, amount, reason, date) VALUES (?,?,?,?)', [winnerId, 100, 'برد در مسابقه', today]);
    await conn.query('INSERT INTO point_history (user_id, amount, reason, date) VALUES (?,?,?,?)', [loserId, 20, 'شرکت در مسابقه', today]);

    await conn.commit();
    await checkAchievements(winnerId);
    await checkAchievements(loserId);

    res.json({ ok: true, matchId: matchRes.insertId, eloDelta: deltaA, newEloA: newA, newEloB: newB });
  } catch (e) { 
    await conn.rollback(); 
    next(e); 
  } finally { 
    conn.release(); 
  }
});

// ==========================================
// 2) دریافت لیست مسابقات (تاریخچه) - شامل challenge_id
// ==========================================
router.get('/', async (req, res, next) => {
  try {
    const [rows] = await pool.query(`
      SELECT m.*, 
        u1.first_name as p1_first, u1.last_name as p1_last, u1.username as p1_user,
        u2.first_name as p2_first, u2.last_name as p2_last, u2.username as p2_user,
        w.first_name as w_first, w.last_name as w_last
      FROM matches m
      LEFT JOIN users u1 ON m.player1_id = u1.id
      LEFT JOIN users u2 ON m.player2_id = u2.id
      LEFT JOIN users w ON m.winner_id = w.id
      ORDER BY m.played_at DESC
      LIMIT 50
    `);
    res.json(rows);
  } catch (e) { next(e); }
});

// ==========================================
// 3) دریافت مسابقات یک بازیکن خاص
// ==========================================
router.get('/user/:id', async (req, res, next) => {
  try {
    const [rows] = await pool.query(`
      SELECT m.*, 
        u1.first_name as p1_first, u1.last_name as p1_last,
        u2.first_name as p2_first, u2.last_name as p2_last
      FROM matches m
      LEFT JOIN users u1 ON m.player1_id = u1.id
      LEFT JOIN users u2 ON m.player2_id = u2.id
      WHERE m.player1_id = ? OR m.player2_id = ?
      ORDER BY m.played_at DESC
      LIMIT 20
    `, [req.params.id, req.params.id]);
    res.json(rows);
  } catch (e) { next(e); }
});

// ==========================================
// 4) ثبت نتیجه یک مسابقه در انتظار (توسط بازیکن)
// ==========================================
router.post('/:id/submit', requireAuth, async (req, res, next) => {
  const conn = await pool.getConnection();
  try {
    const matchId = req.params.id;
    const myId = req.user.id;
    const { myScore, oppScore } = req.body;

    await conn.beginTransaction();

    const [mRows] = await conn.query('SELECT * FROM matches WHERE id = ? FOR UPDATE', [matchId]);
    if (!mRows.length) { await conn.rollback(); return res.status(404).json({ error: 'مسابقه یافت نشد.' }); }
    const m = mRows[0];

    if (m.player1_id !== myId && m.player2_id !== myId) { await conn.rollback(); return res.status(403).json({ error: 'شما در این مسابقه نیستید.' }); }
    if (m.winner_id) { await conn.rollback(); return res.status(400).json({ error: 'نتیجه این مسابقه قبلاً ثبت شده است.' }); }

    const isP1 = m.player1_id === myId;
    const winnerId = myScore > oppScore ? myId : (isP1 ? m.player2_id : m.player1_id);
    const score1 = isP1 ? myScore : oppScore;
    const score2 = isP1 ? oppScore : myScore;

    await conn.query('UPDATE matches SET winner_id = ?, score1 = ?, score2 = ? WHERE id = ?', [winnerId, score1, score2, matchId]);

    const [p1] = await conn.query('SELECT elo FROM users WHERE id=?', [m.player1_id]);
    const [p2] = await conn.query('SELECT elo FROM users WHERE id=?', [m.player2_id]);
    const { newA, newB, deltaA } = calculateElo(p1[0].elo, p2[0].elo, winnerId === m.player1_id ? 1 : 0);

    await conn.query('UPDATE users SET elo=?, tier=? WHERE id=?', [newA, eloToTier(newA), m.player1_id]);
    await conn.query('UPDATE users SET elo=?, tier=? WHERE id=?', [newB, eloToTier(newB), m.player2_id]);
    
    const loserId = winnerId === m.player1_id ? m.player2_id : m.player1_id;
    await conn.query('UPDATE users SET points = points + 100, wins = wins + 1 WHERE id=?', [winnerId]);
    await conn.query('UPDATE users SET points = points + 20, losses = losses + 1 WHERE id=?', [loserId]);

    if (m.challenge_id) {
      await conn.query("UPDATE challenges SET status = 'completed' WHERE id = ?", [m.challenge_id]);
    }

    await conn.commit();
    res.json({ ok: true, winnerId, deltaA });
  } catch (e) {
    await conn.rollback();
    next(e);
  } finally {
    conn.release();
  }
});

module.exports = router;