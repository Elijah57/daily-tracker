# AGENTS.md

Context for AI coding agents and for returning to this project after a break.
Keep this file updated as the project changes.

## What this is

A small daily task / habit tracker for the owner **and **friends — one shared
app, everyone logs in with their own account. Flat, matte design. Live at
whatever host the owner deploys to (Vercel or Netlify).

See `README.md` for user-facing setup and deploy docs.

## Stack

- **Backend**: Node (ESM, `"type": "module"`), Express (local/self-host only),
  JWT auth (`jsonwebtoken`) with bcrypt-hashed passwords
  (`bcryptjs`).
- **DB**: libSQL/SQLite via `@libsql/client`. Turso (cloud) when
  `TURSO_DATABASE_URL` is set, else a local file at
  `server/data/daily-tracker.db` (created on first run).
- **Frontend**: React 18 + Vite, React Router (`react-router-dom` v6),
  plain hand-written CSS (no UI lib, no CSS framework).
- **Deploy**: platform-agnostic. One shared router dispatches `API/*`, and each
  platform is a thin adapter:
  - `api/[...slug].js` → Vercel
  - `netlify/functions/api.js` → Netlify
  - `server/src/index.js` → Express/self-host

## Commands

```bash
npm run install:all       # install root + client deps
npm run build             # build frontend into client/dist
npm start                 # serve API + built UI on :4000
npm run dev:server        # backend on :4000 (no reload)
npm run dev:client        # Vite on :5173 proxying /api to :4000
```

**`server/package.json` has its own scripts** (`npm --prefix server run dev`
uses `node --watch`). Neither server script auto-reloads by default.

There is no test suite and no linter configured. Verification = run
`npm run build` and/or start the server and hit `API` endpoints with `curl`.

## How the server is wired

```
HTTP request -> adapter (express/vercel/netlify) -> server/src/lib/router.js -> handlers
```

- `server/src/lib/router.js` — destructures `(method, path, query, body, headers)`,
  splits the path into `/api/<resource>/<id>`, and calls the matching handler from
  `handlers.js`. Every handler returns `{ status, json }`.
- `server/src/lib/handlers.js` — all business logic + auth. `verifyAuth(req)`
  reads the `Authorization: Bearer <jwt>` header; handlers return
  `json(401, ...)` when unauthenticated. Other adapter/handler files never need
  to be touched for a new route — just add it to the router + handlers.
- `server/src/db.js` — exports a `Proxy` so handlers call `db.get/all/run`
  without awaiting init. **Schema is auto-created + auto-migrated in `init()`**
  (`CREATE TABLE IF NOT EXISTS ...` then `ALTER TABLE ... ADD COLUMN` guards).
  There is no separate migration runner — new columns are added via the same
  pattern (see the `weekdays` and `task_title` migrations).
- `server/src/stats.js` — pure helpers: `isoDate`, `addDays`, `computeStreaks`.

## Database schema

- `users` — id, username (unique, lowercase), password (bcrypt), display_name
- `goals` — id, user_id, title, color, start_date, end_date, active
- `tasks` — id, user_id, title, description, time, color, position, active,
  goal_id, **weekdays** (comma-separated 0=Sun..6=Sat; empty/null = every day)
- `completions` — id, task_id, user_id, date, **task_title**, **task_color**
  (snapshots so history survives task deletion), UNIQUE(task_id, date),
  created_at
- `notes` — id, user_id, date, body, UNIQUE(user_id, date)
- `expenses` — id, user_id, date, **amount** (integer *cents*, never floats),
  category, note, created_at

A day counts toward streaks/progress only when **all** active tasks due that
day are completed. Goal tasks count only inside their goal's date range and on
their scheduled weekdays.

## API surface

| Method & path | Purpose |
| --- | --- |
| `POST /api/auth/register` | create account, returns `{token, user}` |
| `POST /api/auth/login` | login, returns `{token, user}` |
| `GET /api/me` | current user |
| `GET/POST /api/tasks` | list today's tasks / create task |
| `PATCH/DELETE /api/tasks/:id` | edit / delete task |
| `GET/POST /api/goals` | list / create goals (nested `tasks`) |
| `PATCH/DELETE /api/goals/:id` | edit / delete goal |
| `GET /api/completions?days=N` | flat `{task_id, date}` rows (max 365) |
| `POST /api/completions` | mark task done `{taskId, date?}` |
| `DELETE /api/completions/:taskId/:date` | unmark |
| `GET /api/history?days=N` | completion log, newest first, includes task title/color snapshot |
| `GET /api/stats` | streaks + analytics (see below) |
| `GET /api/notes` / `PUT /api/notes/:date` | notes |
| `GET/POST /api/expenses` | list (`?days=`/`?from=`/`?to=`) / log an expense |
| `PATCH/DELETE /api/expenses/:id` | edit / delete expense |
| `GET /api/expenses/summary` | today/week/month/all-time totals, last-30 daily, byWeek[12], byMonth[6], byCategory |
| `GET /api/users` | all users |
| `GET /api/friends` | all other users + their `stats` |

`GET /api/stats` returns:
`taskCount, currentStreak, bestStreak, totalCompletions, totalDays,
last30Completions, completionRate, bestDay (0=Sun..6=Sat), weekdayTotals[7],
last30[{date,done,total}], perTask[{id,title,color,total,last}], daily`.

## Frontend layout

- `client/src/main.jsx` — entry, sets up react-router.
- `client/src/App.jsx` — `AuthContext` + routes (`/login`, `/`, `/history`, `/friends`).
  `Protected` redirects logged-out users. New pages go here.
- `client/src/api.js` — tiny fetch wrapper. Prefixes `/api`, attaches the JWT
  from `localStorage`, redirects to `/login` on 401.
- `client/src/utils.js` — date helpers (`todayISO`, `addDaysISO`, `lastNDays`, …).
- `client/src/pages/Dashboard.jsx` — today's tasks, progress, streak calendar,
  note, and the goals modal.
- `client/src/pages/History.jsx` — stats tiles, last-30-day + weekday bar charts,
  top tasks, and the grouped completion log (7/30/90/All filter).
- `client/src/pages/Finance.jsx` — money tracker: quick-add expense form, today/
  week/month/all-time tiles, last-30-day + category + month/week breakdowns, and
  a grouped expense log with edit/delete. Amounts shown in Naira (₦); the client
  converts Naira input to integer cents for the API.
- `client/src/pages/Friends.jsx` — other users' summaries from `/friends`.
- `client/src/components/GoalsManager.jsx` — create/edit goals with recurring
  weekday tasks (Sun–Sat chip picker).
- `client/src/components/Nav.jsx` — brand + Dashboard / History / Notes / Money /
  Friends links.
- `client/src/index.css` — all styling. Design tokens in `:root`; flat/matte
  look; mobile breakpoints at 640px and 380px. Reuse existing classes
  (`.card`, `.stat`, `.btn`, `.btn-ghost`, `.task`, `.dot`, `.calendar`,
  `.modal`, `.pill-btn`, `.chart-bar`, `.top-task`, `.h-list`, …) rather than
  adding new ones.

## Conventions

- ESM everywhere. No semicolon-less code, no TypeScript, no comments unless
  they explain non-obvious behavior (existing code does use a few).
- Dates are always `YYYY-MM-DD` strings. **Timezone gotcha**: several places
  use `new Date(dateStr + 'T00:00:00')` (local), which is consistent throughout
  `handlers.js`/`stats.js` — keep it that way.
- Don't return unsanitized DB rows from handlers. `withGoal()` attaches a
  `goal` object to tasks; `verifyAuth` guards every handler.
- Format date labels with `fmt`/`fmtShort`/`todayLabel` from `utils.js`.

## Known quirks / gotchas

- **Local Express path bug (fixed)**: the Express adapter used
  `req.originalUrl` (which includes the query string) as the router path,
  breaking every query-param route locally. It now uses `req.baseUrl + req.path`
  (query stripped, like the Netlify/Vercel adapters). If query params stop
  working on a route locally, check this.
- Schema migrations run inside `init()` with `.catch(() => {})` swallows — a
  thrown migration only logs silently, so verify column changes manually after
  editing `db.js` against an existing DB.
- `listCompletions` caps `days` at 365; `history` caps results at 2000 rows.
- Netlify function accepts both the modern web-standard `Request` and the
  legacy AWS-style event (see `netlify/functions/api.js`).

## Where the project is now

Branch: **`finance-tracker`** (cut from `minify`; `minify` and `main` also exist).

Most recent work (in order):
1. **Finance / money tracker** (in progress) — `expenses` table + CRUD +
   `GET /api/expenses/summary`, `client/src/pages/Finance.jsx`, Nav "Money" link.
   Amounts stored as integer cents (Naira in the UI).
2. **Mobile-friendliness pass** — compact navbar, 16px+ inputs (iOS zoom fix),
   bigger touch targets, bottom-sheet modal, responsive day-picker/calendar.
3. **Weekday-based recurrence** for goal tasks (`weekdays` column + chip picker).
4. **History page + analytics** — `GET /api/history`, richer
   `GET /api/stats`, Nav "History" link, `client/src/pages/History.jsx`, and the
   Express query-string path fix. Completions now snapshot title/color.

Natural next steps if the owner asks (nothing confirmed): budgets/alerts,
per-category monthly comparisons, exporting expenses to CSV, or a settings page
(JWT secret is still the dev default unless env is set).