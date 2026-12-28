# WeekCoach — version 1

**Plan your week, grow your discipline.**

WeekCoach takes what you must do, what you enjoy and what you want to achieve, and turns
them into a balanced Monday-to-Sunday plan. Each day you open **Today**, tick off what you
did, and at the end of the week you look at **Progress**.

Version 1 is the website (installable as an app): sign in, setup, goals, weekly plan,
today, progress. No AI coach yet — that is version 2.

---

## 1. Run it on your computer

### Step 0 — the files

The app lives on the branch **`arena/dca095ee-weekcoach`** (`main` still holds only this README).

```bash
git clone https://github.com/evaristusnuza-web/Weekcoach.git
cd Weekcoach
git checkout arena/dca095ee-weekcoach
```

If you downloaded a ZIP instead, make sure it is the ZIP of that branch.

### Step 1 — Node.js 22.12 or newer

Check with `node -v`. If it is missing or older, install the LTS from
<https://nodejs.org>, then **close and reopen VS Code** so the terminal sees it.
Vite 7 and the tests will not run on older Node.

### Step 2 — install, then run (two separate commands)

> **Type them one at a time.** Do not write `npm install npm run dev` on one line —
> npm reads that as _"download three packages called `npm`, `run` and `dev`"_ and fails
> with `EBADPLATFORM` on Windows. See [If npm gives an error](#if-npm-gives-an-error).

First, once per clone, to download the tools:

```bash
npm install
```

Wait until it stops (about a minute, ending with something like `added 171 packages`
and `found 0 vulnerabilities`).
Then start the app:

```bash
npm run dev
```

Then open the address Vite prints, usually <http://localhost:5173>.
Keep that terminal open while you use the app; press `Ctrl` + `C` to stop it.

**That is enough to look around.** Without any Supabase keys the app starts in
**practice mode**: everything is saved on your own device, no account needed.

### If npm gives an error

| What the terminal says                                                    | What to do                                                                                                                                                                                    |
| ------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `EBADPLATFORM`, `Unsupported platform for inotify@1.4.6 ... "os":"linux"` | You ran `npm install npm run dev` as one command. Run `npm install`, wait, then `npm run dev`. Then `git diff package.json` — if it shows added lines, undo with `git checkout package.json`. |
| `npm : ... running scripts is disabled on this system`                    | PowerShell is blocking scripts. In a PowerShell window run `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned`, or use the _Git Bash_ terminal in VS Code.                                  |
| `&&` is not recognized as a name of a cmdlet                              | Old Windows PowerShell. Type the commands on separate lines (that always works).                                                                                                              |
| `'vite' is not recognized` / `sh: vite: not found`                        | `npm install` never finished, or `node_modules` was deleted. Run `npm install` again.                                                                                                         |
| A bare `npm run` printed a list of scripts (`dev`, `build`, `test`...)    | Not an error — npm is showing what is available. The name was left off: type `npm run dev`.                                                                                                   |
| `EBUSY` / `EPERM` on Windows                                              | Your antivirus or VS Code is holding a file. Close the other terminal or editor, delete `node_modules`, run `npm install` again.                                                              |
| Port 5173 already in use                                                  | Fine — Vite switches to 5174 and prints the new address.                                                                                                                                      |
| `npm ERR! code ENOTFOUND`, `ETIMEDOUT`                                    | No internet or a blocked registry. Check the connection, then retry.                                                                                                                          |

`npm ci` is the stricter version of `npm install`: use it if you want the exact versions
locked in `package-lock.json` and nothing else.

### Other commands

| Command           | What it does                                            |
| ----------------- | ------------------------------------------------------- |
| `npm run dev`     | Runs the app. It reloads when you save a file.          |
| `npm test`        | Runs the automatic tests (planner, progress, screens).  |
| `npm run build`   | Checks the types and builds the files for the internet. |
| `npm run preview` | Opens the built version, to check it before publishing. |
| `npm run format`  | Tidies the code spacing.                                |

---

## 2. Turn practice mode into a real account (Supabase)

Follow **[docs/SETUP-SUPABASE.md](docs/SETUP-SUPABASE.md)** — it is about 10 clicks and
2 copy-pastes, and the free plan is enough.

Short version:

1. Create a free project at <https://supabase.com>.
2. Open **SQL Editor**, paste the whole content of
   **[supabase/migrations/0001_init.sql](supabase/migrations/0001_init.sql)**, press **Run**.
   This creates the six tables and turns on Row Level Security.
3. Copy `.env.example` to `.env.local` and paste your **Project URL** and **publishable/anon key**.
4. Restart `npm run dev`. You now get email sign-in, and your week follows you between devices.

`.env.local` is already ignored by git. **Never commit keys** (product document, section 9).

---

## 3. What is inside

```
src/
  main.tsx            starts the app, loads fonts
  App.tsx             the routes: /welcome /setup /week /goals /today /progress /profile
  index.css           colours, dark mode, buttons, cards, animations (Tailwind 4)
  types.ts            one type per database table
  lib/
    planner.ts        "Make my plan": duties -> goal tasks -> enjoyed activities
    coach.ts          the coach: reads the week, proposes (never changes) anything
    timetable.ts      writes the week as .ics, .csv or a printable page
    stats.ts          completion, goals advanced, streak
    time.ts           HH:MM <-> minutes, Monday-first weeks, interval maths
    supabase.ts       the Supabase client and the storage choice
    env.ts            reads the two .env values
    pwa.ts            install prompt + service worker
  data/
    repository.ts     the one interface the screens talk to
    supabaseRepository.ts  real account storage (Postgres + RLS)
    localRepository.ts     practice mode (this device only)
  state/
    AuthContext.tsx   sign up, sign in, reset password, sign out
    WeekContext.tsx   the week data and every action you can take on it
    UIContext.tsx     theme, toasts with Undo, online/offline
  i18n/               en.ts and fr.ts - all words in one place
  components/         buttons, fields, switches, dialogs, block cards, coach cards, nav, toasts
  screens/            the eight screens: sign in, welcome, setup, goals, plan, today,
                      progress, settings
supabase/migrations/  the database file you paste into Supabase
public/               manifest.webmanifest, sw.js (offline), icons/
test/                 automatic tests
docs/                 plan, screens, data, testing, roadmap
scripts/make-icons.sh draws the app icons (needs ImageMagick)
```

The screens never call the database directly. They ask `useWeek()` for data and call its
actions. Swapping storage, or adding the AI coach in version 2, only touches `data/` and `lib/`.

---

## 4. How the plan is built (the one clever file)

`src/lib/planner.ts` is a plain function with no React inside, so it is easy to read and
easy to test. In order it:

1. Works out the **awake hours** of each day from your sleep start and wake time
   (a sleep that crosses midnight is handled, and so is a night shift).
2. Places every **duty** on its days, exactly as you typed it. Duties that fight for the
   same hour, or sit inside your sleep, produce a warning instead of being silently dropped.
3. Keeps blocks you already **finished** or **moved by hand**.
4. Places **goal tasks**, priority 1 first, spreading them so no day is crushed.
5. Places **enjoyed activities** up to the times per week you asked for.
6. Leaves **at least 15 minutes between items and 1 free hour every day**.
7. Returns anything that did not fit, so the screen can say "Did not fit — reduce or move it".

Tune the rules inside the app: **Settings → Planning rules** holds _minutes of rest
between items_ and _minutes that must stay free every day_. They are saved on the device
(not in the database) and the next plan uses them. The starting values live at the top of
the file as `DEFAULT_GAP` (15) and `DEFAULT_DAILY_REST` (60).

### Take the week with you

Once the week is planned, the **Week** screen and **Settings** both show
**Download my timetable**, which builds a file on the device — nothing is uploaded:

| Choice                 | What you get                                                                     |
| ---------------------- | -------------------------------------------------------------------------------- |
| Printable page         | A clean page in a new tab. Choose _Print → Save as PDF_ to keep a softcopy.      |
| Calendar file (`.ics`) | Imports into Google Calendar, Apple Calendar and Outlook as one event per block. |
| Spreadsheet (`.csv`)   | Opens in Excel or Google Sheets: date, title, kind, start, end, length, status.  |

`src/lib/timetable.ts` writes all three; `test/timetable.test.ts` checks the format
(CRLF line endings in the calendar file, escaped commas, the block that ends after
midnight, the BOM that keeps accents in Excel).

---

### The coach (version 2, and why it needs no key)

`src/lib/coach.ts` is the same kind of file as the planner: numbers in, proposals out. It
looks at the week you already have and offers up to three small changes — move a block off
the heavy day, carry yesterday's open work forward, lengthen a kind of task because your own
answers say it runs long. **Nothing happens until you press Accept**, and everything it does
can be undone from the toast, because it calls the same four functions the screens use.

It learns from one quiet question on Today: _how long did it really take?_ Two answers about
the same kind of block are enough before it mentions a pattern (and it only speaks up at 15%
or more). Everything is on the device:

- `localStorage` keys `weekcoach.coach` (the two switches) and `weekcoach.actual.<you>`;
- no API key, no network call, no cost, no data leaving the phone;
- **Settings → Coach** shows what it learned, and lets you forget it or switch it off.

Want a hosted language model to write the sentences instead? **[docs/AI.md](docs/AI.md)**
explains the three decisions that entails (provider and bill, where the key lives, what may
leave the device) and why the seam is already in place.

---

## 5. Check it works by hand

`npm test` runs 68 automatic checks. For the full click-through list, open
**[docs/TESTING.md](docs/TESTING.md)** — it is the checklist from section 10 of the
product document (empty week, very full week, overlaps, closing the app, offline, phone).

---

## 6. Design rules this code follows (section 7)

- Indigo `#4338CA` for headers and navigation, Coral `#FF7A66` for the main action,
  Mint `#34D399` for completed work, light `#F8F7FF`/`#1E1B2E` and dark `#14121F`/`#F4F3FA`.
- Poppins for headings, Inter for text (both bundled, so they work offline), body never below 16px.
- 8px spacing rhythm, rounded cards, buttons at least 48px high.
- Bottom navigation on phones, side menu on computers.
- Every action gives feedback; deleting offers Undo.
- A small celebration when a task is done, and no animation at all when the device asks
  for reduced motion.
- Never colour alone: every block type also has an icon and a word.
- Light and dark mode, English and French.

---

## 7. Privacy

- The coach is local code. It sends nothing anywhere and stores its memory on your device
  (see [docs/AI.md](docs/AI.md)).

- Only the public (publishable) key is used in the browser. Row Level Security keeps each
  account's rows apart. There is no secret key in this project.
- Version 1 sends nothing to an AI service and shows no ads.
- Settings → **Export my data** downloads everything as JSON.
- Settings → **Delete my account and data** removes your rows (and your login when the
  project allows it).

---

## 8. Publish the website

```bash
npm run build     # creates dist/
```

Upload the `dist` folder to any static host (Netlify, Vercel, Cloudflare Pages,
or GitHub Pages with `base: './'` already set in `vite.config.ts`). HTTPS is required for
the install-to-home-screen part and for Supabase sign-in.

---

Built from _WeekCoach: Product and Build Document_, 24 December 2026.
Version 1 only: see [docs/ROADMAP.md](docs/ROADMAP.md) for the AI coach, reminders, month
and year planning, and the Android build.
