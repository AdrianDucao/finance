// Google sign-in and every call to the Sheets API.
import { AUTO_NOTE, RANGES, toSerial, entry, differs, FIELDS, LEDGER_FIRST, LEDGER_LAST, SCHED_FIRST, SCHED_LAST, BLOG_FIRST, BLOG_LAST, POL_FIRST, POL_LAST, CRED_FIRST, CRED_LAST } from './model.js';

const API = 'https://sheets.googleapis.com/v4/spreadsheets/';
const RW = 'https://www.googleapis.com/auth/spreadsheets', RO = RW + '.readonly';
export class ApiError extends Error { constructor(code, msg) { super(msg); this.code = code; } }

/* ---------- sign-in ---------- */
let gis;
export const loadGoogle = () => gis ??= new Promise((ok, no) => {
  const s = document.createElement('script');
  s.src = 'https://accounts.google.com/gsi/client'; s.async = true;
  s.onload = ok; s.onerror = () => { gis = undefined; s.remove(); no(new ApiError('net', 'Can’t reach Google.')); };
  document.head.append(s);
});
export const googleReady = () => !!window.google?.accounts?.oauth2;
const passFrom = r => {
  const scopes = String(r.scope || '').split(' ');
  if (!scopes.includes(RW) && !scopes.includes(RO)) throw new ApiError('scope', 'Google Sheets access wasn’t allowed. Sign in again and tick the box for Google Sheets.');
  return { token: r.access_token, until: Date.now() + (+r.expires_in || 3600) * 1000 - 60000, write: scopes.includes(RW) };
};
// Must run straight from a tap, or iOS blocks the window
export const signIn = (clientId, write) => new Promise((ok, no) => {
  google.accounts.oauth2.initTokenClient({
    client_id: clientId, scope: write ? RW : RO, prompt: '', include_granted_scopes: false,
    callback: r => { try { if (r.error) throw new ApiError('auth', r.error === 'access_denied' ? 'Sign-in was cancelled.' : 'Google said: ' + r.error); ok(passFrom(r)); } catch (e) { no(e); } },
    error_callback: e => no(new ApiError(e.type === 'popup_failed_to_open' ? 'popup' : 'closed', e.type === 'popup_failed_to_open' ? 'The Google window couldn’t open.' : 'The Google window closed before finishing.')),
  }).requestAccessToken();
});
// Fallback: leave the page for Google and come back. For phones where the window can't report back.
export const appUrl = () => location.origin + location.pathname.replace(/index\.html$/, '');
// `silent` asks Google to answer without showing anything. It works while the browser is signed in to Google and
// access was allowed before; otherwise Google comes straight back with an error.
export function signInRedirect(clientId, write, silent = false, hint = '') {
  const state = [...crypto.getRandomValues(new Uint8Array(16))].map(x => x.toString(16).padStart(2, '0')).join('');
  localStorage.setItem('finance.state', JSON.stringify({ state, at: Date.now(), silent }));
  location.assign('https://accounts.google.com/o/oauth2/v2/auth?' + new URLSearchParams({ client_id: clientId, redirect_uri: appUrl(), response_type: 'token', scope: write ? RW : RO, state, ...(silent ? { prompt: 'none' } : {}), ...(hint ? { login_hint: hint } : {}) }));
}
export function returned() {
  const h = new URLSearchParams(location.hash.slice(1));
  if (!h.has('state') || !(h.has('access_token') || h.has('error'))) return null;
  history.replaceState(null, '', location.pathname);
  let was = {};
  try { was = JSON.parse(localStorage.getItem('finance.state')) || {}; } catch { /* treated as a mismatch */ }
  localStorage.removeItem('finance.state');
  if (!was.state || was.state !== h.get('state') || Date.now() - was.at > 9e5) throw new ApiError('auth', 'That sign-in didn’t start here. Try again.');
  if (h.has('error') && was.silent) throw new ApiError('silent', h.get('error'));
  if (h.has('error')) throw new ApiError('auth', 'Sign-in was cancelled.');
  return passFrom(Object.fromEntries(h));
}
export const revoke = token => { try { google.accounts.oauth2.revoke(token, () => {}); } catch { /* it lapses within the hour */ } };

/* ---------- calls ---------- */
// With a `link` (see link.js) requests go through the owner's Apps Script; otherwise straight to Google with a token.
export function client(id, token, link) {
  // text/plain keeps this a simple request, because Apps Script can't answer a CORS preflight
  const ask = async body => {
    let r, o;
    try { r = await fetch(link.url, { method: 'POST', body: JSON.stringify({ key: link.key, ...body }), cache: 'no-store', credentials: 'omit', signal: AbortSignal.timeout(60000) }); } catch { throw new ApiError('net', 'No connection.'); }
    try { o = await r.json(); } catch { throw r.status === 429 || r.status >= 500 ? new ApiError('busy', 'Google is busy. It will try again.') : new ApiError('link', 'The sync script didn’t answer. Check that it’s deployed with access set to Anyone.'); }
    if (o.ok) return o;
    const m = String(o.error || '');
    if (/wrong key/.test(m)) throw new ApiError('link', 'The sync key doesn’t match the script.');
    if (/Sheets is not defined/.test(m)) throw new ApiError('link', 'Add the Google Sheets API under Services in the script, then deploy a new version.');
    if (/not found/i.test(m)) throw new ApiError('missing', 'The script can’t find the workbook.');
    if (/permission|not allowed|protected/i.test(m)) throw new ApiError('denied', 'The script isn’t allowed to do that in the workbook.');
    if (/invalid|unable to parse|exceeds grid/i.test(m)) throw new ApiError('bad', m);
    throw new ApiError('busy', 'Google Sheets is busy. It will try again.');
  };
  const call = async (path, opt = {}) => {
    let r;
    try {
      r = await fetch(API + encodeURIComponent(id) + path, { ...opt, cache: 'no-store', signal: AbortSignal.timeout(45000), headers: { Authorization: 'Bearer ' + token, ...(opt.body ? { 'Content-Type': 'application/json' } : {}) } });
    } catch { throw new ApiError('net', 'No connection.'); }
    if (r.ok) return r.json();
    const m = (await r.json().catch(() => ({}))).error?.message || '';
    if (r.status === 401) throw new ApiError('signin', 'Sign in again.');
    if (r.status === 403) throw new ApiError('denied', /has not been used|is disabled/i.test(m) ? 'The Google Sheets API isn’t turned on in your Google project yet.' : 'This Google account can’t open or edit the workbook.');
    if (r.status === 404) throw new ApiError('missing', 'No workbook with that link.');
    if (r.status === 429 || r.status >= 500) throw new ApiError('busy', 'Google Sheets is busy. It will try again.');
    throw new ApiError('bad', m || 'Google Sheets refused the request.');
  };
  const qs = 'valueRenderOption=UNFORMATTED_VALUE&dateTimeRenderOption=SERIAL_NUMBER';
  const read = link ? async range => (await ask({ read: [range] })).read[0] : async range => (await call(`/values/${encodeURIComponent(range)}?${qs}`)).values || [];
  const write = link ? data => ask({ write: data }) : data => call('/values:batchUpdate', { method: 'POST', body: JSON.stringify({ valueInputOption: 'RAW', data }) });
  const blank = r => !r || r.every(x => x === '' || x === null || x === undefined);
  const cell = x => x === null || x === undefined ? '' : x;
  const same = (want, got) => want.every((w, i) => typeof w === 'number' ? typeof got?.[i] === 'number' && Math.abs(got[i] - w) < .005 : String(cell(got?.[i])) === String(w));

  // Add rows to a table without a chance of adding them twice: the target row is
  // saved on the phone before writing, so a retry looks there first.
  async function append(op, rows, tab, cols, firstRow, lastRow, hint, note) {
    const range = (r, n = rows.length) => `${tab}!A${r}:${cols}${r + n - 1}`;
    if (op.row) {
      const got = await read(range(op.row));
      if (rows.every((w, i) => same(w, got[i]))) return;
      if (!got.every(blank)) throw new ApiError('check', `Row ${op.row} doesn’t match this entry. Check the workbook before sending it again.`);
    }
    const from = Math.max(firstRow, hint - 30);
    const got = await read(`${tab}!A${from}:${cols}${lastRow}`), base = from;
    if (!got.length && from > firstRow) throw new ApiError('check', `The ${tab.replace(/'/g, '')} tab is shorter than it was at the last sync, so nothing was written.`);
    let at = base + got.length;
    while (at > base && blank(got[at - base - 1])) at--;
    if (at + rows.length - 1 > lastRow) throw new ApiError('full', `The ${tab.replace(/'/g, '')} tab is full.`);
    op.row = at; await note(op);
    await write([{ range: range(at), majorDimension: 'ROWS', values: rows }]);
    const back = await read(range(at));
    const other = (w, g) => tab === 'Ledger' && !blank(g) && w.slice(0, 8).filter((x, i) => !same([x], [g[i]])).length > 3;
    // a different entry there means another device saved over it just now; the check after each sync sends it again
    if (!rows.every((w, i) => same(w, back[i]) || other(w, back[i]))) throw new ApiError('check', `Row ${at} didn’t save as expected. Check the workbook.`);
  }
  const slot = r => [r.n, r.t, r.c, r.a, r.to, r.g, r.f, toSerial(r.first), r.last ? toSerial(r.last) : '', r.note];
  const free = got => { let i = 0; while (i <= SCHED_LAST - SCHED_FIRST && !blank(got[i])) i++; if (i > SCHED_LAST - SCHED_FIRST) throw new ApiError('full', 'All 100 Scheduled slots are used.'); return `Scheduled!A${SCHED_FIRST + i}:J${SCHED_FIRST + i}`; };
  const led = r => [toSerial(r.d), r.t, r.c, r.s, r.a, r.to, r.g, r.p, r.note || ''];
  return {
    async load() {
      if (link) { const k = Object.keys(RANGES), o = await ask({ read: k.map(x => RANGES[x]) }); return Object.fromEntries(k.map((x, i) => [x, o.read[i]])); }
      const k = Object.keys(RANGES), r = await call('/values:batchGet?' + k.map(x => 'ranges=' + encodeURIComponent(RANGES[x])).join('&') + '&' + qs);
      return Object.fromEntries(k.map((x, i) => [x, r.valueRanges[i].values || []]));
    },
    async send(op, M, note) {
      if (op.kind === 'log') return append(op, op.rows.map(led), 'Ledger', 'I', LEDGER_FIRST, LEDGER_LAST, M.lastRow, note);
      if (op.kind === 'bud') return append(op, [[toSerial(op.d), op.c, op.g, op.auto ? AUTO_NOTE : 'Set in the app']], "'Budget Log'", 'D', BLOG_FIRST, BLOG_LAST, BLOG_FIRST, note);
      if (op.kind === 'score') return append(op, [[op.at0, M.creditUser || '', op.v]], "'Credit Log'", 'C', CRED_FIRST, CRED_LAST, CRED_FIRST, note);
      if (op.kind === 'pol') {
        const r = op.r, want = { 0: r.n, 1: r.ins, 2: r.type, 3: r.who, 4: r.no, 5: r.cover, 6: r.prem, 7: r.f, 9: r.a, 13: r.end ? toSerial(r.end) : '', 16: r.ben, 17: toSerial(r.start), 18: r.note };
        const fits = g => Object.entries(want).every(([i, w]) => same([w], [g?.[i]])), mine = Object.keys(want), key = x => String(cell(x)).trim().toLowerCase();
        const got = await read(`Policies!A${POL_FIRST}:S${POL_LAST}`), had = got.find(g => key(g[0]) === key(r.n));
        if (had && fits(had)) return; // an earlier try got through
        if (had) throw new ApiError('check', `The Policies tab already has “${r.n}”, so nothing was written.`);
        let i = 0; while (i <= POL_LAST - POL_FIRST && got[i] && !mine.every(k => cell(got[i][k]) === '')) i++;
        if (i > POL_LAST - POL_FIRST) throw new ApiError('full', 'All 30 rows in the Policies tab are used.');
        // the grey columns hold formulas, so only the yellow cells are sent
        const n = POL_FIRST + i; await write(mine.filter(k => want[k] !== '').map(k => ({ range: `Policies!${'ABCDEFGHIJKLMNOPQRS'[k]}${n}`, values: [[want[k]]] })));
        if (!fits((await read(`Policies!A${n}:S${n}`))[0])) throw new ApiError('check', `Policies row ${n} didn’t save as expected. Check the workbook.`);
        return;
      }
      if (op.kind === 'bill') {
        const want = slot({ t: 'Expense', to: '', f: 'Once', first: op.r.d, last: '', note: 'Added in the app', ...op.r });
        const got = await read(`Scheduled!A${SCHED_FIRST}:J${SCHED_LAST}`);
        if (got.some(r => same(want, r))) return;
        const at = free(got);
        await write([{ range: at, values: [want] }]);
        if (!same(want, (await read(at))[0])) throw new ApiError('check', 'The bill didn’t save as expected. Check the Scheduled tab.');
        return;
      }
      if (op.kind === 'sched') {
        // change or end one Scheduled row, and add its follow-up row in the same request
        const all = `Scheduled!A${SCHED_FIRST}:J${SCHED_LAST}`, want = op.add && slot(op.add), col = { g: 5, first: 7, last: 8 };
        const cells = r => Object.keys(op.set).map(k => [k, k === 'g' ? r.g : r[k] ? toSerial(r[k]) : '']);
        const has = (row, l) => l.every(([k, v]) => same([v], [row?.[col[k]]])), full = r => ['g', 'first', 'last'].map(k => [k, k === 'g' ? r.g : r[k] ? toSerial(r[k]) : '']);
        const got = await read(all), now = got[op.slot - SCHED_FIRST], set = has(now, cells(op.set)), added = !want || got.some(r => same(want, r));
        if (set && added) return; // an earlier try got through
        if (String(cell(now?.[0])) !== op.was.n || !set && !has(now, full(op.was))) throw new ApiError('check', `Scheduled row ${op.slot} has changed or moved in the workbook, so it was left alone. Remove this and try again.`);
        const at = !added && free(got);
        await write([...(set ? [] : cells(op.set).map(([k, v]) => ({ range: `Scheduled!${'ABCDEFGHIJ'[col[k]]}${op.slot}`, values: [[v]] }))), ...(at ? [{ range: at, values: [want] }] : [])]);
        const back = await read(all);
        if (!has(back[op.slot - SCHED_FIRST], cells(op.set)) || want && !back.some(r => same(want, r))) throw new ApiError('check', 'The change didn’t save as expected. Check the Scheduled tab.');
        return;
      }
      if (op.kind === 'edit') {
        const look = async () => entry((await read(`Ledger!A${op.row}:I${op.row}`))[0] || []), now = await look();
        if (!differs(now, op.to).length) return; // an earlier try got through
        if (differs(now, op.was).length) throw new ApiError('check', `Ledger row ${op.row} has changed or moved in the workbook, so it was left alone. Remove this and edit the entry again.`);
        // only the cells that changed, all in one request
        await write(differs(op.was, op.to).map(k => ({ range: `Ledger!${'ABCDEFGHI'[FIELDS.indexOf(k)]}${op.row}`, values: [[k === 'd' ? toSerial(op.to.d) : op.to[k]]] })));
        if (differs(await look(), op.to).length) throw new ApiError('check', `Ledger row ${op.row} didn’t save as expected. Check the workbook.`);
      }
    },
  };
}
