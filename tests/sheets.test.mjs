import test from 'node:test';
import assert from 'node:assert/strict';
import { client } from '../sheets.js';
import { build, toSerial } from '../model.js';
import { sample } from '../sample.js';
import { fakeSheets } from './fake.mjs';
const T = '2026-06-14', rows = [{ d: T, t: 'Expense', c: 'Groceries', s: '=1+1', a: 'Main Bank', to: '', g: 12.5, p: '' }, { d: T, t: 'Transfer', c: '', s: '', a: 'Main Bank', to: 'Wallet Cash', g: 5, p: '' }];
const start = () => { const f = fakeSheets(sample(T)); globalThis.fetch = f.fetch; const M = build(sample(T), T); return { f, M, api: client('book', 'tok'), op: o => ({ id: 'a', state: 'wait', ...o }) }; };
const note = async () => {};

test('load returns every range', async () => { const { api, M } = start(); assert.deepEqual(build(await api.load(), T).accounts, M.accounts); });
test('a log goes in the first blank row, as plain values', async () => {
  const { f, M, api, op } = start(), o = op({ kind: 'log', rows }); await api.send(o, M, note);
  assert.equal(o.row, M.lastRow + 1); assert.deepEqual(f.row('Ledger', o.row, 9), [toSerial(T), 'Expense', 'Groceries', '=1+1', 'Main Bank', '', 12.5, '', '']); assert.equal(f.row('Ledger', o.row + 1, 9)[5], 'Wallet Cash');
  assert.equal(f.bodies[0].valueInputOption, 'RAW');
});
test('rows added in the workbook meanwhile are not overwritten', async () => {
  const { f, M, api, op } = start(); f.put('Ledger', M.lastRow + 1, [1, 'Expense']); f.put('Ledger', M.lastRow + 2, [1, 'Expense']);
  const o = op({ kind: 'log', rows }); await api.send(o, M, note); assert.equal(o.row, M.lastRow + 3); assert.equal(f.row('Ledger', M.lastRow + 1, 1)[0], 1);
});
test('a lost reply does not add the entry twice', async () => {
  const { f, M, api, op } = start(), o = op({ kind: 'log', rows }); f.loseNextWrite = true;
  await assert.rejects(api.send(o, M, note), { code: 'net' }); await api.send(o, M, note); assert.equal(f.bodies.length, 1);
});
test('a write that never arrived is sent again', async () => {
  const { f, M, api, op } = start(), o = op({ kind: 'log', rows }); f.dropNextWrite = true;
  await assert.rejects(api.send(o, M, note), { code: 'net' }); await api.send(o, M, note); assert.equal(f.row('Ledger', M.lastRow + 1, 7)[6], 12.5);
});
test('something else in the claimed row stops the retry', async () => {
  const { f, M, api, op } = start(), o = op({ kind: 'log', rows, row: M.lastRow + 1 }); f.put('Ledger', M.lastRow + 1, [toSerial(T), 'Income']);
  await assert.rejects(api.send(o, M, note), { code: 'check' }); assert.equal(f.bodies.length, 0);
});
test('a ledger that suddenly looks empty is never written to', async () => {
  const { f, M, api, op } = start(); f.clear('Ledger'); await assert.rejects(api.send(op({ kind: 'log', rows }), M, note), { code: 'check' }); assert.equal(f.bodies.length, 0);
});
const edit = (was, to) => ({ kind: 'edit', row: was.row, was, to: { ...was, ...to } });
test('an edit writes only the changed cells, once', async () => {
  const { f, M, api, op } = start(), was = M.ledger.at(-1), before = f.row('Ledger', was.row, 12), o = op(edit(was, { p: 'Internet', g: 77.5 }));
  await api.send(o, M, note); assert.deepEqual(f.bodies[0].data.map(d => d.range), [`Ledger!G${was.row}`, `Ledger!H${was.row}`]);
  before[6] = 77.5; before[7] = 'Internet'; assert.deepEqual(f.row('Ledger', was.row, 12), before);
  await api.send(o, M, note); assert.equal(f.bodies.length, 1);
});
test('a date edit is stored as a date', async () => { const { f, M, api, op } = start(), was = M.ledger.at(-1); await api.send(op(edit(was, { d: '2026-06-01' })), M, note); assert.equal(f.row('Ledger', was.row, 1)[0], toSerial('2026-06-01')); });
test('a lost reply to an edit is safe to retry', async () => {
  const { f, M, api, op } = start(), o = op(edit(M.ledger.at(-1), { p: 'Internet' })); f.loseNextWrite = true;
  await assert.rejects(api.send(o, M, note), { code: 'net' }); await api.send(o, M, note); assert.equal(f.bodies.length, 1);
});
test('an edit leaves a changed or moved row alone', async () => {
  for (const [i, v] of [[3, 'other'], [6, 1], [7, 'Rent'], [8, 'hi']]) {
    const { f, M, api, op } = start(), was = M.ledger.at(-2), r = f.row('Ledger', was.row, 9); r[i] = v; f.put('Ledger', was.row, r);
    await assert.rejects(api.send(op(edit(was, { p: 'Internet' })), M, note), { code: 'check' }); assert.equal(f.bodies.length, 0);
  }
  const { f, M, api, op } = start(), was = M.ledger.at(-3); f.put('Ledger', was.row, f.row('Ledger', was.row - 9, 9));
  await assert.rejects(api.send(op(edit(was, { p: 'Internet' })), M, note), { code: 'check' }); assert.equal(f.bodies.length, 0);
});
test('a bill takes the first blank slot and leaves the formula columns alone', async () => {
  const { f, M, api, op } = start(), o = op({ kind: 'bill', r: { n: 'New bill', d: '2026-07-01', g: 100, c: 'Utilities', a: 'Main Bank' } }), at = 6 + M.sched.filter(s => s.n).length;
  await api.send(o, M, note); const r = f.row('Scheduled', at, 13); assert.equal(r[0], 'New bill'); assert.equal(r[6], 'Once'); assert.match(f.bodies[0].data[0].range, /!A\d+:J\d+$/); await api.send(o, M, note); assert.equal(f.bodies.length, 1);
});
test('a budget change is a new row', async () => { const { f, M, api, op } = start(); await api.send(op({ kind: 'bud', c: 'Groceries', g: 9500, d: T }), M, note); assert.deepEqual(f.row('Budget Log', 6 + 11, 3), [toSerial(T), 'Groceries', 9500]); });
test('errors are told apart', async () => { const { f, api } = start(); for (const [s, c] of [[401, 'signin'], [403, 'denied'], [404, 'missing'], [429, 'busy'], [500, 'busy']]) { f.status = s; await assert.rejects(api.load(), { code: c }); } });
