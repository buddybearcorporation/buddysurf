# BuddySurf

Surfboard reviews and a moderated community, built as a static site with Supabase for accounts and posts.

- `data/boards.json`: crew reviews, including grades, sub-scores, wave and level ranges, and fit notes
- `src/build.mjs`: builds every page into `dist/` (no dependencies), plus `sitemap.xml` and `robots.txt`
- `src/base.css`, `src/site.css`: styles
- `data/breaks.json`, `data/camps.json`, `src/travel.mjs`, `public/travel.css`: the world breaks map and 50 break guides, the top 20 surf camps (scored from public Google ratings, with the date checked) and the crew page. Break photos in `public/img/breaks/` and `public/img/camps/` are from Wikimedia Commons, credited on each page. `public/img/world.svg` is the Natural Earth land outline (public domain).
- `public/`: client script (`app.js`), images and favicon, copied as-is
- `data/dudes/*.mjs`, `src/dudes.mjs`: Dude of the Day, fictional satirical interviews (portraits AI-generated with Realistic Vision 5.1, in `public/img/dudes/`)
- `supabase/schema.sql`: tables, row-level security and photo storage
- `netlify.toml`: build and headers

Build locally with `node src/build.mjs`, then serve `dist/` with any static server, for example `npx serve dist`.

Launch steps are in [LAUNCH.md](LAUNCH.md).
