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

**Already built in this branch** (see [AI.md](AI.md)): the on-device coach — `src/lib/coach.ts`, `CoachCard` on Today and Week, `CoachReview` on Progress, the "how long did it really take?" question, `learnedFactors()`, and the two switches in Settings. A hosted language model, reminders and the calendar reader are still open.

**New pieces**

| Piece           | Where it goes                                             | Notes                                                                                                                                                                                         |
| --------------- | --------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Coach service   | `src/lib/coach.ts` (interface) + a Supabase Edge Function | `suggestPlan(input)`, `reviewWeek(input)`. The planner stays the authority; the coach only proposes.                                                                                          |
| Suggestions UI  | `screens/Plan.tsx`, new `CoachCard`                       | Each suggestion has **Accept** / **Not now**. Nothing changes without a press.                                                                                                                |
| Weekly review   | `screens/Progress.tsx`                                    | "What worked" and "one thing to try next week".                                                                                                                                               |
| Reminders       | Edge Function + notification permission                   | Gentle, off by default, one per day maximum.                                                                                                                                                  |
| Model choice    | one setting (`GEMINI_MODEL`)                              | Section 6 asks for the model name in a single place.                                                                                                                                          |
| Protected rules | `screens/Settings.tsx` + `src/lib/planner.ts`             | Named rules such as "no work after 18:00" or "Sunday stays free". Version 1 already reserves free minutes per day through Settings → Planning rules; blocking named windows is the next step. |
| Calendar import | `src/lib/timetable.ts` grows a reader                     | Version 1 only writes `.ics` and `.csv`. Reading an `.ics` back in would fill duties automatically.                                                                                           |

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

- `goals` needs a period (`week_start` becomes `period_start` + `period`), or a `periods` table.
- Plans for a month reuse `makePlan()` week by week: it already takes `weekStart` as an argument.
- Sharing is a new table (`shares`) plus read-only policies for an invited account. Counselors
  see schedules, not notes.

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
