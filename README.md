# WaniKani Dashboard

A static React dashboard for [WaniKani](https://www.wanikani.com/), hosted on GitHub Pages.
It shows how consistently you did reviews and lessons each week, what mistakes you made,
gives you a drill to practice them, and can remind you when it's getting late and your
reviews aren't done.

Everything runs in your browser. Your API token and data stay in local storage on your device.

See **[PLAN.md](PLAN.md)** for the full feature table and build phases.

Want reminders on your phone even with the site closed? See **[docs/phone-push.md](docs/phone-push.md)**.

## Development

```bash
npm install
npm run dev
```

## Deploy

Pushes to `main` build and deploy through `.github/workflows/deploy.yml`.
In the repo settings, set **Settings → Pages → Source** to **GitHub Actions** once.

## Using it

1. In WaniKani, open **Settings → API Tokens** and create a token with no write permissions.
2. Open the site and paste the token.
