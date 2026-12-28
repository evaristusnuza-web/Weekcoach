# Data structure (version 1)

Six tables, exactly as section 14 of the product document, plus `title` on
`plan_blocks` and the usual timestamps.

```
auth.users  (Supabase, not ours)
     id uuid ──────────────┐
                           │ 1:1
                    ┌──────▼──────┐
                    │  profiles   │  id, name, sleep_start, sleep_end, language
                    └──────┬──────┘
                           │ user_id
   ┌───────────────┬───────┴────────┬────────────────┐
   │               │                │                │
┌──▼──────────┐ ┌──▼─────────┐ ┌────▼─────┐          │
│ obligations │ │ activities │ │  goals   │          │
│ title       │ │ title      │ │ week_start│         │
│ days[0..6]  │ │ times_per_week     │              │
│ start_time  │ │ duration_minutes   │              │
│ end_time    │ └────────────────────┘              │
└─────────────┘                                     │
                                       ┌────────────▼───┐
                                       │     tasks      │ goal_id → goals
                                       │ title          │
                                       │ duration_minutes│
                                       └────────────┬───┘
                                                    │ source_id (when type = goal_task)
                                        ┌───────────▼────────┐
                                        │    plan_blocks     │ date, start_time, end_time,
                                        │ type, source_id,   │ status, moved, title
                                        └────────────────────┘
```

## Table notes

| Table         | Fields the app uses                                                                                                                              |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| `profiles`    | `id` (= auth user), `name`, `sleep_start`, `sleep_end`, `language` (`en` / `fr`)                                                                 |
| `obligations` | `title`, `days` (array of 0–6, **0 = Monday**), `start_time`, `end_time` (`HH:MM`, end may pass midnight)                                        |
| `activities`  | `title`, `times_per_week` (1–7), `duration_minutes` (5–1440)                                                                                     |
| `goals`       | `week_start` (Monday date), `title`, `priority` (1, 2, 3) — max 5 per week, enforced by a trigger                                                |
| `tasks`       | `goal_id` (cascade delete), `title`, `duration_minutes`                                                                                          |
| `plan_blocks` | `type` (`obligation` / `goal_task` / `activity`), `source_id`, `title`, `date`, `start_time`, `end_time`, `status` (`planned` / `done`), `moved` |

Two additions beyond the document, both needed in practice:

- **`plan_blocks.title`** — a card still reads well after the goal or duty behind it is
  deleted, and the week screen does not need six joins.
- **`created_at` / `updated_at`** — sorting and simple debugging.

## Why times are text, not `time`

`start_time`/`end_time` are `HH:MM` strings validated by a check constraint.

- No timezone surprises: a duty at `08:00` is 08:00 wherever the user is.
- "End is after start; a night activity can pass midnight" is expressible: `22:00` → `01:00`
  means three hours. `durationMinutes()` in `src/lib/time.ts` is the single place that rule lives.
- `date` is a real `date` column, so a week is simply seven `date` values starting at Monday.

## Week identity

A week is identified by its Monday (`goals.week_start`, and the seven dates a plan is built
for). `mondayOf()` puts any date onto its Monday. Duties and activities are _recurring_ —
they carry over automatically, as the user journey in section 12 asks. Goals belong to one
week, so "start next week" simply shows the next Monday with no goals yet.

## Security rules

- **Row Level Security is enabled on all six tables**, with a policy per command
  (`select`, `insert`, `update`, `delete`) using `auth.uid() = user_id`
  (for `profiles`: `auth.uid() = id`).
- The browser holds only the **publishable / anon key**. There is no service-role key in
  this repository, and version 1 has no server code that would need one.
- `delete_my_account()` is `security definer` and only ever touches `auth.uid()` rows.
- Signed-out visitors get `revoke all ... from anon`.

## Stored on the device, not in the database

- **Coach switches** → `localStorage` `weekcoach.coach` (`{ suggestions, askTiming }`).
- **Protected rules** → inside `weekcoach.rules` as `protect` (`{ evening, morning, dayOff,
maxItems, peak }`), each window clamped and validated by `saneProtect()` in
  `src/lib/rules.ts`. They are preferences, not data, so they stay on the device.
- **The AI profile** → `localStorage` `weekcoach.ai.<user id>`, read back through
  `saneProfile()`. It holds a life role, one sentence, and up to 40 short facts. A fact is a
  translation key plus numbers plus an on/off switch — never invented prose — so every one of
  them can be checked, switched off, or forgotten. Nothing is uploaded.
- **Day ratings** → `localStorage` `weekcoach.ratings.<user id>` (`{ "2026-12-21": 4 }`).
  A feeling, not a record: device-only, and included in **Export** because it is your data.
- **Daily reminder** → `localStorage` `weekcoach.reminder` (`{ on, at, lastFired, asked }`).
  The app never asks the browser for notification permission until you press the switch.
- **Which period the goals screen opens on** → `localStorage` `weekcoach.period`.
- **Measured timings** → `localStorage` `weekcoach.actual.<user id>`: `{ blockId: minutes }`,
  answered on Today after ticking. Included in the JSON export as `data.actual_minutes`, and
  cleared by _Forget what the coach learned_ and by deleting the account. The coach learns a
  per-type factor from at least two answers.

- **Theme** → `localStorage` `weekcoach.theme`.
- **Language** → `localStorage` `weekcoach.language`, and also `profiles.language` when signed in.
- **Planning rules** (gap between items, free minutes a day) → `localStorage`
  `weekcoach.rules`, clamped to 0–120 and 0–360 minutes. They change how the planner
  behaves, but they are a device preference, so no migration was needed.
- **Downloaded timetables** (`.ics`, `.csv`, printable page) are built in the browser by
  `src/lib/timetable.ts`. Nothing is uploaded and nothing is stored.

## Offline behaviour (section 8)

- The service worker caches the app shell, so the site opens with no internet.
- After each successful load, the week is also written to `localStorage` as a snapshot
  (`weekcoach.snapshot.<user>`). When a load fails while offline, the app paints that
  snapshot and shows: _"You are offline. This is your last saved plan; changes need an
  internet connection."_
- Writes are refused while offline in cloud mode; practice mode always writes to the device.
- Failed saves keep the typed text in the form and the optimistic state is rolled back.

## Planned version 2 / 3 additions (nothing built yet)

| Version | New columns / tables                                                                               |
| ------- | -------------------------------------------------------------------------------------------------- |
| 2       | `coach_reviews` (user_id, week_start, summary, suggestions jsonb), reminder settings on `profiles` |
| 3       | `goals.period` (`week` / `month` / `year`) or a `periods` table, and a shared-with link (`shares`) |

Keeping these out of version 1 keeps the migration small and the free plan comfortable.
