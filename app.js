import { build, calc, later, lost, missed, forecast, realistic, stretches, tightest, dips, safe, POLICY_TYPES, toSerial, planRows, billDue, fits, edited, differs, needs, TYPES, r2, plus, days, addMonths, monthDays } from './model.js';
import { client, signIn, signInRedirect, loadGoogle, googleReady, returned, revoke, appUrl, ApiError } from './sheets.js';
import { newKey, parseLink, linkText, script } from './link.js';
import * as store from './store.js';
import { ic } from './icons.js';
import { sample } from './sample.js';
import { VERSION, VERSIONS } from './versions.js';

/* ---------- basics ---------- */
const $ = i => document.getElementById(i), esc = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const local = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
let T = local();
const fmt = n => (n < 0 ? '−' : '') + '₱' + Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const P = n => cfg.hide ? '₱••••' : fmt(n);
const P0 = n => cfg.hide ? '₱••••' : (Math.round(n) < 0 ? '−' : '') + '₱' + Math.round(Math.abs(n)).toLocaleString('en-US');
const K_ = n => { if (cfg.hide) return '₱••••'; const a = Math.abs(n); return (n < 0 ? '−' : '') + '₱' + (a >= 1e6 ? (a / 1e6).toFixed(2) + 'M' : a >= 1e5 ? Math.round(a / 1e3) + 'K' : a >= 1e3 ? (a / 1e3).toFixed(1) + 'K' : Math.round(a)); };
const cents = n => { const s = P(n); return cfg.hide ? s : s.slice(0, -3) + '<i>' + s.slice(-3) + '</i>'; };
const num = s => { const n = Number(String(s).replace(/[,\s₱]/g, '')); return isFinite(n) ? r2(n) : 0; };
const sum = a => r2(a.reduce((s, x) => s + x, 0));
const MO = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], LM = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const mi = m => +m.slice(5, 7) - 1, mShort = m => MO[mi(m)] + ' ' + m.slice(2, 4), mLong = m => LM[mi(m)] + ' ' + m.slice(0, 4);
const sd = s => s ? MO[mi(s)] + ' ' + +s.slice(8) + (s.slice(0, 4) === T.slice(0, 4) || Math.abs(days(T, s)) < 200 ? '' : ', ' + s.slice(0, 4)) : '';
const wd = s => ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][new Date(s + 'T00:00:00Z').getUTCDay()];
const still = () => matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth';
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

/* ---------- state ---------- */
const HOLD = 6000; // undo window before an entry is sent
let cfg = { client: '', book: '', demo: false, write: false, hide: false, lock: '', floor: 5000 };
let raw = null, rawAt = 0, M = null, q = [], pass = null, busy = false, problem = '', cur, line, filt = 'All', acctF = '', shown = 120, catF = '', monF = '', tt, pk = null, aseg = 'Cash';
let add = { t: 'Expense', s: '', c: '', a: '', to: '' }, cfM = 11, fR = 6, fS = 2, fE = 0, wi = { n: '', g: 0, m: 0, k: 1 }, shock = [1, 0, 0], from = 'more';
const saveCfg = () => localStorage.setItem('finance.cfg', JSON.stringify(cfg)), saveQ = () => cfg.demo ? Promise.resolve() : store.set('queue', q);
const signedIn = () => !!cfg.link || pass && pass.until > Date.now(), canWrite = () => !!cfg.link || !!pass?.write;
// Same screens everywhere. From 1000px wide the page gets a sidebar and roomier layouts (desk.css and the desktop part below).
const big = matchMedia('(min-width:1000px)'), wide = () => big.matches, touch = matchMedia('(pointer:coarse)').matches;
const DEV = touch ? 'phone' : 'computer', TAP = touch ? 'Tap' : 'Click', BIO = touch ? 'Face ID' : 'Touch ID or Windows Hello';
const HOR = 39, END = () => plus(T, HOR);
let bM = '', st = [], tight = null; // month shown in Bills ('' = the coming weeks), the planned pool day by day, its lowest point

/* ---------- names, icons ---------- */
const LOOK = [[/grocer|market/i, 'basket', 'c', 'Groceries'], [/food|eating|dining/i, 'fork', 'a', 'Eating out'], [/transport|ride/i, 'car', 'b', 'Transport'], [/^cash (budget|exp)/i, 'cash', 'd', 'Cash'], [/^misc/i, 'bag', 'e', 'Misc'], [/utilit/i, 'bolt', 'd', 'Utilities'], [/health|medic/i, 'heart', 'e', 'Health'], [/subscr/i, 'loop', 'b', 'Subscriptions'], [/fees?$/i, 'tag', '', ''], [/educ/i, 'book', 'b', ''], [/house|repair/i, 'tool', 'd', 'Household'], [/personal care/i, 'star', 'e', ''], [/gift/i, 'gift', 'a', 'Gifts'], [/insur/i, 'shield', 'c', ''], [/travel/i, 'plane', 'b', 'Travel'], [/loan/i, 'bank', '', 'Loan'], [/credit line/i, 'card', 'a', 'Credit line'], [/tax/i, 'building', '', '']];
const cm = c => { if (/association/i.test(c)) return ['building', '', 'Association fees']; const l = LOOK.find(x => x[0].test(c)); return l ? [l[1], l[2], l[3] || c] : ['tag', '', c.replace(/ \(.*\)$/, '') || 'No category']; };
const im = c => ['down', 'c', c.replace(/^Paycheck - /, 'Pay, ')];
const SW = ['swap', '', 'Transfer'], tile = m => `<div class="t ${m[1]}">${ic(m[0])}</div>`;
const rm = r => r.t === 'Income' ? im(r.c || 'Income') : r.t === 'Expense' ? cm(r.c) : r.t === 'Transfer' ? SW : ['swap', '', r.t];
const em = e => /water/i.test(e.n) ? ['drop', 'b'] : /ballet|dance/i.test(e.n) ? ['shoe', 'e'] : e.k === 'card' ? ['card', 'a'] : e.k === 'loan' ? ['bank', ''] : e.k === 'draw' || e.g > 0 ? ['down', 'c'] : e.k === 'move' ? (/cash/i.test(e.to) ? ['cash', 'd'] : /house|home/i.test(e.to) ? ['home', 'd'] : ['plane', 'b']) : cm(e.c);
const nice = s => (s.charAt(0).toUpperCase() + s.slice(1)).replace(/ \((auto|min\. estimate)\)/, '').trim();
const an = a => a.replace(/ Peso Savings$/, '').replace(/^(.+) - Cash$/, '$1').replace(/ \(.*\)$/, '') || 'No account';
const at = a => { let h = 0; for (const c of a) h = (h * 31 + c.charCodeAt(0)) % 997; return `<div class="t ${'abcde'[h % 5]}">${/cash/i.test(a) ? ic('cash') : esc(an(a).slice(0, 1).toUpperCase())}</div>`; };
const names = (...k) => M.accounts.filter(a => k.includes(a.cls)).map(a => a.n);
const busyFirst = l => { const n = {}; for (const r of M.recent.slice(0, 400)) for (const a of [r.a, r.to]) if (a) n[a] = (n[a] || 0) + 1; return [...l].sort((a, b) => (n[b] || 0) - (n[a] || 0)); };
const B = n => cur.b[n] || 0;

/* ---------- sync ---------- */
const waiting = () => q.filter(o => o.state === 'wait'), stuck = () => q.filter(o => o.state === 'stuck');
async function sync(quiet) {
  if (cfg.demo || busy || !cfg.book || !cfg.client && !cfg.link) return;
  if (!signedIn()) { status(); return; }
  const work = async lock => {
    if (!lock) return;
    busy = true; status();
    const api = client(cfg.book, pass?.token, cfg.link);
    let sent = false;
    try {
      if (!M) await fetchAll(api);
      if (cfg.write && canWrite()) for (const op of [...q]) {
        if (!q.includes(op) || op.state !== 'wait' || Date.now() - op.at < HOLD) continue;
        op.busy = true;
        const had = op.kind === 'log' ? op.rows.map(x => M.ledger.filter(y => !differs(x, { ...y, note: x.note }).length).length) : undefined;
        try { await api.send(op, M, saveQ); op.state = 'sent'; sent = true; keep(op, had); }
        catch (e) { if (!/^(check|bad|full|denied)$/.test(e.code)) throw e; op.state = 'stuck'; op.msg = e.message; }
        finally { delete op.busy; await saveQ(); }
      }
      // give another device that is saving right now a moment to finish, then check that nothing was saved over
      if (sent) { await saveDone(); await new Promise(r => setTimeout(r, SETTLE)); setTimeout(() => sync(true), 65000); }
      await fetchAll(api);
      problem = '';
    } catch (e) {
      if (e.code === 'signin') { pass = null; await store.del('pass'); }
      problem = e instanceof ApiError ? e.message : 'Something went wrong while syncing.';
      if (!(e instanceof ApiError)) console.error(e);
      if (!quiet) toast(problem);
    }
    busy = false; if (M) draw(); status(); setup();
    // something saved while this was running has to wait for its own turn
    if (!problem && cfg.write && waiting().length) setTimeout(() => sync(true), Math.max(200, Math.min(...waiting().map(o => o.at)) + HOLD - Date.now() + 100));
  };
  if (navigator.locks) await navigator.locks.request('finance-sync', { ifAvailable: true }, work); else await work(true);
}
const SETTLE = 3000;
let done = []; // what this device saved to the workbook, newest last
const saveDone = () => store.set('done', done);
function keep(op, had) {
  const { state, busy: _, msg, ...o } = op;
  if (op.kind === 'edit') for (const r of done) if (r.op.kind === 'log' && op.row >= r.op.row && op.row < r.op.row + r.op.rows.length) r.ok = true;
  done = [...done, { at: Date.now(), op: structuredClone(o), had }].slice(-200);
}
function recheck() {
  if (!done.some(r => !r.ok)) return;
  const { again, ask } = lost(M, done, Date.now()), id = () => ({ id: uid(), at: 0 });
  for (const o of again) q.push({ ...structuredClone(o), ...id(), state: 'wait' });
  for (const o of ask) { const x = { ...structuredClone(o), ...id(), state: 'stuck', msg: 'This was saved, but it isn’t in the workbook now. It may have been changed or removed there, or saved over by another device.' }; if (x.kind === 'log' || x.kind === 'bill') delete x.row; q.push(x); }
  if (again.length) { toast('Another device saved over an entry. Sending it again.'); setTimeout(() => sync(true), 500); }
  return saveDone();
}
async function fetchAll(api) {
  const got = await api.load(), next = build(got, T);
  if (!next.accounts.length) throw new ApiError('bad', 'That workbook doesn’t have the expected Settings and Accounts tabs.');
  raw = got; M = next; rawAt = Date.now();
  // what was sent is in the fresh copy now
  q = q.filter(o => o.state !== 'sent');
  await recheck();
  await store.set('raw', { raw, at: rawAt }); await saveQ();
}
function status() {
  const s = $('sync'), w = waiting().length;
  let t = 'Synced', c = '';
  if (cfg.demo) { t = 'Sample data'; c = 'need'; }
  else if (busy) t = 'Syncing';
  else if (!signedIn()) { t = !navigator.onLine ? 'Offline' : canAuto() ? 'Syncing' : 'Sign in to sync'; c = canAuto() && navigator.onLine ? '' : 'off'; }
  else if (problem) { t = 'Try again'; c = 'off'; }
  if (!cfg.demo && w && !busy) { t = cfg.write ? w + ' to send' : w + ' on ' + DEV + ' only'; c = signedIn() && !problem ? 'need' : 'off'; }
  s.className = 'pill ' + c; s.textContent = t;
  const k = stuck();
  $('alert').innerHTML = k.length ? `<div class="say w">${k.length} ${k.length === 1 ? 'entry needs' : 'entries need'} a check.<button data-stuck>See what happened</button></div>` : '';
  $('asof').textContent = cfg.demo ? 'These are made-up numbers. Nothing is saved.' : rawAt ? 'From your workbook, ' + new Date(rawAt).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : '';
}
// Always called from a tap, so iOS allows the Google window
function connect(write = cfg.write) {
  if (cfg.link) { sync(); return Promise.resolve(true); }
  if (!googleReady()) { loadGoogle().then(() => toast('Ready. ' + TAP + ' once more to sign in.'), e => toast(e.message)); return Promise.resolve(false); }
  return signIn(cfg.client, write).then(async p => { pass = p; problem = ''; setAuto({ tries: Math.min(1, auto().tries || 0) }); await store.set('pass', p); sync(); return true; }, e => {
    toast(e.message, e.code === 'popup' || e.code === 'closed' ? ['Other way', () => signInRedirect(cfg.client, write)] : null); return false;
  });
}
const push = op => { op = { id: uid(), at: Date.now(), state: cfg.demo ? 'sent' : 'wait', ...op }; q.push(op); saveQ(); draw(); if (!cfg.demo) setTimeout(() => sync(true), HOLD + 100); return op; };
const cancel = op => { if (op.state === 'wait' && !op.row && !op.busy || cfg.demo) { q = q.filter(o => o !== op); saveQ(); draw(); } else toast('Already sent to the workbook. Open it in Ledger to change it.'); };
function log(rows, msg) { const op = push({ kind: 'log', rows }); toast(msg, ['Undo', () => cancel(op)]); }
function toast(m, act) { clearTimeout(tt); $('toast').innerHTML = `<span>${esc(m)}</span>` + (act ? `<button>${esc(act[0])}</button>` : ''); $('toast').hidden = false; if (act) $('toast').querySelector('button').onclick = () => { $('toast').hidden = true; act[1](); }; tt = setTimeout(() => $('toast').hidden = true, act ? HOLD - 500 : 4500); }

/* ---------- home, bills, ledger ---------- */
const opens = e => e.k === 'card' || days(T, e.d) <= e.w;
const near = () => cur.evs.filter(e => e.d <= END());
// Home's chart reaches past the tightest day, up to three months out
const span = () => Math.min(92, Math.max(HOR, days(T, tight.d) + 7));
const pts = () => { const o = [[0, cur.pool]], z = span(), l = cur.evs.filter(e => e.d <= plus(T, z)); for (let i = 0; i <= z; i++) { const d = plus(T, i), x = l.filter(e => i ? e.d === d : e.d <= d).pop(), v = x ? x.after : o[o.length - 1][1]; if (i) o.push([i, v]); else if (x) o[0] = [0, v]; } return o; };
const smooth = p => p.slice(1).reduce((d, [x, y], i) => { const [a, b] = p[i], m = (a + x) / 2; return d + `C${m} ${b} ${m} ${y} ${x} ${y}`; }, 'M' + p[0][0] + ' ' + p[0][1]);
const niceTop = (v, f) => Math.max(v, f * 1.2, 1);
function chart() {
  const w = $('chart').clientWidth; if (!w || !line) return;
  const h = $('chart').clientHeight || 176, n = line.length - 1, mx = niceTop(Math.max(...line.map(p => p[1])), cfg.floor), mn = Math.min(0, ...line.map(p => p[1]));
  const X = i => i / n * (w - 26), Y = v => h - 14 - (v - mn) / (mx - mn) * (h - 44), pt = line.map(([i, v]) => [X(i), Y(v)]), d = smooth(pt) + 'H' + w, s = pk === null ? line[0] : line[pk], x = Math.max(9, Math.min(w - 9, X(s[0]))), y = Y(s[1]);
  $('pool').innerHTML = cents(pk ? s[1] : cur.pool); $('when').textContent = pk ? 'Planned for ' + wd(plus(T, pk)).slice(0, 3) + ', ' + sd(plus(T, pk)) : 'Spending pool';
  $('low').innerHTML = `<span class="${tight.bal < cfg.floor ? 'low' : ''}">Tightest: ${P(tight.bal)} ${tight.d === T ? 'today' : 'on ' + sd(tight.d)}</span>`;
  $('chart').setAttribute('viewBox', `0 0 ${w} ${h}`);
  $('chart').innerHTML = `<defs><linearGradient id="gr" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#ff5a1f" stop-opacity=".34"/><stop offset="1" stop-color="#ff5a1f" stop-opacity="0"/></linearGradient></defs><path d="${d}V${h}H0z" fill="url(#gr)"/><path d="M0 ${Y(cfg.floor)}H${w}" stroke="var(--mut)" stroke-width="1.2" stroke-dasharray="2 5" stroke-linecap="round"/><text x="${w - 20}" y="${Y(cfg.floor) - 6}" text-anchor="end" font-size="13" fill="var(--mut)">${P0(cfg.floor)} floor</text><path d="${d}" fill="none" stroke="#ff5a1f" stroke-width="3" stroke-linecap="round"/>${pk !== null ? `<path d="M${x} 6V${h}" stroke="var(--ink)" stroke-width="1.2"/>` : ''}<circle cx="${x}" cy="${y}" r="7" fill="#ff5a1f" stroke="var(--bg)" stroke-width="3"/>`;
}
const bill = e => { const l = days(T, e.d); return `<button class="li" data-ev="${esc(e.id)}">${tile(em(e))}<div class="g"><b>${esc(nice(e.n))}</b><small>${opens(e) ? (l < 0 ? 'Was due ' + sd(e.d) : l === 0 ? 'Today' : l === 1 ? 'Tomorrow' : 'In ' + l + ' days') : 'Log from ' + sd(plus(e.d, -e.w))}</small></div><div class="n ${e.g > 0 ? 'in' : ''}">${e.g > 0 ? '+' : ''}${P(Math.abs(e.g))}<small class="${e.after < cfg.floor ? 'low' : ''}">${P(e.after)} left</small></div></button>`; };
const lrow = r => { const z = !r.g, m = rm(r), neg = r.g < 0; return `<button class="li ${z ? 'void' : ''}" data-row="${esc(r.id)}">${tile(m)}<div class="g"><b>${esc(nice(r.s || m[2]))}</b><small>${esc(an(r.a))}${r.to ? ' to ' + esc(an(r.to)) : r.s && r.t !== 'Adjustment' ? ', ' + esc(m[2]) : ''}</small></div><div class="n ${r.t === 'Income' || r.t === 'Expense' && neg ? 'in' : ''}">${z ? '' : r.t === 'Expense' ? (neg ? '+' : '−') : r.t === 'Income' ? '+' : neg ? '−' : ''}${P(Math.abs(r.g))}${r.state && r.state !== 'sent' ? `<small class="low">${r.state === 'stuck' ? 'Check' : 'On ' + DEV}</small>` : ''}</div></button>`; };
function accts() {
  const cash = aseg === 'Cash', s = cash ? 1 : -1, l = M.accounts.filter(a => a.cls === (cash ? 'Cash' : 'Card') && (Math.abs(B(a.n)) > .004 || a.pool || M.cards.some(c => c.n === a.n))).sort((a, b) => (b.pool - a.pool) || Math.abs(B(b.n)) - Math.abs(B(a.n)));
  $('atot').textContent = (cash ? 'Cash ' : 'Cards ') + P(sum(l.map(a => s * B(a.n))));
  $('aseg').innerHTML = ['Cash', 'Cards and credit'].map(x => `<button data-as="${x}" aria-pressed="${x === aseg}">${x}</button>`).join('');
  $('accts').innerHTML = l.map(a => `<button class="li" data-acct="${esc(a.n)}">${at(a.n)}<div class="g"><b>${esc(an(a.n))}</b>${cash && !a.pool ? '<small>Outside the pool</small>' : ''}</div><div class="n">${P(s * B(a.n) || 0)}</div></button>`).join('') || '<p class="empty">No balances.</p>';
}
function draw() {
  if (!M) return;
  cur = calc(M, q); st = stretches(M, cur); tight = tightest(st); line = pts(); chart(); accts(); status();
  $('cend').textContent = sd(plus(T, line.length - 1)); $('mtit').textContent = LM[mi(T)] + ' so far';
  const l = near();
  $('next').innerHTML = l.slice(0, 6).map((e, i) => `<button class="tick ${i ? '' : 'hot'}" data-ev="${esc(e.id)}">${tile(em(e))}<b>${esc(nice(e.n))}</b><strong>${e.g > 0 ? '+' : ''}${P(Math.abs(e.g))}</strong><small>${sd(e.d)}</small></button>`).join('');
  const inc = cur.inc(cur.ym), exp = cur.exp(cur.ym), m = Math.max(inc, exp, 1), lf = r2(inc - exp);
  $('flow').innerHTML = `<div><span>Income</span><span>${P(inc)}</span></div><i style="width:${Math.max(0, inc / m * 100)}%"></i><div><span>Spending</span><span>${P(exp)}</span></div><i style="width:${Math.max(0, exp / m * 100)}%"></i><p><span>${lf < 0 ? 'Overspent' : 'Left over'}</span><strong>${P(Math.abs(lf))}</strong></p>`;
  if (wide()) homeDesk();
  bills(); safeCard(); heads(); ledger(); hub(); const h = location.hash.slice(1); if (PG[h]) page(h);
}
const allRows = () => { const z = cur.over; return cur.rows.slice().reverse().concat(M.recent.map(r => ({ ...r, id: 'r' + r.row, ...(z[r.row] || {}) }))).sort((a, b) => a.d < b.d ? 1 : a.d > b.d ? -1 : 0); };
function ledger() {
  const s = $('q').value.trim().toLowerCase(), l = allRows().filter(r => (filt === 'All' || r.t === filt) && (!acctF || r.a === acctF || r.to === acctF) && (!wide() || (!catF || r.c === catF) && (!monF || r.d.startsWith(monF))) && (!s || [r.s, r.a, r.to, r.c, r.p, r.g, r.note].join(' ').toLowerCase().includes(s))), top = l.slice(0, shown);
  $('lf').innerHTML = (acctF ? `<button aria-pressed="true" data-clear="1">${esc(an(acctF))} ×</button>` : '') + ['All', 'Expense', 'Transfer', 'Income'].map(f => `<button data-f="${f}" aria-pressed="${f === filt}">${f}</button>`).join('');
  if (wide()) return ledgerTable(l, top);
  const by = new Map(); for (const r of top) by.has(r.d) ? by.get(r.d).push(r) : by.set(r.d, [r]);
  $('llist').innerHTML = [...by].map(([d, x]) => { const sp = sum(x.filter(r => r.t === 'Expense').map(r => r.g)); return `<div class="day">${d === T ? 'Today' : wd(d) + ', ' + sd(d)}<span>${sp ? P(sp) + ' spent' : ''}</span></div><div class="card">${x.map(lrow).join('')}</div>`; }).join('') + (l.length > shown ? `<p class="foot"><button data-more>Show older entries</button></p>` : '') || '<p class="empty">No entries match.</p>';
}

/* ---------- moving around ---------- */
const V = ['home', 'bills', 'ledger', 'more'];
const PG = { accounts: 'Accounts', cashflow: 'Cash flow', forecast: 'Forecast', budget: 'Budget', goals: 'Goals', debts: 'Debts', whatif: 'What if', safety: 'Safety net', year: 'Year report', prefs: 'Settings' };
function view() {
  const h = location.hash.slice(1), sub = !!PG[h] && (M || h === 'prefs'), v = V.includes(h) ? h : 'home', tab = h === 'forecast' ? h : sub ? (from === 'home' ? 'home' : 'more') : v;
  if (!sub) from = v === 'home' ? 'home' : 'more';
  $('s-page').hidden = !sub; if (sub) { $('pbody').innerHTML = ''; page(h); }
  V.forEach(s => $('s-' + s).hidden = sub || s !== v);
  if (wide()) sidebar(sub ? h : v); else $('tabs').innerHTML = [['home', 'home', 'Home'], ['bills', 'cal', 'Bills'], ['forecast', 'trend', 'Forecast'], ['ledger', 'list', 'Ledger'], ['more', 'grid', 'More']].map(t => `<a href="#${t[0]}" ${t[0] === tab ? 'aria-current="page"' : ''}>${ic(t[1])}${t[2]}</a>`).join('');
  $('main').scrollTop = 0; if (v === 'home' && !sub) chart();
}
const go = v => { if (location.hash === '#' + v) view(); else location.hash = v; };

/* ---------- more pages ---------- */
const tot = (l, v, s) => `<div class="hero"><p>${l}</p><div class="big">${v}</div>${s ? `<p>${s}</p>` : ''}</div>`;
const head = (t, b = '') => `<div class="sec"><h2>${t}</h2>${b}</div>`, card = h => h ? `<div class="card">${h}</div>` : '<p class="empty">Nothing here yet.</p>';
const li = (t, n, s, v, v2, x = '') => `<${x ? 'button' : 'div'} class="li" ${x}>${t}<div class="g"><b>${esc(n)}</b>${s ? `<small>${s}</small>` : ''}</div><div class="n">${v}${v2 ? `<small>${v2}</small>` : ''}</div></${x ? 'button' : 'div'}>`;
const prog = (p, hot) => `<div class="pr"><i style="width:${Math.max(p > 0 ? 2 : 0, Math.min(100, p || 0))}%;${hot ? 'background:var(--hot)' : ''}"></i></div>`;
const seg = (a, on, k) => `<div class="seg" style="margin:16px 16px 0">${a.map((x, i) => `<button data-${k}="${i}" aria-pressed="${i === on}">${x}</button>`).join('')}</div>`;
function area(v, l, o = {}) {
  if (v.length < 2) return '';
  const w = chartW(), h = wide() ? 240 : 170, mx = Math.max(...v, o.max ?? -1e12), mn = Math.min(...v, o.min ?? 1e12), X = i => 20 + i / (v.length - 1) * (w - 40), Y = x => h - 12 - (x - mn) / (mx - mn || 1) * (h - 34), p = v.map((x, i) => [X(i), Y(x)]), d = smooth(p), k = o.dot ?? v.length - 1;
  return `<svg class="ar" viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(o.alt || '')}"><defs><linearGradient id="ga" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#ff5a1f" stop-opacity=".3"/><stop offset="1" stop-color="#ff5a1f" stop-opacity="0"/></linearGradient></defs><path d="${d}V${h}H20z" fill="url(#ga)"/>${o.floor !== undefined ? `<path d="M20 ${Y(o.floor)}H${w - 20}" stroke="var(--mut)" stroke-width="1.2" stroke-dasharray="2 5" stroke-linecap="round"/>` : ''}<path d="${d}" fill="none" stroke="#ff5a1f" stroke-width="3" stroke-linecap="round"/><circle cx="${p[k][0]}" cy="${p[k][1]}" r="7" fill="#ff5a1f" stroke="var(--bg)" stroke-width="3"/></svg><div class="cap">${l.map(x => `<span>${x}</span>`).join('')}</div>`;
}
const FC = n => forecast(M, cur, n);
const FR = [3, 6, 12, 24, 36, 48, 60], far = () => Math.max(16, fR); // months the Forecast can show, and how far its lists look
const target = () => Math.round(M.saveTarget * 100) + '%';
const pct = (a, b) => b ? Math.round(a / b * 100) + '% of income saved. ' : '';
const last12 = () => Array.from({ length: 12 }, (_, i) => addMonths(cur.ym, i - 11));
const yearSum = (f, y) => sum(Array.from({ length: 12 }, (_, i) => f(y + '-' + String(i + 1).padStart(2, '0'))));
const oweOf = n => r2(-B(n)) || 0;
const debtList = () => M.accounts.filter(a => (a.cls === 'Card' || a.cls === 'Loan') && (oweOf(a.n) > .004 || a.cls === 'Card' && a.limit)).map(a => ({ ...a, kind: /collection/i.test(a.group) ? 'In collection' : a.cls === 'Card' ? 'Cards and credit' : 'Loans' }));
const billed = a => +M.cards.some(c => c.n === a.n); // has an automatic bill
const nextOf = n => cur.evs.find(e => (e.k === 'card' || e.k === 'loan') && e.to === n);

function fdraw() {
  const f = FC(far()), w = chartW(), h = wide() ? 360 : 268, a = [cur.pool, ...f.slice(0, fR).map(x => x.close)], b = [cur.pool, ...f.slice(0, fR).map(x => x.day)]; fS = Math.min(fS, fR - 1);
  const s = f[fS];
  $('fh').innerHTML = `<div class="hero"><p>End of ${mLong(s.m)}</p><div class="fk"><div><div class="big">${P0(s.close)}</div><p><u></u>Scheduled only</p></div><div><div class="big ${s.day < 0 ? 'low' : ''}">${P0(s.day)}</div><p><u class="k"></u>With everyday</p></div></div></div>`;
  const hi = Math.max(...a, ...b, cfg.floor * 2, 1000), lo = Math.min(0, ...b, ...a), sp = [250, 500, 1e3, 2e3, 5e3, 1e4, 2e4, 25e3, 5e4, 1e5, 2e5, 5e5, 1e6].find(s => (hi - lo) / s <= 5) || 1e7, t1 = Math.ceil(hi / sp) * sp, t0 = Math.floor(lo / sp) * sp, X = i => 54 + i / fR * (w - 74), Y = v => 12 + (t1 - v) / (t1 - t0) * (h - 44);
  let g = ''; for (let v = t0; v <= t1; v += sp) g += `<path d="M54 ${Y(v)}H${w - 20}" stroke="${v ? 'var(--line)' : 'var(--mut)'}" stroke-width="${v ? 1 : 1.4}"/><text x="46" y="${Y(v) + 4.5}" text-anchor="end">${cfg.hide ? '••' : (v < 0 ? '−' : '') + (Math.abs(v) >= 1e6 ? Math.abs(v) / 1e6 + 'M' : Math.abs(v) / 1e3 + (v ? 'K' : ''))}</text>`;
  const ln = p => smooth(p.map((v, i) => [X(i), Y(v)])), n = fR > 6 ? 3 : 1, yr = fR > 12; let m = ''; if (yr) f.slice(0, fR).forEach((x, i) => { if (mi(x.m) === 0) m += `<text x="${X(i + 1)}" y="${h - 6}" text-anchor="${i > fR - 3 ? 'end' : 'middle'}">${x.m.slice(0, 4)}</text>`; }); else for (let i = 1; i <= fR; i++) if ((i - 1) % n === 0) m += `<text x="${X(i)}" y="${h - 6}" text-anchor="${i === fR ? 'end' : 'middle'}" ${i - 1 === fS ? 'fill="var(--ink)" font-weight="600"' : ''}>${MO[mi(f[i - 1].m)]}${fR > 6 ? " '" + f[i - 1].m.slice(2, 4) : ''}</text>`;
  const x = X(fS + 1), v = $('fg'); v.setAttribute('viewBox', `0 0 ${w} ${h}`);
  v.innerHTML = `<defs><linearGradient id="gf" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#ff5a1f" stop-opacity=".28"/><stop offset="1" stop-color="#ff5a1f" stop-opacity="0"/></linearGradient></defs><g font-size="13" fill="var(--mut)">${g}${m}</g><path d="${ln(a)}V${Y(0)}H${X(0)}z" fill="url(#gf)"/><path d="M54 ${Y(cfg.floor)}H${w - 20}" stroke="var(--hott)" stroke-width="1.3" stroke-dasharray="2 5" stroke-linecap="round"/><path d="M${x} 6V${h - 26}" stroke="var(--ink)" stroke-width="1.2"/><path d="${ln(b)}" fill="none" stroke="var(--ink)" stroke-width="2.6" stroke-dasharray="7 6" stroke-linecap="round"/><path d="${ln(a)}" fill="none" stroke="#ff5a1f" stroke-width="3.2" stroke-linecap="round"/><circle cx="${x}" cy="${Y(b[fS + 1])}" r="6.5" fill="var(--ink)" stroke="var(--bg)" stroke-width="3"/><circle cx="${x}" cy="${Y(a[fS + 1])}" r="7" fill="#ff5a1f" stroke="var(--bg)" stroke-width="3"/>`;
  const kv = (l, v, c = '') => `<div class="kv"><span>${l}</span><b class="${c}">${v}</b></div>`;
  $('fm').innerHTML = head(mLong(s.m)) + card(kv('Starts with', P(s.open)) + kv('Income', (cfg.hide ? '' : '+') + P(s.inc), 'in') + kv('Bills', P(-s.bills || 0)) + kv('Savings and transfers', P(-s.saves || 0)) + kv('Ends with', P(s.close)) + kv('Lowest point, ' + sd(s.lowD), P(s.low), s.low < cfg.floor ? 'low' : '') + kv('Everyday spending, estimated', P0(-s.ev || 0)));
}
const R_ = {
  accounts() {
    const h = M.hist.filter(x => x.m < cur.ym).slice(-11), v = [...h.map(x => x.nw), cur.nw], pv = h[h.length - 1];
    const G = [['Property and long-term', 'home', 'd', 'Asset'], ['Cash and banks', 'cash', 'c', 'Cash'], ['Savings funds', 'star', 'b', 'Fund'], ['Investments', 'bolt', 'e', 'Invest'], ['Loans', 'bank', '', 'Loan'], ['Cards and credit', 'card', 'a', 'Card']];
    return tot('Net worth', cents(cur.nw), pv ? P0(Math.abs(cur.nw - pv.nw)) + (cur.nw >= pv.nw ? ' more than ' : ' less than ') + LM[mi(pv.m)] : '') + (h.length ? area(v, [mShort(h[0].m), 'Today'], { alt: 'Net worth by month' }) : '') + head('What makes it up') + G.map(x => { const l = M.accounts.filter(a => a.cls === x[3] && (Math.abs(B(a.n)) > .004 || a.cls === 'Card' && a.limit)).sort((a, b) => Math.abs(B(b.n)) - Math.abs(B(a.n)) || billed(b) - billed(a)); return l.length ? `<details class="card fold"><summary class="li">${tile([x[1], x[2]])}<div class="g"><b>${x[0]}</b><small>${l.length} account${l.length === 1 ? '' : 's'}</small></div><div class="n">${P(sum(l.map(a => B(a.n))))}</div></summary>${l.map(a => `<button class="kv" data-acct="${esc(a.n)}"><span>${esc(an(a.n))}</span><b>${P(B(a.n))}${a.cls === 'Card' && a.limit ? `<small>${P0(a.limit)} limit</small>` : ''}</b></button>`).join('')}</details>` : ''; }).join('');
  },
  cashflow() {
    const ms = last12(), inc = ms.map(cur.inc), ex = ms.map(cur.exp), mx = Math.max(...inc, ...ex, 1), m = ms[cfM], pm = addMonths(m, -1), net = r2(inc[cfM] - ex[cfM]), l = catsOf(m).map(c => [c, cur.cat(c, m), cur.cat(c, pm)]).filter(x => x[1] > 0).sort((a, b) => b[1] - a[1]);
    return tot((net < 0 ? 'Overspent in ' : 'Left over in ') + LM[mi(m)], cents(Math.abs(net)), pct(net, inc[cfM]) + `Your target is ${target()}.`) + `<div class="mb">${inc.map((v, i) => `<button data-cm="${i}" aria-pressed="${i === cfM}" aria-label="${mLong(ms[i])}"><div><i style="height:${Math.max(0, v / mx * 100)}%"></i><i style="height:${Math.max(0, ex[i] / mx * 100)}%"></i></div>${MO[mi(ms[i])][0]}</button>`).join('')}</div><div class="card flow" style="margin-top:14px"><div><span><u></u>Income</span><span>${P(inc[cfM])}</span></div><div style="margin:0"><span><u class="o"></u>Spending</span><span>${P(ex[cfM])}</span></div></div>` + head('Where it went') + card(l.map(([c, v, p]) => li(tile(cm(c)), cm(c)[2], prog(v / l[0][1] * 100), P(v), v === p ? 'Same as ' + MO[mi(pm)] : P0(Math.abs(v - p)) + (v > p ? ' more' : ' less'))).join(''));
  },
  forecast() {
    const n = far(), long = fR > 16, f = FC(n), pl = long ? stretches(M, cur, n) : st, tt = tightest(pl), rl = realistic(M, pl), rt = tightest(rl), t = f[11 - mi(T)], below = v => `${P0(Math.abs(v - cfg.floor))} ${v < cfg.floor ? 'below' : 'above'} floor`;
    const cards = sum(Object.values(M.byCard)), low = x => fE ? [x.dayLow, x.dayLowD] : [x.low, x.lowD];
    return `<div id="fh"></div><div><svg id="fg" class="ar" role="img" aria-label="Projected spending pool at each month end, scheduled items only and with everyday spending"></svg></div>` + seg(['3M', '6M', '1Y', '2Y', '3Y', '4Y', '5Y'], FR.indexOf(fR), 'fr').replace(/>(\d)([MY])</g, (_, a, b) => ` aria-label="${a} ${b === 'M' ? 'months' : a > 1 ? 'years' : 'year'}">${a}${b}<`)
      + (long ? `<p class="lab">The next ${fR / 12} years. Pay and bills repeat at today’s amounts until their last date.${addMonths(cur.ym, fR - 1) > M.calEnd.slice(0, 7) ? ` Your workbook plans to ${mLong(M.calEnd)}, and the app carries the schedule on from there.` : ''}</p>` : '')
      + `<div class="two" style="padding-top:16px"><div class="st"><small>Tightest, scheduled only</small>${P(tt.bal)}<small>${dOn(tt)}, ${below(tt.bal)}</small></div><div class="st"><small>Tightest, with everyday</small><span class="${rt.bal < cfg.floor ? 'low' : ''}">${P0(rt.bal)}</span><small>${sd(rt.d)}, ${below(rt.bal)}</small></div></div><div id="fm"></div>`
      + head('Show days and months') + seg(['Scheduled only', 'With everyday'], fE, 'fe')
      + (fE ? `<div class="say">An estimate: about ${P0(M.everyday)} in a typical month for groceries, eating out, miscellaneous and subscriptions that aren’t in your schedule.${cards >= 1 ? ` About ${P0(cards)} of it goes on cards, so it counts when each bill is due.` : ''}${M.cashPlanned ? ' Cash spending isn’t added, because your scheduled withdrawals cover it.' : ''}</div>` : '')
      + tightList(fE ? rl : pl, fE)
      + (M.yearTarget ? head('Year-end target') + `<div class="card flow"><div><span>Projected Dec 31, ${fE ? 'with everyday' : 'scheduled only'}</span><span>${fE ? P0(t.day) : P(t.close)}</span></div>${prog(Math.max(0, (fE ? t.day : t.close) / M.yearTarget * 100), 1)}<div style="margin:12px 0 0"><span>Target</span><span>${P(M.yearTarget)}</span></div></div>` : '')
      + head('Month by month') + (rows => long ? [...new Set(f.map(x => x.m.slice(0, 4)))].map(y => `<details class="card fold"><summary class="li"><div class="g"><b>${y}</b></div><div class="n">${fE ? P0(f.findLast(x => x.m.startsWith(y)).day) : P(f.findLast(x => x.m.startsWith(y)).close)}<small>at the end</small></div></summary>${rows.filter((_, j) => f[j].m.startsWith(y)).join('')}</details>`).join('') : card(rows.join('')))(f.map((x, j) => { const [l, d] = low(x), v = fE ? x.day : x.close, p = fE ? P0 : P; return `<button class="kv" data-fm="${j}"><span>${mLong(x.m)}<small class="${l < cfg.floor ? 'low' : ''}">Low ${p(l)}, ${sd(d)}</small></span><b class="${v < 0 ? 'low' : ''}">${p(v)}</b></button>`; }));
  },
  budget() {
    const l = catsOf(cur.ym).map(c => [c, cur.cat(c, cur.ym), cur.budget[c] || 0]), on = l.filter(x => x[2] > 0).sort((a, b) => b[1] / b[2] - a[1] / a[2]), no = l.filter(x => !x[2] && x[1] > 0).sort((a, b) => b[1] - a[1]), b = sum(on.map(x => x[2])), s = cur.exp(cur.ym), d = r2(b - s), mn = LM[mi(T)], lm = (Object.values(cur.learned)[0]?.v || []).map(x => x.m);
    return tot(d < 0 ? 'Over budget in ' + mn : 'Left to spend in ' + mn, cents(Math.abs(d)), `${P0(s)} spent of ${P0(b)}`) + `<div style="padding:16px 20px 0">${prog(s / (b || 1) * 100, 1)}</div>` + (lm.length ? `<div class="say" style="margin-top:16px">Learned from your spending, ${period(lm)}, and updated every month. ${TAP} a category to see why or set your own.</div>` : '') + head('Budgeted') + card(on.map(([c, v, x]) => li(tile(cm(c)), cm(c)[2], prog(v / x * 100, v > x), v > x ? `<span class="low">${P0(v - x)} over</span>` : P0(x - v) + ' left', 'of ' + P0(x) + soon(c), `data-bud="${esc(c)}"`)).join('')) + (no.length ? head('No budget yet') + card(no.map(([c, v]) => li(tile(cm(c)), cm(c)[2], soon(c).slice(2) || (cur.learned[c] ? 'Nothing spent, ' + period(lm) : TAP + ' to set one'), P(v), '', `data-bud="${esc(c)}"`)).join('')) : '');
  },
  goals() {
    const av = avgLeft();
    return tot('Saved toward goals', cents(sum(M.goals.map(g => B(g.a)))), 'of ' + P0(sum(M.goals.map(g => g.g)))) + head('Funds') + (M.goals.map(g => { const b = B(g.a), lf = Math.max(0, g.g - b), mo = monthsTo(g.d); return `<div class="card goal"><div class="row"><b>${esc(g.n)}</b><strong>${cfg.hide ? '••' : Math.floor(b / g.g * 100)}%</strong></div>${prog(b / g.g * 100, 1)}<p>${P(b)} of ${P0(g.g)}</p><div class="row"><p>${!g.d ? 'No target date' : mo ? `${P0(lf / mo)} a month to make ${sd(g.d)}` : 'Due ' + sd(g.d)}</p><button class="mini" data-fund="${esc(g.a)}">Add money</button></div></div>`; }).join('') || card('')) + head('Want to buy') + card(M.wants.map((w, i) => li(tile(['tag', '']), w.n, av > 0 ? (w.g / av < 1 ? 'Under a month of savings' : (w.g / av).toFixed(1) + ' months of savings') : '', P0(w.g), 'Test it', `data-want="${i}"`)).join('')) + (av > 0 ? `<p class="lab">Months of savings use the ${P(av)} you've had left over each month, on average over the past year.</p>` : '');
  },
  debts() {
    const l = debtList(), t = sum(l.map(a => oweOf(a.n))), big = l.filter(a => /housing/i.test(a.group)), bs = sum(big.map(a => oweOf(a.n))), av = sum(l.filter(a => a.cls === 'Card').map(a => Math.max(0, a.limit - a.locked - oweOf(a.n))));
    const ends = M.sched.filter(s => s.t === 'Expense' && s.g && s.last > T && /loan|credit/i.test(s.c)).sort((a, b) => a.last < b.last ? -1 : 1);
    return tot('You owe', cents(t), bs ? `${P0(bs)} of it is housing` : '') + `<div class="two" style="padding-top:18px"><div class="st"><small>Everything else</small>${P0(t - bs)}</div><div class="st"><small>Credit still open</small>${P0(av)}</div></div>` + ['Loans', 'Cards and credit', 'In collection'].map(g => { const x = l.filter(a => a.kind === g).sort((a, b) => g === 'Cards and credit' ? (oweOf(b.n) > .004) - (oweOf(a.n) > .004) || billed(b) - billed(a) : 0); return x.length ? head(g) + card(x.map(a => { const o = oweOf(a.n), p = a.limit ? o / a.limit * 100 : 0, cr = a.kind === 'Cards and credit', e = nextOf(a.n), s = [a.rate ? (a.rate * 100).toFixed(1) + '% a year' : '', e ? 'Next payment ' + sd(e.d) : a.last ? 'Last payment ' + sd(a.last) : ''].filter(Boolean).join(', '); return li(at(a.n), an(a.n), (s || (g === 'In collection' ? '' : o <= .004 ? 'Nothing owed' : 'No payment scheduled')) + (cr && a.limit ? `, ${P0(a.limit)} limit` : '') + (cr && a.limit ? prog(p, p > 50) : ''), P(o), cr && a.limit ? (cfg.hide ? '••' : Math.round(p)) + '% used' : '', `data-acct="${esc(a.n)}"`); }).join('')) : ''; }).join('') + (ends.length ? head('Payments that end') + card(ends.map(s => li(tile(['star', 'c']), nice(s.n), mLong(s.last), `<span class="in">${P(s.g)}</span>`, s.f === 'Monthly' ? 'a month' : esc(s.f.toLowerCase()))).join('')) : '');
  },
  whatif() {
    if (!wi.g && !wi.n && M.wants.length) { const w = M.wants[M.wants.length - 1]; wi = { ...wi, n: w.n, g: w.g }; }
    const f = FC(), cost = j => j < wi.m ? 0 : wi.g / wi.k * Math.min(wi.k, j - wi.m + 1), l = f.map((x, j) => r2(x.low - cost(j))), lo = Math.min(...l.slice(wi.m)), k = l.indexOf(lo, wi.m), ok = lo >= cfg.floor, day = Math.min(...f.slice(wi.m).map(x => x.day)), rl = Math.min(...f.map((x, j) => x.day - cost(j)).slice(wi.m)); let fit = -1; for (let s = 0; s < 16; s++) if (f.every((x, j) => j < s || x.low - wi.g / wi.k * Math.min(wi.k, j - s + 1) >= cfg.floor)) { fit = s; break; }
    return `<div class="reel chips">${M.wants.map((w, i) => `<button data-want="${i}" aria-pressed="${wi.n === w.n}">${esc(w.n)}</button>`).join('')}</div><div class="mid" style="padding-top:22px"><p>If you spend</p><label>₱<input id="wg" class="amtin" inputmode="decimal" aria-label="Amount to test" value="${wi.g ? fmt(wi.g).slice(1) : ''}" placeholder="0"></label></div><div class="lab" style="padding-top:0">Starting in</div><div class="reel chips" id="wm" style="padding-top:0">${f.slice(0, 13).map((x, i) => `<button data-wm="${i}" aria-pressed="${i === wi.m}">${mShort(x.m)}</button>`).join('')}</div>` + seg(['In full', '3 months', '6 months', '12 months'], [1, 3, 6, 12].indexOf(wi.k), 'wk') + `<div class="verdict ${ok ? '' : 'no'}"><p>Scheduled items only</p><h2>${ok ? 'It fits' : 'It breaks your floor'}</h2><p>${ok ? 'The lowest you would reach is' : 'You would drop to'} ${P(lo)} in ${mLong(f[k].m)}.${ok ? '' : fit >= 0 ? ` It first fits in ${mLong(f[fit].m)}.` : ' It doesn’t fit in the next 16 months.'}</p></div><div class="say ${rl < 0 ? 'w' : ''}">Counting everyday spending too, your lowest month-end would be ${P(rl)}${day < 0 ? `. It's already ${P(day)} without this purchase.` : '.'}</div>` + area(l, [mShort(f[0].m), mShort(f[8].m), mShort(f[15].m)], { min: 0, floor: cfg.floor, dot: k, alt: 'Lowest pool each month after this purchase' }) + '<p class="lab">Monthly payments here have no interest added.</p>';
  },
  safety() {
    const cash = sum(names('Cash').map(B)), av = M.monthly || 1, f = FC().map(x => x.low), T3 = shocks(), hit = T3.reduce((s, v, i) => s + (shock[i] ? v[1] : 0), 0), lo = r2(Math.min(...f) - hit);
    return tot('Your cash would last', `${Math.floor(cash / av * 30.4)} days`, `${P0(cash)} against about ${P0(av)} of spending a month`) + head('Test a bad month') + card(T3.map((x, i) => `<button class="li" data-sh="${i}" role="switch" aria-checked="${!!shock[i]}"><div class="g"><b>${esc(x[0])}</b><small>${P0(x[1])}</small></div><span class="sw"></span></button>`).join('')) + `<div class="verdict ${lo < cfg.floor ? 'no' : ''}"><h2>${lo < 0 ? 'You would run short' : lo < cfg.floor ? 'Below your floor' : 'You would be fine'}</h2><p>Your tightest point would be ${P(lo)}, counting scheduled items only.</p></div>` + head('Insurance', '<button data-pol>Add a policy</button>') + card(cur.policies.map((p, i) => li(tile(['shield', 'c']), p.n, [p.next ? 'Renews ' + sd(p.next) : '', p.from ? 'on ' + esc(an(p.from)) : '', p.op ? '(not in the workbook yet)' : ''].filter(Boolean).join(' '), P0(p.cover), p.prem ? P0(p.prem) + ' a year' : 'Paid once', `data-policy="${i}" aria-haspopup="dialog"`)).join('')) + head('Credit score', '<button data-score>Update</button>') + (cur.score ? `<div class="card flow"><div class="big" style="display:block;margin:0">${cfg.hide ? '•••' : cur.score.v}</div><p style="border:0;padding:0;color:var(--mut);display:block">As of ${sd(cur.score.d)}</p></div>` : '<p class="empty">No score yet.</p>');
  },
  year() {
    const y = T.slice(0, 4), ly = String(y - 1), i = yearSum(cur.inc, y), e = yearSum(cur.exp, y), Y = {}; M.hist.forEach(h => Y[h.m.slice(0, 4)] = h.nw); Y[y] = cur.nw;
    const yl = Object.entries(Y).slice(-7), top = Math.max(...yl.map(x => x[1]), 1), grew = M.expCats.map(c => [c, yearSum(m => cur.cat(c, m), y), yearSum(m => cur.cat(c, m), ly)]).filter(x => x[2] > 0 && x[1] > x[2]).sort((a, b) => b[1] - b[2] - a[1] + a[2]).slice(0, 5);
    const src = M.incCats.map(c => [c, ...[y, ly].map(z => yearSum(m => M.byCat['Income|' + c]?.[m] || 0, z))]).filter(x => x[1] > 0).sort((a, b) => b[1] - a[1]);
    return tot(i >= e ? 'Left over in ' + y : 'Overspent in ' + y, cents(Math.abs(r2(i - e))), pct(i - e, i) + `Your target is ${target()}.`) + `<div class="two" style="padding-top:18px"><div class="st"><small>Income</small>${P0(i)}</div><div class="st"><small>Spending</small>${P0(e)}</div></div>` + head('Net worth by year') + `<div class="card flow"><div class="yb">${yl.map(([k, v]) => `<span><b>${cfg.hide ? '••' : (v / 1e6).toFixed(2) + 'M'}</b><i class="${k === y ? 'o' : ''}" style="height:${Math.max(2, v / top * 96)}px"></i>${k}</span>`).join('')}</div></div>` + (grew.length ? head('What grew most since ' + ly) + card(grew.map(([c, a, b]) => li(tile(cm(c)), cm(c)[2], `${P0(b)} to ${P0(a)}`, `<span class="low">+${P0(a - b)}</span>`)).join('')) : '') + head('Income by source') + card(src.map(x => li(tile(['down', 'c']), im(x[0])[2], ly + ': ' + P0(x[2]), P0(x[1]))).join(''));
  },
  prefs() {
    const sw = (k, n, s, on = cfg[k]) => `<button class="li" data-set="${k}" role="switch" aria-checked="${!!on}"><div class="g"><b>${n}</b><small>${s}</small></div><span class="sw"></span></button>`, w = waiting().length;
    return (cfg.demo ? '' : head('Workbook') + card(sw('write', 'Save entries to the workbook', cfg.write ? 'New entries go to your Ledger a few seconds after you save them' : 'Off. The app can only read, and entries stay on this ' + DEV) + li('', cfg.link ? 'Always-on sync' : 'Always-on sync is off', cfg.link ? 'Syncs by itself, with no Google sign-in' : 'Set it up once and never sign in again', `<span class="mini">${cfg.link ? 'Manage' : 'Set up'}</span>`, '', 'data-link') + (cfg.link ? '' : li('', signedIn() ? 'Signed in' : 'Not signed in', signedIn() ? 'Google’s pass lasts until ' + new Date(pass.until).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }) : canAuto() ? 'Signs in again by itself' : 'Google won’t renew the sign-in by itself here' + (auto().why ? ' (' + esc(auto().why.replace(/_/g, ' ')) + ')' : ''), `<span class="mini">${signedIn() ? 'Sync now' : 'Sign in'}</span>`, '', 'data-sync')) + (!cfg.link && (auto().why || cfg.hint) ? `<div class="kv"><label for="hint-in">Google email</label><input id="hint-in" type="email" autocomplete="email" placeholder="For automatic sign-in" style="width:200px" value="${esc(cfg.hint || '')}"></div>` : '') + (w ? li('', w + (w === 1 ? ' entry' : ' entries') + ' on this ' + DEV, 'Not in the workbook yet', '<span class="mini">Review</span>', '', 'data-stuck') : '') + (done.length ? li('', 'Saved from this ' + DEV, 'What the app changed, with the old values', '<span class="mini">See</span>', '', 'data-done') : ''))) + head('Privacy') + card(sw('hide', 'Hide amounts', 'Covers every balance on screen') + (window.PublicKeyCredential ? sw('lock', 'Unlock with ' + BIO, 'Asks each time you open the app') : '')) + head('Your floor') + `<div class="card"><div class="li"><div class="g"><b>${P0(cfg.floor)}</b><small>The pool should never go below this</small></div><button class="x" data-fl="-1000" aria-label="Lower">−</button><button class="x" data-fl="1000" aria-label="Raise">+</button></div></div>` + head('About') + card(li('', 'Version ' + VERSION, 'Released ' + sd(VERSIONS[0].d), '<span class="mini">What changed</span>', '', 'data-ver')) + `<p class="foot">${cfg.demo ? '<button data-reset>Leave the sample and set up</button>' : '<button data-copy>Copy my setup</button><br><button data-redir>Sign in without the pop-up window</button><br><button data-reset>Sign out and clear this ' + DEV + '</button>'}</p>`;
  },
};
const catsOf = m => [...new Set([...M.expCats, ...Object.keys(M.byCat).filter(k => k.startsWith('Expense|') && M.byCat[k][m]).map(k => k.slice(8))])].filter(Boolean);
const soon = c => { const n = cur.budgetNext[c] || 0; if (cur.hand.has(c) && !cur.handNext.has(c)) return ', automatic from ' + MO[(mi(T) + 1) % 12]; return n === (cur.budget[c] || 0) ? cur.hand.has(c) ? ', set by you' : '' : ', ' + P0(n) + ' from ' + MO[(mi(T) + 1) % 12]; };
const period = l => MO[mi(l[0])] + (l.length > 1 ? ' to ' + MO[mi(l.at(-1))] : '');
const monthsTo = d => d ? Math.max(0, (+d.slice(0, 4) - +T.slice(0, 4)) * 12 + mi(d) - mi(T) - (d.slice(8) < T.slice(8) ? 1 : 0)) : 0;
const avgLeft = () => { const ms = last12().slice(0, 11).filter(m => M.inc[m] || M.exp[m]); return ms.length ? r2(sum(ms.map(m => cur.inc(m) - cur.exp(m))) / ms.length) : 0; };
const shocks = () => { const p = {}; cur.evs.filter(e => e.k === 'inc' && /pay|salary/i.test(e.c)).forEach(e => { const c = e.c.replace(/^Paycheck - /, ''); if (!p[c] && days(T, e.d) < 45) p[c] = e.g; }); return [...Object.entries(p).slice(0, 2).map(([c, g]) => [c + ' misses one paycheck', g]), ['A ₱20,000 emergency', 20000]]; };
function look() {
  const cs = catsOf(cur.ym), ov = cs.filter(c => cur.budget[c] && cur.cat(c, cur.ym) > cur.budget[c]).length, nb = cs.filter(c => !cur.budget[c] && cur.cat(c, cur.ym) > 0).length, cd = debtList().filter(a => a.cls === 'Card' && a.limit).map(a => [a.n, oweOf(a.n) / a.limit]).sort((a, b) => b[1] - a[1])[0], g = M.goals.filter(x => monthsTo(x.d) && B(x.a) < x.g).sort((a, b) => a.d < b.d ? -1 : 1)[0], o = [['forecast', 'cal', 'a', (tight.d === T ? 'Today' : sd(tight.d)) + ' is your tightest day', P(tight.bal) + ' in the pool'], ['budget', 'tag', 'd', ov + (ov === 1 ? ' category' : ' categories') + ' over budget', nb + ' more have no budget']];
  if (cd && cd[1] > .3) o.push(['debts', 'card', 'e', an(cd[0]) + ' is ' + Math.round(cd[1] * 100) + '% used', 'High use can hurt your score']);
  if (g) o.push(['goals', 'plane', 'b', g.n + ' needs ' + P0((g.g - B(g.a)) / monthsTo(g.d)) + ' a month', 'To be ready by ' + sd(g.d)]);
  return o;
}
function hub() {
  const b = sum(Object.values(cur.budget)), cash = sum(names('Cash').map(B));
  const T_ = [['accounts', 'bank', 'b', K_(cur.nw) + ' net worth'], ['cashflow', 'swap', 'c', K_(r2(cur.inc(cur.ym) - cur.exp(cur.ym))) + ' left over'], ['budget', 'tag', 'd', b ? Math.round(cur.exp(cur.ym) / b * 100) + '% used' : 'Not set'], ['goals', 'star', 'e', M.goals.length + ' funds'], ['debts', 'card', 'a', K_(sum(debtList().map(a => oweOf(a.n)))) + ' owed'], ['whatif', 'loop', 'b', 'Test a purchase'], ['safety', 'shield', 'c', Math.floor(cash / (M.monthly || 1) * 30.4) + ' days of cash'], ['year', 'list', 'd', T.slice(0, 4) + ' so far'], ['prefs', 'tool', '', 'Workbook, privacy']];
  $('hub').innerHTML = head('Worth a look') + `<div class="reel">${look().map(x => `<button class="look" data-go="${x[0]}">${tile([x[1], x[2]])}<b>${esc(x[3])}</b><small>${esc(x[4])}</small></button>`).join('')}</div>` + head('Everything else') + `<div class="hubg">${T_.map(t => `<button data-go="${t[0]}">${tile([t[1], t[2]])}<b>${PG[t[0]]}</b><small>${t[3]}</small></button>`).join('')}</div>`;
}
function page(p) {
  if (!M && p !== 'prefs') return;
  const op = [...document.querySelectorAll('#pbody details')].map(d => d.open); $('pt').textContent = PG[p]; $('pbody').innerHTML = R_[p](); document.querySelectorAll('#pbody details').forEach((d, i) => d.open = op[i] ?? wide());
  const fo = p === 'forecast'; $('bk').hidden = fo || wide(); $('pt').className = fo || wide() ? 'h1' : ''; if (wide()) columns(p);
  if (fo) { fdraw(); const g = $('fg'), mv = e => { const b = g.getBoundingClientRect(), i = Math.max(0, Math.min(fR - 1, Math.round((e.clientX - b.left - 54) / (b.width - 74) * fR) - 1)); if (i !== fS) { fS = i; fdraw(); } }; g.onpointerdown = mv; g.onpointermove = e => { if (e.pointerType === 'mouse' || e.buttons) mv(e); }; }
  if (p === 'whatif') { const g = $('wg'); g.onchange = () => { wi.g = Math.max(0, num(g.value)); wi.n = ''; page(p); }; const o = $('wm').querySelector('[aria-pressed=true]'); if (o) $('wm').scrollLeft = o.offsetLeft - $('wm').offsetLeft - 120; }
}

/* ---------- safe to spend, tightest days ---------- */
const dOn = x => sd(x.d) + (x.to > x.d && days(x.d, x.to) < 60 ? ' to ' + sd(x.to) : '');
const spentToday = () => sum(allRows().filter(r => r.d === T && r.t === 'Expense' && !r.p && !r.ev && M.acct[r.a]?.pool).map(r => r.g));
const nextPay = () => cur.evs.find(e => e.d > T && e.k === 'inc' && /pay|salary/i.test(e.c)) || cur.evs.find(e => e.d > T && e.k === 'inc');
// What needs attention when the app opens: bills due within 2 days, bills not marked as paid, and the pool going under the floor
const SOON = 2, overdue = () => missed(M, allRows()).filter(e => !(cfg.seen || []).includes(e.id));
function heads() {
  const due = cur.evs.filter(e => e.g < 0 && e.d <= plus(T, SOON)), late = overdue(), low = dips(st, cfg.floor)[0], when = e => e.d < T ? 'Was due ' + sd(e.d) : e.d === T ? 'Due today' : e.d === plus(T, 1) ? 'Due tomorrow' : 'Due ' + sd(e.d);
  const rows = [
    ...(low && days(T, low.from) <= 60 ? [li(tile(['shield', 'a']), low.from === T ? `Under your ${P0(cfg.floor)} floor now` : `Under your ${P0(cfg.floor)} floor on ${sd(low.from)}`, `Lowest on ${sd(low.on)}, scheduled items only`, `<span class="low">${P(low.low)}</span>`, '', 'data-go="forecast"')] : []),
    ...late.map(e => li(tile(em(e)), nice(e.n), `<span class="low">Due ${sd(e.d)}, not marked as paid</span>`, P(-e.g), '', `data-late="${esc(e.id)}"`)),
    ...due.map(e => li(tile(em(e)), nice(e.n), when(e), P(-e.g), '', `data-ev="${esc(e.id)}"`)),
  ], more = rows.length - 4;
  $('heads').innerHTML = rows.length ? head('Needs attention') + card(rows.slice(0, more > 1 ? 4 : 5).join('') + (more > 1 ? li('', `${more} more`, '', 'See bills', '', 'data-go="bills"') : '')) : '';
}
function lateBill(id) {
  const e = overdue().find(x => x.id === id); if (!e) return;
  show(X_() + `<div class="mid" style="margin-top:-30px">${tile(em(e))}<h2>${esc(nice(e.n))}</h2><p>${P(-e.g)}, was due ${sd(e.d)}</p></div><div class="say">No Ledger entry has this Plan ref for that date. If you paid it, open the entry in Ledger and set its Plan ref to “${esc(e.n)}”. If you haven’t, it’s no longer counted in your forecast.</div><button class="go o" id="lb">Open Ledger</button><button class="go s" id="ld">Stop reminding me</button>`);
  $('lb').onclick = () => { $('dlg').close(); go('ledger'); };
  $('ld').onclick = () => { cfg.seen = [...(cfg.seen || []), id].slice(-50); saveCfg(); $('dlg').close(); draw(); };
}
function safeCard() {
  const s = safe(st, T, cfg.floor, spentToday()), low = dips(st, cfg.floor)[0];
  $('safe').innerHTML = `<button class="li" data-safe>${tile(['shield', s.left ? 'c' : 'a'])}<div class="g"><b>Safe to spend today</b><small>${low ? 'Planned bills already go under your floor on ' + sd(low.from) : `Every day, staying above ${P0(cfg.floor)}`}</small></div><div class="n ${s.left ? '' : 'low'}">${P0(s.left)}</div></button>`;
}
function safeInfo() {
  const sp = spentToday(), s = safe(st, T, cfg.floor, sp), pay = nextPay(), low = dips(st, cfg.floor)[0], kv = (l, v, c = '') => `<div class="kv"><span>${l}</span><b class="${c}">${v}</b></div>`;
  // only as far as the day before the next pay
  const cut = pay && st.filter(x => x.d < pay.d).map(x => ({ ...x, to: x.to < pay.d ? x.to : plus(pay.d, -1) })), near = cut && safe(cut, T, cfg.floor, sp);
  show(X_('Safe to spend') + `<div class="mid" style="padding-top:14px"><p>Today</p><div class="big">${P0(s.left)}</div></div><div class="card">${kv('A day, from today on', P0(Math.floor(s.day)))}${sp > 0 ? kv('Already spent today, not planned', P(sp)) : ''}${kv('Pool now', P(cur.pool))}${kv('Your floor', P0(cfg.floor))}${kv('Tightest point, ' + sd(tight.d), P(tight.bal), tight.bal < cfg.floor ? 'low' : '')}</div>`
    + `<div class="say ${low ? 'w' : ''}">${low ? `With nothing extra spent, bills you’ve planned take the pool ${P(r2(cfg.floor - tight.bal))} under your floor by ${sd(tight.d)}. Anything unplanned you spend before then makes that gap bigger.` : `This is the most you could spend every day and still have ${P0(cfg.floor)} left. What limits it is ${sd(s.by.d)}, when the plan leaves ${P(s.by.bal)}.`}</div>`
    + (near && near.left > s.left ? `<div class="say">Looking only as far as your next pay on ${sd(pay.d)}, it would be ${P0(near.left)} today. That ignores ${low ? 'the shortfall after it' : 'tighter days after it'}.</div>` : '') + '<div class="lab">Counts scheduled items only. Cash withdrawals in your schedule are already set aside.</div>');
}
function tightList(list = st, ev = 0) {
  const l = dips(list, cfg.floor), p = ev ? P0 : P, at = tightest(list), rng = x => sd(x.from) + (x.to > x.from ? ' to ' + sd(x.to) : ''), back = x => { const e = cur.evs.find(e => e.d === plus(x.to, 1) && e.g > 0); return e ? `, until ${esc(nice(e.n))}` : ''; };
  return l.length ? head(`Days under your ${P0(cfg.floor)} floor`) + card(l.map(x => li(tile(['cal', 'a']), rng(x), `Lowest on ${sd(x.on)}${back(x)}`, `<span class="low">${p(x.low)}</span>`)).join(''))
    : head('Tightest day') + card(li(tile(['cal', 'c']), dOn(at), `Never under your ${P0(cfg.floor)} floor`, p(at.bal)));
}

/* ---------- bills by month ---------- */
function bills() {
  const m = bM, end = cur.evs.length ? cur.evs[cur.evs.length - 1].d.slice(0, 7) : cur.ym, first = M.first.slice(0, 7), past = m && m < cur.ym;
  const l = m ? cur.evs.filter(e => e.d.slice(0, 7) === m) : near(), paid = m && m <= cur.ym ? allRows().filter(r => r.p && r.g && r.d <= T && r.d.slice(0, 7) === m) : [];
  $('bmt').textContent = m ? mLong(m) : 'Coming weeks'; $('bnow').hidden = !m;
  document.querySelector('[data-bm="-1"]').disabled = !!m && m <= first; document.querySelector('[data-bm="1"]').disabled = !!m && m >= end;
  $('bthru').textContent = past ? 'Planned items logged in ' + LM[mi(m)] : !m ? 'Going out through ' + sd(END()) : (m === cur.ym ? 'Still going out in ' : 'Going out in ') + LM[mi(m)];
  $('btot').innerHTML = past ? paid.length : cents(-sum(l.filter(e => e.g < 0).map(e => e.g)) || 0);
  const ds = [...new Set([...paid.map(r => r.d), ...l.map(e => e.d)])].sort();
  $('days').innerHTML = ds.map(d => `<button data-day="${d}" class="${l.some(e => e.d === d && e.g > 0) ? 'p' : ''}" aria-label="${sd(d)}"><small>${wd(d).slice(0, 3)}</small>${+d.slice(8)}<u></u></button>`).join('');
  $('blist').innerHTML = ds.map(d => `<div class="day" id="d${d}">${wd(d)}<span>${sd(d)}</span></div><div class="card">${paid.filter(r => r.d === d).map(lrow).join('')}${l.filter(e => e.d === d).map(bill).join('')}</div>`).join('') || `<p class="empty">Nothing ${past ? 'planned was logged' : 'scheduled'}.</p>`;
  if (wide()) calendar(l);
}

/* ---------- insurance and credit score ---------- */
const PAID = { Annual: 'a year', 'Semi-annual': 'every 6 months', Quarterly: 'a quarter', Monthly: 'a month', Single: 'once' };
function policy(p) {
  if (!p) return;
  const day = x => x && sd(x) + (sd(x).includes(',') ? '' : ', ' + x.slice(0, 4)), long = (t, s) => s ? `<div class="lab">${t}</div><div class="card"><p class="txt">${esc(s)}</p></div>` : '';
  const flag = { EXPIRED: 'Expired', 'RENEW SOON': 'Renew soon', 'DUE SOON': 'Due soon' }[p.flag], left = p.next ? days(T, p.next) : 0;
  const rows = [['Status', p.op ? 'Not in the workbook yet' : flag || (p.flag === 'OK' ? 'Active' : ''), flag ? 'low' : ''], ['Insurer', p.ins], ['Type', p.type], ['Insured', p.who], ['Policy no.', p.no], ['Premium', p.pay ? P(p.pay) + ' ' + (PAID[p.f] || '') : ''], ['Cost a year', p.prem && p.f !== 'Annual' ? P(p.prem) : ''], ['Paid from', p.from], ['Next due', p.next ? day(p.next) + (left > 0 ? `, in ${left} day${left === 1 ? '' : 's'}` : '') : ''], ['Coverage start', day(p.start)], ['Renews or ends', day(p.end)], ['Cash value', p.cash ? P(p.cash) : ''], ['Paid this year', p.paid ? P(p.paid) : '']];
  show(X_('Policy') + `<div class="mid" style="padding-top:14px">${tile(['shield', 'c'])}<h2>${esc(p.n)}</h2><div class="big">${P0(p.cover)}</div><p>Coverage</p></div><div class="card">${rows.filter(r => r[1]).map(r => `<div class="kv"><span>${r[0]}</span><b class="${r[2] || ''}">${esc(r[1])}</b></div>`).join('')}</div>${long('Beneficiary and contacts', p.ben)}${long('Notes', p.note)}`);
}
function addPolicy() {
  const ac = busyFirst(names('Cash', 'Card')), row = (id, l, x) => `<div class="kv"><label for="p-${id}">${l}</label>${x}</div>`, inp = (id, l, a = '') => row(id, l, `<input id="p-${id}" autocomplete="off" placeholder="Optional" ${a}>`), sel = (id, l, o) => row(id, l, `<select id="p-${id}">${o.map(x => `<option value="${esc(x[0])}">${esc(x[1])}</option>`).join('')}</select>`), same = a => a.map(x => [x, x]);
  const d = show(X_('Add a policy') + `<form id="pf"><div class="card ed" style="margin-top:14px">${inp('n', 'Policy name', 'placeholder="Required"').replace('placeholder="Optional" ', '')}${inp('ins', 'Insurer')}${sel('type', 'Type', same(POLICY_TYPES))}${inp('who', 'Insured')}${inp('no', 'Policy no.')}${row('cover', 'Coverage, ₱', '<input id="p-cover" inputmode="decimal" placeholder="0">')}${row('prem', 'Premium, ₱', '<input id="p-prem" inputmode="decimal" placeholder="0">')}${sel('f', 'Paid', [['Annual', 'Yearly'], ['Semi-annual', 'Every 6 months'], ['Quarterly', 'Quarterly'], ['Monthly', 'Monthly'], ['Single', 'Once']])}${sel('a', 'Paid from', [['', 'None'], ...ac.map(a => [a, an(a)])])}${row('start', 'Coverage start', `<input id="p-start" type="date" value="${T}">`)}${row('end', 'Renews or ends', '<input id="p-end" type="date">')}${inp('ben', 'Beneficiary')}${inp('note', 'Notes')}</div><div class="hint" id="ph"></div><button class="go o" id="psv">Add policy</button></form><div class="lab">Goes in your Policies tab. To have a premium in your forecast, add it as a bill too.</div>`);
  const v = k => $('p-' + k).value.trim(), dup = () => cur.policies.some(p => p.n.trim().toLowerCase() === v('n').toLowerCase());
  const ck = () => { const h = v('n') && dup() ? 'You already have a policy with this name' : v('end') && v('start') && v('end') <= v('start') ? 'The end date should be after the start' : ''; $('ph').textContent = h; $('ph').className = 'hint low'; $('psv').disabled = !!h || !v('n') || !v('start') || !(num(v('cover')) > 0) || !(num(v('prem')) >= 0) || v('prem') === ''; };
  d.oninput = ck; ck();
  $('pf').onsubmit = e => { e.preventDefault(); ck(); if ($('psv').disabled) return; const r = Object.fromEntries(['n', 'ins', 'type', 'who', 'no', 'f', 'a', 'start', 'end', 'ben', 'note'].map(k => [k, v(k)])); r.cover = num(v('cover')); r.prem = num(v('prem')); d.close(); const op = push({ kind: 'pol', r }); toast('Policy added', ['Undo', () => cancel(op)]); };
}
function addScore() {
  const d = show(X_('Credit score') + `<form id="cf"><div class="mid" style="padding-top:18px"><p>${cur.score ? `Last was ${cfg.hide ? '•••' : cur.score.v}, ${sd(cur.score.d)}` : 'From your credit report'}</p><label><input id="cv" class="amtin" inputmode="numeric" maxlength="3" aria-label="Credit score" placeholder="000"></label></div><div class="card"><div class="kv"><label for="cd">Date of the score</label><input id="cd" type="date" max="${T}" value="${T}" style="width:170px"></div></div><div class="hint" id="ch"></div><button class="go o" id="csv">Save score</button></form>`);
  const ck = () => { const v = $('cv').value, ok = /^\d{3}$/.test(v) && +v >= 300 && +v <= 900; $('ch').textContent = v.length > 2 && !ok ? 'Scores run from 300 to 900' : ''; $('csv').disabled = !ok || !$('cd').value || $('cd').value > T; }; d.oninput = ck; ck();
  $('cf').onsubmit = e => {
    e.preventDefault(); ck(); if ($('csv').disabled) return; const day = $('cd').value, now = new Date(), v = +$('cv').value; d.close();
    const op = push({ kind: 'score', v, d: day, at0: toSerial(day) + (day === T ? Math.round((now.getHours() * 60 + now.getMinutes()) / 1.44) / 1000 : .5) }); toast('Score saved', ['Undo', () => cancel(op)]);
  };
}

/* ---------- desktop layout ---------- */
const chartW = () => wide() ? Math.max(320, Math.floor(($('pbody').clientWidth - 24) * .6)) : Math.min($('app').clientWidth, 430);
const MENU = [['', [['home', 'home', 'Home'], ['bills', 'cal', 'Bills'], ['forecast', 'trend', 'Forecast'], ['ledger', 'list', 'Ledger']]], ['Money', [['accounts', 'bank'], ['cashflow', 'swap'], ['budget', 'tag'], ['debts', 'card'], ['goals', 'star']]], ['Plan', [['whatif', 'loop'], ['safety', 'shield'], ['year', 'book'], ['prefs', 'tool']]]];
function sidebar(on) {
  $('tabs').innerHTML = MENU.map(([h, l]) => (h ? `<h3>${h}</h3>` : '') + l.map(([k, i, n]) => `<a href="#${k}" ${k === on ? 'aria-current="page"' : ''}>${ic(i)}${n || PG[k]}</a>`).join('')).join('');
}
// The sync button lives in the sidebar on a computer and in the Home header on a phone
const place = () => (wide() ? $('side') : document.querySelector('#s-home .bar')).append($('sync'));
// Splits a page into two columns at its headings
function columns(p) {
  const b = $('pbody'), groups = [[]], two = { accounts: 1, cashflow: 1, forecast: 1, whatif: 1 }[p];
  for (const n of [...b.children]) { if (n.classList.contains('sec') || p === 'whatif' && n.classList.contains('verdict')) groups.push([]); groups[groups.length - 1].push(n); }
  const box = c => { const d = document.createElement('div'); d.className = c; return d; }, gs = groups.filter(g => g.length).map(g => { const d = box('grp'); d.append(...g); return d; });
  const lead = p === 'prefs' ? null : gs.shift(), L = box('col'), R = box('col'), row = box('cols' + (two ? ' split' : ''));
  row.append(L, R); b.append(...(two ? [] : [lead || '']), row);
  if (two) { L.append(lead); R.append(...gs); } else for (const g of gs) (R.offsetHeight < L.offsetHeight ? R : L).append(g);
}
function homeDesk() {
  $('dlook').innerHTML = look().map(x => `<button class="look" data-go="${x[0]}">${tile([x[1], x[2]])}<span><b>${esc(x[3])}</b><small>${esc(x[4])}</small></span></button>`).join('');
  $('drec').innerHTML = allRows().filter(r => r.d <= T).slice(0, 8).map(lrow).join('') || '<p class="empty">Nothing here yet.</p>';
}
function calendar(l) {
  const from = bM ? bM + '-01' : T, to = bM ? bM + '-' + String(monthDays(bM)).padStart(2, '0') : END(), first = plus(from, -new Date(from + 'T00:00:00Z').getUTCDay()), n = Math.ceil((days(first, to) + 1) / 7) * 7;
  const paid = first <= T ? allRows().filter(r => r.p && r.g && r.d >= first && r.d <= T) : [], out = d => bM ? d < from || d > to : d < T || d > to;
  let h = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(d => `<div class="dow">${d}</div>`).join('');
  for (let i = 0; i < n; i++) {
    const d = plus(first, i), off = bM && out(d), x = off ? [] : l.filter(e => !bM && d === T ? e.d <= T : e.d === d && (bM || d > T)), last = x[x.length - 1];
    h += `<div class="cell ${out(d) ? 'out' : ''} ${d === T ? 'now' : ''}"><div class="cd"><span>${+d.slice(8) === 1 || !i ? MO[mi(d)] + ' ' : ''}${+d.slice(8)}</span>${last ? `<small class="${last.after < cfg.floor ? 'low' : ''}" title="Pool at the end of the day">${P0(last.after)}</small>` : ''}</div>${off ? '' : paid.filter(r => r.d === d).map(r => `<button class="ev paid" data-row="${esc(r.id)}" title="${esc(nice(r.p))}, logged"><span>${esc(nice(r.p))}</span><b>${P0(Math.abs(r.g))}</b></button>`).join('')}${x.map(e => `<button class="ev ${e.g > 0 ? 'inc' : ''}" data-ev="${esc(e.id)}" title="${esc(nice(e.n))}, ${P(Math.abs(e.g))}${e.d < T ? ', was due ' + sd(e.d) : ''}"><span>${esc(nice(e.n))}</span><b>${e.g > 0 ? '+' : ''}${P0(Math.abs(e.g))}</b></button>`).join('')}</div>`;
  }
  $('cal').innerHTML = h;
}
function ledgerTable(l, top) {
  const all = allRows(), opt = (v, on, t = v) => `<option value="${esc(v)}" ${v === on ? 'selected' : ''}>${esc(t)}</option>`, uniq = f => [...new Set(all.flatMap(f))].filter(Boolean);
  const pickOne = (id, name, v, list, t) => `<select id="${id}" aria-label="${name}" class="${v ? 'on' : ''}">${opt('', v, name)}${[...new Set([v, ...list])].filter(Boolean).map(x => opt(x, v, t ? t(x) : x)).join('')}</select>`;
  $('lf').innerHTML = ['All', 'Expense', 'Transfer', 'Income'].map(f => `<button data-f="${f}" aria-pressed="${f === filt}">${f}</button>`).join('') + pickOne('fm-m', 'Any month', monF, uniq(r => r.d.slice(0, 7)).sort().reverse(), mLong) + pickOne('fm-c', 'Any category', catF, uniq(r => r.c).sort()) + pickOne('fm-a', 'Any account', acctF, uniq(r => [r.a, r.to]).sort()) + (acctF || catF || monF || filt !== 'All' || $('q').value ? '<button data-clear="1">Clear</button>' : '');
  const on = (id, set) => $(id).onchange = e => { set(e.target.value); shown = 120; ledger(); $(id).focus(); };
  on('fm-m', v => monF = v); on('fm-c', v => catF = v); on('fm-a', v => acctF = v);
  const spent = sum(l.filter(r => r.t === 'Expense').map(r => r.g)), got = sum(l.filter(r => r.t === 'Income').map(r => r.g));
  $('llist').innerHTML = `<p class="tally">${l.length.toLocaleString('en-US')} ${l.length === 1 ? 'entry' : 'entries'}<span>${P(spent)} spent</span><span>${P(got)} income</span></p>` + (top.length ? `<div class="card"><table><thead><tr><th>Date</th><th>Description</th><th>Category</th><th>Account</th><th>Plan ref</th><th class="r">Amount</th></tr></thead><tbody>${top.map(r => {
    const m = rm(r), z = !r.g, back = r.t === 'Income' || r.t === 'Expense' && r.g < 0;
    return `<tr data-row="${esc(r.id)}" class="${z ? 'void' : ''}"><td class="d">${sd(r.d)}<small>${wd(r.d).slice(0, 3)}</small></td><td><button data-row="${esc(r.id)}">${tile(m)}<span><b>${esc(nice(r.s || m[2]))}</b>${r.note ? `<small>${esc(r.note)}</small>` : ''}</span></button></td><td>${esc(r.c ? m[2] : r.t)}</td><td>${esc(an(r.a))}${r.to ? `<small>to ${esc(an(r.to))}</small>` : ''}</td><td>${esc(r.p || '')}</td><td class="r n ${back ? 'in' : ''}">${z ? '' : r.t === 'Expense' ? (r.g < 0 ? '+' : '−') : r.t === 'Income' ? '+' : r.g < 0 ? '−' : ''}${P(Math.abs(r.g))}${r.state && r.state !== 'sent' ? `<small class="low">${r.state === 'stuck' ? 'Check' : 'On ' + DEV}</small>` : ''}</td></tr>`;
  }).join('')}</tbody></table></div>` : '<p class="empty">No entries match.</p>') + (l.length > shown ? '<p class="foot"><button data-more>Show older entries</button></p>' : '');
}
// Redraws when the window changes size, and swaps layouts when it crosses 1000px
let rs, wasWide = wide();
addEventListener('resize', () => { if (!wide() && !wasWide) return; clearTimeout(rs); rs = setTimeout(() => { const swap = wide() !== wasWide; wasWide = wide(); if (swap) { place(); catF = monF = ''; } const top = $('main').scrollTop; if (M) draw(); if (swap) view(); $('main').scrollTop = top; }, 120); });
document.addEventListener('keydown', e => {
  if (!wide() || !M || e.metaKey || e.ctrlKey || e.altKey || document.querySelector('dialog[open]') || !$('lock').hidden || !$('setup').hidden || e.target.matches('input,select,textarea')) return;
  if (e.key === 'n') { e.preventDefault(); openAdd({}); } else if (e.key === '/') { e.preventDefault(); go('ledger'); setTimeout(() => $('q').focus()); }
});

/* ---------- sheets that slide up ---------- */
const X_ = t => `<div class="hd">${t ? `<h2>${t}</h2>` : '<span></span>'}<button class="x" data-x aria-label="Close">${ic('x')}</button></div>`;
const show = html => { const d = $('dlg'); d.oninput = null; d.innerHTML = html + '<div class="end"></div>'; if (!d.open) d.showModal(); d.scrollTop = 0; return d; };
function setBud(c) {
  const l = cur.learned[c], why = l ? `<div class="sec"><h2>Learned amount</h2><b>${P0(l.g)}</b></div><div class="card">${l.v.map(x => `<div class="kv"><span>${mLong(x.m)}</span><b>${P(x.g)}</b></div>`).join('')}</div><p class="lab">${l.usual ? 'The middle of these months, so one unusually big month doesn’t raise it.' : l.g ? 'You don’t spend on this most months, so it’s the average: a little to set aside each month.' : 'Nothing spent in these months.'} Rounded up to the next ₱10.</p>` : '';
  const starts = T.endsWith('-01') ? 'A change starts this month.' : `A change starts in ${LM[(mi(T) + 1) % 12]}.`, pm = addMonths(cur.ym, -1), d = show(X_() + `<form class="mid" id="bf" style="margin-top:-30px">${tile(cm(c))}<h2>${esc(cm(c)[2])} budget</h2><p>${P(cur.cat(c, cur.ym))} spent in ${LM[mi(T)]}, ${P(cur.cat(c, pm))} in ${LM[mi(pm)]}</p><label>₱<input id="bg" class="amtin" inputmode="decimal" aria-label="Monthly budget" value="${cur.budgetNext[c] ? fmt(cur.budgetNext[c]).slice(1) : ''}" placeholder="0"></label></form><div class="say">${cur.handNext.has(c) ? 'You set this one, so it stays until you change it.' : l ? 'Automatic. Type an amount to set your own, and it stays until you change it.' : 'Type an amount to set a budget.'} ${starts}</div><button class="go o" id="bsv">Save my amount</button>${cur.handNext.has(c) && l ? '<button class="go s" id="bau">Go back to automatic</button>' : ''}${why}`);
  const sv = e => { e.preventDefault(); const g = Math.max(0, num($('bg').value)); d.close(); if (g === (cur.budgetNext[c] || 0)) return; put({ g }); };
  const put = x => { const last = [M.budgetLast[c] || '', ...q.filter(o => o.kind === 'bud' && o.c === c).map(o => o.d)].sort().pop(), op = push({ kind: 'bud', c, ...x, d: last >= T ? plus(last, 1) : T }); toast(cm(c)[2] + (x.auto ? ' budget is automatic again' : ' budget saved'), ['Undo', () => cancel(op)]); };
  $('bf').onsubmit = sv; $('bsv').onclick = sv; if ($('bau')) $('bau').onclick = () => { d.close(); put({ g: l.g, auto: true }); };
}
const EVERY = { Weekly: 'every week', 'Every 2 weeks': 'every 2 weeks', Monthly: 'a month', Quarterly: 'every 3 months', Yearly: 'a year' };
function addBill() {
  const ac = busyFirst(names('Cash')), max = plus(T, 700), row = (id, l, x) => `<div class="kv"><label for="${id}">${l}</label>${x}</div>`, opt = (v, t, on) => `<option value="${esc(v)}" ${on ? 'selected' : ''}>${esc(t)}</option>`;
  const d = show(X_('Add to your schedule') + `<form id="nb"><div class="mid" style="padding-top:18px"><label>₱<input id="ng" class="amtin" inputmode="decimal" aria-label="Amount" placeholder="0"></label></div><div class="card">${row('nt', 'What it is', `<select id="nt">${opt('Expense', 'A bill')}${opt('Income', 'Income')}</select>`)}${row('nn', 'Name', '<input id="nn" placeholder="What is it for?" autocomplete="off" style="width:200px">')}${row('nf', 'Repeats', `<select id="nf">${opt('Once', 'Just once')}${Object.keys(EVERY).map(f => opt(f, f)).join('')}</select>`)}${row('nd', '<span id="ndl">Due date</span>', `<input id="nd" type="date" min="${T}" max="${max}" value="${plus(T, 14)}" style="width:170px">`)}<div class="kv" id="nlr" hidden><label for="nl">Last date, if it ends</label><input id="nl" type="date" min="${T}" style="width:170px"></div>${row('nc', 'Category', '<select id="nc"></select>')}${row('na', '<span id="nal">Pay from</span>', `<select id="na">${ac.map(a => opt(a, an(a))).join('')}</select>`)}</div><div class="say">It goes in your Scheduled tab and straight into the forecast.</div><button class="go o" id="nsv">Add it</button></form>`);
  const inn = () => $('nt').value === 'Income', cats = () => { const l = inn() ? M.incCats : M.expCats, dc = l.find(c => /credit line/i.test(c)) || l[0]; $('nc').innerHTML = l.map(c => opt(c, inn() ? im(c)[2] : cm(c)[2], c === dc)).join(''); $('nal').textContent = inn() ? 'Paid into' : 'Pay from'; };
  const ck = () => { const rep = $('nf').value !== 'Once'; $('nlr').hidden = !rep; $('ndl').textContent = rep ? 'First date' : inn() ? 'Expected' : 'Due date'; $('nsv').disabled = !(num($('ng').value) > 0 && $('nn').value.trim() && $('nd').value >= T && $('nd').value <= max && (!rep || !$('nl').value || $('nl').value >= $('nd').value)); };
  $('nt').onchange = cats; d.oninput = ck; cats(); ck();
  $('nb').onsubmit = e => {
    e.preventDefault(); ck(); if ($('nsv').disabled) return;
    const due = $('nd').value, f = $('nf').value, used = n => M.refs.has(n.toLowerCase()) || cur.evs.some(x => x.n.toLowerCase() === n.toLowerCase());
    // a repeated name would match older payments, so it gets the due date added
    let n = $('nn').value.trim(); if (used(n)) n += ' ' + sd(due); for (let k = 2; used(n); k++) n = $('nn').value.trim() + ' ' + sd(due) + ' (' + k + ')';
    d.close(); const op = push({ kind: 'bill', r: { n, t: $('nt').value, d: due, first: due, last: f === 'Once' ? '' : $('nl').value, f, g: num($('ng').value), c: $('nc').value, a: $('na').value } }); toast(inn() ? 'Income added' : 'Bill added', ['Undo', () => cancel(op)]);
  };
}

/* ---------- repeating bills and income ---------- */
const planned = row => cur.all.filter(e => e.row === row && !e.op), slotOf = row => M.sched.find(s => s.row === row);
const canPlan = row => { const s = row && slotOf(row); return !!s && !s.stmt && s.g > 0; }, isOnce = row => slotOf(row)?.f === 'Once';
function schedSays({ set, add }) {
  if (add) return `${P(add.g)} from ${sd(add.first)}`;
  if (set.g === 0) return 'removed';
  return [set.g !== undefined ? P(set.g) : '', set.first ? 'moved to ' + sd(set.first) : '', set.last ? 'ends ' + sd(set.last) : ''].filter(Boolean).join(', ');
}
function plans() {
  const l = M.sched.filter(s => canPlan(s.row)).map(s => ({ s, e: planned(s.row)[0] })).filter(x => x.e).sort((a, b) => a.e.d < b.e.d ? -1 : 1);
  const part = (t, f) => { const x = l.filter(({ s }) => f(s)); return x.length ? head(t) + card(x.map(({ s, e }) => li(tile(em(e)), nice(s.n), `Next ${sd(e.d)}${s.last ? ', until ' + sd(s.last) : ''}`, P(s.g), EVERY[s.f] || 'once', `data-item="${s.row}"`)).join('')) : ''; };
  show(X_('Your schedule') + `<div class="lab">${TAP} one to change its amount or stop it. Card bills aren’t here, because they follow what you charge.</div>` + part('Bills', s => s.t === 'Expense') + part('Income', s => s.t === 'Income') + part('Savings and transfers', s => !/^(Expense|Income)$/.test(s.t)) + '<button class="go o" data-bill>Add a bill or income</button>');
}
function planItem(row) {
  const s = slotOf(row), l = planned(row);
  if (!s || !l.length) return toast('Nothing more is planned for this one.');
  if (q.some(o => o.kind === 'sched' && o.slot === row)) return toast('Your last change to this one is still syncing.');
  const was = { n: s.n, g: s.g, first: s.first, last: s.last }, once = s.f === 'Once', next = l[0].d, save = (set, add, msg) => { $('dlg').close(); const op = push({ kind: 'sched', slot: row, was, set, ...(add ? { add } : {}) }); toast(msg, ['Undo', () => cancel(op)]); };
  const top = X_() + `<div class="mid" style="margin-top:-30px">${tile(em(l[0]))}<h2>${esc(nice(s.n))}</h2><p>${P(s.g)} ${once ? 'on ' + sd(next) : EVERY[s.f] + (s.last ? ', until ' + sd(s.last) : '')}</p><label>₱<input id="ig" class="amtin" inputmode="decimal" aria-label="Amount" value="${fmt(s.g).slice(1)}"></label></div>`;
  if (once) {
    const d = show(top + `<div class="card"><div class="kv"><label for="id">Date</label><input id="id" type="date" min="${T}" value="${next}" style="width:170px"></div></div><button class="go o" id="is">Save</button><button class="go s" id="ix">Remove it</button><div class="lab">Removing sets the amount to zero. The row stays in your Scheduled tab.</div>`);
    const ck = () => $('is').disabled = !(num($('ig').value) > 0 && $('id').value >= T) || num($('ig').value) === s.g && $('id').value === s.first; d.oninput = ck; ck();
    $('is').onclick = () => { const g = num($('ig').value), f = $('id').value; save({ ...(g !== s.g ? { g } : {}), ...(f !== s.first ? { first: f } : {}) }, null, 'Changed'); };
    $('ix').onclick = () => save({ g: 0 }, null, 'Removed');
    return;
  }
  // a new amount can't start on a shortened month end, or the later dates would shift to that day
  const starts = l.map(e => e.d).filter(d => !/^(Monthly|Quarterly|Yearly)$/.test(s.f) || d.slice(8) === s.first.slice(8)).slice(0, 12);
  const d = show(top + `<div class="card"><div class="kv"><label for="if">New amount starts</label><select id="if">${starts.map(x => `<option value="${x}">${sd(x)}</option>`).join('')}</select></div></div><button class="go o" id="is">Save new amount</button><div class="lab">Earlier dates keep ${P(s.g)}.</div>${head('Stop it')}<div class="card"><div class="kv"><label for="il">Last one</label><select id="il"><option value="">None, stop now</option>${l.slice(0, 24).map(e => `<option value="${e.d}">${sd(e.d)}</option>`).join('')}</select></div></div><button class="go s" id="ix">Stop it</button>`);
  const ck = () => $('is').disabled = !(num($('ig').value) > 0) || num($('ig').value) === s.g || !starts.length; d.oninput = ck; ck();
  $('is').onclick = () => {
    const g = num($('ig').value), f = $('if').value;
    if (f <= s.first) return save({ g }, null, 'New amount saved');
    save({ last: plus(f, -1) }, { n: s.n, t: s.t, c: s.c, a: s.a, to: s.to, g, f: s.f, first: f, last: s.last, note: `New amount from ${sd(f)}, was ${s.g}. Set in the app` }, 'New amount saved');
  };
  $('ix').onclick = () => save({ last: $('il').value || plus(next, -1) }, null, 'It will stop');
}

/* ---------- what this device saved ---------- */
function madeHere() {
  const val = (k, v) => k === 'g' ? P(v) : k === 'd' || k === 'first' || k === 'last' ? v ? sd(v) : 'none' : esc(v || 'blank');
  const old = o => o.kind === 'edit' ? 'Was: ' + differs(o.was, o.to).map(k => val(k, o.was[k])).join(', ') + `. Ledger row ${o.row}` : o.kind === 'sched' ? 'Was: ' + (o.add ? P(o.was.g) : Object.keys(o.set).map(k => val(k, o.was[k])).join(', ')) + `. Scheduled row ${o.slot}` : o.kind === 'log' ? `New, Ledger row ${o.row}` : 'New';
  show(X_('Saved from this ' + DEV) + `<div class="lab">The last ${done.length === 1 ? 'change' : done.length + ' changes'}. For anything older, or made elsewhere, open the workbook in Google Sheets and use File > Version history.</div>` + card([...done].reverse().map(r => `<div class="led"><div><span>${new Date(r.at).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}</span></div><p style="color:inherit">${esc(opName(r.op))}</p><p>${old(r.op)}</p></div>`).join('')));
}
function setType(t) {
  const a = add, cash = busyFirst(names('Cash')); a.t = t;
  if (t === 'Income' && !M.incCats.includes(a.c)) a.c = M.incCats[0] || '';
  if (t === 'Expense' && !M.expCats.includes(a.c)) a.c = M.expCats[0] || '';
  if (!M.acct[a.a] || t !== 'Adjustment' && !(t === 'Transfer' ? /Cash|Fund/ : t === 'Expense' ? /Cash|Card/ : /Cash/).test(M.acct[a.a].cls)) a.a = cash[0] || '';
  if (!M.acct[a.to]) a.to = cash.find(n => n !== a.a) || ''; form();
}
function form() {
  const a = add, g = num(a.s), b = M.acct[a.a];
  const adj = a.t === 'Adjustment', debt = /Card|Loan/.test(b?.cls || '');
  $('types').innerHTML = ['Expense', 'Transfer', 'Income', 'Adjustment'].map(x => `<button type="button" data-t="${x}" aria-pressed="${x === a.t}">${x}</button>`).join('');
  const [w, f] = (a.s || '0').split('.'); $('amt').textContent = (adj && a.neg && g ? '−' : '') + '₱' + Number(w || 0).toLocaleString('en-US') + (f !== undefined ? '.' + f : ''); $('amt').className = a.s ? '' : 'z';
  const p = (k, t, s, n) => `<button type="button" data-pick="${k}">${t}<span><small>${s}</small>${esc(n)}</span></button>`, m = a.t === 'Income' ? im(a.c) : cm(a.c);
  $('picks').innerHTML = adj ? p('a', at(a.a), 'Account', an(a.a)) + `<button type="button" data-sign>${tile([a.neg ? 'del' : 'plus', a.neg ? 'a' : 'c'])}<span><small>Tap to switch</small>${a.neg ? (debt ? 'Raises the debt' : 'Lowers the balance') : debt ? 'Lowers the debt' : 'Raises the balance'}</span></button>`.replace('Tap', TAP) : a.t === 'Transfer' ? p('a', at(a.a), 'From', an(a.a)) + p('to', at(a.to), 'To', an(a.to)) : p('c', tile(m), 'Category', m[2]) + p('a', at(a.a), a.t === 'Income' ? 'Paid into' : 'Paid from', an(a.a));
  $('quick').innerHTML = adj ? '' : M.quick.map((x, i) => `<button type="button" data-q="${i}" aria-pressed="${$('desc').value === x.s && a.t === 'Expense'}">${esc(x.s)}</button>`).join('');
  const same = a.t === 'Transfer' && a.a === a.to, d = $('date').value; let h = '', bad = 0;
  if (!d || d > T) { h = 'Pick today or an earlier date'; bad = 2; }
  else if (same) { h = 'Pick two different accounts'; bad = 2; }
  else if ([a.a, a.t === 'Transfer' && a.to].some(n => n && M.acct[n].open && d <= M.acct[n].open)) { h = 'The workbook ignores entries before this account’s opening date'; bad = 1; }
  else if (adj) { const x = B(a.a), y = r2(x + (a.neg ? -g : g)), k = debt ? -1 : 1; h = g ? `${an(a.a)}${debt ? ' owed' : ''}: ${P(k * x || 0)} becomes ${P(k * y || 0)}` : `${an(a.a)}${debt ? ' owed' : ''} is ${P(k * x || 0)}`; }
  else if (a.t === 'Expense' && b?.cls === 'Card') { const u = billDue(M, a.a, d); h = u ? 'Goes on the bill due ' + sd(u) + '. Use the posting date.' : ''; }
  else if (a.t !== 'Income' && g > B(a.a)) { h = an(a.a) + ' has only ' + P(B(a.a)); bad = 1; }
  else if (a.t !== 'Income') h = an(a.a) + ' has ' + P(B(a.a));
  if (!touch && wide() && $('add').open && !document.activeElement?.matches('input,button')) $('amt').focus(); // a redraw drops focus, and Enter should still save
  if (!h && !touch && wide() && !g) h = 'Type the amount, then press Enter to save';
  $('hint').textContent = h; $('hint').className = 'hint' + (bad ? ' low' : ''); $('save').disabled = g <= 0 || bad === 2; $('save').textContent = g > 0 ? 'Save ' + a.t.toLowerCase() : 'Enter an amount';
}
function openAdd(o) { if (!M) return; $('date').value = T; $('date').max = T; $('desc').value = o.d || ''; add = { ...add, neg: false, s: o.s || '', c: o.c || add.c, a: o.a || add.a, to: o.to || add.to }; setType(o.t || 'Expense'); $('add').showModal(); if (!touch && wide()) $('amt').focus(); $('add').scrollTop = 0; $('quick').scrollLeft = 0; }
function press(k) { let s = add.s; if (k === 'del') s = s.slice(0, -1); else if (k === '.') s = s.includes('.') ? s : (s || '0') + '.'; else if (!/\.\d\d$/.test(s) && s.replace('.', '').length < 9) s = s === '0' ? k : s + k; add.s = s; form(); }
function picker(k) {
  const a = add, cat = k === 'c', l = cat ? (a.t === 'Income' ? M.incCats : M.expCats) : busyFirst(a.t === 'Adjustment' ? M.accounts.map(x => x.n) : k === 'to' ? names('Card', 'Cash', 'Fund', 'Loan', 'Asset') : a.t === 'Expense' ? names('Cash', 'Card') : a.t === 'Income' ? names('Cash') : names('Cash', 'Fund')), d = $('pick'), f = a.t === 'Income' ? im : cm;
  d.innerHTML = X_(cat ? 'Category' : 'Account') + (cat ? `<div class="grid">${l.map(c => `<button data-v="${esc(c)}" aria-pressed="${c === a.c}">${tile(f(c))}${esc(f(c)[2])}</button>`).join('')}</div>` : `<div class="card" style="margin-top:14px">${l.map(n => `<button class="li" data-v="${esc(n)}">${at(n)}<div class="g"><b>${esc(an(n))}</b></div><div class="n">${P(B(n))}</div></button>`).join('')}</div>`) + '<div class="end"></div>';
  d.querySelectorAll('[data-v]').forEach(b => b.onclick = () => { add[k] = b.dataset.v; d.close(); form(); }); d.showModal(); d.scrollTop = 0;
}
function pay(id) {
  const e = cur.evs.find(x => x.id === id); if (!e) return;
  if (e.op) return toast('This is waiting to sync. Log it once it’s in the workbook.');
  const inn = e.g > 0, op = opens(e); let a = e.a;
  const dl = show(X_() + `<div class="mid" style="margin-top:-30px">${tile(em(e))}<h2>${esc(nice(e.n))}</h2><p>${inn ? 'Expected' : 'Due'} ${wd(e.d)}, ${sd(e.d)}</p><label>₱<input id="pg" class="amtin" inputmode="decimal" aria-label="Amount" value="${fmt(Math.abs(e.g)).slice(1)}"></label></div>
 ${op ? `<div class="lab" style="padding-top:0">${inn ? 'Paid into' : 'Pay from'}</div><div class="reel from" id="pa"></div>${e.k === 'loan' ? `<div class="card" style="margin-top:12px"><div class="kv"><label for="pi">Interest and fees</label><input id="pi" inputmode="decimal" value="${fmt(e.i).slice(1)}"></div></div>` : ''}` : ''}<div id="pv"></div><button class="go o" id="pgo"></button>${canPlan(e.row) ? `<button class="go s" data-item="${e.row}">${isOnce(e.row) ? 'Change or remove it' : 'Change or stop it'}</button>` : ''}`);
  const chips = () => { if (!op) return; $('pa').innerHTML = [a, ...busyFirst(names('Cash')).filter(n => n !== a && (inn || B(n) >= 1))].filter(Boolean).map(n => `<button data-pa="${esc(n)}" aria-pressed="${n === a}">${esc(an(n))}<small>${P(B(n))}</small></button>`).join(''); $('pa').querySelectorAll('button').forEach(b => b.onclick = () => { a = b.dataset.pa; chips(); up(); }); $('pa').scrollLeft = 0; };
  const up = () => {
    const g = num($('pg').value), i = $('pi') ? num($('pi').value) : 0, bad = g <= 0 || i < 0 || i > g || !a; let h = '', s, need;
    if (!op) h = `<div class="say">Too early to log. The workbook only matches this one from ${sd(plus(e.d, -e.w))}, so logging it today would count it twice.</div>`;
    else {
      if (!inn && g > B(a)) { need = r2(g - B(a)); s = M.accounts.filter(x => x.cls === 'Cash' && x.pool && x.n !== a && B(x.n) >= need).sort((x, y) => B(y.n) - B(x.n))[0]; h += `<div class="say w">${esc(an(a))} is ${P(need)} short.${s ? `<button id="mv">Move ${P(need)} from ${esc(an(s.n))}</button>` : ''}</div>`; }
      if (e.k === 'loan') h += `<div class="lab" style="padding-bottom:0">Interest is a guess from last time. Check the split in the lender's app.</div>`;
      if (!bad) h += `<div class="lab">Goes in your Ledger, dated today</div><div class="card">${planRows(e, T, g, a, i).map(r => `<div class="led"><div><span>${r.t}</span><span>${P(r.g)}</span></div><p>${esc(r.a)}${r.to ? ' to ' + esc(r.to) : ''}</p>${r.c ? `<p>${esc(r.c)}</p>` : ''}${r.p ? `<p>Plan ref: ${esc(r.p)}</p>` : ''}</div>`).join('')}</div>`;
    }
    $('pv').innerHTML = h; const b = $('pgo'); b.disabled = !op || bad; b.textContent = !op ? 'Opens ' + sd(plus(e.d, -e.w)) : bad ? 'Check the amounts' : e.k === 'inc' ? 'Log as received' : e.k === 'draw' ? 'Log the loan' : 'I’ve paid it, log it';
    if ($('mv')) $('mv').onclick = () => { log([{ d: T, t: 'Transfer', c: '', s: 'cash transfer', a: s.n, to: a, g: need, p: '' }], P(need) + ' moved'); chips(); up(); };
    b.onclick = () => { const rs = planRows(e, T, g, a, i); dl.close(); log(rs, nice(e.n) + ' logged'); };
  };
  $('pg').readOnly = !op; dl.oninput = up; chips(); up(); document.activeElement.blur();
}
const ZERO = /\s*\[zeroed in app \S+, was (-?[\d.]+)\]/;
function detail(id) {
  const r = allRows().find(x => x.id === id); if (!r) return; const m = rm(r), was = (r.note || '').match(ZERO), own = !!r.op;
  const d = show(X_() + `<div class="mid" style="margin-top:-30px">${tile(m)}<h2>${esc(nice(r.s || m[2]))}</h2><div class="big">${cents(r.g)}</div></div><div class="card">${[['Date', wd(r.d) + ', ' + sd(r.d)], ['Type', r.t], ['Category', r.c], [r.to ? 'From' : 'Account', r.a], ['To', r.to], ['Plan ref', r.p], ['Notes', r.note], ['Ledger row', r.row]].filter(x => x[1]).map(x => `<div class="kv"><span>${x[0]}</span><b style="white-space:normal">${esc(x[1])}</b></div>`).join('')}</div><button class="go o" id="edit">Edit</button>${/^(Expense|Transfer|Income)$/.test(r.t) && r.g > 0 ? '<button class="go s" id="again">Log it again</button>' : ''}${own ? '<button class="go s" id="zero">Remove, it isn’t in the workbook yet</button>' : r.g || was ? `<button class="go s" id="zero">${r.g ? 'Zero it out, keep the row' : 'Restore the amount'}</button>` : ''}`);
  $('edit').onclick = () => edit(r);
  if ($('again')) $('again').onclick = () => { d.close(); openAdd({ t: r.t, s: String(r.g), c: r.c, a: r.a, to: r.to, d: r.s }); };
  if ($('zero')) $('zero').onclick = () => {
    d.close(); if (own) return cancel(q.find(o => o.id === r.op));
    const g = r.g ? 0 : +was[1], note = r.g ? ((r.note || '') + ` [zeroed in app ${T}, was ${r.g}]`).trim() : r.note.replace(ZERO, '').trim();
    change(r.row, r, { ...r, g, note }, r.g ? 'Entry zeroed' : 'Amount restored');
  };
}
const LABEL = { d: 'Date', t: 'Type', c: 'Category', s: 'Description', a: 'Account', to: 'To account', g: 'Amount', p: 'Plan ref', note: 'Notes' };
const only = r => ({ d: r.d, t: r.t, c: r.c, s: r.s, a: r.a, to: r.to, g: r.g, p: r.p, note: r.note || '' });
// Queues a change to a workbook row. `seen` is the row as it was on screen; it must still be there when the change is sent.
function change(row, seen, to, msg) {
  const old = q.findLast(o => o.kind === 'edit' && o.row === row && o.state !== 'stuck'), open = old && !old.busy && (old.state === 'wait' || cfg.demo);
  if (old?.busy) { toast('That entry is syncing. Try again in a moment.'); return false; }
  // a change that hasn't been sent is folded into this one
  const was = open ? old.was : only(seen), next = edited(was, only(to), T), before = q;
  q = q.filter(o => !(o.kind === 'edit' && o.row === row && (o === old && open || o.state === 'stuck')));
  let op; if (differs(was, next).length) op = push({ kind: 'edit', row, was, to: next }); else { saveQ(); draw(); }
  toast(msg, ['Undo', () => {
    if (op && (op.busy || op.state !== 'wait' && !cfg.demo)) return toast('Already sent. Open the entry to change it back.');
    q = q.filter(o => o !== op); if (open && before.includes(old) && !q.includes(old)) q.push(old); saveQ(); draw();
  }]);
  return true;
}
function edit(r) {
  const own = r.op && q.find(o => o.id === r.op), at = own ? +r.id.split('.').pop() : 0;
  let p = r.p; const sel = (k, l, none) => `<select id="e-${k}">${none || !r[k] ? '<option value="">None</option>' : ''}${[...new Set([r[k], ...l])].filter(Boolean).map(v => `<option value="${esc(v)}" ${v === r[k] ? 'selected' : ''}>${esc(v)}&lrm;</option>`).join('')}</select>`;
  const row = (k, x) => `<div class="kv" id="w-${k}"><label for="e-${k}">${LABEL[k]}</label>${x}</div>`, all = busyFirst(M.accounts.map(a => a.n));
  const d = show(X_('Edit entry') + `<form id="ef"><div class="mid" style="padding-top:18px"><label>${r.g < 0 ? '−' : ''}₱<input id="e-g" class="amtin" inputmode="decimal" aria-label="Amount" value="${fmt(Math.abs(r.g)).slice(1)}"></label></div><div class="card ed">${row('d', `<input id="e-d" type="date" max="${r.d > T ? r.d : T}" value="${r.d}">`)}${row('t', sel('t', TYPES))}${row('c', sel('c', []))}${row('s', `<input id="e-s" autocomplete="off" placeholder="None" value="${esc(r.s)}">`)}${row('a', sel('a', all))}${row('to', sel('to', all))}<button type="button" class="kv" id="e-p"></button>${row('note', `<textarea id="e-note" rows="2" placeholder="None">${esc(r.note || '')}</textarea>`)}</div><div class="hint" id="eh"></div><button class="go o" id="esv">Save changes</button></form>`);
  const el = k => $('e-' + k), KEYS = ['d', 't', 'c', 's', 'a', 'to', 'g', 'note'];
  const cats = () => { const l = el('t').value === 'Income' ? M.incCats : M.expCats, v = el('c').value; el('c').innerHTML = [...new Set([el('t').value === r.t ? r.c : '', ...l])].map(c => `<option value="${esc(c)}" ${c === v ? 'selected' : ''}>${esc(c || 'None')}&lrm;</option>`).join(''); };
  cats(); el('c').value = r.c; if (r.note?.startsWith('\n')) el('note').value = r.note;
  // untouched boxes keep exactly what the workbook has
  const init = Object.fromEntries(KEYS.map(k => [k, el(k).value]));
  const read = () => {
    const o = { ...only(r), p }; for (const k of KEYS) if (el(k).value !== init[k]) o[k] = k === 'g' ? num(el('g').value) * (r.g < 0 ? -1 : 1) : k === 'note' || k === 's' ? el(k).value.trim() : el(k).value;
    if (o.t !== r.t) { const n = needs(o.t); if (!n.c) o.c = ''; if (!n.to) o.to = ''; }
    return o;
  };
  const up = () => {
    const o = read(), n = needs(o.t), ch = differs(only(r), o), on = k => ch.includes(k), acc = [o.a, o.to].filter(x => M.acct[x]); let h = '', bad = 0;
    $('w-c').hidden = !n.c && !o.c; $('w-to').hidden = !n.to && !o.to;
    el('p').innerHTML = `<span>Plan ref</span><b>${esc(p || 'None')}</b>`;
    if (on('d') && (!o.d || o.d > T)) { h = 'Pick today or an earlier date'; bad = 2; }
    else if (on('g') && !o.g) { h = 'Enter an amount. To cancel an entry, go back and zero it out.'; bad = 2; }
    else if ((on('t') || on('a')) && !o.a) { h = 'Pick an account'; bad = 2; }
    else if ((on('t') || on('to')) && n.to && !o.to) { h = 'Pick the account it goes to'; bad = 2; }
    else if ((on('t') || on('c')) && n.c && !o.c) { h = 'Pick a category'; bad = 2; }
    else if ((on('a') || on('to') || on('t')) && n.to && o.a === o.to) { h = 'Pick two different accounts'; bad = 2; }
    else if ((on('d') || on('a') || on('to')) && acc.some(x => M.acct[x].open && o.d <= M.acct[x].open)) { h = 'The workbook ignores entries before this account’s opening date'; bad = 1; }
    else if (on('p') && p) { const e = fits(M.events, o.d).find(e => e.n === p); h = e ? `Marks ${nice(p)}, ${sd(e.d)}, as ${e.g > 0 ? 'received' : 'paid'}` : 'No unpaid item with this name fits this date, so no bill is cleared'; }
    else if (on('d') && !own) h = 'The original date is kept in Notes';
    $('eh').textContent = h; $('eh').className = 'hint' + (bad ? ' low' : ''); $('esv').disabled = !ch.length || bad === 2;
  };
  d.oninput = e => { if (e.target === el('t')) { cats(); if (needs(el('t').value).c && el('t').value !== r.t && !el('c').value) el('c').selectedIndex = 0; } up(); }; up();
  el('p').onclick = () => pickRef(p, read(), v => { p = v; up(); });
  $('ef').onsubmit = e => {
    e.preventDefault(); up(); if ($('esv').disabled) return; const o = read();
    if (!own) { if (change(r.row, r, o, 'Entry updated')) d.close(); return; }
    // an entry this phone hasn't sent yet is changed in place; if it went out meanwhile, its new row is changed
    if (own.state === 'sent' && !cfg.demo) { if (own.row && change(own.row + at, r, o, 'Entry updated')) d.close(); return; }
    if (own.busy || own.row || !q.includes(own)) return toast('That entry is syncing. Try again in a moment.');
    const old = own.rows[at], ev = o.p === old.p ? old.ev : fits(M.events, o.d).find(e => e.n === o.p)?.id;
    own.rows[at] = { ...o, ...(ev ? { ev } : {}) }; own.at = Date.now(); saveQ(); draw(); d.close(); toast('Entry updated'); if (!cfg.demo) setTimeout(() => sync(true), HOLD + 100);
  };
  document.activeElement.blur();
}
// Plan refs come from the workbook's own list. Unpaid items that fit the entry's date and direction are on top.
function pickRef(on, o, done) {
  const d = $('pick'), inn = o.t === 'Income' || o.t === 'Loan', near = []; for (const e of fits(M.events, o.d)) if (e.g > 0 === inn && !near.some(x => x.n === e.n) && M.planRefs.includes(e.n)) near.push(e);
  near.sort((x, y) => (Math.abs(Math.abs(y.g) - Math.abs(o.g)) < .01) - (Math.abs(Math.abs(x.g) - Math.abs(o.g)) < .01));
  const b = (n, s, v) => `<button class="li" data-v="${esc(n)}" aria-pressed="${n === on}"><div class="g"><b>${esc(n || 'None')}</b>${s ? `<small>${s}</small>` : ''}</div>${v ? `<div class="n">${v}</div>` : ''}</button>`;
  d.innerHTML = X_('Plan ref') + `<div style="padding:14px 16px 0"><input id="rq" class="find" type="search" placeholder="Find a name" aria-label="Find a Plan ref" autocomplete="off"></div><div id="rl"></div><div class="end"></div>`;
  const list = () => {
    const s = $('rq').value.trim().toLowerCase(), hit = n => n.toLowerCase().includes(s), a = near.filter(e => hit(e.n)), z = M.planRefs.filter(n => hit(n) && !a.some(e => e.n === n)).sort((x, y) => x.localeCompare(y));
    $('rl').innerHTML = (s ? '' : `<div class="card" style="margin-top:14px">${b('')}</div>`) + (a.length ? `<div class="lab">Unpaid and fits this date</div><div class="card">${a.map(e => b(e.n, 'Due ' + sd(e.d), P(Math.abs(e.g)))).join('')}</div>` : '') + (z.length ? `<div class="lab">All others</div><div class="card">${z.map(n => b(n)).join('')}</div>` : '') || '<p class="empty">No names match.</p>';
    $('rl').querySelectorAll('[data-v]').forEach(x => x.onclick = () => { d.close(); done(x.dataset.v); });
  };
  $('rq').oninput = list; list(); d.showModal(); d.scrollTop = 0; $('rq').blur();
}
const opName = o => o.kind === 'log' ? o.rows.map(r => `${r.t}, ${nice(r.s || r.c || r.to)}, ${P(r.g)}`).join(' and ') : o.kind === 'edit' ? `Change to ${nice(o.was.s || o.was.c || o.was.t)}, ${sd(o.was.d)}: ${differs(o.was, o.to).map(k => LABEL[k].toLowerCase()).join(', ')}` : o.kind === 'pol' ? `Policy, ${o.r.n}` : o.kind === 'score' ? `Credit score, ${o.v}` : o.kind === 'bill' ? `${o.r.t === 'Income' ? 'Income' : 'Bill'}, ${o.r.n}, ${P(o.r.g)}${o.r.f && o.r.f !== 'Once' ? ' ' + EVERY[o.r.f] : ''}` : o.kind === 'sched' ? `${nice(o.was.n)}: ${schedSays(o)}` : `${cm(o.c)[2]} budget, ${o.auto ? 'automatic' : P(o.g)}`;
function review() {
  const l = q.filter(o => o.state !== 'sent');
  const d = show(X_('Not in the workbook') + (l.length ? l.map(o => `<div class="card goal" style="margin-top:12px"><b>${esc(opName(o))}</b><p>${o.state === 'stuck' ? esc(o.msg || '') : cfg.write ? 'Goes in at the next sync' : 'Held on this ' + DEV}</p><div class="row" style="margin-top:8px;justify-content:flex-start">${o.state === 'stuck' ? `<button class="mini" data-retry="${o.id}">${o.kind === 'edit' || o.kind === 'sched' ? 'Try again' : 'Send as new'}</button>` : ''}<button class="mini" data-drop="${o.id}">Remove</button></div></div>`).join('') : '<p class="empty">Everything is in the workbook.</p>'));
  d.querySelectorAll('[data-retry]').forEach(b => b.onclick = () => { const o = q.find(x => x.id === b.dataset.retry); if (o.kind !== 'edit') delete o.row; o.state = 'wait'; o.at = 0; saveQ(); draw(); review(); sync(); });
  d.querySelectorAll('[data-drop]').forEach(b => b.onclick = () => { const o = q.find(x => x.id === b.dataset.drop); if (o.busy) return; q = q.filter(x => x !== o); saveQ(); draw(); review(); });
}
const versions = () => show(X_('What changed') + VERSIONS.map((x, i) => `<div class="card ver"><div><b>Version ${x.v}</b><span>${i ? sd(x.d) : 'On this ' + DEV}</span></div><ul>${x.what.map(w => `<li>${esc(w)}</li>`).join('')}</ul></div>`).join(''));
function turnOnWrite() {
  const l = q.filter(o => o.state !== 'sent');
  const d = show(X_('Save to the workbook?') + `<div class="say">From now on, entries you save here are written to your workbook. Google will ask you to allow editing.</div>${l.length ? `<div class="lab">${l.length} already on this ${DEV} would be sent too</div><div class="card">${l.map(o => `<div class="led"><p style="color:inherit">${esc(opName(o))}</p></div>`).join('')}</div>` : ''}<button class="go o" id="wy">${l.length ? 'Turn on and send ' + l.length : 'Turn on'}</button>${l.length ? '<button class="go s" id="wn">Turn on, clear those first</button>' : ''}`);
  const on = drop => connect(true).then(ok => { if (!ok) return; if (drop) q = q.filter(o => o.state === 'sent'); cfg.write = true; saveCfg(); saveQ(); d.close(); draw(); view(); setTimeout(sync, 300); });
  $('wy').onclick = () => on(false); if ($('wn')) $('wn').onclick = () => on(true);
}

/* ---------- always-on sync ---------- */
function linkSetup() {
  if (cfg.link) {
    show(X_('Always-on sync') + '<div class="say">It’s on. This ' + DEV + ' syncs without a Google sign-in, using the script in your Google account.</div><button class="go o" id="lc">Copy link for another device</button><button class="go s" id="lx">Turn off here</button><div class="lab">Anyone with the link can read and change your workbook, so send it only to yourself. To cut off every device, archive the deployment in Apps Script.</div>');
    $('lc').onclick = () => copy(linkText(cfg.link), 'Link copied. On the other device, paste it in Settings > Always-on sync.');
    $('lx').onclick = () => { delete cfg.link; delete cfg.key; saveCfg(); $('dlg').close(); view(); status(); };
    return;
  }
  cfg.key ||= newKey(); saveCfg();
  const step = (t, x = '') => `<li><p>${t}</p>${x}</li>`;
  const d = show(X_('Always-on sync') + `<div class="say">A small script in your own Google account does the syncing, so the app never has to sign in. It takes about 5 minutes, once, and is easiest on a computer.</div>
<div class="lab"><b>Already set up on another device?</b> Skip the steps. There, open Always-on sync and choose Copy link for another device. Paste that link at the bottom here.</div>
<div class="card"><ol class="steps">${step('Copy the script. It’s made for your workbook.', '<button class="mini" id="ls">Copy the script</button>')}${step('Open a new Apps Script project, with the Google account that owns the workbook.', '<a class="mini" href="https://script.google.com/create" target="_blank" rel="noopener">Open Apps Script</a>')}${step('Delete what’s in the editor, paste the script, and save.')}${step('Beside <b>Services</b>, click <b>+</b>, pick <b>Google Sheets API</b>, and click <b>Add</b>.')}${step('Click <b>Deploy > New deployment</b>. Beside “Select type”, click the gear and pick <b>Web app</b>.')}${step('Set Execute as to <b>Me</b> and Who has access to <b>Anyone</b>. Click <b>Deploy</b>.')}${step('Click <b>Authorize access</b> and allow it. If Google says it hasn’t verified the app, that’s because the script is your own: open <b>Advanced</b> and continue.')}${step('Copy the <b>Web app</b> URL and paste it here.')}</ol></div>
<label class="fld">Web app URL or link<input id="lu" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="https://script.google.com/macros/s/…/exec"></label><p class="err" id="le"></p><button class="go o" id="lgo">Connect</button><div class="lab">The link lets whoever has it read and change your workbook, without your Google password. The script can’t open the Logins tab. Keep the link to yourself.</div>`);
  $('ls').onclick = () => { cfg.made = true; saveCfg(); copy(script(cfg.book, cfg.key), 'Script copied'); };
  $('lgo').onclick = async () => {
    // A bare address only works with this device's own key, so only after the script was copied here
    const v = $('lu').value, l = parseLink(v, cfg.made ? cfg.key : ''), b = $('lgo'), send = 'On the device where sync already works, open Settings > Always-on sync, choose Copy link for another device, and paste that whole link here.';
    $('le').textContent = l ? '' : parseLink(v, 'x') ? 'This address is missing its key. ' + send : /\/exec#/.test(v) ? 'The end of this link got cut off. ' + send : 'Paste the full address. It ends in /exec, or has a long code after it.'; if (!l) return;
    b.disabled = true; b.textContent = 'Checking…';
    try {
      const got = await client(cfg.book, '', l).load(); if (!build(got, T).accounts.length) throw new ApiError('bad', 'The script answered, but not with your workbook.');
      cfg.link = l; delete cfg.key; delete cfg.made; problem = ''; saveCfg(); d.close(); toast('Always-on sync is on'); view(); status(); sync(true);
    } catch (e) { $('le').textContent = e.message === 'No connection.' ? 'Couldn’t reach the script. Check the address, and that access is set to Anyone.' : /key doesn’t match/.test(e.message) ? 'That key isn’t the one in the script. ' + send : e.message; b.disabled = false; b.textContent = 'Connect'; }
  };
}

/* ---------- setup and lock ---------- */
function setup() {
  const s = $('setup'), need = !cfg.demo && !M; s.hidden = !need; if (!need || s.dataset.on && !problem) return; s.dataset.on = 1;
  const v = k => $(k)?.value ?? cfg[k === 'sc' ? 'client' : 'book'];
  const c = v('sc'), b = v('sb');
  s.innerHTML = `<div class="brand big-brand"><img src="icons/logo.svg" alt="" width="56" height="56">Ducao Holdings</div><p>Your numbers stay in your Google Sheet and on this ${DEV}.</p><label class="fld">Google client ID<input id="sc" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="…apps.googleusercontent.com" value="${esc(c)}"></label><label class="fld">Workbook link<input id="sb" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="https://docs.google.com/spreadsheets/…" value="${esc(b)}"></label><p class="err" id="se">${esc(problem)}</p><button class="go o" id="sgo">Continue with Google</button><button class="go s" id="srd">Use a full-page sign-in instead</button><button class="go s" id="sde">Try it with sample data</button><p class="foot">${touch ? 'Add this page to your Home Screen before you set it up. The Home Screen app keeps its own copy.<br><button id="cpy">Copy this app’s address</button>' : 'Already set up on your iPhone? There, open More > Settings > Copy my setup, send it to yourself, and paste it into the first box.'}</p>`;
  const ready = () => {
    const id = $('sc').value.trim(), w = $('sb').value.trim(), m = w.match(/\/d\/([\w-]{20,})/) || w.match(/^([\w-]{20,})$/);
    $('se').textContent = !/^[\w-]+\.apps\.googleusercontent\.com$/.test(id) ? 'The client ID should end in .apps.googleusercontent.com.' : !m ? 'Paste the full link to your workbook.' : '';
    if ($('se').textContent) return false;
    cfg.client = id; cfg.book = m[1]; saveCfg(); problem = ''; return true;
  };
  $('sgo').onclick = () => { if (ready()) connect(); };
  $('srd').onclick = () => { if (ready()) signInRedirect(cfg.client, cfg.write); };
  $('sde').onclick = () => { cfg.demo = true; saveCfg(); start(); };
  if ($('cpy')) $('cpy').onclick = () => copy(appUrl(), 'Address copied');
  // "Copy my setup" puts both values in one line; either box takes it
  const split = e => { const k = parseLink(e.target.value), w = e.target.value.match(/\/spreadsheets\/d\/([\w-]{20,})/); if (k && w) { cfg.client = e.target.value.match(/\S+\.apps\.googleusercontent\.com/)?.[0] || ''; cfg.book = w[1]; cfg.link = k; saveCfg(); problem = ''; $('se').textContent = 'Connecting…'; sync(); return; } const m = e.target.value.match(/(\S+\.apps\.googleusercontent\.com)\s+(https:\S+)/); if (m) { $('sc').value = m[1]; $('sb').value = m[2]; } };
  $('sc').oninput = $('sb').oninput = split;
}
const copy = (s, msg) => navigator.clipboard.writeText(s).then(() => toast(msg), () => toast('Copying didn’t work. Try again.'));
async function reset() {
  if (pass) revoke(pass.token);
  await store.clear(); localStorage.removeItem('finance.cfg'); location.hash = ''; location.reload();
}
const confirmReset = () => { const n = q.filter(o => o.state !== 'sent').length; if (cfg.demo) return reset(); show(X_('Clear this ' + DEV + '?') + `<div class="say ${n ? 'w' : ''}">${n ? n + ' not yet in the workbook will be lost. ' : ''}Your workbook isn’t touched. You’ll need the client ID and workbook link to set up again.</div><button class="go o" id="ry">Clear and sign out</button>`); $('ry').onclick = reset; };
const buf = n => crypto.getRandomValues(new Uint8Array(n)), b64 = a => btoa(String.fromCharCode(...new Uint8Array(a))), un64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
async function setLock() {
  if (cfg.lock) { cfg.lock = ''; return; }
  try { const c = await navigator.credentials.create({ publicKey: { challenge: buf(32), rp: { name: 'Ducao Holdings' }, user: { id: buf(16), name: 'Ducao Holdings lock', displayName: 'Ducao Holdings lock' }, pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }], authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required' } } }); cfg.lock = b64(c.rawId); }
  catch { toast(BIO + ' wasn’t set up.'); }
}
let away = 0;
const lock = () => { if (cfg.lock) { document.querySelectorAll('dialog[open]').forEach(d => d.close()); $('lock').hidden = false; } };
const unlock = () => navigator.credentials.get({ publicKey: { challenge: buf(32), allowCredentials: [{ type: 'public-key', id: un64(cfg.lock) }], userVerification: 'required' } }).then(() => $('lock').hidden = true, () => {});

/* ---------- taps ---------- */
document.addEventListener('click', e => {
  const b = e.target.closest('button,tr[data-row]'); if (!b) return; const d = b.dataset, h = () => page(location.hash.slice(1));
  if ('x' in d) b.closest('dialog').close(); else if (d.ev) pay(d.ev); else if (d.row) detail(d.row); else if (d.k) press(d.k); else if (d.pick) picker(d.pick); else if (d.new) openAdd({ t: d.new }); else if (d.t) setType(d.t);
  else if (d.acct) { acctF = d.acct; filt = 'All'; catF = monF = ''; shown = 120; $('q').value = ''; ledger(); go('ledger'); } else if (d.go) go(d.go); else if (d.as) { aseg = d.as; accts(); } else if (d.f) { filt = d.f; shown = 120; ledger(); } else if (d.clear) { acctF = catF = monF = ''; filt = 'All'; $('q').value = ''; ledger(); } else if ('more' in d) { shown += 300; ledger(); }
  else if (d.day) { document.querySelectorAll('#days button').forEach(x => x.setAttribute('aria-pressed', x === b)); $('d' + d.day).scrollIntoView({ behavior: still(), block: 'start' }); }
  else if (d.q) { const x = M.quick[d.q]; $('desc').value = x.s; add.c = x.c; add.a = x.a; setType('Expense'); }
  else if (d.cm) { cfM = +d.cm; h(); } else if (d.fr) { fR = FR[d.fr]; h(); } else if (d.fe) { fE = +d.fe; h(); } else if (d.fm) { fS = +d.fm; if (fS >= fR) fR = FR.find(x => x > fS); h(); $('main').scrollTo({ top: 0, behavior: still() }); } else if (d.bud) setBud(d.bud);
  else if (d.want) { const w = M.wants[d.want]; wi = { ...wi, n: w.n, g: w.g }; if (location.hash === '#whatif') h(); else go('whatif'); } else if (d.wm) { wi.m = +d.wm; h(); } else if (d.wk) { wi.k = [1, 3, 6, 12][d.wk]; h(); } else if (d.sh) { shock[d.sh] ^= 1; h(); }
  else if (d.fund) { const c = busyFirst(names('Cash')).filter(n => n !== d.fund); openAdd({ t: 'Transfer', to: d.fund, a: c[0] }); }
  else if (d.set === 'write') { if (cfg.write) { cfg.write = false; saveCfg(); draw(); h(); toast('The app won’t change your workbook'); if (pass?.write) { revoke(pass.token); pass = null; store.del('pass'); status(); } } else turnOnWrite(); }
  else if (d.set === 'lock') setLock().then(() => { saveCfg(); h(); }); else if (d.set) { cfg[d.set] = !cfg[d.set]; saveCfg(); draw(); if (!M) h(); } else if (d.fl) { cfg.floor = Math.max(0, cfg.floor + +d.fl); saveCfg(); draw(); }
  else if (d.bm) { const m = +d.bm; bM = !m ? '' : bM ? addMonths(bM, m) : m > 0 ? addMonths(cur.ym, 1) : cur.ym; bills(); }
  else if ('safe' in d) safeInfo(); else if ('pol' in d) addPolicy(); else if (d.policy) policy(cur.policies[d.policy]); else if ('score' in d) addScore(); else if ('sign' in d) { add.neg = !add.neg; form(); }
  else if ('back' in d) go(from); else if ('bill' in d) addBill(); else if ('plan' in d) plans(); else if (d.item) planItem(+d.item); else if ('done' in d) madeHere(); else if (d.late) lateBill(d.late); else if ('stuck' in d) review(); else if ('ver' in d) versions(); else if ('link' in d) linkSetup(); else if ('reset' in d) confirmReset(); else if ('copy' in d) copy(`${cfg.client} https://docs.google.com/spreadsheets/d/${cfg.book}${cfg.link ? ' ' + linkText(cfg.link) : ''}`.trim(), 'Setup copied. Paste it into the client ID box.'); else if ('redir' in d) signInRedirect(cfg.client, cfg.write); else if ('sync' in d) tapSync();
});
const tapSync = () => { if (cfg.demo) return toast('Sample data. Set up your workbook in Settings.'); if (!navigator.onLine) return toast('You’re offline. Entries stay on this ' + DEV + ' until you’re back.'); if (!signedIn() || cfg.write && !canWrite()) connect(); else sync(); };
$('sync').onclick = tapSync;
$('acts').innerHTML = [['basket', 'Expense', 'Expense'], ['swap', 'Transfer', 'Transfer'], ['down', 'Income', 'Income'], ['cal', 'Pay a bill', '']].map(x => `<button ${x[2] ? `data-new="${x[2]}"` : 'data-go="bills"'}><span>${ic(x[0])}</span>${x[1]}</button>`).join('');
$('plus').innerHTML = ic('plus') + '<span>Add an entry</span><kbd>N</kbd>'; place(); $('bk').innerHTML = ic('back'); document.querySelectorAll('.mnav .x').forEach(b => b.innerHTML = ic('back')); document.querySelector('#add .x').innerHTML = ic('x'); $('plus').onclick = () => openAdd({});
$('keys').innerHTML = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', 'del'].map(k => `<button type="button" data-k="${k}" ${k === 'del' ? 'aria-label="Delete"' : ''}>${k === 'del' ? ic('del') : k}</button>`).join('');
$('add').addEventListener('keydown', e => { if (e.target.matches('input')) return; if (e.key === 'Enter' && e.target === $('amt')) { e.preventDefault(); $('form').requestSubmit(); return; } const k = e.key === 'Backspace' ? 'del' : e.key; if (k === '-' && add.t === 'Adjustment') { add.neg = !add.neg; form(); return; } if (/^(\d|\.|del)$/.test(k)) { e.preventDefault(); press(k); } });
$('form').onsubmit = e => { e.preventDefault(); form(); if ($('save').disabled) return; const a = add, adj = a.t === 'Adjustment', g = num(a.s) * (adj && a.neg ? -1 : 1), x = a.t === 'Transfer'; $('add').close(); log([{ d: $('date').value, t: a.t, c: x || adj ? '' : a.c, s: $('desc').value.trim(), a: a.a, to: x ? a.to : '', g, p: '' }], P(g) + ' saved'); };
$('date').onchange = form; $('desc').oninput = form;
// Closes on a click outside. The press must start there too, so dragging over text and letting go outside doesn't lose an entry.
const outside = (d, e) => { const b = d.getBoundingClientRect(); return e.target === d && (e.clientY < b.top || wide() && (e.clientY > b.bottom || e.clientX < b.left || e.clientX > b.right)); };
document.querySelectorAll('dialog').forEach(d => { let from = false; d.addEventListener('pointerdown', e => from = outside(d, e)); d.addEventListener('click', e => { if (from && outside(d, e)) d.close(); }); });
let qt; $('q').oninput = () => { clearTimeout(qt); qt = setTimeout(() => { shown = 120; ledger(); }, 150); };
const scrub = e => { if (!line) return; const b = $('chart').getBoundingClientRect(), n = line.length - 1; pk = Math.max(0, Math.min(n, Math.round((e.clientX - b.left) / (b.width - 26) * n))); chart(); }, off = () => { pk = null; chart(); };
$('chart').onpointerdown = scrub; $('chart').onpointermove = e => { if (e.pointerType === 'mouse' || e.buttons) scrub(e); }; $('chart').onpointerleave = off; $('chart').onpointercancel = off;
new ResizeObserver(() => line && chart()).observe($('chart'));
$('unl').innerHTML = `<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M6 20V12a6 6 0 0 1 6-6h8M44 6h8a6 6 0 0 1 6 6v8M58 44v8a6 6 0 0 1-6 6h-8M20 58h-8a6 6 0 0 1-6-6v-8M21 23v5M43 23v5M33 23v11h-3M22 42c5 6 15 6 20 0"/></svg>${TAP} to unlock`; $('forget').textContent = 'Can’t unlock? Reset this ' + DEV;
$('unl').onclick = unlock;
// two taps, because it also clears entries that haven't been sent
$('forget').onclick = () => { if ($('forget').dataset.sure) return reset(); $('forget').dataset.sure = 1; $('forget').textContent = TAP + ' again to clear this ' + DEV + ', unsent entries too'; };
addEventListener('hashchange', () => { $('toast').hidden = true; view(); });
addEventListener('online', () => sync(true)); addEventListener('offline', status);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { away = Date.now(); return; }
  if (away && Date.now() - away > 120000) lock();
  stayIn(true).then(gone => gone || catchUp(30000));
});
const catchUp = old => { if (local() !== T) { T = local(); if (raw) M = build(cfg.demo ? raw = sample(T) : raw, T); draw(); } status(); if (Date.now() - rawAt > old || waiting().length) sync(true); };
// Refreshes on a timer too while the app stays open, when nothing is being typed.
setInterval(() => { if (!document.hidden && !document.querySelector('dialog[open]') && !document.activeElement?.matches('input,select,textarea')) catchUp(180000); }, 60000);

/* ---------- new versions ---------- */
// The service worker fetches a new version in the background. The page then reloads itself,
// but only when nothing is open, being typed or being sent.
let fresh = false, touched = Date.now(), checked = 0;
const quiet = () => !busy && !q.some(o => o.busy) && !document.querySelector('dialog[open]') && $('setup').hidden && $('toast').hidden && !$('q').value && !document.activeElement?.matches('input,select,textarea');
// What was on screen, so a reload lands in the same place
const leave = update => sessionStorage.setItem('finance.back', JSON.stringify({ update, hash: location.hash, top: $('main').scrollTop, open: $('lock').hidden, at: Date.now(), s: { filt, acctF, catF, monF, shown, bM, cfM, fR, fS } }));
async function renew(now) {
  if (!fresh || !quiet() || !now && Date.now() - touched < 15000 || Date.now() - (+sessionStorage.getItem('finance.renewed') || 0) < 60000) return;
  if (!cfg.demo) try { await store.set('queue', q); } catch { return; }
  if (!quiet()) return;
  sessionStorage.setItem('finance.renewed', Date.now()); leave(true);
  location.reload();
}
async function watch() {
  const sw = navigator.serviceWorker; if (!sw || !isSecureContext) return;
  let had = !!sw.controller;
  sw.addEventListener('controllerchange', () => { if (had) fresh = true; had = true; });
  sw.addEventListener('message', e => { if (e.data === 'new') { fresh = true; renew(); } });
  const reg = await sw.register('sw.js', { updateViaCache: 'none' }).catch(() => null); if (!reg) return;
  const look = () => { if (document.hidden || !navigator.onLine || Date.now() - checked < 60000) return; checked = Date.now(); reg.update().catch(() => {}); sw.controller?.postMessage('check'); };
  look(); setInterval(look, 180000); setInterval(renew, 5000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { renew(true); look(); } });
  addEventListener('online', look);
}

/* ---------- automatic sign-in ---------- */
// Google's pass lasts an hour and a page without a server can't extend it. Going to Google and straight back
// (prompt=none) gets a new one with no taps. `tries` goes up before leaving and back to 0 on return, so if Google
// ever shows a page of its own instead of returning, this stops after two goes. A clean "no" waits six hours.
function auto() { try { return JSON.parse(localStorage.getItem('finance.auto')) || {}; } catch { return {}; } }
function setAuto(o) { localStorage.setItem('finance.auto', JSON.stringify(o)); }
function canAuto() { const a = auto(); return !cfg.demo && !cfg.link && !!cfg.client && !!cfg.book && !!rawAt && (a.tries || 0) < 2 && !(a.until > Date.now()); }
let leaving = false;
async function stayIn(now) {
  if (leaving || !canAuto() || !navigator.onLine || document.hidden || pass && pass.until - Date.now() > 300000 && (!cfg.write || pass.write)) return false;
  if (!quiet() || !now && Date.now() - touched < 15000) return false;
  leaving = true;
  try {
    // a dead connection would leave the app on a browser error page
    await fetch('https://accounts.google.com/gsi/client', { mode: 'no-cors', cache: 'no-store', signal: AbortSignal.timeout(5000) });
    await store.set('queue', q);
    if (!quiet()) { leaving = false; return false; }
  } catch { leaving = false; return false; }
  const a = auto(); setAuto({ ...a, tries: (a.tries || 0) + 1 }); leave(false);
  signInRedirect(cfg.client, cfg.write, true, cfg.hint || '');
  setTimeout(() => leaving = false, 20000);
  return true;
}
setInterval(() => stayIn(), 20000);
document.addEventListener('change', e => { if (e.target.id === 'hint-in') { cfg.hint = e.target.value.trim(); saveCfg(); setAuto({}); toast(cfg.hint ? 'Saved. It will sign in by itself.' : 'Removed'); } });

for (const t of ['pointerdown', 'keydown', 'scroll']) addEventListener(t, () => touched = Date.now(), { capture: true, passive: true });

/* ---------- start ---------- */
async function start() {
  if (cfg.demo) { raw = sample(T); M = build(raw, T); q = []; }
  else {
    const s = await store.get('raw').catch(() => null); q = (await store.get('queue').catch(() => null)) || []; q.forEach(o => { delete o.busy; if (o.kind === 'amt') { o.to = { ...o.was, g: o.g, note: o.note }; o.kind = 'edit'; } });
    if (s?.raw) { raw = s.raw; rawAt = s.at; M = build(raw, T); }
    done = (await store.get('done').catch(() => null)) || [];
    pass = pass || await store.get('pass').catch(() => null) || null;
  }
  if (!back.s) fS = Math.min(2, fR - 1); draw(); status(); setup(); view();
  if (!cfg.demo) { if (!cfg.link) loadGoogle().catch(() => {}); if (!await stayIn(true)) sync(true); }
}
try { cfg = { ...cfg, ...JSON.parse(localStorage.getItem('finance.cfg')) }; } catch { /* first run */ }
try { const p = returned(); if (p) { pass = p; setAuto({}); await store.set('pass', p); } }
catch (e) { if (e.code === 'silent') setAuto({ why: e.message, until: Date.now() + 216e5 }); else problem = e.message; }
let back = {}; try { back = JSON.parse(sessionStorage.getItem('finance.back')) || {}; } catch { /* normal start */ } sessionStorage.removeItem('finance.back');
const renewed = Date.now() - back.at < 30000;
if (renewed && back.s) ({ filt, acctF, catF, monF, shown, bM, cfM, fR, fS } = back.s); else back = {};
if (back.hash && !location.hash) history.replaceState(null, '', back.hash);
if (!(renewed && back.open)) lock(); // an update alone doesn't ask for Face ID again
await start();
if (renewed) $('main').scrollTop = back.top;
if (renewed && back.update) { toast('Updated to version ' + VERSION, ['What’s new', versions]); }
if (problem && M) toast(problem);
watch();
navigator.storage?.persist?.().catch(() => {});
