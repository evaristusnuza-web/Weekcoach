# WeekCoach — version 1

**Plan your week, grow your discipline.**

WeekCoach takes what you must do, what you enjoy and what you want to achieve, and turns
them into a balanced Monday-to-Sunday plan. Each day you open **Today**, tick off what you
did, and at the end of the week you look at **Progress**.

Version 1 is the website (installable as an app): sign in, setup, goals, weekly plan,
today, progress. No AI coach yet — that is version 2.

---

## 1. Run it on your computer

You need [Node.js](https://nodejs.org) 20 or newer (22 is best). Check with `node -v`.

```bash
npm install     # once, to download the tools
npm run dev     # start the app
```

Then open the address Vite prints, usually <http://localhost:5173>.

**That is enough to look around.** Without any Supabase keys the app starts in
**practice mode**: everything is saved on your own device, no account needed.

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
  components/         buttons, fields, dialogs, block cards, navigation, toasts
  screens/            the eight screens of version 1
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

Tune the rules at the top of the file: `DEFAULT_GAP` (15) and `DEFAULT_DAILY_REST` (60).

---

## 5. Check it works by hand

`npm test` runs 29 automatic checks. For the full click-through list, open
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

- Only the public (publishable) key is used in the browser. Row Level Security keeps each
  account's rows apart. There is no secret key in this project.
- Version 1 sends nothing to an AI service and shows no ads.
- Profile → **Export my data** downloads everything as JSON.
- Profile → **Delete my account and data** removes your rows (and your login when the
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
