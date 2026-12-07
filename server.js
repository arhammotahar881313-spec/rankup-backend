require('dotenv').config();
const express = require('express');
const cors = require('cors');
const path = require('path');

const app = express();

// میدل‌ورهای پایه
app.use(cors());
app.use(express.json());

// سرو کردن فایل‌های فرانت‌اند
app.use(express.static(path.join(__dirname, '..', 'frontend')));

// ==========================================
// اتصال مسیرهای API (Routes)
// ==========================================
app.use('/api/auth', require('./routes/auth'));
app.use('/api/users', require('./routes/users'));
app.use('/api/tournaments', require('./routes/tournaments'));
app.use('/api/matches', require('./routes/matches'));
app.use('/api/achievements', require('./routes/achievements'));
app.use('/api/stats', require('./routes/stats'));
app.use('/api/friends', require('./routes/friends'));
app.use('/api/challenges', require('./routes/challenges'));
app.use('/api/seasons', require('./routes/seasons'));
app.use('/api/admin', require('./routes/admin'));
app.use('/api/reservations', require('./routes/reservations'));

// ==========================================
// مدیریت خطاهای عمومی
// ==========================================
app.use((err, req, res, next) => {
  console.error('❌ Server Error:', err.message);
  res.status(err.status || 500).json({ 
    error: err.message || 'خطای داخلی سرور' 
  });
});

// ==========================================
// مدیریت صفحات پیدا نشده (404) - باید بعد از خطاها باشه
// ==========================================
//app.use((req, res) => {
//  res.status(404).sendFile(path.join(__dirname, '..', 'frontend', '404.html'));
//});

// ==========================================
// روشن کردن سرور
// ==========================================
const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
  console.log('====================================');
  console.log(`🚀 سرور RankUp روی پورت ${PORT} روشن شد!`);
  console.log(`🌐 آدرس: http://localhost:${PORT}`);
  console.log('====================================');
});
