// Made-up household in the same layout as the workbook, for trying the app and for tests.
import { toSerial, plus, addMonths, monthDays, RANGES, r2, effects } from './model.js';

export function sample(today) {
  let seed = 7; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647, pick = a => a[Math.floor(rnd() * a.length)];
  const S = toSerial, ym = today.slice(0, 7), on = (m, d) => m + '-' + String(Math.min(d, monthDays(m))).padStart(2, '0');
  const open = on(addMonths(ym, -13), 28);
  const ACC = [ // name, class, group, opening, pool, limit, rate, due, last payment
    ['Main Bank', 'Cash & Bank', 'Bank', 24000, 'Y'], ['Payroll Bank', 'Cash & Bank', 'Bank', 5000, 'Y'], ['Wallet Cash', 'Cash & Bank', 'Cash', 1500, 'Y'], ['Home Safe - Cash', 'Cash & Bank', 'Cash', 8000, 'N'],
    ['Rainy Day Fund', 'Fund', 'Savings Pocket', 6000, 'N', 60000], ['Beach Trip Fund', 'Fund', 'Travel Fund', 2000, 'N', 30000],
    ['Index Fund', 'Investment', 'Stocks', 18000, 'N'], ['House', 'Non-Current Asset', 'Real Estate', 1500000, 'N'],
    ['Blue Card', 'Liability', 'Credit Line', 0, 'N', 20000, '', 12], ['Home Loan', 'Liability', 'Housing Loan', 900000, 'N', 1000000, .065, 15, S(on(addMonths(ym, 180), 15))], ['Laptop Loan', 'Liability', 'Medium-Term Loan', 24000, 'N', 24000, .12, 20, S(on(addMonths(ym, 9), 20))],
  ];
  const EXP = [['Groceries', 'Essentials', 9000], ['Food or Eating out', 'Lifestyle', 5000], ['Transportation', 'Essentials', 3000], ['Miscellaneous', 'Lifestyle', 0], ['Utilities', 'Essentials', 4500], ['Subscriptions', 'Lifestyle', 1200], ['Health & Medical', 'Essentials', 0], ['Loan Repayment', 'Debt', 9000], ['Credit Line Repayment', 'Debt', 0], ['Insurance', 'Essentials', 0], ['Education', 'Essentials', 0]];
  const INC = ['Paycheck - Alex', 'Paycheck - Sam', 'Refund'];
  const led = [], L = (d, t, c, s, a, to, g, p = '') => { if (d <= today && d > open) led.push({ d, t, c, s, a, to, g: r2(g), p }); };
  for (let k = -12; k <= 0; k++) {
    const m = addMonths(ym, k);
    L(on(m, 5), 'Income', INC[0], 'Pay', 'Payroll Bank', '', 24000, 'Alex payroll (5th)'); L(on(m, 20), 'Income', INC[0], 'Pay', 'Payroll Bank', '', 24000, 'Alex payroll (20th)'); L(on(m, 10), 'Income', INC[1], 'Pay', 'Main Bank', '', 15000, 'Sam payroll');
    L(on(m, 6), 'Transfer', '', 'cash transfer', 'Payroll Bank', 'Main Bank', 22000); L(on(m, 21), 'Transfer', '', 'cash transfer', 'Payroll Bank', 'Main Bank', 22000);
    L(on(m, 7), 'Transfer', '', 'Cash withdrawal', 'Main Bank', 'Wallet Cash', 6000, 'Cash withdrawal');
    L(on(m, 3), 'Expense', 'Utilities', 'Electric bill', 'Main Bank', '', 2600 + rnd() * 900, 'Electric bill'); L(on(m, 8), 'Expense', 'Utilities', 'Internet', 'Main Bank', '', 1499, 'Internet'); L(on(m, 9), 'Expense', 'Subscriptions', 'Streaming', 'Blue Card', '', 549);
    L(on(m, 15), 'Expense', 'Loan Repayment', 'Interest: Home Loan', 'Main Bank', '', 4875, 'Home loan'); L(on(m, 15), 'Transfer', '', 'Principal: Home Loan', 'Main Bank', 'Home Loan', 2625);
    L(on(m, 20), 'Expense', 'Loan Repayment', 'Interest: Laptop Loan', 'Main Bank', '', 180, 'Laptop loan'); L(on(m, 20), 'Transfer', '', 'Principal: Laptop Loan', 'Main Bank', 'Laptop Loan', 970);
    L(on(m, 22), 'Saving', '', 'Beach trip', 'Main Bank', 'Beach Trip Fund', 1500, 'Beach Trip Fund');
    let card = 549; for (let d = 1; d <= 28; d += 2) { L(on(m, d), 'Expense', 'Groceries', pick(['Market', 'Supermarket']), 'Main Bank', '', 350 + rnd() * 500); const g = 180 + rnd() * 320; if (d % 4 === 1) { L(on(m, d), 'Expense', 'Food or Eating out', pick(['Coffee', 'Noodle place', 'Pizza']), 'Blue Card', '', g); card += g; } if (d % 6 === 1) L(on(m, d), 'Expense', 'Transportation', pick(['Bus', 'Taxi']), 'Wallet Cash', '', 60 + rnd() * 240); if (d % 10 === 1) L(on(m, d), 'Expense', 'Miscellaneous', pick(['Haircut', 'Hardware store', 'Gift']), 'Wallet Cash', '', 200 + rnd() * 900); }
    L(on(addMonths(m, 1), 12), 'Transfer', '', 'Blue Card bill', 'Main Bank', 'Blue Card', card);
  }
  led.sort((a, b) => a.d < b.d ? -1 : a.d > b.d ? 1 : 0);
  const bal = Object.fromEntries(ACC.map(a => [a[0], a[1] === 'Liability' ? -a[3] : a[3]])), inc = {}, nws = {};
  const nw = () => Object.values(bal).reduce((s, v) => s + v, 0);
  for (const r of led) { for (const [n, v] of effects(r)) bal[n] = r2(bal[n] + v); nws[r.d.slice(0, 7)] = nw(); }
  const X = m => on(m, 1), next = (n, k = 0) => on(addMonths(ym, k), n);
  const SCH = [ // item, type, category, account, to, amount, day, statement day, last
    ['Alex payroll (5th)', 'Income', INC[0], 'Payroll Bank', '', 24000, 5], ['Alex payroll (20th)', 'Income', INC[0], 'Payroll Bank', '', 24000, 20], ['Sam payroll', 'Income', INC[1], 'Main Bank', '', 15000, 10],
    ['Electric bill', 'Expense', 'Utilities', 'Main Bank', '', 3200, 3], ['Internet', 'Expense', 'Utilities', 'Main Bank', '', 1499, 8], ['Cash withdrawal', 'Expense', 'Miscellaneous', 'Main Bank', '', 6000, 7],
    ['Home loan', 'Expense', 'Loan Repayment', 'Main Bank', '', 7500, 15], ['Laptop loan', 'Expense', 'Loan Repayment', 'Main Bank', '', 1150, 20, 0, on(addMonths(ym, 9), 20)], ['Beach Trip Fund', 'Saving', '', 'Main Bank', 'Beach Trip Fund', 1500, 22], ['Blue Card bill (auto)', 'Expense', 'Credit Line Repayment', 'Main Bank', 'Blue Card', '', 12, 25],
  ];
  const cal = [];
  SCH.forEach((s, i) => { for (let k = 0; k < 24; k++) { const d = next(s[6], k); if (d < today || s[8] && d > s[8] || led.some(r => r.p === s[0] && r.d <= d && r.d > plus(d, -20))) continue; if (s[7]) { const b = r2(-bal[s[4]]); if (b > 0) cal.push([S(d), '', '', s[0], s[1], s[2], '', b, 0, '', s[4], 0, i * 110 + k + 1]); break; } cal.push([S(d), '', '', s[0], s[1], s[2], s[1] === 'Income' ? s[5] : '', s[1] === 'Income' ? '' : s[5], 0, '', s[4], 0, i * 110 + k + 1]); } });
  cal.sort((a, b) => a[0] - b[0] || (b[4] === 'Income') - (a[4] === 'Income'));
  const settings = Array.from({ length: 92 }, () => Array(25).fill(''));
  settings[3][1] = S(today); settings[6][1] = .2; settings[7][1] = 60000;
  ACC.forEach((a, i) => { const r = settings[12 + i]; [a[0], a[1], a[2], a[3], S(open), a[4], a[5] || '', a[6] || '', '', a[7] || '', a[8] || ''].forEach((v, j) => r[j] = v); });
  INC.forEach((c, i) => settings[12 + i][14] = c); EXP.forEach((c, i) => { settings[12 + i][19] = c[0]; settings[12 + i][20] = c[1]; settings[12 + i][21] = c[2]; });
  const raw = {
    asof: [[S(today)]], end: [[S(plus(addMonths(ym, 24) + '-01', -1))]], settings, debts: [], accounts: ACC.map(a => [a[0], a[1], a[3], S(open), bal[a[0]]]),
    ledger: led.map(r => [S(r.d), r.t, r.c, r.s, r.a, r.to, r.g, r.p, '']),
    sched: SCH.map(s => [s[0], s[1], s[2], s[3], s[4], s[5], 'Monthly', S(next(s[6], -13)), s[8] ? S(s[8]) : '', '', '', '', 20, 0, s[7] || '', '']),
    retired: SCH.map(s => [s[0]]), cal, hist: Object.entries(nws).map(([m, v]) => [S(X(m)), +m.slice(0, 4), ...Array(15).fill(''), v]),
    blog: EXP.map(c => [S(open), c[0], c[2], 'Automatic']), funds: [['Rainy day', '', 'Rainy Day Fund', 60000, ''], ['Beach trip', '', 'Beach Trip Fund', 30000, S(on(addMonths(ym, 6), 1))]],
    wants: [[1, 'New laptop', 45000, 'Planned'], [2, 'Weekend trip', 8000, 'Saving for it']],
    pol: [['Policy'], ['Family Life Plan', 'Sample Life Insurance', 'Term life', 'Alex Sample', 'SL-000123', 300000, 1800, 'Annual', 1800, 'Blue Card', S(plus(today, 200)), 200, 'OK', S(plus(today, 199)), '', 1800, 'Sam Sample, 100%\n\nClaims: call the insurer within 30 days.', S(plus(today, -165)), 'Renews by itself each year.']], credit: [],
  };
  return Object.fromEntries(Object.keys(RANGES).map(k => [k, raw[k]]));
}
