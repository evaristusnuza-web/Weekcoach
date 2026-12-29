# The coach (version 2)

WeekCoach now has a coach. This file says exactly what it is, what it does, and what you
would have to decide before making it a hosted language model.

---

## 1. What it is today

**Code that runs on the person's own device.** `src/lib/coach.ts` is a plain function, like
`src/lib/planner.ts`: the week goes in, a short list of proposals comes out. No API key, no
internet, no account, no cost, and nothing about the person's life leaves the phone.

It is not a chatbot. It cannot be asked anything, it writes no prose, and it never invents a
task. It reads the same numbers the screens already show and says which one looks wrong.

### What it looks at

| #   | It notices                                  | It proposes                                  |
| --- | ------------------------------------------- | -------------------------------------------- |
| 1   | One day much heavier than another (≥ 2 h)   | Move one flexible block to the day with room |
| 2   | A day that breaks **your** free-time rule   | Move the biggest movable block off it        |
| 3   | Blocks from earlier days still open         | Carry the oldest one forward, or let it go   |
| 4   | Your own "how long did it take?" answers    | Lengthen (or trim) a block of that kind      |
| 5   | An item that did not fit the last plan      | Cut it in half and replan                    |
| 6   | A week with nothing you enjoy in it         | Put one activity back                        |
| 7   | Your priority-1 goal with nothing finished  | Give it the first free hour today            |
| 8   | Three quarters or more of the week finished | Say so, and stop talking                     |

Never more than three proposals at a time (two on Today), and each one has **Accept** and
**Not now**. A refusal is remembered for the session so the same sentence does not come back.

### What Accept does

Only things the app could already do by hand, and every one of them is undoable from the
toast: `moveBlock`, `setBlockTimes`, `removeBlock`, `saveTask` + `generatePlan`. The coach has
no powers of its own — that is a rule, not an implementation detail (product document,
section 9: the coach suggests, the person decides).

### How it learns

After you tick a block, Today asks one quiet question: _how long did it really take?_ with
chips (as planned / +25% / +50% / half) and a **Skip for now**. Answers are stored per device
in `localStorage` under `weekcoach.actual.<your id>`. Two answers about the same kind of block
are enough before the coach mentions it, and it only ever claims a difference of 15% or more.

- **Settings → Coach** shows what it learned and has **Forget what the coach learned**.
- Turning **Ask how long things really took** off stops the question completely.
- The answers ride along in the JSON export (`actual_minutes`) and are deleted with the account.

---

## 2. Making it a hosted model (your decision, not mine)

If you want the coach to _write sentences_ — "your Thursday looks heavy because Classes end at
13:00 and Library was already moved twice" — that needs a language model and therefore three
things you have to choose first:

1. **A provider and a bill.** Gemini, OpenAI, or a self-hosted model. Your product document
   assumed Gemini (section 6, one setting `GEMINI_MODEL`). Free tiers usually mean the
   provider may review the text — read the current terms before launch, and tell users plainly.
2. **Where the key lives.** Never in the app. Anything named `VITE_*` is shipped to the
   browser. The key goes in a **Supabase Edge Function secret**:

   ```bash
   supabase secrets set GEMINI_API_KEY=...      # server-side only
   supabase functions deploy coach
   ```

3. **What is allowed to leave the device.** Keep it to schedule shapes — durations, types,
   day indexes, counts. No names, no titles typed by the person, no email, no sleep hours
   tied to an identity. The app already builds exactly that shape: `CoachInput` in
   `src/lib/coach.ts`.

### The seam is ready

`src/lib/coach.ts` exports pure functions over `CoachInput`. To add a hosted model:

1. Copy `CoachInput` into a new file `supabase/functions/coach/index.ts` and let it call the
   model for **wording only**; the model receives the numbers and returns strings.
2. Keep the decision-making local. A model must not be able to move a block: the app applies
   proposals through the same four functions, so a bad suggestion is still one press away
   from Undo.
3. Wrap the call in the repository's existing pattern: if it fails, fall back silently to the
   local coach (the app must keep working offline — section 8 and 15).
4. Ask consent in Settings before the first send, and show what is sent.

### Built since, in the same spirit

- **Protected rules** (`src/lib/rules.ts`, screen `/rules`) — the hours you keep free are
  subtracted from the space the planner may use, and the screen says which window that
  protects in words, not colours.
- **The workload detector** (`src/lib/estimate.ts`) — demand against capacity, with four
  reversible ways out of a full week. It never drops a duty and never touches a finished block.
- **The AI profile** (`src/lib/memory.ts`, screen `/ai`) — a legible model of you: a life role,
  one sentence, and up to 40 facts. A fact is a translation key plus numbers plus a switch, so
  the app cannot write a sentence about you that you did not agree to.
- **Timetable import** (`src/lib/ics.ts`) — reads `.ics` and spreadsheet exports on the device,
  shows what it understood, and saves nothing until you press the button.
- **A daily reminder** (`src/lib/reminders.ts`, Settings) — one nudge a day while the app is
  open, at the hour you chose, saying only how much is planned and how much is done. There is no
  server, so there is no push service and nothing to send. Permission is asked for when you
  press the switch, and the screen says plainly that the app must be open.
- **Day ratings** (`src/lib/ratings.ts`, Progress) — one word per finished day, and a reading of
  the week that waits for two answered weeks before it names a pattern.

### Still not built, on purpose

- **A "chat" with the coach** — invites medical or personal disclosure. Section 9 asks the
  coach to stay away from mental-health treatment; a free text box makes that hard to keep.
- **Any payment** — see [ROADMAP.md](ROADMAP.md).

---

## 3. What to tell users (copy that is already in the app)

- Settings: _"The coach looks at your week on this device and proposes changes. It never makes
  one without a press."_
- Settings: _"No AI service is used and nothing is sent anywhere: the coach is code that runs
  on your phone or laptop."_
- Coach card footer: _"The coach reads your week on this device only."_ + a **Turn it off** link.
