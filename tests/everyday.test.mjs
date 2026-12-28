import test from 'node:test';
import assert from 'node:assert/strict';
import { build, calc, everyday, forecast, realistic, stretches, tightest, days, addMonths, r2 } from '../model.js';
import { sample } from '../sample.js';
const T = '2026-06-14', near = (a, b, e = .02) => assert.ok(Math.abs(a - b) <= e, `${a} is not ${b}`);
const small = (rows, over = {}) => ({
  today: T, first: '2025-01-01', cards: [{ n: 'Card', stmt: 20, due: 5, est: 0 }], sched: [],
  acct: { Bank: { n: 'Bank', cls: 'Cash', group: 'Bank', pool: true }, Wallet: { n: 'Wallet', cls: 'Cash', group: 'Cash', pool: true }, Safe: { n: 'Safe', cls: 'Cash', group: 'Bank', pool: false }, Card: { n: 'Card', cls: 'Card' } },
  ledger: rows.map(([d, g, a = 'Bank', p = '', c = 'Groceries']) => ({ d, t: 'Expense', c, a, g, p })), ...over,
});
const monthly = (g, ...x) => Array.from({ length: 12 }, (_, i) => [addMonths('2026-06', -1 - i) + '-10', g, ...x]);
const row = (n, g, f = 'Monthly', first = '2026-01-05', last = '') => ({ n, g, f, first, last });

test('one big month does not move the estimate', () => { const l = monthly(1000); l[3][1] = 30000; assert.equal(everyday(small(l)).everyday, 1000); });
test('spending the schedule already holds is left out', () => {
  const l = [...monthly(1000), ...monthly(500, 'Bank', 'Weekly shop'), ...monthly(700, 'Wallet'), ...monthly(900, 'Safe'), ...monthly(400, 'Bank', '', 'Travel')];
  assert.equal(everyday(small(l)).everyday, 2200);
  assert.equal(everyday(small(l, { sched: [row('Weekly shop', 500)] })).everyday, 1700);
  assert.equal(everyday(small(l, { sched: [row('Weekly shop', 500, 'Monthly', '2026-01-05', '2026-05-31')] })).everyday, 2200);
  const c = everyday(small(l, { sched: [row('Cash withdrawal', 3000)] })); assert.equal(c.everyday, 1500); assert.equal(c.cashPlanned, true);
});
test('a card with an estimate on its bill is already planned', () => {
  const l = [...monthly(1000), ...monthly(1000, 'Card'), ['2026-06-01', 1000], ['2026-06-02', 1000, 'Card']], a = everyday(small(l));
  assert.equal(a.everyday, 2000); near(a.byCard.Card, 1000);
  const b = everyday(small(l, { cards: [{ n: 'Card', stmt: 20, due: 5, est: 800 }] })); assert.equal(b.everyday, 1000); assert.deepEqual(b.byCard, {});
});
test('bank spending leaves daily, card spending when its bill is due', () => {
  const st = [{ d: T, bal: 10000, to: '2026-08-31' }], per = 365 / 12, bank = realistic({ today: T, cards: [], byCard: {}, everyday: per * 10 }, st);
  assert.equal(bank.length, days(T, '2026-08-31') + 1); assert.equal(bank[0].bal, 10000); assert.equal(bank[1].bal, 9990); near(bank.at(-1).bal, 10000 - 10 * (bank.length - 1));
  const card = realistic({ today: T, cards: [{ n: 'Card', stmt: 20, due: 5 }], byCard: { Card: per * 10 }, everyday: per * 10 }, st), at = d => card.find(x => x.d === d).bal;
  assert.equal(at('2026-07-04'), 10000); near(at('2026-07-05'), 9940); near(at('2026-08-04'), 9940); near(at('2026-08-05'), 9640); // Jun 15 to 20, then Jun 21 to Jul 20
});
test('the scheduled forecast is untouched and both views agree by month', () => {
  const M = build(sample(T), T), c = calc(M, []), st = stretches(M, c), rl = realistic(M, st), f = forecast(M, c), none = forecast({ ...M, everyday: 0, byCard: {} }, c);
  assert.ok(M.everyday > 0); assert.deepEqual(f.map(x => [x.close, x.low, x.lowD]), none.map(x => [x.close, x.low, x.lowD])); none.forEach(x => assert.equal(x.day, x.close));
  const low = f.reduce((a, x) => x.dayLow < a.dayLow ? x : a), t = tightest(rl); assert.equal(low.dayLow, t.bal); assert.equal(low.dayLowD, t.d);
  let gone = 0; for (const x of f) { gone += x.ev; near(x.day, r2(x.close - gone), .2); } assert.equal(rl[0].bal, st[0].bal);
});
