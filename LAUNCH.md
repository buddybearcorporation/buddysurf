# Launching BuddySurf

About 30 minutes. Do the steps in order.

## 1. Database (done)

Claude already set this up: the Supabase project `buddysurf` (US West), tables, security rules and photo storage. Its public URL and anon key are built into the site, so Netlify needs no settings.

## 2. Put the site on Netlify (10 min)

1. Sign in at [netlify.com](https://netlify.com) with GitHub.
2. Click **Add new site > Import an existing project > GitHub**, and choose `buddybearcorporation/buddysurf`.
3. The build settings fill themselves in from `netlify.toml`: the build command is `node src/build.mjs` and the publish folder is `dist`.
4. Optional, under **Environment variables**: `SITE_URL` = `https://YOUR-DOMAIN` once you have a domain, with no trailing slash.
5. Click **Deploy**. Your site is live at a `something.netlify.app` address within a minute or two.

## 3. Connect your domain (5 min, plus DNS time)

1. In Netlify, open **Domain management > Add a domain** and type your domain.
2. Follow Netlify's instructions to point the domain at Netlify, at whichever company you bought it from. HTTPS is set up for you automatically.
3. In Supabase, open **Authentication > URL Configuration**. Set **Site URL** to your site address, and add `https://YOUR-DOMAIN/**` under **Redirect URLs**. Without this step, the sign-up confirmation emails link to the wrong place.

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

## SoCal conditions strip

The strip under the header (`public/surf.js`) shows wave height, swell period and direction, and the next tide for eight SoCal breaks. It runs in each visitor's browser and caches the data for 3 hours, so it stays current without rebuilds.

- Waves and swell: [Open-Meteo Marine API](https://open-meteo.com/en/docs/marine-weather-api). These are offshore model values, not surf-face heights. **The free tier is for non-commercial use only.** Once the site earns money (affiliate links, ads, merch), switch to a paid Open-Meteo plan (add its API key to the request in `public/surf.js`) or another source.
- Tides: [NOAA CO-OPS](https://api.tidesandcurrents.noaa.gov/api/prod/) predictions, free and public domain. Stations: Santa Barbara 9411340, Santa Monica 9410840, Los Angeles 9410660, La Jolla 9410230.
- NOAA NDBC buoys aren't used: their data files don't allow browser requests (no CORS).
- To change the breaks, edit the `BREAKS` list at the top of `public/surf.js`.

## Analytics

BuddySurf counts its own visits, with no cookies and no outside service. `public/app.js` records page views, board views, searches, filters, saved boards, reviews, comments and sign-ups into the Supabase `events` table (set up by `supabase/analytics.sql`). No IP addresses or personal details are stored, and visitors with Do Not Track or Global Privacy Control turned on aren't counted.

Moderators see the numbers at `/stats/` (a **Stats** link appears in the header). Your own browser stops being counted once you sign in as a moderator.
