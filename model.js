// Turns raw workbook ranges into what the screens need. No network, no DOM.
export const RANGES = {
  asof: 'AsOf',
  end: 'ForecastEnd',
  settings: 'Settings!A4:Y95',
  accounts: 'Accounts!A6:E95',
  debts: 'Debts!A11:F26',
  ledger: 'Ledger!A6:I',
  sched: 'Scheduled!A6:P105',
  retired: 'PlanRefList',
  cal: 'Calendar!A7:M1500',
  hist: 'History!A6:R305',
  blog: "'Budget Log'!A6:D605",
  funds: 'Funds!A6:E18',
  wants: 'Wants!A6:G60',
  pol: 'Policies!A5:S40',
  credit: "'Credit Log'!A2:C1000",
};
export const POL_FIRST = 5, POL_LAST = 34, CRED_FIRST = 2, CRED_LAST = 1000;
export const LEDGER_FIRST = 6, LEDGER_LAST = 30001, SCHED_FIRST = 6, SCHED_LAST = 105, BLOG_FIRST = 6, BLOG_LAST = 605;
const OCCURRENCES = 110; // Register lines per Scheduled row

export const r2 = n => Math.round((n + Number.EPSILON * Math.sign(n)) * 100) / 100;
const EPOCH = Date.UTC(1899, 11, 30);
export const toSerial = iso => Math.round((Date.UTC(+iso.slice(0, 4), iso.slice(5, 7) - 1, +iso.slice(8, 10)) - EPOCH) / 864e5);
export const toIso = v => {
  if (typeof v === 'number') return new Date(EPOCH + Math.floor(v) * 864e5).toISOString().slice(0, 10);
  const s = String(v ?? '').trim();
  if (/^\d{4}-\d\d-\d\d/.test(s)) return s.slice(0, 10);
  const t = s ? new Date(s + ' UTC') : NaN;
  return isNaN(t) ? '' : t.toISOString().slice(0, 10);
};
export const plus = (iso, n) => toIso(toSerial(iso) + n);
export const days = (a, b) => toSerial(b) - toSerial(a);
export const addMonths = (ym, n) => {
  const m = +ym.slice(0, 4) * 12 + +ym.slice(5, 7) - 1 + n;
  return Math.floor(m / 12) + '-' + String(m % 12 + 1).padStart(2, '0');
};
export const monthDays = ym => new Date(Date.UTC(+ym.slice(0, 4), +ym.slice(5, 7), 0)).getUTCDate();
const num = v => typeof v === 'number' ? v : 0;
const str = v => v === undefined || v === null ? '' : String(v);
const key = s => str(s).trim().toLowerCase();

export const effects = r => {
  const o = [], up = /^(Income|Loan|Adjustment)$/.test(r.t);
  if (r.a) o.push([r.a, up ? r.g : -r.g]);
  if (r.to && /^(Transfer|Saving|Investment|Loan)$/.test(r.t)) o.push([r.to, r.t === 'Loan' ? -r.g : r.g]);
  return o;
};

// One Ledger row, columns A to I
export const entry = r => ({ d: toIso(r[0]), t: str(r[1]), c: str(r[2]), s: str(r[3]), a: str(r[4]), to: str(r[5]), g: num(r[6]), p: str(r[7]), note: str(r[8]) });
export const FIELDS = ['d', 't', 'c', 's', 'a', 'to', 'g', 'p', 'note'];
export const differs = (x, y) => FIELDS.filter(k => k === 'g' ? Math.abs(x.g - y.g) > .004 : (x[k] || '') !== (y[k] || ''));
// Which boxes a type uses, and the accounts it can move money between
export const needs = t => ({ c: t === 'Income' || t === 'Expense', to: /^(Transfer|Saving|Investment|Loan)$/.test(t) });
export const TYPES = ['Expense', 'Transfer', 'Income', 'Saving', 'Investment', 'Loan', 'Adjustment'];

// The final row for an edit. A new date keeps the first one in Notes; undoing the date change removes that note.
const MOVED = /\s*\[re-dated in app \S+, was (\d{4}-\d\d-\d\d)\]/;
export function edited(was, to, today) {
  const old = was.note.match(MOVED)?.[1], first = old || was.d, note = to.note.replace(MOVED, '');
  if (to.d === was.d) return { ...to, note: old || note === to.note ? to.note : note.trim() };
  return { ...to, note: to.d === first ? note.trim() : (note + ` [re-dated in app ${today}, was ${first}]`).trim() };
}

const CLS = { 'Cash & Bank': 'Cash', Fund: 'Fund', Investment: 'Invest', 'Non-Current Asset': 'Asset', External: 'Ext' };

export function build(raw, today) {
  const M = { today };
  const bal = {};
  for (const r of raw.accounts || []) if (r[0] && !(r[0] in bal) && typeof r[4] === 'number') bal[r[0]] = r[4];
  // Credit the workbook says is open. It can be less than limit minus owed.
  const open = Object.fromEntries((raw.debts || []).filter(r => r[0] && typeof r[5] === 'number').map(r => [str(r[0]), r[5]]));
  const S = raw.settings || [], rows = S.slice(12);
  M.accounts = rows.filter(r => r[0] && r[1]).map(r => ({
    n: str(r[0]), cls: r[1] === 'Liability' ? (/credit line|credit card/i.test(r[2]) ? 'Card' : 'Loan') : CLS[r[1]] || 'Ext',
    group: str(r[2]), open: toIso(r[4]), pool: r[5] === 'Y', limit: num(r[6]), rate: num(r[7]), due: num(r[9]), last: toIso(r[10]), bal: r2(bal[r[0]] || 0),
  }));
  for (const a of M.accounts) a.locked = a.n in open ? Math.max(0, r2(a.limit + Math.min(0, a.bal) - open[a.n])) : 0;
  M.acct = Object.fromEntries(M.accounts.map(a => [a.n, a]));
  M.saveTarget = num(S[6]?.[1]) || .2;
  M.yearTarget = num(S[7]?.[1]);
  M.incCats = rows.map(r => str(r[14])).filter(Boolean);
  const cats = rows.filter(r => r[19]).map(r => [str(r[19]), num(r[21])]);
  M.expCats = cats.map(c => c[0]);
  M.budget = Object.fromEntries(cats);
  // The Budget tab uses the latest entry dated on or before the 1st of the month, averaging
  // entries that share a date. So a change made mid-month starts next month.
  const inEffect = by => {
    const last = {}, o = { ...M.budget };
    for (const r of raw.blog || []) { const d = toIso(r[0]); if (d && d <= by && r[1] in o) { const l = last[r[1]]; if (!l || d > l.d) last[r[1]] = { d, v: [num(r[2])], hand: byHand(d, r[3]) }; else if (d === l.d) { l.v.push(num(r[2])); l.hand = byHand(d, r[3]); } } }
    for (const c in last) o[c] = r2(last[c].v.reduce((t, v) => t + v, 0) / last[c].v.length);
    return [o, last];
  };
  const hands = l => new Set(Object.keys(l).filter(c => l[c].hand));
  const [now, was] = inEffect(today.slice(0, 8) + '01'), [next, last] = inEffect('9999');
  M.budget = now; M.budgetNext = next; M.budgetLast = Object.fromEntries(Object.entries(last).map(([c, l]) => [c, l.d]));
  M.hand = hands(was); M.handNext = hands(last);
  M.ledger = [];
  (raw.ledger || []).forEach((r, i) => {
    if (r.some(x => x !== '' && x !== null && x !== undefined)) M.ledger.push({
      row: LEDGER_FIRST + i, ...entry(r),
    });
  });
  M.byRow = new Map(M.ledger.map(r => [r.row, r]));
  M.lastRow = M.ledger.length ? M.ledger[M.ledger.length - 1].row : LEDGER_FIRST - 1;
  // newest first, for lookups
  const recent = M.recent = [...M.ledger].filter(r => r.d).sort((a, b) => a.d < b.d ? 1 : a.d > b.d ? -1 : b.row - a.row);
  M.inc = {}; M.exp = {}; M.byCat = {};
  for (const r of M.ledger) {
    const m = r.d.slice(0, 7);
    if (r.t === 'Income') M.inc[m] = (M.inc[m] || 0) + r.g;
    if (r.t === 'Expense') M.exp[m] = (M.exp[m] || 0) + r.g;
    if (r.t === 'Income' || r.t === 'Expense') { const c = M.byCat[r.t + '|' + r.c] ??= {}; c[m] = (c[m] || 0) + r.g; }
  }
  M.sched = (raw.sched || []).map((r, i) => ({
    row: SCHED_FIRST + i, n: str(r[0]), t: str(r[1]), c: str(r[2]), a: str(r[3]), to: str(r[4]), g: num(r[5]), f: str(r[6]),
    first: toIso(r[7]), last: toIso(r[8]), win: num(r[12]) || 30, stmt: num(r[14]),
  }));
  M.refs = new Set([...M.sched.map(s => key(s.n)), ...(raw.retired || []).map(r => key(r[0])), ...M.ledger.map(r => key(r.p))].filter(Boolean));
  // Names the workbook accepts as a Plan ref: the live schedule first, then retired ones
  M.planRefs = [...new Set([...M.sched.map(s => s.n), ...(raw.retired || []).map(r => str(r[0]))].filter(n => n.trim()))];
  const byRef = {};
  for (const r of recent) if (r.p) (byRef[key(r.p)] ??= []).push(r);
  const cash = n => M.acct[n]?.cls === 'Cash';
  const owes = n => /Card|Loan/.test(M.acct[n]?.cls || '');
  const spare = [...M.accounts].filter(a => a.cls === 'Cash' && a.pool).sort((a, b) => b.bal - a.bal)[0]?.n || '';
  const kinds = {};
  // How a scheduled item gets logged, learned from how it was logged last time
  const kind = s => kinds[s.row] ??= (() => {
    const h = byRef[key(s.n)] || [], l = h[0], a = cash(s.a) ? s.a : h.find(r => cash(r.a))?.a || spare, base = { a, c: s.c, to: '', i: 0 };
    if (s.t === 'Income') return l?.t === 'Loan' && l.to ? { ...base, k: 'draw', to: l.to, a: cash(l.a) ? l.a : a } : { ...base, k: 'inc' };
    if (s.to) return s.stmt && owes(s.to) ? { ...base, k: 'card', to: s.to } : owes(s.to) ? { ...base, k: 'loan', to: s.to } : { ...base, k: 'move', to: s.to, t: /^(Saving|Investment)$/.test(s.t) ? s.t : 'Transfer' };
    if (/loan|credit line/i.test(s.c) && l) {
      const near = recent.filter(r => Math.abs(days(r.d, l.d)) <= 1), int = r2(near.filter(r => r.t === 'Expense' && key(r.p) === key(s.n)).reduce((t, r) => t + r.g, 0));
      const c = near.filter(r => r.t === 'Transfer' && owes(r.to));
      const hit = c.find(r => key(r.p) === key(s.n)) || c.find(r => Math.abs(r.g + int - s.g) < 1) || c.find(r => key(s.n).includes(key(r.to)));
      const old = h.find(r => r.t === 'Transfer' && owes(r.to));
      const to = hit?.to || old?.to;
      if (to) { const owed = -(M.acct[to].bal); return { ...base, k: 'loan', to, i: owed > 0 && s.g > owed ? r2(s.g - owed) : Math.min(int, s.g) }; }
    }
    const mv = h.find(r => r.t !== 'Expense' && r.to);
    if (mv && l.t !== 'Expense') return { ...base, k: 'move', to: mv.to, t: 'Transfer' };
    return { ...base, k: 'exp' };
  })();
  M.events = [];
  for (const r of raw.cal || []) {
    const d = toIso(r[0]), g = r2(num(r[6]) - num(r[7]));
    if (!d || !g) continue;
    const s = M.sched[Math.floor((num(r[12]) - 1) / OCCURRENCES)] || { row: 0, n: str(r[3]), t: str(r[4]), c: str(r[5]), a: '', to: str(r[10]), g: Math.abs(g), win: 30 };
    M.events.push({ id: str(r[3]) + '|' + d + '|' + s.row, row: s.row, d, n: str(r[3]), g, type: str(r[4]), w: s.win, late: s.f === 'Once' ? 30 : 0, ...kind(s) });
  }
  // The workbook's Calendar stops at ForecastEnd. Longer forecasts repeat the schedule from there.
  M.calEnd = toIso(raw.end?.[0]?.[0]) || plus(addMonths(today.slice(0, 7), 24) + '-01', -1);
  M.later = later(M.sched, M.calEnd, plus(addMonths(today.slice(0, 7), LONGEST) + '-01', -1)).map(o => planned(o, kind(o.s)));
  M.kind = kind;
  M.cards = M.sched.filter(s => s.stmt && s.to && s.first).map(s => ({ n: s.to, stmt: s.stmt, due: +s.first.slice(8), est: s.g }));
  M.hist = (raw.hist || []).map(r => ({ m: toIso(r[0]).slice(0, 7), nw: r[17] })).filter(r => r.m && typeof r.nw === 'number');
  M.goals = (raw.funds || []).filter(r => r[0] && num(r[3]) && M.acct[r[2]] && num(r[3]) !== M.yearTarget).map(r => ({ n: str(r[0]), a: str(r[2]), g: num(r[3]), d: toIso(r[4]) }));
  M.wants = (raw.wants || []).filter(r => r[1] && num(r[2]) && !/bought|done|cancel/i.test(r[3])).map(r => ({ n: str(r[1]).trim(), g: num(r[2]) }));
  M.policies = (raw.pol || []).filter(r => r[0] && r[0] !== 'Policy').map(r => ({ n: str(r[0]), cover: num(r[5]), prem: num(r[8]), from: str(r[9]), next: toIso(r[10]),
    ins: str(r[1]), type: str(r[2]), who: str(r[3]), no: str(r[4]), pay: num(r[6]), f: str(r[7]), flag: str(r[12]), end: toIso(r[13]), cash: num(r[14]), paid: num(r[15]), ben: str(r[16]).trim(), start: toIso(r[17]), note: str(r[18]).trim() }));
  const sc = (raw.credit || []).filter(r => typeof r[2] === 'number').reduce((a, r) => a && num(a[0]) > num(r[0]) ? a : r, null);
  M.score = sc ? { v: sc[2], d: toIso(sc[0]) } : null;
  M.creditUser = str((raw.credit || []).findLast(r => r[1])?.[1]);
  const seen = {}, since = plus(today, -60);
  for (const r of recent) {
    if (r.d < since) break;
    if (r.t === 'Expense' && r.s && !r.p && r.g > 0 && M.acct[r.a]) { const q = seen[key(r.s)] ??= { s: r.s, c: r.c, a: r.a, k: 0 }; q.k++; }
  }
  M.quick = Object.values(seen).filter(q => q.k > 1).sort((a, b) => b.k - a.k).slice(0, 7);
  const yr = plus(today, -365);
  M.first = recent.length ? recent[recent.length - 1].d : today;
  const span = Math.max(30, Math.min(365, days(M.first, today))) / (365 / 12);
  const total = f => M.ledger.reduce((t, r) => t + (r.t === 'Expense' && r.d > yr && r.d <= today && f(r) ? r.g : 0), 0);
  Object.assign(M, everyday(M));
  M.monthly = r2(total(() => true) / span);
  return M;
}

// Scheduled items dated after `from`, through `to`, by the same date rules as the workbook's Register.
// A card's automatic bill counts only its estimate, since nothing has been charged that far ahead.
export const LONGEST = 60; // months
const planned = ({ s, d }, k) => ({ id: s.n + '|' + d + '|' + s.row, row: s.row, d, n: s.n, g: r2(s.t === 'Income' ? s.g : -s.g), type: s.t, w: s.win, late: 0, ...k });
export function later(sched, from, to) {
  const o = [], step = { Weekly: 7, 'Every 2 weeks': 14 }, months = { Monthly: 1, Quarterly: 3, Yearly: 12 };
  for (const s of sched) {
    if (!s.n || !s.first || !s.g) continue;
    const at = i => {
      if (step[s.f]) return plus(s.first, i * step[s.f]);
      const m = addMonths(s.first.slice(0, 7), i * months[s.f]);
      return m + '-' + String(Math.min(+s.first.slice(8), monthDays(m))).padStart(2, '0');
    };
    const stop = s.last && s.last < to ? s.last : to;
    if (s.f === 'Once') { if (s.first > from && s.first <= stop) o.push({ s, d: s.first }); continue; }
    if (step[s.f] || months[s.f]) for (let i = 0, d; (d = at(i)) <= stop; i++) if (d > from) o.push({ s, d });
  }
  return o;
}

// Everyday spending the schedule doesn't already hold, for the "with everyday" view.
// Left out, because the plan has it: items tagged to a live Plan ref, cash spending when cash withdrawals are
// scheduled, and cards whose bill has an estimate. Accounts outside the pool never touch it.
// everyday = a typical month (the median of the last 12 full ones, so one big purchase doesn't skew it).
// byCard = the part charged to each card with an automatic bill, going by the last 90 days.
export function everyday(M) {
  const live = new Set(M.sched.filter(s => s.n && (s.g || s.stmt) && (s.f === 'Once' ? s.first >= M.today : !s.last || s.last >= M.today)).map(s => key(s.n)));
  const drawn = M.sched.some(s => s.g && /withdraw/i.test(s.n) && live.has(key(s.n))), card = Object.fromEntries(M.cards.map(c => [c.n, c]));
  const counts = r => {
    const a = M.acct[r.a];
    if (r.t !== 'Expense' || !a || r.d > M.today || !/grocer|food|eating|misc|subscr/i.test(r.c) || live.has(key(r.p))) return false;
    return a.cls === 'Card' ? !card[a.n]?.est : a.pool && !(drawn && a.group === 'Cash');
  };
  const l = M.ledger.filter(counts), ym = M.today.slice(0, 7), sums = {};
  for (const r of l) sums[r.d.slice(0, 7)] = (sums[r.d.slice(0, 7)] || 0) + r.g;
  const v = Array.from({ length: 12 }, (_, i) => addMonths(ym, -1 - i)).filter(m => m > M.first.slice(0, 7)).map(m => sums[m] || 0).sort((a, b) => a - b), n = v.length;
  const typical = n ? (v[Math.floor((n - 1) / 2)] + v[Math.ceil((n - 1) / 2)]) / 2 : sums[ym] || 0, month = Math.max(0, Math.round(typical / 100) * 100);
  const from = {}, since = plus(M.today, -90);
  for (const r of l) if (r.d > since) { const k = card[r.a] ? r.a : ''; from[k] = (from[k] || 0) + r.g; }
  for (const k in from) from[k] = Math.max(0, from[k]);
  const all = Object.values(from).reduce((t, x) => t + x, 0), byCard = {};
  for (const k in from) if (k && from[k]) byCard[k] = month * from[k] / all;
  return { everyday: month, byCard, cashPlanned: drawn };
}

// Budgets are learned from the last 6 full months unless one was set by hand. A row in Budget Log counts as set
// by hand from this date on; the ones before it are the typed budgets that learning replaced.
const LEARN_SINCE = '2026-12-31';
export const AUTO_NOTE = 'Automatic: learned in the app';
const byHand = (d, note) => d >= LEARN_SINCE && !/^automatic/i.test(str(note));

// What a category usually takes in a month, from its spending in the months before `ym` (oldest first in `v`).
// Spent on in most of those months: the middle month, so one unusually big month doesn't raise the budget.
// Spent on now and then: the average, which sets a little aside each month.
// null = the Ledger has no full month before `ym` to learn from.
export function learn(cat, c, ym, first, n = 6) {
  const v = Array.from({ length: n }, (_, i) => addMonths(ym, i - n)).filter(m => m > first.slice(0, 7)).map(m => ({ m, g: cat(c, m) }));
  if (!v.length) return null;
  const s = v.map(x => x.g).sort((a, b) => a - b), k = s.length, usual = s.filter(x => x > 0).length > k / 2;
  const g = usual ? (s[Math.floor((k - 1) / 2)] + s[Math.ceil((k - 1) / 2)]) / 2 : s.reduce((t, x) => t + x, 0) / k;
  return { v, usual, g: Math.max(0, Math.ceil(r2(g) / 10) * 10) };
}

// Unpaid scheduled items that an entry on this date could settle through its Plan ref, nearest first.
// Card bills aren't here: they are settled by transfers to the card.
export const fits = (evs, d) => evs.filter(e => !e.op && e.k !== 'card' && days(d, e.d) <= e.w && days(e.d, d) <= e.late).sort((x, y) => Math.abs(days(d, x.d)) - Math.abs(days(d, y.d)));

// The due date of the bill that a card charge lands on
export function billDue(M, card, d) {
  const c = M.cards.find(x => x.n === card);
  if (!c) return '';
  const at = (ym, n) => ym + '-' + String(Math.min(n, monthDays(ym))).padStart(2, '0');
  let ym = d.slice(0, 7), s = at(ym, c.stmt);
  if (s < d) { ym = addMonths(ym, 1); s = at(ym, c.stmt); }
  let due = at(ym, c.due);
  if (due <= s) due = at(addMonths(ym, 1), c.due);
  return due;
}

// Workbook numbers plus entries that haven't come back from the workbook yet
export function calc(M, queue) {
  const b = Object.fromEntries(M.accounts.map(a => [a.n, a.bal]));
  const policies = [...M.policies]; let score = M.score;
  const ym = M.today.slice(0, 7), rows = [], budget = { ...M.budget }, budgetNext = { ...M.budgetNext }, hand = new Set(M.hand), handNext = new Set(M.handNext), learned = {}, cats = {}, over = {}, extra = [], done = new Set();
  let events = M.events, ahead = M.later;
  const plan = (r, k, op) => { for (const o of later([{ f: 'Once', t: 'Expense', first: r.d, last: '', row: 0, win: 30, ...r }], plus(M.today, -1), plus(addMonths(ym, LONGEST) + '-01', -1))) (o.d > M.calEnd ? far : extra).push({ ...planned(o, k), id: op.id + '|' + o.d, op: op.id }); }, far = [];
  const inc = {}, exp = {};
  const add = (r, k = 1) => {
    if (r.d <= M.today) for (const [n, v] of effects(r)) if (n in b && r.d > (M.acct[n].open || '')) b[n] = r2(b[n] + k * v);
    const m = r.d.slice(0, 7);
    if (r.t === 'Income') inc[m] = (inc[m] || 0) + k * r.g;
    if (r.t === 'Expense') { exp[m] = (exp[m] || 0) + k * r.g; const c = cats[r.c] ??= {}; c[m] = (c[m] || 0) + k * r.g; }
  };
  for (const op of queue) {
    if (op.kind === 'log') op.rows.forEach((r, i) => { add(r); rows.push({ ...r, op: op.id, state: op.state, id: op.id + '.' + i }); if (r.ev) done.add(r.ev); });
    if (op.kind === 'edit' && op.state !== 'stuck') {
      // shown only while the row still holds what was edited; if rows moved, the change isn't drawn over another entry
      const now = over[op.row] || M.byRow.get(op.row);
      if (now && !differs(now, op.was).length) {
        add(op.was, -1); add(op.to); over[op.row] = { ...op.to, state: op.state };
        if (op.to.p && op.to.p !== op.was.p) { const e = fits(M.events, op.to.d).find(e => e.n === op.to.p && !done.has(e.id)); if (e) done.add(e.id); }
      }
    }
    if (op.kind === 'bill') plan(op.r, { k: op.r.t === 'Income' ? 'inc' : 'exp', a: op.r.a, c: op.r.c, to: '', i: 0 }, op);
    if (op.kind === 'sched' && op.state !== 'stuck') {
      const { last, g, first } = op.set, s = M.sched.find(s => s.row === op.slot);
      const turn = l => l.filter(e => e.row !== op.slot || !last || e.d <= last).map(e => e.row !== op.slot ? e : { ...e, g: g === undefined ? e.g : Math.sign(e.g) * g, d: first || e.d });
      events = turn(events); ahead = turn(ahead);
      if (op.add && s) plan(op.add, M.kind(s), op);
    }
    if (op.kind === 'pol') policies.push({ n: op.r.n, cover: op.r.cover, prem: r2(op.r.prem * (PER_YEAR[op.r.f] || 0)), from: op.r.a, next: op.r.start > M.today ? op.r.start : '', op: op.id,
      ins: op.r.ins, type: op.r.type, who: op.r.who, no: op.r.no, pay: op.r.prem, f: op.r.f, flag: '', end: op.r.end, cash: 0, paid: 0, ben: op.r.ben, start: op.r.start, note: op.r.note });
    if (op.kind === 'score' && (!score || op.d >= score.d)) score = { v: op.v, d: op.d };
    if (op.kind === 'bud') { const now = op.d <= ym + '-01', put = s => op.auto ? s.delete(op.c) : s.add(op.c); budgetNext[op.c] = op.g; put(handNext); if (now) { budget[op.c] = op.g; put(hand); } }
  }
  const cat = (c, m) => r2((M.byCat['Expense|' + c]?.[m] || 0) + (cats[c]?.[m] || 0));
  for (const c of new Set([...M.expCats, ...Object.keys(M.byCat).filter(k => k.startsWith('Expense|')).map(k => k.slice(8))])) {
    const l = c && learn(cat, c, ym, M.first); if (!l) continue;
    learned[c] = l; if (!hand.has(c)) budget[c] = l.g; if (!handNext.has(c)) budgetNext[c] = l.g;
  }
  const pool = r2(M.accounts.reduce((s, a) => s + (a.pool ? b[a.n] : 0), 0));
  let p = pool;
  const evs = events.concat(extra).filter(e => e.g).filter(e => !done.has(e.id)).sort((x, y) => x.d < y.d ? -1 : x.d > y.d ? 1 : (y.g > 0) - (x.g > 0)).map(e => ({ ...e, after: p = r2(p + e.g) }));
  // The same list carried on past the workbook's Calendar, for the longer forecasts
  const all = evs.concat(ahead.concat(far).filter(e => e.g).sort((x, y) => x.d < y.d ? -1 : x.d > y.d ? 1 : (y.g > 0) - (x.g > 0)).map(e => ({ ...e, after: p = r2(p + e.g) })));
  return {
    all, policies, score,
    b, rows, over, budget, budgetNext, hand, handNext, learned, evs, pool, ym,
    nw: r2(M.accounts.reduce((s, a) => s + (a.cls === 'Ext' ? 0 : b[a.n]), 0)),
    inc: m => r2((M.inc[m] || 0) + (inc[m] || 0)),
    exp: m => r2((M.exp[m] || 0) + (exp[m] || 0)),
    cat,
  };
}

export const PER_YEAR = { Monthly: 12, Quarterly: 4, 'Semi-annual': 2, Annual: 1, Single: 0 };
export const POLICY_TYPES = ['Term life', 'Whole life', 'VUL / investment-linked', 'Accident', 'Health / HMO', 'Critical illness', 'Credit life', 'Property / fire', 'Vehicle', 'Pre-need / education', 'Other'];

// The planned pool as stretches of days with the same balance, today through the end of the forecast.
// Every screen that names a lowest point uses this list, so they can't disagree.
export function stretches(M, cur, n = 16) {
  const end = plus(addMonths(M.today.slice(0, 7), n) + '-01', -1), o = [{ d: M.today, bal: cur.pool }];
  for (const e of cur.all || cur.evs) {
    if (e.d > end) break;
    const d = e.d < M.today ? M.today : e.d, l = o[o.length - 1];
    if (l.d === d) l.bal = e.after; else o.push({ d, bal: e.after });
  }
  o.forEach((x, i) => x.to = o[i + 1] ? plus(o[i + 1].d, -1) : end);
  return o;
}
export const tightest = st => st.reduce((a, x) => x.bal < a.bal ? x : a);
// Each run of days under the floor: first day, last day, and its lowest point
export function dips(st, floor) {
  const o = []; let run = null;
  for (const x of st) {
    if (x.bal >= floor) { run = null; continue; }
    if (!run) o.push(run = { from: x.d, low: x.bal, on: x.d });
    run.to = x.to; if (x.bal < run.low) { run.low = x.bal; run.on = x.d; }
  }
  return o;
}
// The most that can be spent every day, starting today, without the planned pool going under the floor.
// `spent` is what already went out today on things that weren't planned; it counts against today's share.
export function safe(st, today, floor, spent = 0) {
  let best = null;
  for (const x of st) { const v = (x.bal + spent - floor) / (days(today, x.to) + 1); if (!best || v < best.v) best = { v, x }; }
  return { day: Math.max(0, best.v), left: Math.floor(Math.max(0, best.v - Math.max(0, spent)) + 1e-9), by: best.x };
}

// The same list with everyday spending taken out, one line per day from today. Spending from the bank leaves the
// pool that day. Card spending leaves when that card's bill is due, so it isn't counted before then.
export function realistic(M, st) {
  const per = 365 / 12, cards = Object.entries(M.byCard), bank = (M.everyday - cards.reduce((t, x) => t + x[1], 0)) / per, due = {}, o = [];
  let gone = 0, d = M.today;
  for (const x of st) for (; d <= x.to; d = plus(d, 1)) {
    if (d > M.today) {
      gone += bank + (due[d] || 0);
      for (const [n, v] of cards) { const b = billDue(M, n, d); if (b > d) due[b] = (due[b] || 0) + v / per; else gone += v / per; }
    }
    o.push({ d, to: d, bal: r2(x.bal - gone), gone });
  }
  return o;
}

// Month-end projection, 16 months unless asked for more, from the same day-by-day list as the workbook's Calendar
export function forecast(M, cur, n = 16) {
  const ym = M.today.slice(0, 7), out = [], ends = {};
  for (const x of realistic(M, stretches(M, cur, n))) { const m = x.d.slice(0, 7), e = ends[m]; ends[m] = { gone: x.gone, bal: x.bal, low: e && e.low <= x.bal ? e.low : x.bal, lowD: e && e.low <= x.bal ? e.lowD : x.d }; }
  let p = cur.pool, gone = 0;
  for (let i = 0; i < n; i++) {
    const m = addMonths(ym, i), l = cur.all.filter(e => i ? e.d.slice(0, 7) === m : e.d.slice(0, 7) <= m), o = { m, open: p, low: p, lowD: i ? m + '-01' : M.today, inc: 0, bills: 0, saves: 0 };
    for (const e of l) {
      p = r2(p + e.g); if (p < o.low) { o.low = p; o.lowD = e.d < M.today ? M.today : e.d; }
      if (e.g > 0) o.inc += e.g; else if (e.type === 'Expense') o.bills -= e.g; else o.saves -= e.g;
    }
    out.push({ ...o, inc: r2(o.inc), bills: r2(o.bills), saves: r2(o.saves), close: p, ev: r2(ends[m].gone - gone), day: ends[m].bal, dayLow: ends[m].low, dayLowD: ends[m].lowD });
    gone = ends[m].gone;
  }
  return out;
}

// Bills due in the last `back` days with no Ledger entry carrying their Plan ref, paid early or late. The workbook drops
// these from its Calendar once the date passes. Card bills stay there until paid, so they aren't checked here.
export function missed(M, rows, back = 7) {
  const paid = {}; for (const r of rows) if (r.p) (paid[key(r.p)] ??= []).push(r.d);
  return later(M.sched.filter(s => s.t !== 'Income' && !s.stmt), plus(M.today, -back - 1), plus(M.today, -1))
    .filter(({ s, d }) => !(paid[key(s.n)] || []).some(x => x >= plus(d, -s.win) && x <= M.today))
    .map(({ s, d }) => ({ ...planned({ s, d }, M.kind(s)) })).sort((a, b) => a.d < b.d ? 1 : -1);
}

// What another device may have saved over. `done` holds this device's saves; each is looked for in every fresh copy
// until it has been there for a minute. Returns the rows to send again and the ones a person should look at.
export function lost(M, done, now) {
  const again = [], ask = [], eq = (x, y) => x && y && !differs(x, { ...y, note: x.note }).length;
  const open = done.filter(r => !r.ok), mine = new Set(open.filter(r => r.op.kind === 'log').flatMap(r => r.op.rows.filter((x, i) => eq(x, M.byRow.get(r.op.row + i))).map(x => r.op.row + r.op.rows.indexOf(x))));
  for (const r of open) {
    const o = r.op, old = now - r.at > 6e5, last = now - r.at > 6e4; let gone = false;
    if (o.kind === 'log') o.rows.forEach((x, i) => {
      const got = M.byRow.get(o.row + i); if (eq(x, got)) return;
      // rows can move when the workbook is sorted, so look for one more copy than there was before the save
      const l = M.ledger.filter(y => !mine.has(y.row) && eq(x, y)); if (l.length > (r.had?.[i] || 0)) { mine.add(l.at(-1).row); return; }
      gone = true; (!old && got && differs(x, { ...got, note: x.note }).length > 3 ? again : ask).push({ kind: 'log', rows: [x] });
    });
    const add = o.kind === 'bill' ? { ...o.r, first: o.r.first || o.r.d } : o.kind === 'sched' ? o.add : null;
    if (add && !M.sched.some(s => s.n === add.n && s.first === add.first && Math.abs(s.g - add.g) < .005)) { gone = true; ask.push(o); }
    if (gone || last || !/^(log|bill|sched)$/.test(o.kind)) r.ok = true;
  }
  return { again, ask };
}

// Rows for paying or receiving a scheduled item, per the workbook's logging rules
export function planRows(e, d, g, a, i) {
  const m = { d, t: '', c: '', s: e.n.trim(), a, to: '', g, p: e.n, ev: e.id };
  if (e.k === 'inc') return [{ ...m, t: 'Income', c: e.c }];
  if (e.k === 'draw') return [{ ...m, t: 'Loan', to: e.to }];
  if (e.k === 'exp') return [{ ...m, t: 'Expense', c: e.c }];
  if (e.k === 'move') return [{ ...m, t: e.t || 'Transfer', to: e.to }];
  if (e.k === 'loan' && i > 0) return [
    { ...m, t: 'Expense', c: e.c, s: 'Interest: ' + e.to, g: i },
    ...(g > i ? [{ ...m, t: 'Transfer', to: e.to, s: 'Principal: ' + e.to, g: r2(g - i), p: '' }] : []),
  ];
  return [{ ...m, t: 'Transfer', to: e.to }];
}
