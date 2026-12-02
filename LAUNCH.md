# Launching BuddySurf

About 30 minutes. Do the steps in order.

## 1. Set up the database in Supabase (10 min)

1. Sign in at [supabase.com](https://supabase.com) and click **New project**. Name it `buddysurf`, pick a strong database password (save it in your password manager) and the region closest to you.
2. When the project is ready, open **SQL Editor**, click **New query**, paste everything from `supabase/schema.sql` and click **Run**.
3. Open **Project Settings > API** and copy two values for step 2:
   - **Project URL**, for example `https://abcd1234.supabase.co`
   - **anon public** key. This key is meant to be public. Never use the `service_role` key on the website.
4. Open **Authentication > URL Configuration**:
   - **Site URL**: your domain, for example `https://buddysurf.com`. Use the Netlify address until the domain is set up.
   - **Redirect URLs**: add `https://YOUR-DOMAIN/**` and `https://YOUR-SITE.netlify.app/**`.
5. Optional, for "Continue with Google": open **Authentication > Providers > Google** and follow Supabase's guide to create a Google OAuth client. Then set `GOOGLE_AUTH=true` in step 2.

## 2. Put the site on Netlify (10 min)

1. Sign in at [netlify.com](https://netlify.com) with GitHub.
2. Click **Add new site > Import an existing project > GitHub**, and choose `buddybearcorporation/buddysurf`.
3. The build settings fill themselves in from `netlify.toml`: the build command is `node src/build.mjs` and the publish folder is `dist`.
4. Under **Environment variables**, add:
   - `SUPABASE_URL`: the Project URL from step 1
   - `SUPABASE_ANON_KEY`: the anon public key from step 1
   - `SITE_URL`: `https://YOUR-DOMAIN`, with no trailing slash
   - `GOOGLE_AUTH`: `true` only if you set up Google sign-in
5. Click **Deploy**. Your site is live at a `something.netlify.app` address within a minute or two.

## 3. Connect your domain (5 min, plus DNS time)

1. In Netlify, open **Domain management > Add a domain** and type your domain.
2. Follow Netlify's instructions to point the domain at Netlify, at whichever company you bought it from. HTTPS is set up for you automatically.
3. Update `SITE_URL` in Netlify and the Site URL in Supabase to the real domain, then redeploy.

## 4. Make yourself a moderator (2 min)

1. On the live site, click **Sign in > Create account** and confirm your email.
2. In Supabase **SQL Editor**, run this with your email:
   ```sql
   update public.profiles set is_moderator = true
   where id = (select id from auth.users where email = 'you@example.com');
   ```
3. Reload the site. A **Moderate** link appears in the header, and it opens the queue at `/moderate/`.

## 5. Tell Google about the site

1. Add the domain in [Google Search Console](https://search.google.com/search-console) and verify it. Netlify DNS makes this easy.
2. Submit `https://YOUR-DOMAIN/sitemap.xml`.

## How moderation works

- Every new board, review and comment is saved as **pending**. Only its author and moderators can see it.
- Moderators approve or turn down posts at `/moderate/`. Turned-down posts need a short reason, which the author sees on their account page.
- Claude can moderate for you too. That needs the Supabase **service_role** key added as a secret in the Claude cloud environment, never pasted in chat. Ask Claude to walk you through it.

## Making changes

Every push to the `main` branch rebuilds the site automatically. Board reviews live in `data/boards.json`.
