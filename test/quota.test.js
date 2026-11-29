const test = require('node:test');
const assert = require('node:assert/strict');
const { individualLimit, resetText } = require('../src/quota');

test('reads monthly limits from the app server and inactive-account usage response', () => {
  assert.deepEqual(individualLimit({ limit: '3000', used: '873.3', remainingPercent: 71, resetsAt: 1796083200 }), { remainingPercent: 71, resetsAt: 1796083200 });
  assert.deepEqual(individualLimit({ limit: '3000', used: '873.3', remaining_percent: 71, reset_at: 1796083200 }), { remainingPercent: 71, resetsAt: 1796083200 });
  assert.equal(individualLimit(null), null);
  assert.equal(individualLimit({}), null);
});

test('formats relative reset times across the one-day boundary', () => {
  const now = Date.UTC(2026, 10, 29, 10, 0);
  assert.match(resetText((now + 49 * 3600000) / 1000, true, now), /^resets in 2d 1h \(\d\d\/\d\d \d\d:\d\d\)$/);
  assert.match(resetText((now + (2 * 60 + 15) * 60000) / 1000, true, now), /^resets in 2h 15m \(/);
  assert.match(resetText((now - 60000) / 1000, true, now), /^resets in 0h 0m \(/);
});

test('formats 5H reset with minutes and omits zero hours', () => {
  const now = Date.UTC(2026, 10, 29, 10, 0);
  assert.match(resetText((now + 45 * 60000) / 1000, false, now), /^resets in 45m \(\d\d:\d\d\)$/);
  assert.match(resetText((now + 135 * 60000) / 1000, false, now), /^resets in 2h 15m \(\d\d:\d\d\)$/);
  assert.match(resetText((now - 60000) / 1000, false, now), /^resets in 0m \(\d\d:\d\d\)$/);
});
