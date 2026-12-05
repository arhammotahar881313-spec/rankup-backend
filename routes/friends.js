const express = require('express');
const { pool } = require('../db');
const { requireAuth } = require('../middleware/auth');
const router = express.Router();

// 1. دریافت لیست دوستان و درخواست‌ها
router.get('/', requireAuth, async (req, res, next) => {
  try {
    const myId = req.user.id;

    // دوستان تایید شده
    const [friends] = await pool.query(`
      SELECT u.id, u.first_name, u.last_name, u.username, u.avatar, u.elo, u.tier
      FROM friendships f
      JOIN users u ON (f.requester_id = u.id OR f.addressee_id = u.id)
      WHERE (f.requester_id = ? OR f.addressee_id = ?) 
        AND f.status = 'accepted' 
        AND u.id != ?
    `, [myId, myId, myId]);

    // درخواست‌های دریافتی (کسایی که به من درخواست دادن)
    const [requests] = await pool.query(`
      SELECT f.id as friendship_id, u.id, u.first_name, u.last_name, u.username, u.avatar
      FROM friendships f
      JOIN users u ON f.requester_id = u.id
      WHERE f.addressee_id = ? AND f.status = 'pending'
    `, [myId]);

    // درخواست‌های ارسالی (کسایی که من بهشون درخواست دادم)
    const [sent] = await pool.query(`
      SELECT f.id as friendship_id, u.id, u.first_name, u.last_name, u.username, u.avatar
      FROM friendships f
      JOIN users u ON f.addressee_id = u.id
      WHERE f.requester_id = ? AND f.status = 'pending'
    `, [myId]);

    res.json({ friends, requests, sent });
  } catch (e) { next(e); }
});

// 2. ارسال درخواست دوستی
router.post('/request/:userId', requireAuth, async (req, res, next) => {
  try {
    const myId = req.user.id;
    const targetId = req.params.userId;

    if (myId === targetId) return res.status(400).json({ error: 'نمی‌توانید به خودتان درخواست بدهید.' });

    // چک کنیم قبلاً درخواستی وجود نداره
    const [existing] = await pool.query(
      'SELECT * FROM friendships WHERE (requester_id=? AND addressee_id=?) OR (requester_id=? AND addressee_id=?)',
      [myId, targetId, targetId, myId]
    );

    if (existing.length > 0) {
      if (existing[0].status === 'pending') return res.status(400).json({ error: 'درخواست در انتظار تایید است.' });
      if (existing[0].status === 'accepted') return res.status(400).json({ error: 'شما قبلاً با این کاربر دوست هستید.' });
    }

    await pool.query(
      'INSERT INTO friendships (requester_id, addressee_id, status) VALUES (?, ?, ?)',
      [myId, targetId, 'pending']
    );

    res.json({ ok: true, message: 'درخواست دوستی ارسال شد.' });
  } catch (e) { next(e); }
});

// 3. پذیرش درخواست دوستی
router.post('/accept/:friendshipId', requireAuth, async (req, res, next) => {
  try {
    const myId = req.user.id;
    const fid = req.params.friendshipId;

    // فقط کسی که درخواست بهش داده شده می‌تونه قبول کنه
    const [result] = await pool.query(
      'UPDATE friendships SET status = "accepted" WHERE id = ? AND addressee_id = ?',
      [fid, myId]
    );

    if (result.affectedRows === 0) return res.status(403).json({ error: 'دسترسی غیرمجاز.' });
    
    res.json({ ok: true, message: 'درخواست پذیرفته شد.' });
  } catch (e) { next(e); }
});

// 4. رد کردن یا حذف دوستی
router.delete('/:friendshipId', requireAuth, async (req, res, next) => {
  try {
    const myId = req.user.id;
    const fid = req.params.friendshipId;

    await pool.query(
      'DELETE FROM friendships WHERE id = ? AND (requester_id = ? OR addressee_id = ?)',
      [fid, myId, myId]
    );
    
    res.json({ ok: true, message: 'حذف شد.' });
  } catch (e) { next(e); }
});

module.exports = router;