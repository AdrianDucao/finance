import test from 'node:test';
import assert from 'node:assert/strict';
import { build, calc, toSerial, AUTO_NOTE } from '../model.js';
import { sample } from '../sample.js';
test('budget changes follow the Budget tab: the 1st decides, same-day entries average', () => {
  const raw = sample('2026-06-14'), S = toSerial;
  raw.blog = [[S('2026-01-01'), 'Groceries', 100], [S('2026-06-05'), 'Groceries', 300], [S('2026-05-01'), 'Utilities', 50], [S('2026-05-01'), 'Utilities', 70], [S('2026-05-01'), 'Education', '']];
  const M = build(raw, '2026-06-14');
  assert.equal(M.budget.Groceries, 100); assert.equal(M.budgetNext.Groceries, 300); assert.equal(M.budget.Utilities, 60); assert.equal(M.budget.Education, 0); assert.equal(M.budgetLast.Groceries, '2026-06-05');
});

const T = '2026-07-14', ex = (d, c, g) => [toSerial(d), 'Expense', c, 'x', 'Main Bank', '', g, '', ''];
const home = (ledger, blog = []) => { const raw = sample(T); raw.ledger = [ex('2025-01-01', 'Groceries', 1), ...ledger]; raw.blog = blog; return build(raw, T); };
const each = (c, v) => v.map((g, i) => ex(`2026-0${i + 1}-10`, c, g));
test('budgets are learned from the last 6 full months', () => {
  const M = home([...each('Groceries', [100, 110, 9000, 120, 130, 140, 99999]), ...each('Education', [0, 0, 600, 0, 0, 0]), ...each('Utilities', [50, 50, 50, 50, 50, -900]), ...each('Insurance', [0, 0, 0, 0, 0, -60])]), c = calc(M, []);
  assert.equal(c.budget.Groceries, 130); // the middle is 125; the spike and the running month don't count
  assert.equal(c.budget.Education, 100); // now and then: the average
  assert.equal(c.budget.Utilities, 50); assert.equal(c.budget.Insurance, 0); assert.equal(c.budget.Health, undefined);
  assert.deepEqual(c.learned.Groceries.v.map(x => x.m), ['2026-01', '2026-02', '2026-03', '2026-04', '2026-05', '2026-06']);
});
test('typed budgets from before learning are replaced; with no full month to learn from they stay', () => {
  const old = [[toSerial('2026-01-01'), 'Groceries', 500, '']];
  assert.equal(calc(home(each('Groceries', [100, 100, 100, 100, 100, 100]), old), []).budget.Groceries, 100);
  const raw = sample(T); raw.ledger = [ex('2026-07-02', 'Groceries', 70)]; raw.blog = old;
  assert.equal(calc(build(raw, T), []).budget.Groceries, 500);
});
test('a budget set by hand stays from the next month, and can go back to automatic', () => {
  const day = '2027-03-10', raw = sample(day), S = toSerial, of = (blog, q = [], d = day) => { raw.blog = blog; return calc(build(raw, d), q); };
  const learned = of([]).budget.Groceries, set = [S('2027-02-20'), 'Groceries', 7, 'Set in the app'];
  assert.ok(learned > 7);
  let c = of([set]); assert.equal(c.budget.Groceries, 7); assert.ok(c.hand.has('Groceries'));
  c = of([[S('2027-03-05'), 'Groceries', 7, '']]); assert.equal(c.budget.Groceries, learned); assert.equal(c.budgetNext.Groceries, 7);
  c = of([set], [{ kind: 'bud', id: 'a', c: 'Groceries', g: learned, auto: true, d: day }]);
  assert.equal(c.budget.Groceries, 7); assert.equal(c.budgetNext.Groceries, learned); assert.ok(!c.handNext.has('Groceries'));
  c = of([set, [S(day), 'Groceries', 1, AUTO_NOTE]], [], '2027-04-02'); assert.ok(!c.hand.has('Groceries')); assert.ok(c.budget.Groceries > 7);
  c = of([], [{ kind: 'bud', id: 'a', c: 'Groceries', g: 9, d: day }]); assert.equal(c.budgetNext.Groceries, 9); assert.equal(c.budget.Groceries, learned);
});
