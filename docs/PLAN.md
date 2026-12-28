# Version 1 build plan and what was built

Written from _WeekCoach: Product and Build Document_ (24 December 2026). Version 1 only:
website, setup, goals, weekly plan, today, progress, email sign-in, Supabase. No AI, no payments.

## Build order used

| #   | Stage                   | Result you can check                                                                                 |
| --- | ----------------------- | ---------------------------------------------------------------------------------------------------- |
| 1   | Design tokens and shell | Colours, Poppins/Inter, cards, 48px buttons, bottom nav + side menu, light/dark, EN/FR toggle        |
| 2   | Foundation              | Vite + React + TypeScript, PWA manifest + offline file, `Repository` interface, auth, practice mode  |
| 3   | Data layer              | Six tables + Row Level Security in one SQL file; local mirror with the same shape                    |
| 4   | Setup screens           | Sleep hours, duties, enjoyed activities — steps, warnings, undo, examples                            |
| 5   | Goals screen            | Five goals, priority, tasks with durations                                                           |
| 6   | Planner + week screen   | `makePlan()` with tests; Make my plan; leftovers; move/edit/delete blocks                            |
| 7   | Today + Progress        | Tick off, celebration, move to another day; completion, goals advanced, streak                       |
| 8   | Settings (one tab)      | Theme, language, planning rules, timetable download (.ics/.csv/print), JSON export, account, install |
| 9   | Docs and checks         | README, this folder, `npm test` (29 checks), production build                                        |

## Document coverage

| Document section                              | Where it lives                                                                                                                                   |
| --------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| 3 Users                                       | Student/worker examples in setup; generic wording everywhere                                                                                     |
| 5 Sign in                                     | `screens/SignIn.tsx`, `state/AuthContext.tsx`                                                                                                    |
| 5 Welcome + home screen                       | `screens/Welcome.tsx`, `lib/pwa.ts`, `public/manifest.webmanifest`                                                                               |
| 5 My week setup                               | `screens/Setup.tsx`                                                                                                                              |
| 5 Weekly goals (max five)                     | `screens/Goals.tsx`, `MAX_GOALS`, SQL trigger `goals_max_five`                                                                                   |
| 5 Weekly plan + Make my plan                  | `screens/Plan.tsx`, `lib/planner.ts`                                                                                                             |
| 5 Today                                       | `screens/Today.tsx`                                                                                                                              |
| 5 Progress                                    | `screens/Progress.tsx`, `lib/stats.ts`                                                                                                           |
| 6 AI coach (version 2)                        | **Built locally** in this branch: `lib/coach.ts`, `CoachCard`, `CoachReview`, learned timings. A hosted model is a decision — see [AI.md](AI.md) |
| 7 Colours, type, spacing, nav, motion         | `src/index.css`, `components/`                                                                                                                   |
| 8 TypeScript/React/Vite/Tailwind/PWA/Supabase | `package.json`, `vite.config.ts`, `supabase/migrations/0001_init.sql`                                                                            |
| 8 RLS, public key only, offline last plan     | SQL policies, `lib/env.ts`, snapshot in `state/WeekContext.tsx`, `public/sw.js`                                                                  |
| 9 Privacy and keys                            | No secret key in the repo; `.env.local` gitignored; README §7                                                                                    |
| 10 Testing targets                            | `docs/TESTING.md` checklist                                                                                                                      |
| 12 User journey                               | Welcome → setup → goals → plan → today → progress → next week                                                                                    |
| 13 Feature rules                              | `lib/planner.ts`, `lib/time.ts`, `lib/stats.ts`, `data/`, `state/`                                                                               |
| 14 Database design                            | `supabase/migrations/0001_init.sql`, `src/types.ts`, `docs/DATA.md`                                                                              |
| 15 Errors, security, accessibility            | toasts + offline strip + snapshot, `ConfirmDialog`, labels/roles/focus rings                                                                     |

## Decisions worth knowing

1. **Practice mode exists.** Without Supabase keys the app is fully usable and keeps data on
   the device. This makes the first test on a laptop possible in one command, and it is the
   same interface the cloud store uses, so nothing is thrown away.
2. **One repository interface.** Screens call `useWeek()`; they never call Supabase. Version 2
   can add a coach service beside it.
3. **Planner is pure.** `makePlan(input) → { blocks, keptIds, unplaced, warnings }`. No React,
   no database, no clock — 14 tests cover it.
4. **Hash routing** (`#/week`) so the site works on any static host, including a folder on
   GitHub Pages, with no server rules.
5. **Icons drawn by script** (`scripts/make-icons.sh`) instead of a photo: sharp at every size,
   exact brand colours, reproducible.
6. **Two rules from section 13 that need a product decision** were implemented with the document's
   own suggestions: 15 minutes between items and 1 free hour a day. Both are single constants at
   the top of `lib/planner.ts`.

## What is deliberately not in version 1

A hosted AI model, reminders, month/year goals, sharing with a counselor, Android
APK, payments, push notifications, offline _editing_ in cloud mode.
