// Google sign-in and every call to the Sheets API.
import { RANGES, toSerial, toIso, LEDGER_FIRST, LEDGER_LAST, SCHED_FIRST, SCHED_LAST, BLOG_FIRST, BLOG_LAST } from './model.js';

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
export function signInRedirect(clientId, write) {
  const state = [...crypto.getRandomValues(new Uint8Array(16))].map(x => x.toString(16).padStart(2, '0')).join('');
  localStorage.setItem('finance.state', JSON.stringify({ state, at: Date.now() }));
  location.assign('https://accounts.google.com/o/oauth2/v2/auth?' + new URLSearchParams({ client_id: clientId, redirect_uri: appUrl(), response_type: 'token', scope: write ? RW : RO, state }));
}
export function returned() {
  const h = new URLSearchParams(location.hash.slice(1));
  if (!h.has('state') || !(h.has('access_token') || h.has('error'))) return null;
  history.replaceState(null, '', location.pathname);
  let was = {};
  try { was = JSON.parse(localStorage.getItem('finance.state')) || {}; } catch { /* treated as a mismatch */ }
  localStorage.removeItem('finance.state');
  if (!was.state || was.state !== h.get('state') || Date.now() - was.at > 9e5) throw new ApiError('auth', 'That sign-in didn’t start here. Try again.');
  if (h.has('error')) throw new ApiError('auth', 'Sign-in was cancelled.');
  return passFrom(Object.fromEntries(h));
}
export const revoke = token => { try { google.accounts.oauth2.revoke(token, () => {}); } catch { /* it lapses within the hour */ } };

/* ---------- calls ---------- */
export function client(id, token) {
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
  const read = async range => (await call(`/values/${encodeURIComponent(range)}?${qs}`)).values || [];
  const write = data => call('/values:batchUpdate', { method: 'POST', body: JSON.stringify({ valueInputOption: 'RAW', data }) });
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
    if (!rows.every((w, i) => same(w, back[i]))) throw new ApiError('check', `Row ${at} didn’t save as expected. Check the workbook.`);
  }
  const led = r => [toSerial(r.d), r.t, r.c, r.s, r.a, r.to, r.g, r.p, r.note || ''];
  return {
    async load() {
      const k = Object.keys(RANGES), r = await call('/values:batchGet?' + k.map(x => 'ranges=' + encodeURIComponent(RANGES[x])).join('&') + '&' + qs);
      return Object.fromEntries(k.map((x, i) => [x, r.valueRanges[i].values || []]));
    },
    async send(op, M, note) {
      if (op.kind === 'log') return append(op, op.rows.map(led), 'Ledger', 'I', LEDGER_FIRST, LEDGER_LAST, M.lastRow, note);
      if (op.kind === 'bud') return append(op, [[toSerial(op.d), op.c, op.g, 'Set in the phone app']], "'Budget Log'", 'D', BLOG_FIRST, BLOG_LAST, BLOG_FIRST, note);
      if (op.kind === 'bill') {
        const want = [op.r.n, 'Expense', op.r.c, op.r.a, '', op.r.g, 'Once', toSerial(op.r.d), '', 'Added in the phone app'];
        const got = await read(`Scheduled!A${SCHED_FIRST}:J${SCHED_LAST}`);
        if (got.some(r => same(want, r))) return;
        let i = 0; while (i <= SCHED_LAST - SCHED_FIRST && !blank(got[i])) i++;
        if (i > SCHED_LAST - SCHED_FIRST) throw new ApiError('full', 'All 100 Scheduled slots are used.');
        const at = `Scheduled!A${SCHED_FIRST + i}:J${SCHED_FIRST + i}`;
        await write([{ range: at, values: [want] }]);
        if (!same(want, (await read(at))[0])) throw new ApiError('check', 'The bill didn’t save as expected. Check the Scheduled tab.');
        return;
      }
      if (op.kind === 'amt') {
        const at = `Ledger!A${op.row}:I${op.row}`, w = op.was, g = (await read(at))[0] || [];
        const id = toIso(g[0]) === w.d && [w.t, w.c, w.s, w.a, w.to].every((x, i) => String(cell(g[i + 1])) === x);
        if (!id) throw new ApiError('check', `Row ${op.row} has changed in the workbook, so it was left alone.`);
        if (g[6] === op.g && String(cell(g[8])) === op.note) return;
        if (Math.abs(+cell(g[6]) - w.g) > .005) throw new ApiError('check', `Row ${op.row}’s amount has changed in the workbook, so it was left alone.`);
        await write([{ range: `Ledger!G${op.row}`, values: [[op.g]] }, { range: `Ledger!I${op.row}`, values: [[op.note]] }]);
        const b = (await read(at))[0] || [];
        if (b[6] !== op.g || String(cell(b[8])) !== op.note) throw new ApiError('check', `Row ${op.row} didn’t save as expected. Check the workbook.`);
      }
    },
  };
}
