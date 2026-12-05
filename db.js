require('dotenv').config();
const mysql = require('mysql2/promise');

// ==========================================
// ساخت استخر اتصال (Connection Pool)
// ==========================================
// استخر اتصال باعث می‌شه سرور برای هر درخواست، 
// از نو به دیتابیس وصل نشه و سرعت خیلی بالاتر بره.
const pool = mysql.createPool({
  host:     process.env.DB_HOST || 'localhost',
  port:     process.env.DB_PORT || 3306,
  user:     process.env.DB_USER || 'root',       // کاربر پیش‌فرض XAMPP
  password: process.env.DB_PASSWORD || '',       // رمز پیش‌فرض XAMPP معمولاً خالیه
  database: process.env.DB_NAME || 'rankup',     // اسم دیتابیسی که ساختیم
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
  charset: 'utf8mb4',
  timezone: '+00:00',
  dateStrings: true // جلوگیری از تبدیل خودکار تاریخ‌های دیتابیس
});

// ==========================================
// تست اتصال اولیه
// ==========================================
(async () => {
  try {
    const connection = await pool.getConnection();
    console.log('✅ اتصال به دیتابیس MySQL با موفقیت برقرار شد.');
    connection.release();
  } catch (err) {
    console.error('❌ خطا در اتصال به دیتابیس:');
    console.error(err.message);
    console.error('⚠️ لطفاً مطمئن شو XAMPP روشن است و دیتابیس rankup ساخته شده.');
  }
})();

// ==========================================
// خروجی گرفتن از استخر برای استفاده در بقیه فایل‌ها
// ==========================================
module.exports = { pool };