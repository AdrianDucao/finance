// Every version, newest first. The app and CHANGELOG.md both come from this list:
// add an entry here, then run `npm run changelog`.
export const VERSIONS = [
  { v: '1.18', d: '2026-12-31', commit: '', what: [
    "Budgets set themselves. Each category's amount is learned from your last 6 full months of spending and updates every month.",
    "One unusually big month doesn't raise a budget. Things you buy only some months get a small amount to set aside each month.",
    "Budget: open a category to see the months behind its amount, set your own amount, or go back to automatic.",
  ] },
  { v: '1.17', d: '2026-12-28', commit: '1741b7b', what: [
    "Home shows what needs attention: bills due within 2 days, bills not marked as paid, and when your pool will go under your floor.",
  ] },
  { v: '1.16', d: '2026-12-28', commit: '65b7487', what: [
    "If two devices save at the same moment and one entry is overwritten, the app notices and sends it again.",
    "Bills > Schedule: change the amount of a repeating bill or income from any date, or stop it.",
    "Add bills and income that repeat, not only one-off bills.",
    "Settings > Saved from this device: what the app changed, with the old values.",
  ] },
  { v: '1.15', d: '2026-12-28', commit: 'cfe325f', what: [
    "Always-on sync tells you when a pasted link is missing its key, and where to copy the right one.",
  ] },
  { v: '1.14', d: '2026-12-28', commit: '0bd5e18', what: [
    "Always-on sync, in Settings: set it up once and the app syncs without signing in to Google again. It works on every device you give the link to.",
    "Forecast: see 2, 3, 4 or 5 years ahead. Past the end of your workbook's plan, the app repeats your schedule at today's amounts.",
  ] },
  { v: '1.13', d: '2026-12-28', commit: '2297285', what: [
    "Insurance policies and Safe to spend today have an arrow, so it's clear they open. Rows stand out more under the mouse on a computer.",
  ] },
  { v: '1.12', d: '2026-12-28', commit: '6015f06', what: [
    "In Safety net, an insurance policy opens to show its details: insurer, policy number, premium, dates, beneficiary, contacts and notes.",
  ] },
  { v: '1.11', d: '2026-12-28', commit: 'e8ecc37', what: [
    "Forecast has a With everyday view beside Scheduled only. It shows the exact tightest day, the days under your floor and every month with everyday spending counted.",
    "The everyday estimate no longer counts things twice. It leaves out cash covered by your scheduled withdrawals and anything tagged to a scheduled item.",
    "Everyday spending on cards now counts when the card's bill is due, not on the day of the purchase.",
    "One unusually big month no longer raises the estimate. The scheduled figures are the same as before.",
  ] },
  { v: '1.10', d: '2026-12-28', commit: '1e1a5cc', what: [
    "Home shows what is safe to spend today without the pool going under your floor. Tap it to see why.",
    "Home and Forecast now give the same tightest point, with its exact date. Home used to look only about 6 weeks ahead.",
    "Forecast lists every stretch of days under your floor, and the lowest day of each month.",
    "Bills can move between months. Past months show the planned items you logged.",
    "Add an entry has Adjustment, up or down, for any account.",
    "Safety net can add an insurance policy and a new credit score.",
    "Syncs and signs in to Google by itself, as long as the browser stays signed in to Google.",
  ] },
  { v: '1.9', d: '2026-12-25', commit: '76d5198', what: [
    "Works on a laptop or desktop computer at the same address, with a sidebar and wider screens. The iPhone layout is the same as before.",
    "On a computer, Bills is a calendar with the pool at the end of each day, and Ledger is a table you can filter by month, category and account.",
    "On a computer, press N to add an entry and / to search the ledger.",
  ] },
  { v: '1.8', d: '2026-12-24', commit: '19d709c', what: [
    "Settings has a What changed page that lists every version.",
    "The message after an update has a What's new button.",
  ] },
  { v: '1.7', d: '2026-12-24', commit: 'e3539b1', what: [
    "Settings shows the app's version, and the message after an update names it.",
    "Added this changelog and steps for going back.",
  ] },
  { v: '1.6', d: '2026-12-24', commit: 'f1dcace', what: [
    "Ledger entries can be edited: tap an entry, then Edit. Every field can change, and the Plan ref comes from the workbook's list.",
    "Only changed cells are written, and only if the row still holds what was on screen. A new date keeps the original in Notes.",
    "Zeroing an entry now uses the same check, on all its fields.",
  ] },
  { v: '1.5', d: '2026-12-23', commit: '195499b', what: [
    "Credit lines show the available credit from the workbook when it is less than the limit minus what is owed.",
  ] },
  { v: '1.4', d: '2026-12-23', commit: '8bfebca', what: [
    "Renamed to Ducao Holdings. The logo stays inside the header on narrow phones.",
  ] },
  { v: '1.3', d: '2026-12-23', commit: '11ee431', what: [
    "The app updates itself after a new version is published.",
  ] },
  { v: '1.2', d: '2026-12-23', commit: '3c334ec', what: [
    "Accounts and Debts list cards with nothing owed, with their limits.",
  ] },
  { v: '1.1', d: '2026-12-23', commit: 'e3acf7b', what: [
    "New name and logo (Ducao Finance), and Copy my setup in Settings.",
  ] },
  { v: '1.0', d: '2026-12-23', commit: 'b8d1be1', what: [
    "First version: Home, Bills, Forecast, Ledger and the other screens, Google sign-in, workbook sync, offline entries and Face ID lock.",
  ] },
];
export const VERSION = VERSIONS[0].v;
export const changelog = () => `# Changelog

Newest first. Times are Manila. The code in brackets is the commit that holds each version. This file is made from \`versions.js\`.
` + VERSIONS.map(x => `
## ${x.v} (${x.d})${x.commit ? ` [\`${x.commit}\`](https://github.com/AdrianDucao/finance/tree/${x.commit})` : ''}
${x.what.map(w => '- ' + w).join('\n')}
`).join('');
