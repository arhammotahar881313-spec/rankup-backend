const express = require('express');
const bcrypt = require('bcryptjs');
const { pool } = require('../db'); 
const { signAccess, signRefresh, verifyRefresh } = require('../middleware/auth');

const router = express.Router();

// ==========================================
// فرمت کردن اطلاعات کاربر (حذف رمز عبور)
// ==========================================
function publicUser(u) {
  if (!u) return null;
  return {
    id: u.id, 
    firstName: u.first_name, 
    lastName: u.last_name,
    username: u.username, 
    contact: u.contact, 
    points: u.points,
    level: u.level, 
    wins: u.wins, 
    losses: u.losses, 
    matches: u.matches,
    avatar: u.avatar, 
    teamId: u.team_id, 
    joined: u.joined, 
    isAdmin: !!u.is_admin,
    elo: u.elo || 1000,
    tier: u.tier || 'برنز'
  };
}

// ==========================================
// 1) ثبت‌نام کاربر جدید
// ==========================================
router.post('/register', async (req, res, next) => {
  try {
    const { firstName, lastName, username, contact, password } = req.body;
    
    if (!firstName || !lastName || !username || !contact || !password)
      return res.status(400).json({ error: 'همه فیلدها الزامی است.' });
    if (password.length < 6)
      return res.status(400).json({ error: 'رمز عبور باید حداقل ۶ کاراکتر باشد.' });

    const [exists] = await pool.query(
      'SELECT id FROM users WHERE username=? OR contact=? LIMIT 1', 
      [username, contact]
    );
    if (exists.length > 0) 
      return res.status(409).json({ error: 'نام کاربری یا شماره موبایل قبلاً ثبت شده است.' });

    const id = 'RU-' + Date.now().toString().slice(-6);
    const hash = bcrypt.hashSync(password, 10);
    const joined = new Date().toLocaleDateString('fa-IR');

    await pool.query(
      `INSERT INTO users (id, first_name, last_name, username, contact, password_hash, avatar, joined)
       VALUES (?,?,?,?,?,?,?,?)`,
      [id, firstName, lastName, username, contact, hash, firstName.charAt(0), joined]
    );

    const [rows] = await pool.query('SELECT * FROM users WHERE id=?', [id]);
    const u = rows[0];
    
    res.json({
      ok: true,
      user: publicUser(u),
      accessToken: signAccess(u),
      refreshToken: signRefresh(u)
    });
  } catch (e) { 
    next(e); 
  }
});

// ==========================================
// 2) ورود کاربر (Login)
// ==========================================
router.post('/login', async (req, res, next) => {
  try {
    const { contact, password } = req.body;

    const [rows] = await pool.query(
      'SELECT * FROM users WHERE username=? OR contact=? LIMIT 1', 
      [contact, contact]
    );
    if (!rows.length) 
      return res.status(401).json({ error: 'نام کاربری یا رمز عبور اشتباه است.' });
    
    const u = rows[0];
    
    if (!bcrypt.compareSync(password, u.password_hash))
      return res.status(401).json({ error: 'نام کاربری یا رمز عبور اشتباه است.' });

    res.json({
      ok: true, 
      user: publicUser(u),
      accessToken: signAccess(u),
      refreshToken: signRefresh(u)
    });
  } catch (e) { 
    next(e); 
  }
});

// ==========================================
// 3) تمدید توکن (Refresh Token)
// ==========================================
router.post('/refresh', async (req, res) => {
  const { refreshToken } = req.body;
  
  try {
    const payload = verifyRefresh(refreshToken);
    const [rows] = await pool.query('SELECT * FROM users WHERE id=?', [payload.id]);
    if (!rows.length) 
      return res.status(401).json({ error: 'کاربر یافت نشد.' });
    
    res.json({ 
      accessToken: signAccess(rows[0]) 
    });
  } catch (err) {
    res.status(401).json({ error: 'توکن تمدید نامعتبر یا منقضی شده است.' });
  }
});

module.exports = router;
module.exports.publicUser = publicUser;