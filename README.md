# Ducao Holdings

A household finance app for the iPhone Home Screen and for a computer's browser, at the same address. It reads and writes one Google Sheet that you own. There is no server and no build step: GitHub Pages serves these files as they are.

**This repository is public. Never commit real figures, account details, the workbook link or an exported copy of the workbook.** `sample.js` holds a made-up household for the demo and the tests.

First-time setup is in [SETUP.md](SETUP.md).

## How it works

| File | Job |
|---|---|
| `model.js` | Turns raw workbook ranges into balances, bills, forecast and budgets. No network. |
| `sheets.js` | Google sign-in and every Sheets API call |
| `app.js`, `app.css`, `icons.js`, `index.html` | The screens |
| `desk.css` | The computer layout, loaded from 1000px wide. Its code is the "desktop layout" part of `app.js`. |
| `link.js` | Always-on sync: the Apps Script the owner deploys, and its link |
| `store.js` | Storage on the phone: last copy of the data, unsent entries, the Google pass |
| `versions.js` | Version number and what changed in each |
| `sw.js` | Lets the app open offline |
| `sample.js` | Made-up data in the workbook's layout |

- The workbook is the master copy. Each sync reads it fresh, so edits made in the sheet always win.
- Until "Save entries to the workbook" is on, the app asks Google for read-only access.
- An entry waits 6 seconds (so Undo works), then goes in the first blank Ledger row, columns A to I only. The app reads the row back to check it.
- The target row is saved on the phone before writing. If the reply is lost, the retry looks at that row first, so an entry isn't added twice. If the row holds something else, the app stops and asks.
- Editing an entry writes only the cells that changed. The app reads the row first, and if it no longer holds what was on screen (edited, sorted or moved), nothing is written and the app asks for a check. A new date keeps the original one in Notes.
- Ledger rows are never deleted. "Zero it out" sets the amount to 0 and keeps the old amount in Notes.
- The Google pass lasts about an hour. When it runs low and nothing is open or being typed, the app goes to Google and straight back (`prompt=none`) for a new one. If Google shows a page instead, it stops trying after two goes, until the next sign-in by hand.
- Every screen that names a lowest point uses `stretches` in `model.js`.
- The With everyday figures are an estimate (`everyday` and `realistic` in `model.js`) and never change the scheduled ones. Home and Safe to spend use the scheduled ones only.
- With always-on sync, requests go to an Apps Script web app in the owner's account instead of the Sheets API. It runs as the owner and is open to anyone who has its 256-bit key, so the link is as good as the workbook. It writes only to the five tabs the app writes to and refuses the login tabs. The key is made on the device and kept in its browser storage. If the app starts writing to another tab, the script needs updating too.
- Budgets are learned: `learn()` in model.js takes each category's last 6 full months from the Ledger (the middle month, or the average for things bought in half the months or fewer). A Budget Log row dated from `LEARN_SINCE` on is a hand-set budget and wins, unless its note starts with "Automatic". The workbook's own Budget tab doesn't know about learned amounts.
- Forecasts up to 5 years: the workbook's Calendar is used through `ForecastEnd`; after that `later()` in model.js repeats the schedule by the Register's date rules. Card bills that far out count only their estimate.
- Two devices can pick the same blank row if they save within a second or two of each other. The app keeps a list of its own saves (`done`), looks for each in the next fresh copies until it has been there for a minute (`lost()` in model.js), and sends an overwritten entry again. If it can't tell an overwrite from an edit, it asks.
- Changing a repeating item's amount ends its Scheduled row the day before and adds a row with the same name from the new date, in one request.
- A new policy writes only the yellow cells of the Policies tab. A new credit score adds a row to Credit Log, columns A to C.
- The pass stays on the phone. The Face ID lock hides the screen; it doesn't encrypt the stored copy.
- A push to `main` reaches phones by itself. The open app checks every 3 minutes and each time it comes to the front, then reloads only when nothing is open, being typed or being sent.
- Every site under the same `github.io` address shares browser storage, so don't host code you don't trust there.

## The workbook layout it expects

The ranges are listed at the top of `model.js`. Inserting columns or moving rows in those tabs means updating them there.

## Versions

Every release gets a number and an entry in `versions.js`, which makes `CHANGELOG.md`. To release: add an entry at the top of `versions.js`, run `npm run changelog`, then the tests, and push to `main`. The app shows the same list in More > Settings. Fill in the commit ID with the next release.

To go back, publish the old code as a new version, so nothing is lost from the history:

1. Send any entries waiting on the phone first. An older version may not understand newer ones.
2. `git rm -rq . && git checkout <commit> -- .` with the commit from the changelog, then `git checkout HEAD -- versions.js CHANGELOG.md README.md package.json tests/version.test.mjs`.
3. Add an entry to `versions.js` that says what was restored. If the old code is from before 1.8, it has no What changed page, and `versions.js` isn't used by the app. Run `npm run changelog` and the tests, then push.

Going back changes the app only. Entries already written to the workbook stay; use the workbook's own version history for those. Versions before 1.3 don't update themselves, so keep `sw.js` and the "new versions" part of `app.js` if you go back that far.

## Tests

`npm test` (Node 22 or later, nothing to install). Run it before pushing: a push to `main` goes live.

The Geist font is under the SIL Open Font License, in `fonts/LICENSE.txt`.
