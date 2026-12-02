# BuddySurf

Surfboard reviews and a moderated community, built as a static site with Supabase for accounts and posts.

- `data/boards.json`: crew reviews, including grades, sub-scores, wave and level ranges, and fit notes
- `src/build.mjs`: builds every page into `dist/` (no dependencies), plus `sitemap.xml` and `robots.txt`
- `src/base.css`, `src/site.css`: styles
- `public/`: client script (`app.js`), images and favicon, copied as-is
- `supabase/schema.sql`: tables, row-level security and photo storage
- `netlify.toml`: build and headers

Build locally with `node src/build.mjs`, then serve `dist/` with any static server, for example `npx serve dist`.

Launch steps are in [LAUNCH.md](LAUNCH.md).
