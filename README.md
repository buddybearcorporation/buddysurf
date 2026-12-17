# BuddySurf

Surfboard reviews and a moderated community, built as a static site with Supabase for accounts and posts.

- `data/boards.json`: crew reviews, including grades, sub-scores, wave and level ranges, and fit notes
- `data/breaks.json`: 50 world break guides (map position, season, swell, wind, tide, crowd, how to surf it, tips, hazards, crew byline, photo credit)
- `data/camps.json`: top 20 surf camps with the Google rating and review count used for the score, and the date they were checked
- `src/travel.mjs`: builds `/breaks/`, every break page, `/camps/` and `/crew/`
- `public/img/world.svg`: world land outline from Natural Earth (public domain) via world-atlas
- `src/build.mjs`: builds every page into `dist/` (no dependencies), plus `sitemap.xml` and `robots.txt`
- `src/base.css`, `src/site.css`: styles
- `public/`: client script (`app.js`), images and favicon, copied as-is
- `supabase/schema.sql`: tables, row-level security and photo storage
- `netlify.toml`: build and headers

Build locally with `node src/build.mjs`, then serve `dist/` with any static server, for example `npx serve dist`.

Launch steps are in [LAUNCH.md](LAUNCH.md).
