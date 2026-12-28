import test from 'node:test';
import assert from 'node:assert/strict';
import { build, calc, forecast, stretches, tightest, dips, safe, toSerial } from '../model.js';
import { client } from '../sheets.js';
import { sample } from '../sample.js';
import { fakeSheets } from './fake.mjs';
const T = '2026-06-14', ev = (d, g, after) => ({ d, g, after }), M = { today: T };
const cur = { pool: 9000, evs: [ev('2026-06-10', -500, 8500), ev('2026-06-20', -4000, 4500), ev('2026-06-22', -1000, 3500), ev('2026-06-24', 9000, 12500), ev('2026-08-01', -8000, 4500), ev('2026-08-03', 9000, 13500)] };
test('days with the same balance are joined, and late items count today', () => { const s = stretches(M, cur); assert.deepEqual(s.slice(0, 2), [{ d: T, bal: 8500, to: '2026-06-19' }, { d: '2026-06-20', bal: 4500, to: '2026-06-21' }]); assert.equal(s.at(-1).to, '2027-09-30'); });
test('the tightest point and every dip have exact dates', () => {
  const s = stretches(M, cur); assert.equal(tightest(s).d, '2026-06-22');
  assert.deepEqual(dips(s, 5000), [{ from: '2026-06-20', to: '2026-06-23', low: 3500, on: '2026-06-22' }, { from: '2026-08-01', to: '2026-08-02', low: 4500, on: '2026-08-01' }]);
});
test('forecast months and the day list agree on the lowest point', () => {
  const m = build(sample(T), T), c = calc(m, []), f = forecast(m, c), t = tightest(stretches(m, c)), low = f.reduce((a, x) => x.low < a.low ? x : a);
  assert.equal(low.low, t.bal); assert.equal(low.lowD, t.d);
});
test('safe to spend is zero under the floor, and otherwise never breaks it', () => {
  const s = stretches(M, cur); assert.equal(safe(s, T, 5000).left, 0);
  const x = safe(s, T, 1000); assert.ok(x.day > 0);
  for (const y of s) { const n = (toSerial(y.to) - toSerial(T)) + 1; assert.ok(y.bal - x.day * n >= 1000 - 1e-6); }
  const y = safe(s.slice(0, 3), T, 1000); assert.equal(y.by.d, '2026-06-22'); assert.equal(y.day, 250);
});
test("what was spent today comes out of today's share", () => { const s = [{ d: T, bal: 900, to: '2026-06-23' }]; assert.deepEqual([safe(s, T, 0, 100).day, safe(s, T, 0, 100).left], [100, 0]); assert.equal(safe([{ ...s[0], bal: 960 }], T, 0, 40).left, 60); });
const start = () => { const raw = sample(T); raw.credit = [[toSerial('2026-06-01') + .2, 'me', 600]]; const f = fakeSheets(raw); globalThis.fetch = f.fetch; return { f, M: build(raw, T), api: client('b', 't') }; }, note = async () => {};
const r = { n: 'Car cover', ins: 'X', type: 'Vehicle', who: '', no: '', cover: 5000, prem: 100, f: 'Monthly', a: 'Main Bank', start: '2026-06-20', end: '', ben: '', note: '' };
test('a policy fills only the yellow cells, once', async () => {
  const { f, M, api } = start(), o = { kind: 'pol', r }; f.put('Policies', 7, ['', '', '', '', '', '', '', '', '']); f.loseNextWrite = true;
  await assert.rejects(api.send(o, M, note), { code: 'net' }); await api.send(o, M, note);
  assert.equal(f.bodies.length, 1); assert.deepEqual(f.bodies[0].data.map(d => d.range.replace(/\d+/, '')).filter(x => /![IKLMOP]/.test(x)), []);
  const M2 = build(await api.load(), T); assert.ok(M2.policies.some(p => p.n === 'Car cover' && p.cover === 5000));
  await assert.rejects(api.send({ kind: 'pol', r: { ...r, cover: 9 } }, M, note), { code: 'check' }); assert.equal(f.bodies.length, 1);
  assert.equal(calc(M, [o]).policies.at(-1).prem, 1200);
});
test('a credit score is a new Credit Log row', async () => {
  const { f, M, api } = start(), o = { kind: 'score', v: 640, d: T, at0: toSerial(T) + .5 }; await api.send(o, M, note); await api.send(o, M, note);
  assert.deepEqual(f.row('Credit Log', 3, 3), [toSerial(T) + .5, 'me', 640]); assert.equal(f.bodies.length, 1); assert.deepEqual(build(await api.load(), T).score, { v: 640, d: T }); assert.equal(calc(M, [o]).score.v, 640);
});
test('an adjustment moves one balance, up or down', () => { const { M } = start(), b = calc(M, []).b['Blue Card'], at = g => calc(M, [{ kind: 'log', id: 'x', rows: [{ d: T, t: 'Adjustment', c: '', s: '', a: 'Blue Card', to: '', g, p: '' }] }]).b['Blue Card']; assert.ok(Math.abs(at(50) - b - 50) < .01 && Math.abs(at(-50) - b + 50) < .01); });
test('a policy keeps its details, before and after it reaches the workbook', async () => {
  const { M, api } = start(), o = { kind: 'pol', id: 'x', r: { ...r, ins: 'Insurer', no: 'A-1', end: '2027-06-20', ben: 'Sam\nCall 123', note: 'Hi' } }, pick = p => [p.ins, p.type, p.no, p.pay, p.f, p.start, p.end, p.ben, p.note];
  const before = calc(M, [o]).policies.at(-1); await api.send(o, M, note); assert.deepEqual(pick(build(await api.load(), T).policies.at(-1)), pick(before));
});
