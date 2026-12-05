const jwt = require('jsonwebtoken');

// ⚠️ این کلیدها باید در فایل .env باشند. برای تست فعلاً اینجا گذاشتیم.
const JWT_SECRET = process.env.JWT_SECRET || 'rankup-super-secret-key-change-me';
const REFRESH_SECRET = process.env.REFRESH_SECRET || 'rankup-refresh-secret-change-me';

/**
 * ساخت توکن دسترسی کوتاه‌مدت (۱۵ دقیقه)
 */
function signAccess(user) {
  return jwt.sign(
    { id: user.id, username: user.username, isAdmin: !!user.is_admin },
    JWT_SECRET,
    { expiresIn: '15m' }
  );
}

/**
 * ساخت توکن تمدید بلندمدت (۷ روز)
 */
function signRefresh(user) {
  return jwt.sign(
    { id: user.id },
    REFRESH_SECRET,
    { expiresIn: '7d' }
  );
}

/**
 * بررسی اعتبار توکن دسترسی
 */
function verifyAccess(token) {
  return jwt.verify(token, JWT_SECRET);
}

/**
 * بررسی اعتبار توکن تمدید
 */
function verifyRefresh(token) {
  return jwt.verify(token, REFRESH_SECRET);
}

/**
 * میدل‌ور محافظت از مسیرها (فقط کاربران لاگین شده)
 */
function requireAuth(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  
  if (!token) {
    return res.status(401).json({ error: 'توکن ارسال نشده. لطفاً وارد شوید.' });
  }
  
  try {
    req.user = verifyAccess(token);
    next();
  } catch (e) {
    return res.status(401).json({ error: 'توکن نامعتبر یا منقضی شده است.' });
  }
}

/**
 * میدل‌ور محافظت از مسیرهای مدیر
 */
function requireAdmin(req, res, next) {
  if (!req.user || !req.user.isAdmin) {
    return res.status(403).json({ error: 'دسترسی مدیر لازم است.' });
  }
  next();
}

module.exports = {
  signAccess,
  signRefresh,
  verifyAccess,
  verifyRefresh,
  requireAuth,
  requireAdmin
};