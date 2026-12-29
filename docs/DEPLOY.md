# Publishing the website

Deploying WeekCoach means three things and nothing else:

1. `npm run build` turns the code into a folder called `dist` (plain files: one HTML, some
   JavaScript, the icons, the offline file).
2. You put those files on a **static host** — a service that serves files over HTTPS. There is
   no server program to write, no database to install, nothing to keep running.
3. The app talks to **Supabase** directly from the browser. Your Supabase address is baked into
   the build, and Row Level Security is what protects people's data — not a secret key.

HTTPS is not optional: sign-in, "add to home screen" and the offline copy all require it. Every
host below gives you HTTPS for free.

---

## 1. Pick a host

| Route                              | Best when                                                                    | Cost |
| ---------------------------------- | ---------------------------------------------------------------------------- | ---- |
| **Cloudflare Pages** (recommended) | you want it to publish itself every time you push to GitHub                  | free |
| **Netlify**                        | same, or a two-minute test by dragging a folder onto a web page              | free |
| **Vercel**                         | you already use it for something else                                        | free |
| **[GitHub Pages](#github-pages)**  | you want it under your existing GitHub account and don't mind one extra file | free |

Whichever you choose, the settings are the same three values:

```
Build command:   npm run build
Publish output:  dist
Node version:    22          (this project needs Node 22.12 or newer)
```

On Cloudflare Pages and Netlify the Node version is an **environment variable** named
`NODE_VERSION` with the value `22`. If you skip it, the build may run on an older Node and fail
with a confusing message about `node:` modules — that is a Node version problem, not a code
problem.

---

## 2. Cloudflare Pages, step by step

1. Make sure this branch is merged or pushed to GitHub (the host builds from Git, not from your
   laptop).
2. Log in at <https://dash.cloudflare.com> → **Workers & Pages** → **Create** → **Pages** →
   **Connect to Git**.
3. Pick `Weekcoach`, and the branch you want published (usually `main`).
4. Build settings:

   | Setting                | Value                             |
   | ---------------------- | --------------------------------- |
   | Framework preset       | Vite (or "None" — it still works) |
   | Build command          | `npm run build`                   |
   | Build output directory | `dist`                            |
   | Environment variables  | see the next two lines            |

   ```
   NODE_VERSION             22
   VITE_SUPABASE_URL        https://your-project-ref.supabase.co
   VITE_SUPABASE_ANON_KEY   the publishable / anon key from Supabase
   ```

5. **Save and Deploy.** When the build finishes you get an address like
   `https://weekcoach.pages.dev`. Push to the branch again later and it rebuilds itself.

**Only the publishable (anon) key goes here.** A value that starts with `VITE_` is put into the
JavaScript bundle that every visitor downloads — that is fine for the public key and dangerous
for anything else. Never add `SERVICE_ROLE_KEY`, `SECRET_KEY` or an AI provider key to a host's
environment: it would end up in the bundle. See [AI.md](AI.md) for where a model key belongs
(a Supabase Edge Function secret).

If you leave the two Supabase values out entirely, the app still publishes — it just runs in
**practice mode** (everything stays on the visitor's device). That is a perfectly good way to
show the app to testers before you have a database.

---

## 3. Netlify

- **Fastest test (no Git at all):** run `npm run build` on your computer, then open
  <https://app.netlify.com/drop> and drag the whole `dist` folder onto the page. You get a live
  address in about ten seconds. It will not update itself when you change code, so treat it as a
  preview for testers.
- **Permanent:** **Add new site** → **Import an existing project** → GitHub → `Weekcoach`, then
  the same three settings as above (build command `npm run build`, publish directory `dist`,
  environment variables `NODE_VERSION=22`, `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`).

---

## 4. Supabase: three clicks you must not skip

Do this **before** you send the link to anybody, otherwise sign-up fails silently and the new
`period` column is missing.

1. **Run both migrations.** Supabase dashboard → **SQL Editor** → paste all of
   `supabase/migrations/0001_init.sql` → **Run**. Then do the same for
   `supabase/migrations/0002_goal_period.sql`. Neither has been run on any project yet, so
   a real account cannot save long goals until you run them. (Practice mode needs nothing.)
2. **Turn on email sign-in** if it is not already: **Authentication** → **Sign In / Up** →
   **Email**. For a first test you can leave "Confirm email" off; turn it on for real testers.
3. **Tell Supabase your new address**: **Authentication** → **URL Configuration**
   - **Site URL**: the deployed address, e.g. `https://weekcoach.pages.dev`
   - **Redirect URLs**: add the same address, written **without** a `#/` part — the app asks
     Supabase to send people back to `origin + pathname`, and the router lives in the `#` part.
     Without this, "Forgot my password" emails land somewhere that is not your app.

Then **redeploy once**, because the two `VITE_` values were read the moment the build ran.
Changing them in the host's dashboard does not change a build that already finished.

---

## 5. Check the live site (10 minutes)

Open the address on your laptop, then on a phone.

| #   | Do this                                                   | Expect                                                                         |
| --- | --------------------------------------------------------- | ------------------------------------------------------------------------------ |
| 1   | Sign up with an email and an 8+ character password        | You land on Today; a refresh keeps you signed in                               |
| 2   | Sign out, sign back in                                    | Your week is still there                                                       |
| 3   | Forgot my password                                        | The email link opens your site and shows "choose a new password"               |
| 4   | Open DevTools → Network → tick **Offline**, reload        | The app still opens and shows the last plan (this is the offline file working) |
| 5   | On Android Chrome / iPhone Safari: **Add to home screen** | An app icon appears and it opens full-screen, no browser bar                   |
| 6   | Second account in an incognito window                     | It cannot see the first account's goals or plan (Row Level Security)           |
| 7   | Settings → language Français, theme Dark                  | Every screen changes, including Rules & Review and AI Profile                  |
| 8   | Settings → Export my data                                 | A JSON file with your rows downloads                                           |

Item 4 is the one people forget to test: it only works on the deployed site, never in
`npm run dev`, because the app deliberately does not register the offline file while you are
developing.

---

## 6. Updating it later

```bash
git add -A
git commit -m "what changed"
git push
```

A host connected to Git rebuilds by itself (Cloudflare, Netlify, Vercel: watch the deploy log —
if the build fails, the old version stays online, which is a good thing).

People who already have the app installed get the new version the next time they open it: the
page itself is always fetched from the network first, and the code files have new names after
each build. No waiting for an app store.

---

## GitHub Pages

GitHub Pages can serve this app, including under `username.github.io/Weekcoach/` (a folder, not
the top of a domain). Two things make that possible and both are already in the code:

- `vite.config.ts` sets `base: './'`, so every file asks for its neighbour instead of
  `/assets/...`;
- `src/lib/pwa.ts` registers `./sw.js` (next to `index.html`) rather than `/sw.js`, and the
  manifest uses `"start_url": "./"` and `"scope": "./"`.

The one thing missing is a build file. Ask me and I will add
`.github/workflows/deploy.yml` — the standard "build with Vite and publish the `dist` folder"
workflow — and then the steps are: repository **Settings** → **Pages** → Build and deployment →
**Source: GitHub Actions**, then push.

With GitHub Pages, remember to add the Pages address to Supabase's Site URL and Redirect URLs
exactly as above.
