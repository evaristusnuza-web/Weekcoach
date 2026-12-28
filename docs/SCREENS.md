# Screen designs (version 1)

Eight screens, one main action each. Mobile first: bottom navigation on phones, side menu on
computers. Every sketch below is what the code in `src/screens/` produces.

```
 ┌─────────────────────────┐        ┌──────────────────────────────────────────┐
 │  WeekCoach     🌙  EN    │        │ WeekCoach                    Today  Setup │
 ├─────────────────────────┤        │                                           │
 │                         │        │  Plan your week, grow your discipline.    │
 │  Today                  │        │                                           │
 │  ┌───────────────────┐  │        │  ┌─────────────────────────────────────┐  │
 │  │ 06:45 – 07:30     │  │        │  │ Plan your week, grow your discipline│  │
 │  │ ✓ Running         │  │        │  └─────────────────────────────────────┘  │
 │  │ Duty  Enjoy  ...  │  │        │  1. Your duties   2. Goals   3. Enjoy      │
 │  ├───────────────────┤  │        │                                             │
 │  │ 09:00 – 10:00     │  │        │  [ Set up my week ]  Take me to my week    │
 │  │   Revise algebra  │  │        │                                             │
 │  │   ✓  Moved by you │  │        │  Put WeekCoach on your home screen          │
 │  └───────────────────┘  │        │  In Chrome: menu → Add to Home screen ...   │
 │                         │        │  Once installed it opens like an app and    │
 │  2 of 5 done            │        │  shows your last plan without internet.     │
 ├─────────────────────────┤        └──────────────────────────────────────────┘
 │ Today Week Goals Prog 👤 │
 └─────────────────────────┘        (side menu replaces the bottom bar on ≥768px)
```

## 1. Sign in — `screens/SignIn.tsx`

- Two tabs in one card: **Create account** (name, email, password) and **Sign in**.
- Validation: a real email shape, password of at least 8 characters, both passwords equal.
- Kind error lines mapped from the auth result (`signIn.emailTaken`, `signIn.errorNetwork` …),
  never a raw stack of codes.
- **Send reset link** → the email link opens the app in "choose a new password" mode
  (`PASSWORD_RECOVERY`), which reuses the same card.
- With no Supabase keys the card instead says: _Look around first (no account)_.

## 2. Welcome — `screens/Welcome.tsx`

One sentence about the app, one primary button (**Set up my week**), a skip line, the three
things the setup will ask for, and the home-screen instructions for Android, iPhone or
computer (detected automatically). An **Install** button appears when the browser offers it.

## 3. My week setup — `screens/Setup.tsx` (three steps + progress bar)

| Step | Screen                                                               | Main action     |
| ---- | -------------------------------------------------------------------- | --------------- |
| 1    | Sleep start / wake up, with the total hours shown live               | Save → step 2   |
| 2    | Duties list: name, day chips, start, end; clash warning + night note | Add a duty      |
| 3    | Enjoyed activities: name, times per week, duration                   | Add an activity |

- `StepBar` shows _Step 2 of 3_; **Back**, **Skip for now** and **Next** are always available.
- "Use a student example" / "Use a worker example" fill the lists for people who freeze on an
  empty form (risk table: _setup feels long_).
- Editing and deleting happen in a dialog; deleting shows **Undo** for 7 seconds.
- A duty that overlaps an existing duty is **warned about, not blocked** (section 13).

## 4. Weekly goals — `screens/Goals.tsx`

- Header with the week and ‹ › buttons to move a whole week.
- Up to five goal cards. Each card: priority pill (P1/P2/P3), title, _x of y tasks_,
  its task rows (title + duration, struck through when done), **Add a task**.
- Fifth goal disables **Add a goal** and says why.
- Empty screen invites one goal and explains that duties and activities carry over.

## 5. Weekly plan — `screens/Plan.tsx`

- Header: week, `12 planned · 5 done`, ‹ **Today** › navigation.
- One coral button: **Make my plan** (again). While the week is empty the invitation lives in
  the empty panel instead, so the action is never doubled.
- **Worth a look** card: duty clashes, duties inside sleep hours, days with less than a free hour.
- **Did not fit** card: each leftover item, its duration, why, and a jump to Goals.
- Seven day cards (1 column on phones, 2–3 on tablets/desktop): day name, `Today`/`Tomorrow`,
  free-time pill, then blocks in time order.
- Each block: type rail + icon, times, duration, title, type badge, `Done`, `Moved by you`,
  and **Move / Edit / Delete**. Tap the title to tick it.

## 6. Today — `screens/Today.tsx`

- Counts (`3 / 5 done`), _Next up_, _2 left today_, and a line when everything is done.
- Today's blocks in time order, big tick button (48px+), move/edit/delete.
- Ticking a block fires a short confetti burst (unless the device asks for reduced motion)
  and a kind toast (`Nice. One down.` / `Done. That is discipline growing.`).
- **These are behind schedule** panel: this week's unfinished blocks from earlier days, each
  with _Move to another day_. Never "you missed".

## 7. Progress — `screens/Progress.tsx`

- Three headline cards: **% tasks completed**, **day streak** (plus best run), **time finished**.
- A gentle line when yesterday and today were both quiet.
- Week bar with a tick icon per day (all done / partly done / untouched — icon **and** colour).
- **Goals advanced**: one bar per goal, `2 of 3 tasks`.
- The empty state points back to the plan instead of showing zeros.

## 8. Settings — `screens/Settings.tsx`

One tab that holds everything that used to need its own place (the old `/profile` link
redirects here):

- **Appearance**: theme as three pill buttons — System / Light / Dark (a real radiogroup,
  so a screen reader announces the choice). Dark mode is class-driven, see `index.css`.
- **Language**: English / Français, saved to the device and to `profiles.language`.
- **Planning rules**: the two numbers the planner balances with — minutes of rest between
  items (0–120) and minutes that must stay free every day (0–360). Kept in
  `localStorage` under `weekcoach.rules`, clamped, with a **Back to 15 and 60** button.
  Making your plan again uses them straight away.
- **Download my timetable**: printable page, `.ics` calendar file or `.csv` spreadsheet
  (see `lib/timetable.ts`), plus **Export my data** for the full JSON backup.
- **My week**: sleep hours, duties, goals, tasks and placed blocks, with **Edit my week setup**.
- **Account**: name (saved to `profiles`), practice-mode or signed-in-as line, **Sign out**,
  and **Delete my account and data** behind a confirmation dialog that says it cannot be undone.
- **The app**: install button or the manual steps, online/offline status, where the data lives.
- **About**: what version 1 is, and that it asks for no card — no payments and no AI in
  this version.

## Coach behaviour (version 2)

- `CoachCard` (Today, Week): up to 3 proposals, each with **Accept** / **Not now**. A refusal
  sticks for the session. Accept calls `moveBlock` / `setBlockTimes` / `removeBlock` /
  `saveTask` + `generatePlan` — the same functions the buttons use — and answers with **Undo**.
- `CoachReview` (Progress): what was finished, the strongest day, blocks moved by hand, the
  streak, and exactly one thing to try next week.
- Today asks _how long did it really take?_ once per finished block; answers live in
  `weekcoach.actual.<user>` and feed `learnedFactors()`.
- Two switches in Settings (proposals on/off, the timing question on/off) and a **Forget what
  the coach learned** button. The card says plainly that nothing is sent anywhere.

## Shared behaviour

- `AppShell`: five tabs — Today, Week, Goals, Progress, **Settings** — as a side menu ≥768px
  and a bottom bar below it. The phone header shows the app name, the week on screen
  (`22 Dec – 28 Dec`) and a single settings button.
- Offline strip, hero card at the top of each screen (`card-hero`), and chips that show the
  current theme, language and rules without relying on colour alone.
- `Toaster`: every action answers back; deletions carry **Undo**.
- `Modal`: focus moves in, Escape and the backdrop close it, body scroll is locked.
- Focus rings, `aria-pressed`, `aria-label`s, `role="progressbar"` with values, and labels on
  every icon-only button.
