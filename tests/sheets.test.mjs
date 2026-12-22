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
test('zeroing checks the row first', async () => {
  const { f, M, api, op } = start(), was = M.ledger.at(-1), o = op({ kind: 'amt', row: was.row, was, g: 0, note: '[zeroed]' });
  await api.send(o, M, note); assert.equal(f.row('Ledger', was.row, 9)[6], 0); assert.equal(f.row('Ledger', was.row, 9)[8], '[zeroed]'); await api.send(o, M, note); assert.equal(f.bodies.length, 1);
  const w2 = M.ledger.at(-2); f.put('Ledger', w2.row, [toSerial(w2.d), w2.t, w2.c, 'edited']);
  await assert.rejects(api.send(op({ kind: 'amt', row: w2.row, was: w2, g: 0, note: 'x' }), M, note), { code: 'check' });
});
test('a bill takes the first blank slot and leaves the formula columns alone', async () => {
  const { f, M, api, op } = start(), o = op({ kind: 'bill', r: { n: 'New bill', d: '2026-07-01', g: 100, c: 'Utilities', a: 'Main Bank' } }), at = 6 + M.sched.filter(s => s.n).length;
  await api.send(o, M, note); const r = f.row('Scheduled', at, 13); assert.equal(r[0], 'New bill'); assert.equal(r[6], 'Once'); assert.match(f.bodies[0].data[0].range, /!A\d+:J\d+$/); await api.send(o, M, note); assert.equal(f.bodies.length, 1);
});
test('a budget change is a new row', async () => { const { f, M, api, op } = start(); await api.send(op({ kind: 'bud', c: 'Groceries', g: 9500, d: T }), M, note); assert.deepEqual(f.row('Budget Log', 6 + 11, 3), [toSerial(T), 'Groceries', 9500]); });
test('errors are told apart', async () => { const { f, api } = start(); for (const [s, c] of [[401, 'signin'], [403, 'denied'], [404, 'missing'], [429, 'busy'], [500, 'busy']]) { f.status = s; await assert.rejects(api.load(), { code: c }); } });
