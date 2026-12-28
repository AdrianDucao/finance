import test from 'node:test';
import assert from 'node:assert/strict';
import { client } from '../sheets.js';
import { build } from '../model.js';
import { sample } from '../sample.js';
import { newKey, parseLink, linkText, script } from '../link.js';
import { fakeSheets } from './fake.mjs';
const T = '2026-06-14', url = 'https://script.google.com/macros/s/AKfy_c-1/exec', B = 'https://x/v4/spreadsheets/b';
// Runs the real script text, with Google's services played by the in-memory workbook
export function fakeScript(f, key) {
  const Sheets = { Spreadsheets: { Values: {
    batchGet: (id, o) => { assert.equal(o.valueRenderOption, 'UNFORMATTED_VALUE'); return f.handle(`${B}/values:batchGet?` + o.ranges.map(r => 'ranges=' + encodeURIComponent(r)).join('&'))[1]; },
    batchUpdate: b => { if (!f.handle(`${B}/values:batchUpdate`, { method: 'POST', body: JSON.stringify(b) })) f.lost = true; } } } };
  const ContentService = { MimeType: { JSON: 1 }, createTextOutput: t => ({ setMimeType: () => t }) };
  return new Function('Sheets', 'ContentService', script('book', key) + ';return doPost')(Sheets, ContentService);
}
const start = () => { const f = fakeSheets(sample(T)), key = newKey(), run = fakeScript(f, key); globalThis.fetch = async (u, o) => { assert.equal(u, url); assert.ok(!o.headers); const t = run({ postData: { contents: o.body } }); if (f.lost) { f.lost = false; throw new TypeError('x'); } return new Response(t); }; return { f, key, M: build(sample(T), T), api: client('book', '', { url, key }) }; };
const note = async () => {}, rows = [{ d: T, t: 'Expense', c: 'Groceries', s: '=1+1', a: 'Main Bank', to: '', g: 12.5, p: '' }];
test('the script loads the same workbook', async () => { const { api, M } = start(); assert.deepEqual(build(await api.load(), T).accounts, M.accounts); });
test('entries go through the script once, even if a reply is lost', async () => {
  const { f, api, M } = start(), o = { id: 'a', kind: 'log', rows }; f.loseNextWrite = true;
  await assert.rejects(api.send(o, M, note), { code: 'net' }); await api.send(o, M, note);
  assert.equal(f.bodies.length, 1); assert.equal(f.bodies[0].valueInputOption, 'RAW'); assert.equal(f.row('Ledger', M.lastRow + 1, 7)[6], 12.5);
});
test('every kind of save is allowed by the script', async () => {
  const { f, api, M } = start(), was = M.ledger.at(-1), pol = { n: 'P', ins: '', type: 'Other', who: '', no: '', cover: 1, prem: 1, f: 'Annual', a: '', start: T, end: '', ben: '', note: '' };
  for (const o of [{ kind: 'bill', r: { n: 'B', d: '2026-07-01', g: 1, c: '', a: 'Main Bank' } }, { kind: 'bud', c: 'Groceries', g: 1, d: T }, { kind: 'pol', r: pol }, { kind: 'score', v: 600, at0: 46187 }, { kind: 'edit', row: was.row, was, to: { ...was, g: 3 } }]) await api.send(o, M, note);
  assert.equal(f.bodies.length, 5);
});
test('a wrong key, other tabs and login tabs are refused', async () => {
  const { f, key } = start(), run = fakeScript(f, key), ask = q => JSON.parse(run({ postData: { contents: JSON.stringify(q) } }));
  assert.match(ask({ key: 'no', read: ['AsOf'] }).error, /wrong key/); assert.match(ask({ key, read: ['Logins!A1:C9'] }).error, /not allowed/); assert.match(ask({ key, read: ["'Logins'!A1"] }).error, /not allowed/);
  assert.match(ask({ key, write: [{ range: 'Settings!A1', values: [[1]] }] }).error, /not allowed/); assert.equal(f.bodies.length, 0);
  await assert.rejects(client('b', '', { url, key: 'x' }).load(), { code: 'link' });
});
test('links are read back exactly', () => { const key = newKey(); assert.equal(key.length, 64); assert.deepEqual(parseLink('a.apps.googleusercontent.com https://docs/x ' + linkText({ url, key })), { url, key }); assert.deepEqual(parseLink(url, key), { url, key }); assert.equal(parseLink(url), null); assert.equal(parseLink('https://evil.com/macros/s/a/exec', key), null); });
