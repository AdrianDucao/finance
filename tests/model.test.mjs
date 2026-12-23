import test from 'node:test';
import assert from 'node:assert/strict';
import { build, calc, edited, fits, forecast, planRows, billDue, toSerial, toIso, addMonths, r2 } from '../model.js';
import { sample } from '../sample.js';
const T = '2026-06-14', M = build(sample(T), T), cur = calc(M, []);

test('dates', () => { assert.equal(toSerial('2026-12-22'), 46378); assert.equal(toIso(46378), '2026-12-22'); assert.equal(toIso('Jan 5, 2027'), '2027-01-05'); assert.equal(addMonths('2026-11', 2), '2027-01'); assert.equal(addMonths('2026-01', -1), '2025-12'); });
test('last event balance equals the last month close', () => { const f = forecast(M, cur, 24), l = cur.evs.filter(e => e.d <= '2028-05-31').pop(); assert.equal(f.at(-1).close, l.after); });
test('kinds are learned from the ledger', () => {
  const k = n => M.events.find(e => e.n === n);
  assert.equal(k('Home loan').k, 'loan'); assert.equal(k('Home loan').to, 'Home Loan'); assert.equal(k('Home loan').i, 4875);
  assert.equal(k('Cash withdrawal').k, 'move'); assert.equal(k('Cash withdrawal').to, 'Wallet Cash'); assert.equal(k('Blue Card bill (auto)').k, 'card'); assert.equal(k('Beach Trip Fund').t, 'Saving');
});
test('loan payments split, card payments are one transfer', () => {
  const e = n => M.events.find(x => x.n === n), l = planRows(e('Home loan'), T, 7500, 'Main Bank', 4875);
  assert.deepEqual(l.map(r => [r.t, r.g, r.p]), [['Expense', 4875, 'Home loan'], ['Transfer', 2625, '']]);
  const c = planRows(e('Blue Card bill (auto)'), T, 100, 'Main Bank', 0); assert.equal(c.length, 1); assert.equal(c[0].t, 'Transfer');
});
test('card charges land on the right bill', () => {
  const X = { cards: [{ n: 'a', stmt: 5, due: 16 }, { n: 'b', stmt: 7, due: 7 }, { n: 'c', stmt: 25, due: 5 }, { n: 'd', stmt: 21, due: 25 }] };
  assert.equal(billDue(X, 'a', '2026-12-05'), '2026-12-16'); assert.equal(billDue(X, 'a', '2026-12-06'), '2027-01-16'); assert.equal(billDue(X, 'b', '2026-12-08'), '2027-02-07'); assert.equal(billDue(X, 'b', '2026-12-07'), '2027-01-07'); assert.equal(billDue(X, 'c', '2026-12-26'), '2027-02-05'); assert.equal(billDue(X, 'd', '2026-12-22'), '2027-01-25');
});
test('unsent entries move balances, pool and spending', () => {
  const op = (t, a, to, g, c = '') => ({ id: 'x', kind: 'log', state: 'wait', rows: [{ d: T, t, c, s: '', a, to, g, p: '' }] });
  const a = calc(M, [op('Expense', 'Main Bank', '', 100, 'Groceries')]); assert.equal(a.pool, r2(cur.pool - 100)); assert.equal(a.exp('2026-06'), r2(cur.exp('2026-06') + 100)); assert.equal(a.cat('Groceries', '2026-06'), r2(cur.cat('Groceries', '2026-06') + 100));
  const b = calc(M, [op('Transfer', 'Main Bank', 'Blue Card', 100)]); assert.equal(b.nw, cur.nw); assert.equal(b.pool, r2(cur.pool - 100));
  const c = calc(M, [op('Expense', 'Blue Card', '', 100, 'Groceries')]); assert.equal(c.pool, cur.pool); assert.equal(c.nw, r2(cur.nw - 100));
  const d = calc(M, [op('Loan', 'Main Bank', 'Laptop Loan', 100)]); assert.equal(d.pool, r2(cur.pool + 100)); assert.equal(d.nw, cur.nw);
});
test('a paid item leaves the forecast without moving the month end', () => {
  const e = cur.evs.find(x => x.n === 'Home loan'), a = calc(M, [{ id: 'x', kind: 'log', state: 'wait', rows: planRows(e, T, 7500, 'Main Bank', 4875) }]);
  assert.ok(!a.evs.some(x => x.id === e.id)); assert.equal(forecast(M, a)[0].close, forecast(M, cur)[0].close);
});
test('zeroing a row and restoring it cancel out', () => {
  const r = M.ledger.find(x => x.t === 'Expense' && x.a === 'Main Bank' && x.d.startsWith('2026-06')), z = { id: 'z', kind: 'edit', state: 'wait', row: r.row, was: r, to: { ...r, g: 0, note: 'n' } };
  assert.equal(calc(M, [z]).pool, r2(cur.pool + r.g)); assert.equal(calc(M, [z, { ...z, was: z.to, to: r }]).pool, cur.pool);
});

test('credit still open follows the workbook when it is less than limit minus owed', () => {
  const S = Array.from({ length: 12 }, () => []);
  const line = n => [n, 'Liability', 'Credit Line', 0, 46000, 'N', 1000];
  const raw = { settings: [...S, line('Split Line'), line('Plain Line')], accounts: [['Split Line', '', 0, 0, -300], ['Plain Line', '', 0, 0, -300]], debts: [['Split Line', 'Credit Line', 300, 1000, .3, 600], ['Plain Line', 'Credit Line', 300, 1000, .3, 700]] };
  assert.deepEqual(build(raw, '2026-01-15').accounts.map(a => a.locked), [100, 0]);
  delete raw.debts;
  assert.deepEqual(build(raw, '2026-01-15').accounts.map(a => a.locked), [0, 0]);
});
test('a new date keeps the first one in Notes', () => {
  const was = { ...M.ledger.at(-1), d: '2026-06-10', note: 'hi' }, a = edited(was, { ...was, d: '2026-06-12' }, T);
  assert.equal(a.note, 'hi [re-dated in app 2026-06-14, was 2026-06-10]');
  assert.match(edited(a, { ...a, d: '2026-06-13' }, T).note, /was 2026-06-10\]$/); assert.equal(edited(a, { ...a, d: '2026-06-10' }, T).note, 'hi');
  assert.equal(edited(was, { ...a, d: '2026-06-10' }, T).note, 'hi'); assert.equal(edited(a, { ...a, g: 5 }, T).note, a.note);
});
test('an edit moves balances, and is not drawn over a different row', () => {
  const was = M.ledger.findLast(r => r.t === 'Expense' && r.a === 'Main Bank'), e = { kind: 'edit', state: 'wait', row: was.row, was, to: { ...was, a: 'Wallet Cash', g: 10 } }, c = calc(M, [e]);
  assert.equal(c.b['Main Bank'], r2(cur.b['Main Bank'] + was.g)); assert.equal(c.b['Wallet Cash'], r2(cur.b['Wallet Cash'] - 10)); assert.equal(c.exp(was.d.slice(0, 7)), r2(cur.exp(was.d.slice(0, 7)) - was.g + 10));
  const off = calc(M, [{ ...e, row: was.row - 1 }]); assert.deepEqual(off.over, {}); assert.equal(off.pool, cur.pool);
  assert.equal(calc(M, [e, { ...e, was: e.to, to: { ...e.to, g: 20 } }]).b['Wallet Cash'], r2(cur.b['Wallet Cash'] - 20));
});
test('a Plan ref edit clears the unpaid item it fits', () => {
  const ev = M.events.find(e => e.n === 'Home loan'), was = M.ledger.findLast(r => r.t === 'Expense' && !r.p && r.d >= '2026-06-05'), c = calc(M, [{ kind: 'edit', state: 'wait', row: was.row, was, to: { ...was, p: ev.n } }]);
  assert.ok(fits(M.events, was.d).some(e => e.id === ev.id)); assert.ok(cur.evs.some(e => e.id === ev.id)); assert.ok(!c.evs.some(e => e.id === ev.id));
  assert.ok(!fits(M.events, '2026-06-16').some(e => e.id === ev.id)); assert.ok(!fits(M.events, '2026-05-20').some(e => e.id === ev.id));
});
