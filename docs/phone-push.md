# Phone push reminders

A GitHub Actions job runs once a day, checks your WaniKani account, and sends a
push to your phone through [ntfy](https://ntfy.sh) (free, no account needed):

- **Studied today** → "Good job today!"
- **Not yet** → "A little encouragement", with how many reviews are waiting

It runs on GitHub's servers, so it works with the site and your browser closed.

## Setup (about 5 minutes)

1. **Install ntfy** on your phone ([Android](https://play.google.com/store/apps/details?id=io.heckel.ntfy) / [iOS](https://apps.apple.com/app/ntfy/id1625396347)).
2. **Pick a topic name** that nobody could guess, e.g. `wk-` followed by a
   random string. Anyone who knows the name can read the messages, so treat
   it like a password. In the ntfy app, tap **+** and subscribe to it.
3. **Add two repository secrets** at
   *GitHub → this repo → Settings → Secrets and variables → Actions → New repository secret*:
   - `WANIKANI_TOKEN`: a WaniKani API token with no write permissions
   - `NTFY_TOPIC`: the topic name from step 2
4. **Optional: your time zone.** On the same page, under *Variables*, add
   `TIMEZONE` (e.g. `Europe/London`). Default: `America/New_York`.
5. **Test it:** *Actions → Daily phone reminder → Run workflow*. A push should
   arrive within a minute.

## Changing the time

Edit the `cron` line in `.github/workflows/reminder.yml`. Cron times are UTC:
20:00 in New York is `0 1 * * *` in winter (EST) and `0 0 * * *` in summer
(EDT). GitHub sometimes starts scheduled jobs a few minutes late.

## Good to know

- Secrets are encrypted by GitHub and never shown in logs, even on a public repo.
- GitHub pauses scheduled workflows in repos with no commits for 60 days; it
  emails you first, and one click re-enables it.
- Until both secrets are set, the job does nothing and still passes.
- Streak milestones are only celebrated in the web app for now.
