import test from 'node:test';
import assert from 'node:assert/strict';
import { client } from '../sheets.js';
import { build, calc, lost, missed, toSerial, forecast } from '../model.js';
import { sample } from '../sample.js';
import { fakeSheets } from './fake.mjs';
const T = '2026-06-14', note = async () => {}, start = () => { const f = fakeSheets(sample(T)); globalThis.fetch = f.fetch; return { f, api: client('book', 't'), M: build(sample(T), T) }; };
const row = (s, g, a = 'Main Bank', c = 'Groceries') => ({ d: T, t: 'Expense', c, s, a, to: '', g, p: '' });
const change = (M, from, g) => { const s = M.sched.find(s => s.n === 'Internet'); return { id: 'x', kind: 'sched', slot: s.row, was: { n: s.n, g: s.g, first: s.first, last: s.last }, set: { last: '2026-08-07' }, add: { n: s.n, t: s.t, c: s.c, a: s.a, to: s.to, g, f: s.f, first: from, last: s.last, note: 'n' } }; };
test('a new amount shows from its date on, before it has synced', () => {
  const { M } = start(), before = calc(M, []), cur = calc(M, [change(M, '2026-08-08', 1999)]), l = cur.all.filter(e => e.n === 'Internet');
  assert.deepEqual(l.slice(0, 3).map(e => [e.d, e.g]), [['2026-07-08', -1499], ['2026-08-08', -1999], ['2026-09-08', -1999]]);
  assert.equal(l.length, before.all.filter(e => e.n === 'Internet').length); assert.equal(new Set(cur.all.map(e => e.id)).size, cur.all.length);
  assert.equal(forecast(M, cur, 60)[50].bills, forecast(M, before, 60)[50].bills + 500);
});
test('stopping and moving', () => {
  const { M } = start(), o = change(M, '', 0), stop = calc(M, [{ ...o, add: undefined }]);
  assert.deepEqual(stop.all.filter(e => e.n === 'Internet').map(e => e.d), ['2026-07-08']);
  assert.equal(calc(M, [{ ...o, add: undefined, set: { g: 0 } }]).all.filter(e => e.n === 'Internet').length, 0);
});
test('a change writes the old row’s last date and one new row, once', async () => {
  const { f, api, M } = start(), o = change(M, '2026-08-08', 1999); f.loseNextWrite = true;
  await assert.rejects(api.send(o, M, note), { code: 'net' }); await api.send(o, M, note);
  assert.equal(f.bodies.length, 1); assert.equal(f.row('Scheduled', o.slot, 9)[8], toSerial('2026-08-07')); assert.equal(f.row('Scheduled', o.slot, 9)[5], 1499);
  assert.deepEqual(f.row('Scheduled', 6 + M.sched.length, 8), ['Internet', 'Expense', 'Utilities', 'Main Bank', '', 1999, 'Monthly', toSerial('2026-08-08')]);
});
test('a Scheduled row that changed in the workbook is left alone', async () => {
  const { f, api, M } = start(), o = change(M, '2026-08-08', 1999); f.put('Scheduled', o.slot, [1600], 5);
  await assert.rejects(api.send(o, M, note), { code: 'check' }); assert.equal(f.bodies.length, 0);
});
test('repeating income is saved with its dates', async () => {
  const { f, api, M } = start(); await api.send({ kind: 'bill', r: { n: 'Rent in', t: 'Income', d: '2026-07-01', first: '2026-07-01', last: '2027-07-01', f: 'Monthly', g: 5000, c: 'Refund', a: 'Main Bank' } }, M, note);
  assert.deepEqual(f.row('Scheduled', 6 + M.sched.length, 9), ['Rent in', 'Income', 'Refund', 'Main Bank', '', 5000, 'Monthly', toSerial('2026-07-01'), toSerial('2027-07-01')]);
});
test('an entry another device saved over is found and only the missing rows go again', async () => {
  const { f, api, M } = start(), op = { id: 'a', kind: 'log', rows: [row('Loan interest', 10), row('Loan principal', 90)] }; await api.send(op, M, note);
  const fresh = async () => build(await api.load(), T), rec = () => [{ at: 1000, op, had: [0, 0] }];
  assert.deepEqual(lost(await fresh(), rec(), 2000), { again: [], ask: [] });
  f.put('Ledger', op.row, [toSerial(T), 'Transfer', '', 'cash', 'Payroll Bank', 'Main Bank', 700, '', '']);
  const d = rec(), r = lost(await fresh(), d, 2000); assert.deepEqual(r.again.map(o => o.rows), [[op.rows[0]]]); assert.equal(r.ask.length, 0); assert.equal(d[0].ok, true);
  assert.equal(lost(await fresh(), rec(), 9e6).ask.length, 1, 'long after, ask instead');
  f.put('Ledger', op.row, [toSerial(T), 'Expense', 'Groceries', 'Loan interest', 'Main Bank', '', 12, '', '']);
  assert.deepEqual([lost(await fresh(), rec(), 2000)].map(x => [x.again.length, x.ask.length]), [[0, 1]], 'an edit elsewhere is never sent again by itself');
});
test('moved rows and identical entries aren’t mistaken for each other', async () => {
  const { f, api, M } = start(), a = { id: 'a', kind: 'log', rows: [row('Bus', 15)] }, b = { id: 'b', kind: 'log', rows: [row('Bus', 15)] }; await api.send(a, M, note); await api.send(b, M, note);
  f.put('Ledger', a.row, [toSerial(T), 'Income', 'Refund', 'x', 'Payroll Bank', '', 1, '', '']);
  const recs = [{ at: 1, op: a, had: [0] }, { at: 1, op: b, had: [0] }]; assert.equal(lost(build(await api.load(), T), recs, 2).again.length, 1);
  f.put('Ledger', b.row + 1, [toSerial(T), 'Expense', 'Groceries', 'Bus', 'Main Bank', '', 15, '', '']);
  assert.equal(lost(build(await api.load(), T), [{ at: 1, op: a, had: [0] }, { at: 1, op: b, had: [0] }], 2).again.length, 0);
});
test('a bill past its date is missed only while nothing carries its Plan ref', () => {
  const raw = sample(T), k = raw.sched.findIndex(r => r[0] === 'Internet'); raw.ledger = raw.ledger.filter(r => r[7] !== 'Internet' || r[0] < toSerial('2026-06-01'));
  const names = (rows, back) => missed(build(raw, T), rows, back).map(e => [e.n, e.d]), M = build(raw, T);
  assert.deepEqual(names(M.ledger), [['Internet', '2026-06-08']]); assert.deepEqual(names(M.ledger, 3), []);
  for (const d of ['2026-05-25', '2026-06-08', '2026-06-13']) assert.deepEqual(names([...M.ledger, { ...row('x', 0), d, p: 'Internet' }]), [], d);
  raw.sched[k][5] = ''; assert.deepEqual(names(M.ledger), []);
});
