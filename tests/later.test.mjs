import test from 'node:test';
import assert from 'node:assert/strict';
import { build, calc, forecast, stretches, later, plus, addMonths } from '../model.js';
import { sample } from '../sample.js';
const T = '2026-06-14', M = build(sample(T), T), cur = calc(M, []), s = (f, first, last = '') => ({ n: 'x', g: 1, f, first, last });
const at = (x, a, b) => later([x], a, b).map(o => o.d);
test('dates follow the workbook: month ends, leap years, weeks and last dates', () => {
  assert.deepEqual(at(s('Monthly', '2026-12-31'), '2028-01-31', '2028-04-30'), ['2028-02-29', '2028-03-31', '2028-04-30']);
  assert.deepEqual(at(s('Every 2 weeks', '2026-01-02'), '2026-01-16', '2026-02-14'), ['2026-01-30', '2026-02-13']);
  assert.deepEqual(at(s('Yearly', '2024-02-29'), '2026-12-31', '2028-12-31'), ['2027-02-28', '2028-02-29']);
  assert.deepEqual(at(s('Quarterly', '2026-01-15', '2026-08-01'), '2026-01-15', '2027-01-01'), ['2026-04-15', '2026-07-15']);
  assert.deepEqual(at(s('Once', '2029-05-01'), '2028-01-01', '2030-01-01'), ['2029-05-01']);
  assert.deepEqual(at({ ...s('Monthly', '2026-01-01'), g: 0 }, '2026-01-01', '2027-01-01'), []);
});
test('repeating the schedule gives the same events the workbook lists', () => {
  const a = plus(addMonths(T.slice(0, 7), 3) + '-01', -1), key = o => o.map(e => e.d + '|' + (e.n ?? e.s.n) + '|' + Math.abs(e.g ?? e.s.g)).sort();
  assert.deepEqual(key(later(M.sched, a, M.calEnd)), key(M.events.filter(e => e.d > a)));
});
test('longer forecasts keep the first 16 months and run on without a gap', () => {
  const f = forecast(M, cur), l = forecast(M, cur, 60);
  assert.equal(l.length, 60); assert.deepEqual(l.slice(0, 16), f);
  l.forEach((x, i) => { if (i) assert.equal(x.open, l[i - 1].close); });
  assert.equal(l[40].inc, 63000); assert.equal(stretches(M, cur, 60).at(-1).to, '2031-05-31'); assert.ok(!cur.evs.some(e => e.d > M.calEnd));
});
