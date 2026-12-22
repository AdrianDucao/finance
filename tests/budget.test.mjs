import test from 'node:test';
import assert from 'node:assert/strict';
import { build, toSerial } from '../model.js';
import { sample } from '../sample.js';
test('budget changes follow the Budget tab: the 1st decides, same-day entries average', () => {
  const raw = sample('2026-06-14'), S = toSerial;
  raw.blog = [[S('2026-01-01'), 'Groceries', 100], [S('2026-06-05'), 'Groceries', 300], [S('2026-05-01'), 'Utilities', 50], [S('2026-05-01'), 'Utilities', 70], [S('2026-05-01'), 'Education', '']];
  const M = build(raw, '2026-06-14');
  assert.equal(M.budget.Groceries, 100); assert.equal(M.budgetNext.Groceries, 300); assert.equal(M.budget.Utilities, 60); assert.equal(M.budget.Education, 0); assert.equal(M.budgetLast.Groceries, '2026-06-05');
});
