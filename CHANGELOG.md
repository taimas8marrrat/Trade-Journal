# Changelog

## Unreleased

- Intro presentation on first launch and after "Delete all data": Traiderka vs Excel and Notion, benefits, honest limits, tagline "Trade the plan. Track the truth."
- Theme picker with live previews (dashboard, trade form, analytics), then a guided tour of the main buttons on desktop and phone. Replay it in Settings > General.
- New look for the whole app: Inter font (bundled, works offline), deeper dark theme, faint grid, rounded cards, bolder numbers, pill buttons.
- New Notes screen: topics with a description and a feed of short dated entries, optional photos, pin, archive, search and delete with undo.
- Topics can be linked to setups, and trades can be tagged with topics in the trade form (under More). Topics linked to the chosen setup are suggested in the form.
- Prop accounts: Correct balance. The difference is saved in the account history and counts in the balance, profit target and daily and total drawdown.
- Broker accounts: corrections have a type (deposit, withdrawal, fee, balance fix) and show in the account history.
- Risk limit per account ("Risk limit per trade, %"). New trades start with it. Trades above it are never blocked: the trade form shows a yellow warning above the limit and a red one above 1.5x the limit, and also warns at 2x your average risk of the previous trades.
- Journal and trade card: "Risk up" (yellow) and "High risk" (red) badges.

## 1.0.0 - 2026-12-14

First public release as an installable app (PWA).

- Renamed to Traiderka. Data from the earlier "trade-journal" database is copied over once, the old copy stays untouched.
- Data is stored in your browser (IndexedDB), with sync between open tabs and a request for persistent storage.
- Installable on Windows, macOS, Android and iPhone from GitHub Pages; works offline.
- Strict number parsing in forms and imports (no silent misreads such as 100,000 or 10k).
- Import and export hardening: size limit, rejected wrong-side or zero-distance stop losses, warning before settings are replaced.
- New buttons: delete one account, delete all data.
- Backup reminder on the dashboard after 30 days without an export.
- Loading watchdog with Reload and Repair buttons if the app fails to start.
- Phone layout fixes: 44 px touch targets, one Backtest switch, readable dark theme.
- Content Security Policy and clickjacking guard.
- README: not financial advice, provided as is (English and Russian).
