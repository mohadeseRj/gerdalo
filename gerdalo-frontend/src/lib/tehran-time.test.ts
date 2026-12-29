import assert from 'node:assert/strict';
import test from 'node:test';
import { tehranClock, tehranMoment } from './tehran-time.ts';

test('the hour typed in the panel is the Tehran hour in any time zone of the computer', () => {
  const before = process.env.TZ;
  for (const zone of ['UTC', 'Asia/Tehran', 'America/New_York', 'Asia/Tokyo']) {
    process.env.TZ = zone;
    assert.equal(tehranMoment('2026-12-30T00:15'), '2026-12-29T20:45:00.000Z');
    assert.equal(tehranClock('2026-12-29T20:45:00.000000Z'), '2026-12-30T00:15');
  }
  process.env.TZ = before;
  assert.equal(tehranMoment(''), null);
  assert.equal(tehranClock(null), '');
});
