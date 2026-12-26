# DAS – Darts Auto Scoring

Pick up your phone and play darts. DAS is a phone web app (PWA): players tap in their darts and it does the maths, calls and stats. Camera scoring is in further development (admins only for now).

## What's in the beta

- **Friendly**: two players, one board, one phone.
- **Play a bot**: ten levels from pub league to world class. Their darts land on a drawn board and get called.
- **Practice**: solo 501 and checkout practice.
- **Games**: 501, 301 and 101. Online play is shown as "coming soon".
- **Automatic calibration**: point the phone at the board. DAS finds it, rings it green and dings when locked in. If it can't, it buzzes and you tap four points instead.
- **End of every game**: match stats, a heatmap of every dart, a scoring graph, a beta review (rating out of 10, accuracy out of 10, comments) and wrong-dart reports with a picture.
- **Highlight reels**: 180s, 100+ finishes and nine-darters are clipped with an animated DAS outro, ready to share.
- **Admin** (admins only): downloads, darts thrown, revenue, accuracy, registrations, a one-line user list (name, username, location, email, average, highest checkout, referrals), beta reviews and accuracy reports.
- Everyone in beta is on **DAS Free**. **DAS Plus** (£4.99 a month or £39.99 a year) is shown as coming soon.

## Files

- `index.html` – the whole app
- `manifest.webmanifest`, `sw.js` – install-to-home-screen and offline support
- `das-*.png/jpg`, `icon-*.png`, `apple-touch-icon.png` – logos, icons and backgrounds
- `supabase/das-update.sql` – one-off database update (run once in Supabase → SQL editor)

## Deploy on GitHub Pages

1. Create a new repository (for example `das`) and upload everything in this folder to it.
2. Repository **Settings → Pages**: Source "Deploy from a branch", branch `main`, folder `/ (root)`. Save.
3. The site appears at `https://<your-github-name>.github.io/<repo-name>/` after a minute or two.
4. In Supabase (darts project) → **Authentication → URL Configuration**: add the new address to **Redirect URLs** (and set it as the Site URL), so sign-up and password-reset emails link to the new site.
5. In Supabase → **SQL editor**, run `supabase/das-update.sql` once.

## Referrals

Each player's invite link is `https://<site>/?ref=<their username>`. It's on their Profile page.

## Camera scoring is off for players

`CAM_BETA` in `index.html` is `false`: everyone scores by hand and the camera only runs inside Admin testing. Set it to `true` to give camera scoring back to everyone.

## Admin testing

There is no separate test site any more. Admins see **Admin testing** on the Home page. It starts a camera 501 against a bot with the newest features switched on (straight onto the live board, which lines itself up with a green ring that fills, then the caller says Game on; no lines on the board during play; board-first screen, automatic-only calibration, tips read without the inward pull, alignment safeguards, 1080p). Games started any other way run exactly as players have them.

New features ship in `index.html` behind `window.DAS_TEST`, which is only true for a game started from Admin testing by an admin (`syncTest()`). When a feature is approved, remove its gate.

`/test/` now just redirects to the main app. `tools/make-test.py` is kept for reference only.
