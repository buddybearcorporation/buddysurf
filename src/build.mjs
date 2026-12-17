// BuddySurf static site builder. No dependencies: `node src/build.mjs` writes ./dist.
// Env: SITE_URL, SUPABASE_URL, SUPABASE_ANON_KEY, GOOGLE_AUTH ("true" to show the Google button).
// The Supabase defaults below are the project's public anon key and URL (safe to publish; access is enforced by row-level security).
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { poster } from "./posters.mjs";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const out = path.join(root, "dist");
const SITE = (process.env.SITE_URL || "https://buddy.surf").replace(/\/$/, "");
const boards = JSON.parse(fs.readFileSync(path.join(root, "data/boards.json"), "utf8"));
// Shaper profiles: data/shapers/*.mjs, each exporting an array. Sorted by rank.
const SHAPERS = (await Promise.all(fs.readdirSync(path.join(root, "data/shapers")).filter(f => f.endsWith(".mjs")).sort()
  .map(f => import(pathToFileURL(path.join(root, "data/shapers", f)).href)))).flatMap(m => m.default).sort((a, b) => a.rank - b.rank);
const HERO = fs.readFileSync(path.join(root, "src/hero.svg"), "utf8");
const TYPES = ["Shortboard", "Fish", "Mid-length", "Longboard", "Groveler", "Step-up"];
const LEVELS = ["Beginner", "Intermediate", "Advanced", "Expert"];
const CREW = { height: "6'0\"", weight: "", level: "intermediate to advanced", home: "" };

// ---------- helpers ----------
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const slug = s => String(s).toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const lenFt = r => { const m = (r.name + " " + r.dims).match(/(\d+)'(\d+(?:\.\d+)?)?/); return m ? +m[1] + (+(m[2] || 0)) / 12 : null; };
const fmtLen = f => `${Math.floor(f)}'${Math.round((f % 1) * 12)}"`;
const shaperName = r => r.shaper.split(/,| built by| for /)[0].trim();
const shaperSlug = r => slug(shaperName(r));
const url = p => SITE + p;
const fmtDate = d => new Date(d + "T12:00:00Z").toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" });
const stars = r => `<span class="score" role="img" aria-label="${r} out of 10"><b>${r % 1 ? r.toFixed(1) : r}</b>/10</span>`;

function pic(r, h, eager) {
  if (r.photo) return `<img class="ph" src="/img/${esc(r.photo.file)}" alt="${esc(r.name)}" ${eager ? 'fetchpriority="high"' : 'loading="lazy"'} decoding="async" style="height:${h}px">`;
  return `<svg viewBox="0 0 300 80" style="width:100%;height:${h > 200 ? 130 : 70}px" aria-hidden="true"><path d="M12 30 C60 13 160 13 160 13 C220 13 268 25 290 40 C268 55 220 67 160 67 C120 67 60 67 12 50Z" fill="#fffaf0" stroke="#1d2f55" stroke-width="2"/></svg>`;
}
const cardData = r => { const L = lenFt(r) || 0; return `data-id="${esc(r.id)}" data-type="${esc(r.type)}" data-len="${L.toFixed(2)}" data-lv="${(r.lv || [1, 4]).join(",")}" data-wv="${(r.wv || [1, 6]).join(",")}" data-rating="${r.rating}" data-date="${esc(r.date)}" data-name="${esc(r.name)}" data-text="${esc([r.name, r.shaper, r.waves, r.breaks, r.type].join(" ").toLowerCase())}"`; };
const card = r => `<a class="card" href="/boards/${esc(r.id)}/" ${cardData(r)}><div class="bd">${pic(r, 170)}</div>
  <div class="row" style="margin:0;gap:8px;justify-content:space-between;align-items:center"><span class="tag">${esc(r.type)}</span>${stars(r.rating)}</div>
  <h3>${esc(r.name)}</h3><div class="meta">${esc(r.shaper)} · ${esc(r.dims)}</div><div class="cs" data-cs="${esc(r.id)}">Crew grade ${r.rating}/10</div><p style="margin:0">${esc(r.verdict)}</p>
  <div class="meta">Best in ${esc(r.waves)} · ${esc(r.breaks)}</div></a>`;
const badge = (t, body, icon) => `<div class="badge"><svg viewBox="0 0 56 56" aria-hidden="true"><circle cx="28" cy="28" r="26" fill="#b8362b"/><circle cx="28" cy="28" r="21" fill="none" stroke="#f4ead6" stroke-width="1.5" stroke-dasharray="3 3"/><path d="${icon}" fill="none" stroke="#f4ead6" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg><div><h3>${t}</h3><p>${body}</p></div></div>`;
function rangeBar(label, lo, hi, max, ticks) { const w = 100 / max; return `<div class="rbar"><span>${label}</span><div class="rt"><b style="left:${(lo - 1) * w}%;width:${(hi - lo + 1) * w}%"></b></div><div class="rl">${ticks.map(t => `<i>${t}</i>`).join("")}</div></div>`; }
function scaleArt(r) {
  const L = lenFt(r); if (!L) return "";
  const px = 16, H = 6 * px, B = L * px, W = Math.max(H, B) + 70;
  return `<figure class="scale-art"><svg viewBox="0 0 ${W} ${B + 26}" role="img" aria-label="${esc(fmtLen(L))} board next to a 6 ft rider">
   <g transform="translate(20 ${B + 6})"><circle cx="13" cy="${-H + 9}" r="8" fill="#1d2f55"/><path d="M13 ${-H + 18} V${-H * 0.45} M13 ${-H * 0.45} L5 0 M13 ${-H * 0.45} L21 0 M13 ${-H + 26} L2 ${-H * 0.55} M13 ${-H + 26} L24 ${-H * 0.55}" stroke="#1d2f55" stroke-width="5" stroke-linecap="round"/></g>
   <g transform="translate(62 ${B + 6})"><path d="M10 ${-B} C22 ${-B} 22 ${-B * 0.7} 22 ${-B * 0.5} C22 ${-B * 0.2} 18 -2 14 0 L6 0 C2 -2 -2 ${-B * 0.2} -2 ${-B * 0.5} C-2 ${-B * 0.7} -2 ${-B} 10 ${-B}Z" fill="#f4ead6" stroke="#b8362b" stroke-width="2.5"/></g>
   <path d="M8 ${B + 6.5} H${W - 8}" stroke="#c9b48a" stroke-width="2"/>
   <text x="${W - 6}" y="${B + 22}" text-anchor="end" font-size="12" fill="#5b6478">${esc(fmtLen(L))} board, 6'0" rider</text></svg></figure>`;
}
function alsoConsider(r) {
  const L = lenFt(r) || 9;
  return boards.filter(x => x.id !== r.id).map(x => ({ x, d: Math.abs((lenFt(x) || 9) - L) + (x.type === r.type ? 0 : 1) + (x.lv && r.lv && x.lv[0] <= r.lv[1] && x.lv[1] >= r.lv[0] ? 0 : 1.5) }))
    .sort((a, b) => a.d - b.d || b.x.rating - a.x.rating).slice(0, 3).map(o => o.x);
}

// ---------- layout ----------
const NAV = [["/", "Home"], ["/boards/", "Board reviews"], ["/shapers/", "Shapers"], ["/review/", "Write a review"], ["/community/", "Community"]];
function layout({ path: p, title, desc, body, ld, image, noindex }) {
  const canon = url(p);
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${canon}">
${noindex ? '<meta name="robots" content="noindex">' : ""}
<meta property="og:type" content="website"><meta property="og:site_name" content="BuddySurf"><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}"><meta property="og:url" content="${canon}">
<meta property="og:image" content="${url(image || "/img/og.png")}"><meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="preload" href="/fonts/archivo-latin.woff2" as="font" type="font/woff2" crossorigin><link rel="preload" href="/fonts/inter-latin.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/styles.css">
<link rel="stylesheet" href="/theme.css">
${ld ? `<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, "\\u003c")}</script>` : ""}
<script src="/config.js"></script>
<script type="module" src="/app.js"></script>
<script type="module" src="/surf.js"></script>
</head>
<body>
<a class="skip" href="#main">Skip to content</a>
<header><div class="wrap">
  <a class="logo" href="/" aria-label="BuddySurf home"><svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="19" fill="#b8362b" stroke="#f4ead6" stroke-width="2"/><path d="M20 5 L23.5 15 L34 15 L25.5 21.5 L28.5 32 L20 25.5 L11.5 32 L14.5 21.5 L6 15 L16.5 15 Z" fill="#f4ead6"/></svg>BuddySurf</a>
  <nav aria-label="Main">${NAV.map(([h, t]) => `<a href="${h}"${(h === "/" ? p === "/" : p.startsWith(h)) ? ' aria-current="page"' : ""}>${t}</a>`).join("")}<span id="authslot"><a href="/login/" class="signin">Sign in</a></span></nav>
</div></header>
<section id="conditions" class="cond" aria-label="SoCal surf conditions today" hidden></section>
<main id="main">${body}</main>
<footer class="band"><div class="wrap">
  <span class="logo">BuddySurf</span>
  <span>Board reviews by surfers, for surfers. Est. 2026.</span>
  <span><a href="/how-we-review/">How we review</a> · <a href="/how-we-review/#guidelines">Posting guidelines</a> · <a href="/guides/">Guides</a></span>
</div></footer>
</body>
</html>`;
}

// ---------- pages ----------
const pages = [];
const add = (p, html) => pages.push([p, html]);

// Home hero carousel: the reviews pitch, then shaper stories and break guides you can swipe through.
// Picks rotate weekly (at build time) so the homepage stays fresh between deploys.
const BREAKS = JSON.parse(fs.readFileSync(path.join(root, "data/breaks.json"), "utf8")).filter(b => b.photo);
function heroCarousel() {
  const wk = Math.floor(Date.now() / 6048e5), sh = i => SHAPERS[(wk * 3 + i * 7) % SHAPERS.length], br = i => BREAKS[(wk * 5 + i * 17) % BREAKS.length];
  const slide = (n, kicker, inner, art, cls = "") => `<div class="slide${cls}" role="group" aria-roledescription="slide" aria-label="${n} of 5: ${esc(kicker)}" id="hs-${n}"><div class="wrap">${inner}${art}</div></div>`;
  const shaper = (p, n) => slide(n, `Shaper story: ${p.name}`, `<div class="copy"><span class="kick">Shaper story · No. ${p.rank} of ${SHAPERS.length}</span>
   <h2 class="h1">${esc(p.name)}</h2><p class="sub">${esc(p.life)} · ${esc(p.label)}</p><p>${esc(p.tagline)}</p>
   <div class="row"><a class="btn solid" href="/shapers/${esc(p.slug)}/">Read the story</a><a class="btn" href="/shapers/">All ${SHAPERS.length} shapers</a></div></div>`,
    `<a class="art poster-art" href="/shapers/${esc(p.slug)}/" tabindex="-1">${poster(p, 380, esc)}</a>`, " s-shaper");
  const brk = (b, n) => slide(n, `Break guide: ${b.name}`, `<div class="copy"><span class="kick">Break guide · ${esc(b.region)}</span>
   <h2 class="h1">${esc(b.name)}</h2><p class="sub">${esc(b.area)}, ${esc(b.country)}</p>
   <dl class="facts"><div><dt>Wave</dt><dd>${esc(b.kind)}, ${esc(b.dir)}</dd></div><div><dt>Level</dt><dd>${esc(b.level)}</dd></div><div><dt>Season</dt><dd>${esc(b.season)}</dd></div><div><dt>Size</dt><dd>${esc(b.size)}</dd></div></dl>
   <div class="row"><a class="btn solid" href="/breaks/${esc(b.id)}/">Read the guide</a><a class="btn" href="/breaks/">World map of breaks</a></div></div>`,
    `<figure class="art photo-art"><a href="/breaks/${esc(b.id)}/" tabindex="-1"><img src="/img/breaks/${esc(b.photo.file)}.jpg" alt="${esc(b.photo.caption)}" width="${b.photo.w}" height="${b.photo.h}" loading="lazy" decoding="async"></a>
   <figcaption>Photo: <a href="${esc(b.photo.source)}" target="_blank" rel="noopener">${esc(b.photo.credit)}</a>, ${esc(b.photo.license)}</figcaption></figure>`, " s-break");
  const first = slide(1, "Board reviews", `<div class="copy">
   <h1>Real reviews of real boards, from the people who ride them</h1>
   <p>BuddySurf is a crew of everyday surfers comparing notes on the boards in our quivers. Find out how a board paddles, where it shines and where it struggles before you buy.</p>
   <div class="row"><a class="btn solid" href="/boards/">Browse board reviews</a><a class="btn" href="/review/">Review your board</a></div></div>`, HERO, " s-reviews");
  const labels = ["Board reviews", sh(0).name, br(0).name, sh(1).name, br(1).name];
  return `<section class="band hero hcar" aria-roledescription="carousel" aria-label="Featured on BuddySurf">
  <div class="track" tabindex="0">${first}${shaper(sh(0), 2)}${brk(br(0), 3)}${shaper(sh(1), 4)}${brk(br(1), 5)}</div>
  <div class="hnav wrap"><button class="arr prev" type="button" aria-label="Previous slide">‹</button>
   <div class="dots">${labels.map((l, i) => `<button type="button" aria-label="Show slide ${i + 1}: ${esc(l)}"${i ? "" : ' aria-current="true"'} data-i="${i}"></button>`).join("")}</div>
   <button class="arr next" type="button" aria-label="Next slide">›</button></div></section>`;
}

// Home
const byRating = [...boards].sort((a, b) => b.rating - a.rating);
add("/", layout({
  path: "/", title: "BuddySurf: honest surfboard reviews from real surfers",
  desc: "Longboard and mid-length surfboard reviews with grades, sub-scores and ride notes from the BuddySurf crew and community.",
  ld: { "@context": "https://schema.org", "@type": "WebSite", name: "BuddySurf", url: SITE },
  body: `${heroCarousel()}
  <div class="stripes" aria-hidden="true"></div>
  <section class="band"><div class="wrap"><div class="head"><h2>Our whole rack!</h2><a class="back" href="/boards/">Filter and search reviews</a></div>
   <div class="side"><div class="grid g2">${byRating.map(card).join("")}</div>
   <aside class="rate"><h3>How we rate a board</h3><p>Every board gets an overall grade out of 10, plus the same four sub-scores so any two boards compare, and one extra score for what that board does best. <a href="/how-we-review/">How we review</a></p>
   ${badge("Paddle", "How early it gets into waves and how easy it is to get back out.", "M14 34 Q22 26 28 34 T42 34 M28 16 V28")}
   ${badge("Glide", "How well it makes and holds speed through flat or slow sections.", "M14 36 L26 24 L32 30 L42 18 M34 18 H42 V26")}
   ${badge("Turns", "How quickly it goes rail to rail and how it holds through a carve.", "M16 36 Q16 18 34 18 M28 12 L34 18 L28 24")}
   ${badge("Forgiveness", "How kindly it treats a late takeoff, a bad stance or choppy water.", "M28 40 C14 30 14 20 22 18 C26 17 28 20 28 22 C28 20 30 17 34 18 C42 20 42 30 28 40Z")}
   <div class="scale"><b>The grade scale</b><span><i>9 to 10</i>Standout, one of the best we've ridden</span><span><i>7 to 8.5</i>Recommended, with a clear sweet spot</span><span><i>5 to 6.5</i>Right for some riders, not for most</span><span><i>Under 5</i>Hard to recommend</span></div>
   </aside></div></div></section>
  <section class="band comm"><div class="wrap"><h2>Ridden something we haven't?</h2><p style="max-width:38em;margin:0 auto 20px">Add a board, review one that's already on the rack, or join the conversation on a board page. A moderator checks every post before it goes live.</p>
   <div class="row" style="justify-content:center"><a class="btn solid" href="/review/">Review a board</a><a class="btn" href="/community/">See the community</a></div></div></section>`
}));

// Board list
add("/boards/", layout({
  path: "/boards/", title: "Surfboard reviews: longboards and mid-lengths | BuddySurf",
  desc: `${boards.length} surfboard reviews with grades out of 10, sub-scores for paddle, glide, turns and forgiveness, and ride notes.`,
  body: `<section class="band"><div class="wrap"><div class="head"><div><h1>Board reviews</h1><p class="meta" style="margin:0">Honest takes on longboards, mids and everything in between.</p></div><a class="btn solid" href="/review/">Write a review</a></div>
   <div class="filters" role="group" aria-label="Filter by board type">${["All", ...TYPES].map(t => `<button class="chip" data-type="${t}" aria-pressed="${t === "All"}">${t}</button>`).join("")}</div>
   <div class="filters"><input id="q" type="search" placeholder="Search board, shaper or wave" aria-label="Search reviews">
   <select id="len" aria-label="Board length"><option value="">Any length</option><option value="s">Under 8'6"</option><option value="m">8'6" to 9'5"</option><option value="l">9'6" and longer</option></select>
   <select id="lvl" aria-label="Your level"><option value="">Any level</option>${LEVELS.slice(0, 3).map((l, i) => `<option value="${i + 1}">${l}</option>`).join("")}</select>
   <select id="wave" aria-label="Wave size"><option value="">Any waves</option><option value="small">Knee to waist (1 to 2 ft)</option><option value="mid">Chest to head (3 to 5 ft)</option><option value="big">Overhead (6 ft+)</option></select>
   <select id="sort" aria-label="Sort reviews"><option value="top">Top rated</option><option value="new">Newest first</option><option value="name">Board name A to Z</option></select></div>
   <p class="meta" id="count">${boards.length} reviews</p>
   <div class="grid" id="results">${byRating.map(card).join("")}</div>
   <div class="msg" id="none" hidden>No reviews match that yet. <a href="/review/">Be the first to review one.</a></div>
   <h2 style="margin-top:48px">Community boards</h2><div class="grid" id="cboards"><p class="meta">Boards added by the community show up here once approved.</p></div>
  </div></section>`
}));

// Board detail pages
for (const r of boards) {
  const sc = Object.entries(r.scores || {});
  const L = lenFt(r);
  const ld = {
    "@context": "https://schema.org", "@type": "Product", name: r.name, brand: { "@type": "Brand", name: shaperName(r) }, category: r.type + " surfboard",
    ...(r.photo ? { image: url("/img/" + r.photo.file) } : {}),
    review: { "@type": "Review", author: { "@type": "Organization", name: "BuddySurf" }, datePublished: r.date, reviewBody: r.verdict, name: `${r.name} review`,
      reviewRating: { "@type": "Rating", ratingValue: r.rating, bestRating: 10, worstRating: 0 },
      positiveNotes: { "@type": "ItemList", itemListElement: r.pros.map((p, i) => ({ "@type": "ListItem", position: i + 1, name: p })) },
      negativeNotes: { "@type": "ItemList", itemListElement: r.cons.map((p, i) => ({ "@type": "ListItem", position: i + 1, name: p })) } }
  };
  add(`/boards/${r.id}/`, layout({
    path: `/boards/${r.id}/`, title: `${r.name} review: ${r.rating}/10 | BuddySurf`, desc: `${r.name} by ${shaperName(r)}. ${r.verdict}`.slice(0, 158), ld,
    image: r.photo ? "/img/" + r.photo.file : null,
    body: `<section class="band"><div class="wrap"><nav class="crumbs" aria-label="Breadcrumb"><a href="/boards/">Board reviews</a> › <a href="/shapers/${shaperSlug(r)}/">${esc(shaperName(r))}</a></nav>
   <div class="head" style="margin-top:8px"><div><span class="tag">${esc(r.type)}</span><h1 style="margin-top:10px">${esc(r.name)} review</h1><div class="meta">Shaped by ${esc(r.shaper)}</div></div>
   <div style="text-align:right"><div class="big-score">${stars(r.rating)}</div><div class="cs" data-cs="${esc(r.id)}">Crew grade</div><button class="save" data-save="${esc(r.id)}" aria-pressed="false" style="margin-top:10px">Save board</button></div></div>
   <div class="sheet"><div><div class="big">${pic(r, 440, true)}${r.photo ? `<p class="note" style="margin:8px 0 0;text-align:center">Photo: ${esc(r.photo.credit)}</p>` : ""}</div>
     <p class="verdict" style="margin-top:24px">${esc(r.verdict)}</p>
     ${r.forWho ? `<div class="fit"><div class="yes"><h2 class="h3">Who it's for</h2><p>${esc(r.forWho)}</p></div><div class="no"><h2 class="h3">Skip it if</h2><p>${esc(r.skip)}</p></div></div>` : ""}
     <div class="pc"><div class="pro"><h2 class="h3">What works</h2><ul>${r.pros.map(p => `<li>${esc(p)}</li>`).join("")}</ul></div><div class="con"><h2 class="h3">What doesn't</h2><ul>${r.cons.map(p => `<li>${esc(p)}</li>`).join("")}</ul></div></div>
     <h2 class="h3">The full review</h2>${[].concat(r.body).map(b => `<p>${esc(b)}</p>`).join("")}
     <p class="meta">Reviewed by ${esc(r.rider)}${r.desk ? "" : ` (rider ${CREW.height}${CREW.weight ? ", " + CREW.weight : ""}, ${CREW.level}${CREW.home ? ", home break " + CREW.home : ""})`} · Suits ${esc(r.skill)} · <time datetime="${esc(r.date)}">${fmtDate(r.date)}</time></p>
     ${r.desk ? '<p class="note">Desk review: written from maker specs and owner reviews, not yet ridden by the BuddySurf crew.</p>' : ""}
     ${r.sources ? `<h2 class="h3" style="font-size:17px;margin-top:20px">Specs and background from</h2><ul class="meta">${r.sources.map(([t, u]) => `<li><a href="${esc(u)}" target="_blank" rel="noopener">${esc(t)}</a></li>`).join("")}</ul>` : ""}</div>
    <aside><div class="big"><h2 class="h3">Specs</h2><table><tbody>
     ${[["Dimensions", r.dims], ["Volume", r.vol], ["Fins", r.fins], ...(r.price ? [["Price", r.price]] : []), ["Rider level", r.skill], ["Wave size", r.waves], ["Break type", r.breaks]].map(([k, v]) => `<tr><th>${k}</th><td>${esc(v || "Not given")}</td></tr>`).join("")}</tbody></table>
     ${sc.length ? `<h2 class="h3" style="margin-top:24px">Sub-scores out of 10</h2>${sc.map(([k, v]) => `<div class="bar"><span>${esc(k)}</span><i><b style="width:${v * 10}%"></b></i><span>${v}</span></div>`).join("")}<p class="note" style="margin:6px 0 0"><a href="/how-we-review/#scores">What the scores mean</a></p>` : ""}
     ${r.wv ? `<h2 class="h3" style="margin-top:24px">Where it works</h2>${rangeBar(`Waves: ${r.wv[0]} to ${r.wv[1]}${r.wv[1] >= 6 ? "+" : ""} ft`, r.wv[0], r.wv[1], 6, ["1 ft", "2", "3", "4", "5", "6+ ft"])}${rangeBar(`Level: ${LEVELS[r.lv[0] - 1]}${r.lv[1] > r.lv[0] ? " to " + LEVELS[r.lv[1] - 1] : ""}`, r.lv[0], r.lv[1], 4, LEVELS)}` : ""}
     ${scaleArt(r)}</div></aside></div>
   <h2 style="margin-top:48px">Also consider</h2><div class="grid">${alsoConsider(r).map(card).join("")}</div>
   <div class="cbox" id="cbox" data-board="${esc(r.id)}"><div class="head"><h2 style="margin:0">Community reviews</h2><a class="btn solid" href="/review/?board=${esc(r.id)}">Review this board</a></div><div id="clist"><p class="meta">Loading community reviews…</p></div></div>
  </div></section>`
  }));
}

// Community board (dynamic, client-rendered)
add("/board/", layout({ path: "/board/", title: "Community board | BuddySurf", desc: "A board added by the BuddySurf community.", noindex: true,
  body: `<section class="band"><div class="wrap" id="cboard"><p class="meta">Loading board…</p></div></section>` }));

// Shaper hubs
const shapers = {};
for (const r of boards) (shapers[shaperSlug(r)] ||= { name: shaperName(r), boards: [] }).boards.push(r);
const profileBySlug = Object.fromEntries(SHAPERS.flatMap(p => [p.slug, ...(p.hubs || [])].map(h => [h, p])));
for (const [s, v] of Object.entries(shapers)) {
  if (SHAPERS.some(p => p.slug === s)) continue; // the profile page at this address lists these boards
  const prof = profileBySlug[s];
  add(`/shapers/${s}/`, layout({ path: `/shapers/${s}/`, title: `${v.name} surfboard reviews | BuddySurf`,
    desc: `Reviews of ${v.boards.length} ${v.name} board${v.boards.length > 1 ? "s" : ""}: ${v.boards.map(b => b.name).join(", ")}.`.slice(0, 158),
    body: `<section class="band"><div class="wrap"><nav class="crumbs"><a href="/boards/">Board reviews</a> › Shapers</nav><h1>${esc(v.name)} surfboard reviews</h1>
    <p class="meta">${v.boards.length} board${v.boards.length > 1 ? "s" : ""} reviewed, sorted by grade.${prof ? ` Read our profile of <a href="/shapers/${prof.slug}/">${esc(prof.name)}</a>.` : ""}</p><div class="grid">${v.boards.sort((a, b) => b.rating - a.rating).map(card).join("")}</div></div></section>` }));
}

// Shaper profiles: /shapers/ index plus one long-form page per shaper
const initials = n => n.split(/\s+/).filter(w => /^[A-Z]/.test(w)).map(w => w[0]).slice(0, 2).join("");
const medal = (p, size) => `<svg class="medal" viewBox="0 0 120 120" width="${size}" height="${size}" aria-hidden="true"><circle cx="60" cy="60" r="57" fill="#d1302a"/><circle cx="60" cy="60" r="48" fill="none" stroke="#f4ead6" stroke-width="2" stroke-dasharray="4 4"/><circle cx="60" cy="60" r="40" fill="#1d2f55"/><text x="60" y="70" text-anchor="middle" font-family="Alfa Slab One, serif" font-size="30" fill="#f4ead6">${esc(initials(p.name))}</text><text x="60" y="23" text-anchor="middle" font-family="Work Sans, sans-serif" font-weight="700" font-size="11" fill="#f4ead6">No. ${p.rank}</text></svg>`;
const reviewedFor = p => boards.filter(b => [p.slug, ...(p.hubs || [])].includes(shaperSlug(b))).sort((a, b) => b.rating - a.rating);
// Portrait (p.photo: {file in public/img/shapers/, credit, license, link}) if we have one, else our original poster of their signature board.
const shaperPic = (p, size, caption) => {
  if (p.photo) return `<figure class="spic"><img src="/img/shapers/${esc(p.photo.file)}" alt="${esc(p.name)}" width="${size}" height="${size}" loading="lazy" decoding="async">${caption ? `<figcaption>Photo: ${p.photo.link ? `<a href="${esc(p.photo.link)}" target="_blank" rel="noopener">${esc(p.photo.credit)}</a>` : esc(p.photo.credit)}${p.photo.license ? `, ${esc(p.photo.license)}` : ""}</figcaption>` : ""}</figure>`;
  return `<figure class="spic art">${poster(p, size, esc)}${caption ? `<figcaption>Original BuddySurf artwork: ${esc(p.board.name)}</figcaption>` : ""}</figure>`;
};
const paras = a => a.map(t => `<p>${esc(t)}</p>`).join("");

add("/shapers/", layout({ path: "/shapers/", title: "The 20 greatest surfboard shapers in the world | BuddySurf",
  desc: "Profiles of the 20 most influential surfboard shapers: their stories, shaping styles and most popular boards, from Dick Brewer to Hayden Cox.",
  ld: { "@context": "https://schema.org", "@type": "ItemList", name: "The 20 greatest surfboard shapers", itemListElement: SHAPERS.map(p => ({ "@type": "ListItem", position: p.rank, url: url(`/shapers/${p.slug}/`), name: p.name })) },
  body: `<section class="band"><div class="wrap prose-wide"><h1>The 20 greatest shapers in the world</h1>
  <p>Every board you ride carries ideas from a handful of people. These are the twenty shapers we think shaped surfing the most, from the balsa pioneers of the 1950s to the designers behind today's best-selling boards. Each profile covers their story, how they shape and the board they're best known for.</p>
  <p class="note">Our ranking weighs influence on design, the surfers and titles their boards carried, and how many people ride their ideas today. Disagree? Tell us in the <a href="/community/">community</a>.</p>
  <ol class="shlist">${SHAPERS.map(p => `<li><a href="/shapers/${p.slug}/">${shaperPic(p, 72)}<span><b>${p.rank}. ${esc(p.name)}</b><span class="meta">${esc(p.label)} · ${esc(p.from.split(/[;,(]/)[0])}</span><span>${esc(p.tagline)}</span><span class="sig">Best known for: ${esc(p.board.name)}</span></span></a></li>`).join("")}</ol>
  </div></section>` }));

SHAPERS.forEach((p, i) => {
  const prev = SHAPERS[i - 1], next = SHAPERS[i + 1];
  const reviewed = reviewedFor(p);
  add(`/shapers/${p.slug}/`, layout({ path: `/shapers/${p.slug}/`, title: `${p.name}: shaper profile, style and best-known board | BuddySurf`,
    desc: `${p.tagline} ${p.name}'s story, shaping style and most popular board.`.slice(0, 158),
    ld: { "@context": "https://schema.org", "@type": "ProfilePage", mainEntity: { "@type": "Person", name: p.name, ...(p.nick ? { alternateName: p.nick } : {}), jobTitle: "Surfboard shaper", description: p.tagline, worksFor: { "@type": "Organization", name: p.label } } },
    body: `<section class="band shead"><div class="wrap"><nav class="crumbs" aria-label="Breadcrumb"><a href="/shapers/">The 20 greatest shapers</a> › No. ${p.rank}</nav>
    <div class="sh-top">${shaperPic(p, 170, true)}<div><h1>${esc(p.name)}${p.nick ? ` <small>"${esc(p.nick)}"</small>` : ""}</h1><p class="lede">${esc(p.tagline)}</p><p class="meta">${esc(p.life)} · ${esc(p.from)}</p></div></div>
    <dl class="quick">${p.quick.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join("")}</dl></div></section>
  <div class="stripes" aria-hidden="true"></div>
  <section class="band"><div class="wrap sh-body"><article class="prose">
    <h2 id="bio">1. The story</h2>${paras(p.bio)}
    <h2 id="style">2. Shaping style</h2><p>${esc(p.styles.intro)}</p>
    <div class="traits">${p.styles.traits.map(([t, d]) => `<div><h3>${esc(t)}</h3><p>${esc(d)}</p></div>`).join("")}</div>
    <h2 id="board">3. Most popular board</h2>
    <div class="pop"><div class="pop-h"><span class="tag">${esc(p.board.year)}</span><h3>${esc(p.board.name)}</h3></div>${paras(p.board.story)}<p class="why"><b>Why it mattered:</b> ${esc(p.board.why)}</p></div>
    <h2 id="facts">Did you know?</h2><ul class="dyk">${p.facts.map(f => `<li>${esc(f)}</li>`).join("")}</ul>
    ${reviewed.length ? `<h2 id="rack">On the BuddySurf rack</h2><p>We've reviewed ${reviewed.length} board${reviewed.length > 1 ? "s" : ""} from ${esc(p.name.split(" ")[0])}'s designs.</p><div class="grid">${reviewed.map(card).join("")}</div>` : ""}
    <h2 class="h3" style="font-size:17px;margin-top:36px">Sources</h2><ul class="meta">${p.sources.map(([t, u]) => `<li><a href="${esc(u)}" target="_blank" rel="noopener">${esc(t)}</a></li>`).join("")}</ul>
    <nav class="pn" aria-label="More shapers">${prev ? `<a href="/shapers/${prev.slug}/">‹ No. ${prev.rank} ${esc(prev.name)}</a>` : "<span></span>"}<a href="/shapers/">All 20</a>${next ? `<a href="/shapers/${next.slug}/">No. ${next.rank} ${esc(next.name)} ›</a>` : "<span></span>"}</nav>
  </article>
  <aside class="toc"><b>On this page</b><a href="#bio">The story</a><a href="#style">Shaping style</a><a href="#board">Most popular board</a><a href="#facts">Did you know?</a>${reviewed.length ? '<a href="#rack">On our rack</a>' : ""}</aside></div></section>` }));
});

// Guides ("best for" hubs)
const GUIDES = [
  ["best-longboards-for-beginners", "Best longboards and mids for beginners", "The most forgiving boards on our rack for surfers still learning, ranked by Forgiveness and Paddle.", b => b.lv && b.lv[0] === 1, b => (b.scores.Forgiveness || 0) + (b.scores.Paddle || 0) + b.rating],
  ["best-boards-for-small-waves", "Best boards for small waves", "Boards that keep working in knee to waist-high surf, ranked by Paddle and Glide.", b => b.wv && b.wv[0] === 1, b => (b.scores.Paddle || 0) + (b.scores.Glide || 0) + b.rating],
  ["best-performance-longboards", "Best performance longboards", "Logs and mids that turn hard and still trim, ranked by Turns and overall grade.", b => (b.scores.Turns || 0) >= 7, b => (b.scores.Turns || 0) + b.rating * 1.5],
  ["best-noseriders", "Best noseriders", "The boards on our rack that spend the most time with ten over, ranked by Noseriding score.", b => b.scores.Noseriding, b => (b.scores.Noseriding || 0) * 2 + b.rating],
];
for (const [s, t, d, f, score] of GUIDES) {
  const list = boards.filter(f).sort((a, b) => score(b) - score(a));
  add(`/guides/${s}/`, layout({ path: `/guides/${s}/`, title: `${t} (${new Date().getFullYear()}) | BuddySurf`, desc: d,
    ld: { "@context": "https://schema.org", "@type": "ItemList", name: t, itemListElement: list.map((b, i) => ({ "@type": "ListItem", position: i + 1, url: url(`/boards/${b.id}/`), name: b.name })) },
    body: `<section class="band"><div class="wrap prose-wide"><nav class="crumbs"><a href="/guides/">Guides</a></nav><h1>${esc(t)}</h1><p>${esc(d)} Every board here has been ridden by the BuddySurf crew unless it's marked as a desk review.</p>
    <ol class="ranked">${list.map((b, i) => `<li><div class="rk">${i + 1}</div><a href="/boards/${b.id}/" class="rkimg">${pic(b, 150)}</a><div><h2 class="h3"><a href="/boards/${b.id}/">${esc(b.name)}</a> ${stars(b.rating)}</h2><p class="meta">${esc(b.shaper)} · ${esc(b.dims)}</p><p><b>Why it's here:</b> ${esc(b.forWho || b.verdict)}</p><p class="meta">Skip it if: ${esc(b.skip || "")}</p></div></li>`).join("")}</ol>
    <p class="note">Rankings come from our grades and sub-scores. See <a href="/how-we-review/">how we review</a>.</p></div></section>` }));
}
add("/guides/", layout({ path: "/guides/", title: "Surfboard buying guides | BuddySurf", desc: "Which board should you ride? Guides built from our surfboard reviews.",
  body: `<section class="band"><div class="wrap"><h1>Guides</h1><div class="grid">${GUIDES.map(([s, t, d]) => `<a class="card" href="/guides/${s}/"><h2 class="h3">${esc(t)}</h2><p style="margin:0">${esc(d)}</p></a>`).join("")}</div>
  <h2 style="margin-top:40px">Reviews by shaper</h2><ul class="cols">${Object.entries(shapers).sort((a, b) => a[1].name.localeCompare(b[1].name)).map(([s, v]) => `<li><a href="/shapers/${s}/">${esc(v.name)}</a> (${v.boards.length})</li>`).join("")}</ul></div></section>` }));

// How we review
add("/how-we-review/", layout({ path: "/how-we-review/", title: "How we review surfboards | BuddySurf", desc: "Who rides the boards, what the grades and sub-scores mean, our disclosure and the community posting guidelines.",
  body: `<section class="band"><div class="wrap prose"><h1>How we review</h1>
  <p>Every crew review on BuddySurf comes from boards we have actually paddled out on. We write down how each board paddles, glides, turns and forgives mistakes, then grade it against the other boards we've ridden.</p>
  <h2>Who rides the boards</h2><p>The BuddySurf crew rider is ${CREW.height} and surfs at an ${CREW.level} level${CREW.home ? `, mostly at ${CREW.home}` : ""}. Volume and float feel different for lighter and heavier surfers, so check the community reviews for riders closer to your size.</p>
  <h2>The grade</h2><p>Each board gets an overall grade out of 10. The overall grade is the crew's call, not an average of the sub-scores.</p>
  <ul><li><b>9 to 10:</b> standout, one of the best we've ridden</li><li><b>7 to 8.5:</b> recommended, with a clear sweet spot</li><li><b>5 to 6.5:</b> right for some riders, not for most</li><li><b>Under 5:</b> hard to recommend</li></ul>
  <h2 id="scores">The sub-scores</h2><p>Every board is scored on the same four things, so you can compare any two boards. A fifth score covers what matters most for that board, such as noseriding or versatility.</p>
  <ul><li><b>Paddle:</b> how early it gets into waves and how easily it gets back out. 10 catches almost anything.</li><li><b>Glide:</b> how well it makes and holds speed through flat sections. 10 keeps running where others stall.</li><li><b>Turns:</b> how quickly it goes rail to rail and holds a carve. 10 turns like a much shorter board.</li><li><b>Forgiveness:</b> how kindly it treats a late takeoff, bad footwork or choppy water. 10 rarely punishes a mistake.</li></ul>
  <h2>Desk reviews</h2><p>A board marked as a desk review is written from maker specs and owner reviews, and hasn't been ridden by the crew yet. We say so on its page.</p>
  <h2>Disclosure</h2><p>Nobody pays for a review on BuddySurf, and makers don't see reviews before they go live. BuddySurf doesn't sell boards and has no affiliate links. If that ever changes, we'll say so on every page where it applies. Board photos come from the makers and shops named under each photo, used with permission.</p>
  <h2 id="guidelines">Posting guidelines</h2><p>Every community post is checked by a moderator before it goes live.</p>
  <ul><li>Review boards you've actually ridden, and say how many sessions.</li><li>Good and bad reviews are both welcome. Be honest and specific.</li><li>Add your height, weight and level so readers can compare.</li><li>Add at least one real photo of your board. No photos of other people without their OK.</li><li>No ads, spam, personal attacks or made-up specs.</li><li>Keep comments about the board and the waves.</li></ul>
  <p>Posts that break these rules aren't published, and you'll see a short reason on your <a href="/account/">account page</a>.</p>
  <div class="row"><a class="btn solid" href="/review/">Review a board</a><a class="btn" href="/boards/">Browse the reviews</a></div></div></section>` }));

// Review form
add("/review/", layout({ path: "/review/", title: "Review a surfboard | BuddySurf", desc: "Add photos and a review of a board you've ridden. Every post is checked by a moderator.", noindex: true,
  body: `<section class="band"><div class="wrap"><h1>Review a board</h1><p class="meta" style="max-width:42em">Please read the <a href="/how-we-review/#guidelines">posting guidelines</a> first. Every review is checked by a moderator before it goes live, usually within a day.</p>
  <div id="cfgmsg"></div>
  <form id="f" novalidate>
   <fieldset class="step"><legend>1. Photos of your board</legend>
    <p class="meta" style="margin:0">Add 1 to 4 photos: the deck, the bottom and fins, and one of you with the board if you can.</p>
    <label class="drop" id="drop"><input type="file" id="pics" accept="image/*" multiple><b>Choose photos</b><br><span class="meta">or drop them here · JPG or PNG</span></label>
    <div class="thumbs" id="thumbs"></div></fieldset>
   <fieldset class="step"><legend>2. Your review</legend>
   <label>Which board?<select name="board"><option value="__new">A board that isn't on BuddySurf yet</option>${[...boards].sort((a, b) => a.name.localeCompare(b.name)).map(b => `<option value="${esc(b.id)}">${esc(b.name)} (${esc(shaperName(b))})</option>`).join("")}</select></label>
   <fieldset id="nb" class="newboard"><legend>New board details</legend>
    <div class="two"><label>Board name and length<input name="name" maxlength="60" placeholder="e.g. Model T 9'2&quot;"></label><label>Shaper or brand<input name="shaper" maxlength="60"></label></div>
    <div class="two"><label>Board type<select name="type">${TYPES.map(t => `<option${t === "Longboard" ? " selected" : ""}>${t}</option>`).join("")}</select></label><label>Dimensions<input name="dims" placeholder="e.g. 9'2&quot; x 23&quot; x 3&quot;" maxlength="40"></label></div>
    <div class="two"><label>Volume (if known)<input name="vol" placeholder="e.g. 70 L" maxlength="20"></label><label>Fins<input name="fins" placeholder="e.g. Single fin box" maxlength="40"></label></div>
    <div class="two">${["Paddle", "Glide"].map(k => `<label>${k} (1 to 10)<input name="s${k}" type="number" min="1" max="10" value="7"></label>`).join("")}</div>
    <div class="two">${["Turns", "Forgiveness"].map(k => `<label>${k} (1 to 10)<input name="s${k}" type="number" min="1" max="10" value="7"></label>`).join("")}</div>
   </fieldset>
   <div class="two"><label>Your grade<select name="rating">${[10, 9.5, 9, 8.5, 8, 7.5, 7, 6.5, 6, 5.5, 5, 4, 3, 2, 1].map(n => `<option value="${n}"${n === 7 ? " selected" : ""}>${n} out of 10</option>`).join("")}</select></label><label>Your level<select name="skill"><option>Beginner</option><option selected>Intermediate</option><option>Advanced</option></select></label></div>
   <div class="two"><label>Waves you rode it in<input name="waves" placeholder="e.g. 2 to 4 ft" maxlength="30"></label><label>Sessions on this board<select name="sessions"><option value="">Choose</option><option>1 to 2</option><option>3 to 10</option><option>11 to 30</option><option>30+</option></select></label></div>
   <label>One-line verdict<input name="verdict" required maxlength="120"></label>
   <div class="two"><label>What works (one per line)<textarea name="pros" rows="4"></textarea></label><label>What doesn't (one per line)<textarea name="cons" rows="4"></textarea></label></div>
   <label>Full review<textarea name="body" rows="6" maxlength="3000"></textarea></label>
   </fieldset>
   <fieldset class="step"><legend>3. Sign in to post</legend><div id="authbox"></div></fieldset>
   <div id="err" class="msg" hidden role="alert"></div>
   <div class="row" style="margin:0"><button class="btn solid" type="submit" id="send">Send for moderation</button><a class="btn" href="/boards/">Cancel</a></div>
  </form></div></section>` }));

// Login
add("/login/", layout({ path: "/login/", title: "Sign in | BuddySurf", desc: "Sign in or create a BuddySurf account to review boards and comment.", noindex: true,
  body: `<section class="band"><div class="wrap narrow"><h1>Sign in</h1><div id="cfgmsg"></div><div id="loginbox"></div></div></section>` }));
add("/account/", layout({ path: "/account/", title: "Your account | BuddySurf", desc: "Your BuddySurf profile and submissions.", noindex: true,
  body: `<section class="band"><div class="wrap"><h1>Your account</h1><div id="cfgmsg"></div><div id="account"><p class="meta">Loading…</p></div></div></section>` }));
add("/moderate/", layout({ path: "/moderate/", title: "Moderation queue | BuddySurf", desc: "Moderation queue.", noindex: true,
  body: `<section class="band"><div class="wrap"><h1>Moderation queue</h1><div id="cfgmsg"></div><div id="modq"><p class="meta">Loading…</p></div></div></section>` }));

add("/stats/", layout({ path: "/stats/", title: "Site stats | BuddySurf", desc: "Site stats.", noindex: true,
  body: `<section class="band"><div class="wrap"><div class="head"><h1>Site stats</h1><label>Period <select id="days"><option value="1">Today and yesterday</option><option value="7">Last 7 days</option><option value="30" selected>Last 30 days</option><option value="90">Last 90 days</option><option value="365">Last 12 months</option></select></label></div><div id="cfgmsg"></div><div id="stats"><p class="meta">Loading…</p></div></div></section>` }));

// Community
add("/community/", layout({ path: "/community/", title: "Community | BuddySurf", desc: "The latest community surfboard reviews and comments on BuddySurf.",
  body: `<section class="band"><div class="wrap"><h1>Community</h1><div id="cfgmsg"></div>
   <div class="side"><div><h2>Latest from the line-up</h2><div id="feed"><p class="meta">Loading community posts…</p></div>
    <h2 style="margin-top:36px">Your saved boards</h2><div id="saved"></div>
    <div class="row"><a class="btn solid" href="/review/">Review a board</a><a class="btn" href="/boards/">Find a board to comment on</a></div></div>
   <aside class="rate"><h3>How moderation works</h3>
    <p>Anyone with an account can add a new board, review a board that's already here, or comment on a board page.</p>
    <p>Every post goes into a moderation queue first. Nothing shows publicly until a BuddySurf moderator has checked it.</p>
    <p>We approve honest reviews, good or bad. We turn down spam, ads, personal attacks, made-up specs and anything off topic, and you'll see a short reason on your account page.</p>
    <p><a href="/how-we-review/#guidelines">Read the posting guidelines</a>.</p></aside></div>
   <h2 style="margin-top:48px">Coming next</h2>
   <div class="grid">${[["Buddy sessions", "Find someone at your level to surf with at your local break."], ["Quiver swap", "Trade or sell boards with surfers who have reviewed them."], ["Break notes", "Share what each spot is like on different tides and swells."]].map(([t, b]) => `<div class="card" style="border-style:dashed"><span class="tag" style="align-self:flex-start">Coming soon</span><h3>${t}</h3><p style="margin:0">${b}</p></div>`).join("")}</div>
  </div></section>` }));

add("/404.html", layout({ path: "/404.html", title: "Wipeout: page not found | BuddySurf", desc: "Page not found.", noindex: true,
  body: `<section class="band"><div class="wrap"><h1>Wipeout</h1><p>That page washed away. Try the <a href="/boards/">board reviews</a> or the <a href="/">home page</a>.</p></div></section>` }));

await (await import("./travel.mjs")).travelPages({ root, add, layout, esc, url, NAV, pages });
await (await import("./dudes.mjs")).dudesPages({ root, add, layout, esc, url, NAV, pages });

// ---------- write ----------
fs.rmSync(out, { recursive: true, force: true });
const cp = (src, dst) => fs.cpSync(src, dst, { recursive: true });
cp(path.join(root, "public"), out);
for (const [p, html] of pages) {
  const file = p.endsWith(".html") ? path.join(out, p) : path.join(out, p, "index.html");
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, html);
}
fs.writeFileSync(path.join(out, "styles.css"), fs.readFileSync(path.join(root, "src/base.css"), "utf8") + "\n" + fs.readFileSync(path.join(root, "src/site.css"), "utf8"));
fs.writeFileSync(path.join(out, "config.js"), `window.BS_CONFIG=${JSON.stringify({ supabaseUrl: process.env.SUPABASE_URL || "https://dglgyedsmqfdyggcdcfj.supabase.co", supabaseKey: process.env.SUPABASE_ANON_KEY || "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImRnbGd5ZWRzbXFmZHlnZ2NkY2ZqIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTYyNTE1MTksImV4cCI6MjExMTgyNzUxOX0.OT_dEiovKEK-vjwAYklcPOmjbVSRgiAz4MZ2wudGFiw", google: process.env.GOOGLE_AUTH === "true", boards: boards.map(b => ({ id: b.id, name: b.name })) }).replace(/</g, "\\u003c")};`);
const indexable = pages.filter(([p, h]) => !h.includes('name="robots" content="noindex"')).map(([p]) => p);
fs.writeFileSync(path.join(out, "sitemap.xml"), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${indexable.map(p => `<url><loc>${url(p)}</loc></url>`).join("\n")}\n</urlset>\n`);
fs.writeFileSync(path.join(out, "robots.txt"), `User-agent: *\nDisallow: /account/\nDisallow: /moderate/\nDisallow: /stats/\nDisallow: /login/\nSitemap: ${url("/sitemap.xml")}\n`);
console.log(`Built ${pages.length} pages into dist/ for ${SITE}`);
