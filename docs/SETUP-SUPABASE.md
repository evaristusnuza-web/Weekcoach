# Connecting WeekCoach to Supabase (about 10 minutes, free)

Do this when you want real accounts instead of practice mode. You need an email address
you can open from the same device.

---

## Step 1 — Make the project

1. Go to <https://supabase.com> and create an account (or sign in).
2. **New project**.
3. Name: `weekcoach`. Database password: generate one and save it somewhere safe.
4. Region: pick the closest to your users (for Cameroon or Nigeria, `eu-west-2` London or
   `ap-south-1` Mumbai are usually the fastest that Supabase offers).
5. Press **Create new project** and wait about two minutes.

## Step 2 — Create the tables

1. In the left menu choose **SQL Editor** → **New query**.
2. Open this file in VS Code: `supabase/migrations/0001_init.sql`.
3. Select everything (`Ctrl+A`), copy, and paste into the editor.
4. Press **Run** (or `Ctrl+Enter`). You should see `Success. No rows returned`.
5. Rename the query to `0001_init` and **Save**.

What that file does, in plain words:

- six tables: `profiles`, `obligations`, `activities`, `goals`, `tasks`, `plan_blocks`;
- every row carries a `user_id`, and **Row Level Security** policies say "only your own rows"
  for reading, adding, changing and deleting;
- a new account automatically gets a `profiles` row;
- the database itself refuses a sixth goal in one week;
- a `delete_my_account()` function so the Settings screen can erase everything.

Check it worked: **Table Editor** should list those six tables.

## Step 3 — Turn on email sign-in

1. Left menu → **Authentication** → **Sign In / Up**.
2. Make sure **Email** is enabled.
3. For quick testing, turn **off** "Confirm email". Then a new account works straight away.
   Turn it back on before you let other people use the app.
4. Still on that page, find **URL configuration**:
   - **Site URL**: where the app lives (for testing: `http://localhost:5173`).
   - **Redirect URLs**: add the same address, plus your real address later
     (`https://weekcoach.example.com`). This is required for "Forgot my password" links.

## Step 4 — Give the app its two public keys

1. Left menu → **Project Settings** (gear) → **API** (or **Data API**).
2. Copy **Project URL** and the **publishable / anon key**. These two are safe to put in a
   browser — that is what the "public key" means. Row Level Security, not the key, protects
   the data.
3. In VS Code, copy `.env.example` to a new file named `.env.local` and fill it in:

```
VITE_SUPABASE_URL=https://abcd1234.supabase.co
VITE_SUPABASE_ANON_KEY=eyJhbGciOiJI...long-text...
```

4. Stop the dev server (`Ctrl+C`) and run `npm run dev` again — Vite only reads `.env`
   files when it starts.

The app now shows the sign-in screen instead of practice mode. The Settings screen says
"Supabase (your account)" under **Data location**.

## Step 5 — Test two accounts cannot see each other (section 15)

1. Create account A in a normal window, add a duty called `Maths class`.
2. Open a **private/incognito** window, create account B, make a plan.
3. Account B must show no `Maths class` anywhere.
4. Optional, stronger check: in the SQL Editor run

```sql
select user_id, title from public.obligations order by created_at desc limit 10;
```

You will see both rows in the database, but the app can only ever read its own — that is
Row Level Security doing its job.

## Step 6 — Free plan things to remember

- 500 MB database, 50,000 monthly active users, project **paused after 1 week without
  activity** (Supabase pricing, checked 24 December 2026).
- A paused project is unpaused by signing in to the dashboard. Keep an eye on it while
  testers are using the app in bursts.

---

## If something goes wrong

| What you see                            | What to do                                                            |
| --------------------------------------- | --------------------------------------------------------------------- |
| Still practice mode                     | `.env.local` name (not `.env.example`), then restart `npm run dev`    |
| `relation "profiles" does not exist`    | Step 2 did not run; paste `0001_init.sql` again and press Run         |
| `new row violates row-level security`   | You are signed out, or the policies are missing — rerun the migration |
| "Check your email" after signing up     | Confirm email is on (Step 3.3), or turn it off while testing          |
| Reset link opens a 404                  | Add the address to **Redirect URLs** (Step 3.4)                       |
| `delete account` says permission denied | Rows are still deleted. Remove the login in Authentication → Users    |
