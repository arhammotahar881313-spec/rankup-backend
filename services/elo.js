/**
 * سیستم رتبه‌بندی Elo
 * ==========================================
 * فرمول محاسبه:
 * expectedScore = 1 / (1 + 10^((opponentElo - playerElo) / 400))
 * newElo = oldElo + K * (actualScore - expectedScore)
 * 
 * K = 32 (ضریب حساسیت)
 * actualScore = 1 (برد)، 0.5 (مساوی)، 0 (باخت)
 */

function calculateElo(eloA, eloB, scoreA) {
  const K = 32;
  
  // 1. محاسبه شانس برد (Expected Score)
  const expA = 1 / (1 + Math.pow(10, (eloB - eloA) / 400));
  const expB = 1 - expA;
  
  // 2. محاسبه Elo جدید
  const newA = Math.round(eloA + K * (scoreA - expA));
  const newB = Math.round(eloB + K * ((1 - scoreA) - expB));
  
  return { 
    newA, 
    newB, 
    deltaA: newA - eloA, 
    deltaB: newB - eloB 
  };
}

/**
 * تبدیل Elo به رتبه (Tier)
 */
function eloToTier(elo) {
  if (elo >= 2000) return 'الماس';
  if (elo >= 1700) return 'پلاتینیوم';
  if (elo >= 1400) return 'طلا';
  if (elo >= 1200) return 'نقره';
  return 'برنز';
}

/**
 * دریافت رنگ Tier (برای استفاده در فرانت‌اند)
 */
function tierColor(tier) {
  const colors = {
    'برنز': '#cd7f32',
    'نقره': '#c0c0c0',
    'طلا': '#ffd700',
    'پلاتینیوم': '#00e5ff',
    'الماس': '#b9f2ff'
  };
  return colors[tier] || '#9aa4c2';
}

module.exports = { 
  calculateElo, 
  eloToTier,
  tierColor
};