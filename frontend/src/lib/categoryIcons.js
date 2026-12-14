// Round category icons (emoji on a pastel circle), chosen from the category name. No pets, no mascots.
const RULES = [
  [/food|dining|restaurant|meal|grocer|vegetable|fruit|swiggy|zomato/i, '🍽️', 150],
  [/snack|cafe|coffee|tea|bakery/i, '🧁', 45],
  [/entertain|movie|music|game|fun|ott|subscription/i, '🎤', 330],
  [/phone|telephone|mobile|recharge|internet|broadband|wifi/i, '📱', 215],
  [/shop|cloth|apparel|fashion/i, '🛒', 120],
  [/educat|school|course|book|tuition|fees/i, '📚', 260],
  [/beauty|salon|spa|personal care/i, '💇', 285],
  [/sport|gym|fitness|swim/i, '🏊', 195],
  [/social|friends|party/i, '👥', 25],
  [/transport|bus|metro|train|commute|travel|fuel|petrol|cab|taxi|flight/i, '🚌', 200],
  [/car|vehicle|bike|parking|toll/i, '🚗', 220],
  [/wine|bar|alcohol|beer/i, '🍷', 345],
  [/electronic|gadget|laptop|computer/i, '🎧', 240],
  [/health|medical|medicine|doctor|hospital|pharmacy|insurance/i, '🩺', 5],
  [/repair|maintenance|service/i, '🔧', 100],
  [/housing|rent|mortgage|emi|loan/i, '🏠', 275],
  [/home|furniture|utilit|electric|water|gas|bill/i, '🛋️', 255],
  [/gift|donat|charity/i, '🎁', 50],
  [/lottery/i, '🎱', 300],
  [/baby|kid|child/i, '🍼', 190],
  [/salary|wage|pay\b|income/i, '💼', 140],
  [/invest|saving|mutual|sip|stock|deposit|interest|dividend/i, '💰', 340],
  [/bonus|refund|cashback|reward/i, '🎉', 60],
  [/transfer|adjust/i, '⇄', 210],
];

export function iconFor(name) {
  const text = String(name || '');
  for (const [re, icon, hue] of RULES) if (re.test(text)) return { icon, hue };
  let h = 0;
  for (const ch of text) h = (h * 31 + ch.charCodeAt(0)) % 360;
  return { icon: (text.trim()[0] || '•').toUpperCase(), hue: h };
}

export const SLICE_COLORS = ['#0ea5a4', '#f59e0b', '#ec4899', '#6366f1', '#22c55e', '#f97316', '#06b6d4', '#a855f7'];
