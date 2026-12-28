# Checking version 1

Two layers: automatic checks (`npm test`) and a click-through list for a phone and a laptop.
Give this to the 5–10 testers in section 10 of the product document.

## Automatic checks

```bash
npm test        # 68 checks: planner 14, coach 15, timetable 15, screens 10, repository 6,
#                 progress/time 5, dictionaries 3
npm run build   # types are correct and the site compiles
```

What the planner tests already prove:

- duties land on their own days with the typed times;
- nothing overlaps, and nothing is placed inside sleep hours;
- at least 15 minutes between two planned items;
- order is duties → priority 1 tasks → lower priorities → enjoyed activities;
- when the week is full the dropped items are the least important ones, and they are reported;
- a finished or moved block stays exactly where it is;
- a finished activity is not scheduled a second time;
- duties that clash, or sit inside sleep, produce warnings;
- a night duty that passes midnight protects the next morning;
- a night-shift sleep pattern (sleep in the middle of the day) works;
- only the seven days of the shown week are touched.

## Click-through list

Start with `npm run dev`, open the address on your laptop, then on a phone on the same wifi.

| #   | Do this                                                                 | Expect                                                                                                                    |
| --- | ----------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| 1   | Sign up with an email and a 6-character password                        | Stays on the form, says "use at least 8 characters"                                                                       |
| 2   | Sign up properly, then sign out and sign back in                        | You land on Today with your week still there                                                                              |
| 3   | Forgot password (needs email confirmation on + a redirect URL)          | Email arrives; the link opens a "choose a new password" form                                                              |
| 4   | "Look around first" / no keys in `.env.local`                           | Practice mode banner in Profile; nothing leaves the device                                                                |
| 5   | Setup, step 1: sleep 23:00 → 06:30, save                                | Toast "Saved"; sleep length shown as 7 h 30 min                                                                           |
| 6   | Setup, step 2: add a duty, tick days, press Next, reopen                | Duty is still there; days are the ones you ticked                                                                         |
| 7   | Add a duty that overlaps an existing one                                | Amber warning names both and the day; saving is still allowed                                                             |
| 8   | Duty 22:00 → 01:00                                                      | Accepted with the "passes midnight" note; blocks the next morning                                                         |
| 9   | Delete a duty                                                           | Toast with **Undo**; Undo brings it back, with its blocks                                                                 |
| 10  | Add six goals                                                           | The sixth is refused with "five goals is the limit" (both app and database)                                               |
| 11  | Add tasks with durations, then **Make my plan**                         | Blocks appear Mon–Sun, duties first, no overlaps, free-time pill each day                                                 |
| 12  | Fill the week far beyond capacity                                       | "Did not fit" lists the leftovers with a reason and a jump to Goals                                                       |
| 13  | Move a block to another day, then re-run **Make my plan**               | Your moved block stays put; everything else is re-placed                                                                  |
| 14  | Tick a task on Today                                                    | Mint tick, strike-through, confetti, kind line, streak grows                                                              |
| 15  | Edit a block so it collides with another                                | Warning "two blocks now share the same time"                                                                              |
| 16  | Close the tab, reopen it                                                | Your week is exactly as you left it                                                                                       |
| 17  | Turn on airplane mode and reopen                                        | App opens from the cache, shows the last loaded plan, offline strip explains changes need internet                        |
| 18  | Change language to Français                                             | Whole interface switches, choice is saved to your profile                                                                 |
| 19  | Theme: system → dark → light                                            | All screens readable, colours match section 7                                                                             |
| 20  | Settings → Export my data                                               | A JSON file downloads containing all six tables                                                                           |
| 21  | Settings → Delete my account (on a test account)                        | Everything is gone; a fresh start is possible                                                                             |
| 22  | Second account in an incognito window                                   | Cannot see the first account's duties, goals or plan                                                                      |
| 23  | Keyboard only: Tab through Setup                                        | Visible focus ring, dialogs trap focus, Escape closes them                                                                |
| 24  | Phone browser (Chrome on Android, Safari on iPhone)                     | Bottom bar works, no horizontal scroll, 48px targets, safe-area gap                                                       |
| 25  | Add to home screen on both                                              | Opens full-screen as an app; icon is the indigo calendar                                                                  |
| 26  | Time the whole flow: new account → plan on screen                       | Under 5 minutes (the target in section 10)                                                                                |
| 27  | Settings → theme: System, Light, Dark                                   | The screen changes at once; the choice survives a reload                                                                  |
| 28  | Settings → planning rules: gap 30, free 90, then make the plan again    | The new plan obeys them; typing 900 for the gap is clamped back to 120                                                    |
| 29  | Week → Download my timetable: all three formats                         | `.ics` imports into Google Calendar with the right times, `.csv` opens in Excel with accents, the page prints tidily      |
| 30  | Tick a block on Today                                                   | One question: _how long did it really take?_ Skip works; the answer is remembered on the device                           |
| 31  | Answer it twice for the same kind of task, then open Settings           | _What the coach learned_ shows a factor; **Forget what the coach learned** clears it                                      |
| 32  | Accept a proposal, then press Undo in the toast                         | The block moves back exactly where it was; **Not now** stops that one proposal coming back                                |
| 27  | Settings → theme: System, Light, Dark                                   | The screen changes at once; the choice survives a reload                                                                  |
| 28  | Settings → planning rules: 30 minutes gap, 90 free minutes, then remake | The new plan obeys them; a value of 900 for the gap is clamped back to 120                                                |
| 29  | Week → Download my timetable: all three formats                         | `.ics` imports into Google Calendar with the right times; `.csv` opens in Excel with accents; the page prints on one page |

## Metrics to collect from the testers

- minutes from sign-up to a first plan on screen (target: most under 5 minutes);
- how many come back in the second week (target: at least half);
- which setup step they skipped;
- any moment they felt blamed by a message (there should be none).

## Known limits of version 1

- Editing needs internet in cloud mode (the last loaded plan is still shown offline).
- Move to another day offers the seven days of the shown week only.
- A duty placed inside sleep hours is kept as typed and warned about, not moved.
- Undo lasts about 7 seconds and restores the row, not a whole chain of edits.
