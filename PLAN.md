# WaniKani Dashboard — Features & Build Plan

A static React site (GitHub Pages) that reads your WaniKani data with your personal
API token, shows how consistently you studied this week, surfaces your mistakes,
lets you drill them, and nudges you when it's getting late and you haven't done
your reviews.

## Constraints from the WaniKani API (revision 20170710)

These shape the design, so they come first.

| Constraint | Effect on the design |
|---|---|
| **`GET /reviews` is deprecated and returns an empty list.** There is no per-review history. | Weekly review counts and mistakes are **derived locally** by diffing snapshots of `review_statistics` and `assignments` over time. History starts the first time you sync. |
| `assignments.started_at` = when the lesson was completed. | Lessons per day/week are **exact, including the past**. |
| `review_statistics` has cumulative `meaning_incorrect` / `reading_incorrect` / `*_correct` per subject. | Mistakes = increases in the `*_incorrect` counts between syncs. A drop in `srs_stage` on an assignment also marks a failed item. |
| All collections support `updated_after`, `If-Modified-Since` and `ETag`. | Incremental sync is cheap: after the first full download, each sync fetches only what changed. |
| 60 requests/min, pages up to 500 (1,000 for subjects). | One shared API client with a request queue, 429 back-off and pagination. |
| CORS is enabled with `Authorization: Bearer <token>`. | It can be fully static, with no backend. |
| `/summary` gives lessons/reviews available now plus a 24-hour forecast. | Drives the "today" card and the reminder check. |
| A static site has no server to send Web Push. | Reminders are best-effort in the browser, with an optional server-free cron (see Notifications). |

## Feature table

| # | Feature | Description | Data source | Priority |
|---|---|---|---|---|
| **Setup & storage** |||||
| 1 | Token onboarding | Paste a personal API token, validate it via `/user`, and show the username and level. Recommend a token with **no write permissions**. | `/user` | MVP |
| 2 | Local persistence | **localStorage** for settings and token. **IndexedDB** for the subject, assignment and statistics caches and the snapshot log, because subjects alone exceed localStorage's ~5 MB. | — | MVP |
| 3 | Incremental sync | First run does a full download. Later runs use `updated_after` + `If-Modified-Since`. Auto-sync on open and every N minutes, plus a manual "Sync now". | all | MVP |
| 4 | Export / import / reset | Download all local data as JSON, restore it on another device, or wipe everything. | local | v1 |
| **Weekly dashboard** |||||
| 5 | Today card | Reviews pending now, lessons available, whether you've studied today, and the next review time. | `/summary` + log | MVP |
| 6 | Week view | Per-day bars for reviews done, lessons done and mistakes, with a streak counter. Week start day is configurable. | snapshot log, `assignments.started_at` | MVP |
| 7 | Consistency heatmap | Calendar heatmap (GitHub-style) of activity across weeks. | snapshot log | v1 |
| 8 | Goals | Daily review / weekly lesson targets with progress rings. | settings + log | v1 |
| 9 | SRS distribution | Counts per Apprentice / Guru / Master / Enlightened / Burned, and their change over the week. | `assignments` | v1 |
| 10 | Level progress | Current level, time on level, and how many kanji are left to guru. | `/level_progressions`, `assignments` | v1 |
| 11 | Review forecast | Reviews coming due over the next 24 hours. | `/summary` | v1 |
| **Mistakes** |||||
| 12 | This week's mistakes | Items you got wrong, split into meaning and reading, with a count and the day. Filter by type (radical / kanji / vocab) and level. | snapshot diffs | MVP |
| 13 | Leeches | Items with a low `percentage_correct` or repeated misses, ranked. | `review_statistics` | v1 |
| 14 | Item detail | Characters, meanings, readings, mnemonics, component radicals and a link to the WaniKani page. | `/subjects` | MVP |
| **Practice** |||||
| 15 | Mistake drill | Typing quiz on chosen mistakes (meaning in English, reading converted to kana as you type). **Local only: it never submits to WaniKani**, so your real SRS isn't affected. | subjects + local | MVP |
| 16 | Flashcard mode | Self-graded flip cards for quick passes. | same | v1 |
| 17 | Drill history | Track which mistakes you've since drilled correctly, and hide "mastered" ones. | local | v2 |
| **Notifications** |||||
| 18 | In-browser reminder | At a configurable cutoff time, if reviews are pending and you haven't studied today, show a system notification. Works while a tab or the installed app is open. | `/summary` | MVP |
| 19 | Installed-app background check | Installable PWA. On Chrome and Edge, Periodic Background Sync lets the service worker check `/summary` even with no tab open. The browser decides how often it runs, so it's best-effort. | `/summary` | v1 |
| 20 | Reliable phone push (opt-in) | A GitHub Actions cron job in your **own fork** stores your token as a repo secret, checks `/summary`, and sends a push through ntfy.sh (or similar) to your phone. No server to run. | `/summary` | v2 |
| 21 | Reminder settings | Cutoff time(s), days of week, minimum pending reviews, quiet hours, escalating reminders (for example 20:00 and 22:00), and pausing during WaniKani vacation mode. | settings | MVP |
| **General** |||||
| 22 | Settings page | Token, sync interval, week start, timezone, goals, reminder rules, theme (light/dark), and data management. | local | MVP |
| 23 | Offline / PWA | The app shell works offline and shows cached data. | service worker | v1 |

## Tech stack

- **Vite + React + TypeScript** (already scaffolded)
- **Dexie** (IndexedDB): subjects, assignments, statistics, snapshot log
- **dexie-react-hooks** (`useLiveQuery`): the UI reads straight from IndexedDB and re-renders when a sync writes. This replaced TanStack Query, which isn't needed when all reads are local.
- **React Router (HashRouter)**: works on GitHub Pages without 404 tricks
- **Recharts** (or a lightweight alternative): bars, heatmap and rings
- **wanakana**: converts romaji to kana as you type in the drill
- **vite-plugin-pwa**: service worker, manifest, Periodic Background Sync hook
- **Vitest**: unit tests for the sync, diff and reminder logic
- **GitHub Actions → Pages**: `.github/workflows/deploy.yml` (already added)

## How "reviews done" and "mistakes" are derived

1. On every sync, fetch `review_statistics` and `assignments` with `updated_after=<last sync>`.
2. For each changed subject, compare it with the cached copy:
   - `Δ(meaning_correct + meaning_incorrect + reading_correct + reading_incorrect) > 0` → reviewed
   - `Δmeaning_incorrect > 0` or `Δreading_incorrect > 0` → mistake (meaning or reading)
   - `srs_stage` went down → failed review
3. Append an event `{subjectId, at: data_updated_at, kind, deltas}` to the IndexedDB log, then update the cache.
4. All weekly charts are queries over that log. Lessons come straight from `assignments.started_at`.

Caveat: if a subject is reviewed twice between syncs, the deltas merge into one event, so mistake counts stay correct but timestamps are coarse. Frequent background syncs keep this tight.

### The two weeks before tracking started

On the first sync, the app reconstructs the previous 14 days so the dashboard isn't empty:

- Each review statistic's `data_updated_at` is the time of that item's **most recent** review, so every item reviewed in the window gives one reconstructed review.
- Whether that review had a mistake comes from the streaks. A clean review always leaves the current streak at 2 or more, so a streak of 1 or less (with more than one review done) means at least one wrong answer. For an item with exactly one review, all its wrong answers belong to that review, so the count is exact.
- Limits: earlier reviews of the same item in the window can't be recovered, so reconstructed review and mistake counts are **lower bounds**. The dashboard shades those days and marks their numbers with an asterisk. Lessons are exact (`assignments.started_at`).

## Build phases

| Phase | Goal | Done when |
|---|---|---|
| **0. Scaffold** ✅ | Vite + React + TS, Pages workflow, this plan | Site deploys to GitHub Pages |
| **1. API + sync engine** ✅ | Typed API client (queue, 429 back-off, pagination, conditional requests), Dexie schema, full and incremental sync, snapshot diff → event log, with tests | A token loads and caches all data, and a re-sync only fetches changes |
| **2. Onboarding + settings** ✅ | Token screen, settings page in localStorage, routing shell, theme | A new user can connect and configure |
| **3. Dashboard** | Today card, week view, streak, SRS distribution, forecast | The weekly question ("how often did I study?") is answered at a glance |
| **4. Mistakes + item detail** | Mistakes list with filters, leeches, subject detail | You can see what you got wrong this week |
| **5. Practice** | Typing drill + flashcards on selected mistakes | You can drill this week's mistakes end to end |
| **6. Notifications** | Permission flow, reminder rules, in-tab scheduler, PWA + Periodic Background Sync | Reminder fires at the cutoff when work is pending |
| **7. Polish** | Heatmap, goals, export/import, offline, accessibility pass | v1 release |
| **8. Optional push** | `reminder.yml` Actions cron + ntfy, setup docs for forks | Phone push works with no tab open |

## Security notes

- The token lives in localStorage on your device only and is sent only to `api.wanikani.com`.
- Use a read-only token. The app never needs write access, and the drill deliberately doesn't submit reviews.
- For the optional cron reminder, the token goes in a GitHub **Actions secret** in your own fork, never in the code.
