# Roadmap: version 2 and 3

Version 1 ships the planner. This file records how the current code is meant to grow, so
version 2 adds files instead of rewriting them.

## Deliberately not in version 1

Some designs floating around the team show a **Pricing** tab (Free / Student €4 /
Individual Pro €9) and an **Ask AI Coach** button. Neither is in this build: the product
document says version 1 has no AI and no payments, and its instructions say to ask before
adding a paid service. The Settings tab therefore states plainly that version 1 is free and
asks for no card. When a plan is wanted, the payment provider, tax handling and the free
limits are a decision for the team first.

Also note: what those mockups call **Protected Rules** ("no work after 6:00 PM", "Sunday is
always free") is partly covered in version 1 by Settings → Planning rules (gap and free
minutes) and by marking duties as fixed. Named per-rule protection is a version 2 item below.

## Version 2 — AI coach, reminders, weekly review

**Built in this branch** (see [AI.md](AI.md)): the on-device coach (`src/lib/coach.ts`,
`CoachCard` on Today and Week, `CoachReview` on Progress, the "how long did it really take?"
question, `learnedFactors()`, the two switches in Settings); **protected rules** and the
**workload detector** on a `/rules` screen; the **AI profile** on `/ai`; **timetable import**;
and a **daily reminder** in Settings. Still open: a hosted language model for the wording.

**New pieces**

| Piece                   | Where it went                                         | State                                                                                           |
| ----------------------- | ----------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| Coach proposals         | `src/lib/coach.ts`, `CoachCard`, `CoachReview`        | Built. The planner stays the authority; the coach only proposes, and every change has **Undo**. |
| Weekly review           | `screens/Progress.tsx`                                | Built: what worked, what to try, and the coach's reading of the week.                           |
| Protected rules         | `src/lib/rules.ts`, `screens/Rules.tsx`, `planner.ts` | Built: evening, morning, a day that stays free, a cap per day, best hours.                      |
| Workload detector       | `src/lib/estimate.ts`, `screens/Rules.tsx`            | Built: demand against capacity, four reversible ways out, a plan-quality score.                 |
| AI memory               | `src/lib/memory.ts`, `screens/AIProfile.tsx`          | Built: stated and learned facts, each switchable, all of it on the device.                      |
| Calendar import         | `src/lib/ics.ts`                                      | Built: `.ics` and spreadsheet exports read on the device, previewed before anything is saved.   |
| Reminders               | `src/lib/reminders.ts`, Settings                      | Built as a local nudge — no server, no push service, permission asked only when pressed.        |
| A hosted language model | a Supabase Edge Function + one model setting          | **Open, deliberately.** A paid third party and a privacy decision; see [AI.md](AI.md).          |

**Rules already respected by version 1 that make this safe**

- Screens talk to `useWeek()`, never to a backend, so a coach service can be added beside the
  repository.
- `makePlan()` is pure and returns `unplaced` and `warnings` — that is exactly the structured
  input a coach needs, with no names or notes attached (section 9: send only schedule details).
- The API key lives on the server: add it as a Supabase Edge Function secret, never in `.env`
  that Vite reads (`VITE_*` values ship to the browser).
- If the coach is unreachable the planner still runs — nothing in version 1 depends on it.

**Before release (section 9)**

- Re-read Google's current Gemini terms, the minimum user age and the rules for Europe.
- Tell users plainly what is sent and that free-tier content may be reviewed by humans.
- Keep the coach encouraging, brief, honest, and away from medical or mental-health treatment.

## Version 3 — month and year goals, sharing with a counselor

**Built:** a goal now carries a period — `week`, `month`, `quarter` or `year` (`Goal.period`,
added by `supabase/migrations/0002_goal_period.sql`, which has not been run on any project
yet). `src/lib/period.ts` turns a period into weeks; `src/lib/goals.ts` anchors a long goal on
the first Monday inside its period and counts its progress in finished minutes per week;
`/goals` shows the period card, and the day ratings (`src/lib/ratings.ts`) live on Progress.

**Still open:**

- Month-long _plans_: the planner still fills one real week at a time, which is what a person
  can act on. A month is a view over weeks, and it is built as one.
- Sharing with a counselor: a new table (`shares`) plus read-only policies for an invited
  account. Counselors would see schedules, not notes. This needs a decision about who the
  counselor is in your product, so it has not been invented here.
- Running the migration against a real Supabase project.

## Later — Android APK, then iPhone

- Wrap this PWA with Capacitor (`@capacitor/core`, `@capacitor/android`): the code and the
  Supabase project stay identical, so the APK is a packaging step.
- Push notifications arrive with Capacitor + an Edge Function, not before.

## Questions for the team (section 11), unanswered as of this build

1. Will people under 18 use the app? (Affects the AI coach terms and the sign-up copy.)
2. English, French or both at launch? Both are ready in the interface; the store listing and
   the emails still need a decision.
3. Who tests the first version? The checklist in `docs/TESTING.md` is written for 5–10 people.
4. How will the app earn money, if at all? Nothing in version 1 blocks a paid tier: a
   `profiles.plan` column plus a limit in the goals screen is the shortest path.

## Small technical debts worth doing next

- Split the bundle (the 500 kB warning comes from Supabase + React in one file).
- Virtualise the week grid if a user stores many weeks of blocks.
- Add a `deleted_at` column if testers ask for longer undo.
- Consider an install-time check that the migration ran, instead of a toast on the first save.
- `tsc -b` caches: run `npx tsc -b --force` when you want a clean look at the types (a cached
  build once reported no errors while a screen was missing an import).
- The `/rules` screen is doing four jobs (rules, workload, quality, import) and is the first
  candidate for splitting into components.
