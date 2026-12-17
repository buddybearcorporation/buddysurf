// Breaks (world map + 50 guides), surf camps and the crew page.
import fs from "node:fs";
import path from "node:path";

export const CREW = {
  Billy: { name: 'Billy "El Loco" Carrigan', beat: "Hawaii, big waves and Pacific reefs" },
  Sandy: { name: "Sandy", beat: "California and Australia, points and longboard waves" },
  Miguel: { name: "Miguel Maxmen", beat: "Mexico, Central and South America, and the Caribbean" },
  Tex: { name: "Tex Moreau", beat: "Europe and Africa, cold water and river mouths" },
  Lani: { name: "Lani Kahale", beat: "Indonesia, the Philippines and Sri Lanka" },
};
const REGIONS = ["Hawaii", "California", "Mexico and Central America", "Caribbean", "South America", "South Pacific", "Indonesia", "Asia", "Australia and New Zealand", "Africa", "Europe"];
const K = 1000 / 360, LAT0 = 75;
const xy = (lat, lon) => [((lon + 180) * K).toFixed(1), ((LAT0 - lat) * K).toFixed(1)];
const campScore = c => Math.round(((c.g * c.n + 4.3 * 50) / (c.n + 50)) * 20) / 10;

export function travelPages({ root, add: addPage, layout, esc, url, NAV, pages = [] }) {
  // Add Breaks and Surf camps to the main nav, after Boards.
  // Pages built before this call get the two links added to their nav HTML.
  const links = '<a href="/breaks/">Breaks</a><a href="/camps/">Surf camps</a>';
  for (const pg of pages) pg[1] = pg[1].replace(/(<nav aria-label="Main">(?:(?!<\/nav>).)*?<a href="\/boards\/"[^>]*>[^<]*<\/a>)/s, "$1" + links);
  if (NAV && !NAV.some(([h]) => h === "/breaks/")) { const i = NAV.findIndex(([h]) => h === "/boards/"); NAV.splice(i + 1, 0, ["/breaks/", "Breaks"], ["/camps/", "Surf camps"]); }
  // These pages carry their own stylesheet so the shared CSS stays untouched.
  const add = (p, html) => addPage(p, html.replace("</head>", '<link rel="stylesheet" href="/travel.css">\n</head>'));
  const breaks = JSON.parse(fs.readFileSync(path.join(root, "data/breaks.json"), "utf8"));
  const campData = JSON.parse(fs.readFileSync(path.join(root, "data/camps.json"), "utf8"));
  const byId = Object.fromEntries(breaks.map(b => [b.id, b]));
  const camps = campData.camps.map(c => ({ ...c, score: campScore(c) })).sort((a, b) => b.score - a.score || b.n - a.n);
  const puro = { ...campData.puro, score: campScore(campData.puro) };
  const checked = new Date(campData.checked + "T12:00:00Z").toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" });
  const crewName = k => CREW[k]?.name || "BuddySurf crew";

  const img = (p, dir, cls, eager) => p ? `<img class="${cls}" src="/img/${dir}/${esc(p.file)}${cls === "hero-ph" ? "" : "-sm"}.jpg" alt="${esc(p.caption)}" width="${p.w}" height="${p.h}" ${eager ? 'fetchpriority="high"' : 'loading="lazy"'} decoding="async">` : "";
  const credit = p => p ? `Photo: <a href="${esc(p.source)}" target="_blank" rel="noopener">${esc(p.caption)}</a> by ${esc(p.credit)}, ${esc(p.license)}, via Wikimedia Commons` : "";
  const crowdDots = n => `<span class="dots" role="img" aria-label="Crowd ${n} out of 5">${[1, 2, 3, 4, 5].map(i => `<i class="${i <= n ? "on" : ""}"></i>`).join("")}</span>`;
  const mapSvg = (list, focus) => `<svg class="wmap" viewBox="0 0 1000 369" role="img" aria-label="World map of surf breaks"><rect width="1000" height="369" class="sea"/><use href="/img/world.svg#land" class="land"/>
    ${list.map(b => { const [x, y] = xy(b.lat, b.lon); const on = focus ? b.id === focus : true; return `<a href="/breaks/${b.id}/" class="mk${focus && on ? " focus" : ""}${focus && !on ? " dim" : ""}" data-region="${esc(b.region)}" data-id="${b.id}"><circle cx="${x}" cy="${y}" r="${focus && on ? 9 : 6}"/><title>${esc(b.name)}, ${esc(b.country)}</title></a>`; }).join("")}</svg>`;
  const breakCard = b => `<a class="card bcard" href="/breaks/${b.id}/" data-region="${esc(b.region)}" data-id="${b.id}"><div class="bph">${img(b.photo, "breaks", "ph2")}</div>
    <div class="row" style="margin:0;gap:8px;justify-content:space-between"><span class="tag">${esc(b.kind.split(" (")[0])}</span>${crowdDots(b.crowd)}</div>
    <h3>${esc(b.name)}</h3><div class="meta">${esc(b.area)}, ${esc(b.country)}</div><p style="margin:0">${esc(b.dir)} · ${esc(b.level)} · ${esc(b.season)}</p></a>`;

  // ---- /breaks/ ----
  add("/breaks/", layout({
    path: "/breaks/", title: "The 50 best surf breaks in the world: map and guides | BuddySurf",
    desc: "A world map of 50 of the best surf breaks, each with a full guide: best season, swell, wind and tide, how to surf it, crowd, hazards and tips.",
    ld: { "@context": "https://schema.org", "@type": "ItemList", name: "The 50 best surf breaks in the world", itemListElement: breaks.map((b, i) => ({ "@type": "ListItem", position: i + 1, url: url(`/breaks/${b.id}/`), name: b.name })) },
    body: `<section class="band"><div class="wrap"><div class="head"><div><h1>The world's best breaks</h1><p class="meta" style="margin:0;max-width:44em">Fifty waves worth planning a trip around, with a full guide for each: when it works, how to surf it, who's out and what can go wrong. Tap a dot on the map or pick a region.</p></div><a class="btn solid" href="/camps/">Top surf camps</a></div>
    <div class="mapbox">${mapSvg(breaks)}</div>
    <div class="filters" role="group" aria-label="Filter by region"><button class="chip rchip" data-region="All" aria-pressed="true">All regions</button>${REGIONS.filter(r => breaks.some(b => b.region === r)).map(r => `<button class="chip rchip" data-region="${esc(r)}" aria-pressed="false">${esc(r)}</button>`).join("")}</div>
    <p class="meta" id="bcount">${breaks.length} breaks</p>
    <div class="grid" id="blist">${breaks.map(breakCard).join("")}</div>
    <p class="note">Guides are written by the <a href="/crew/">BuddySurf crew</a>. Photos are free-licensed from Wikimedia Commons and credited on each break page.</p></div></section>`
  }));

  // ---- break pages ----
  for (const b of breaks) {
    const near = camps.filter(c => c.near === b.id);
    const sameRegion = breaks.filter(x => x.region === b.region && x.id !== b.id).slice(0, 3);
    const facts = [["Wave", `${b.kind}, ${b.dir}`], ["Level", b.level], ["Size", b.size], ["Best season", b.season], ["Swell", b.swell], ["Wind", b.wind], ["Tide", b.tide], ["Board", b.board], ["Getting there", b.getThere]];
    add(`/breaks/${b.id}/`, layout({
      path: `/breaks/${b.id}/`, title: `${b.name} surf guide: when to go, how to surf it, crowd | BuddySurf`,
      desc: `${b.name}, ${b.country}: ${b.dir.toLowerCase()} ${b.kind.toLowerCase()} for ${b.level.toLowerCase()} surfers. Best ${b.season}. Swell, wind, tide, crowd, hazards and tips.`.slice(0, 158),
      image: b.photo ? `/img/breaks/${b.photo.file}.jpg` : null,
      ld: { "@context": "https://schema.org", "@type": "TouristAttraction", name: b.name, description: b.how, geo: { "@type": "GeoCoordinates", latitude: b.lat, longitude: b.lon }, address: { "@type": "PostalAddress", addressCountry: b.country, addressRegion: b.area }, ...(b.photo ? { image: url(`/img/breaks/${b.photo.file}.jpg`) } : {}) },
      body: `<section class="band"><div class="wrap"><nav class="crumbs" aria-label="Breadcrumb"><a href="/breaks/">Breaks</a> › ${esc(b.region)}</nav>
      <div class="head" style="margin-top:8px"><div><span class="tag">${esc(b.kind)}</span><h1 style="margin-top:10px">${esc(b.name)}</h1><div class="meta">${esc(b.area)}, ${esc(b.country)}</div></div>
      <div class="crowdbox"><b>Crowd</b>${crowdDots(b.crowd)}</div></div>
      ${b.photo ? `<figure class="hero-fig">${img(b.photo, "breaks", "hero-ph", true)}<figcaption class="note">${credit(b.photo)}</figcaption></figure>` : ""}
      <div class="sheet"><div class="guide">
        <h2 class="h3">How to surf it</h2><p>${esc(b.how)}</p>
        <h2 class="h3">Tips and tricks</h2><ul>${b.tips.map(t => `<li>${esc(t)}</li>`).join("")}</ul>
        <h2 class="h3">The crowd</h2><p>${esc(b.crowdNote)}</p>
        <h2 class="h3">Hazards</h2><p>${esc(b.hazards)}</p>
        <p class="meta byline">Guide by <a href="/crew/">${esc(crewName(b.author))}</a>, BuddySurf crew</p>
      </div>
      <aside><div class="big"><h2 class="h3">At a glance</h2><table><tbody>${facts.map(([k, v]) => `<tr><th>${k}</th><td>${esc(v)}</td></tr>`).join("")}</tbody></table>
        <div class="mapbox small">${mapSvg(breaks, b.id)}</div></div>
        ${near.length ? `<div class="big" style="margin-top:16px"><h2 class="h3">Surf camps nearby</h2><ul class="plain">${near.map(c => `<li><a href="/camps/#${c.id}">${esc(c.name)}</a> · ${c.score}/10</li>`).join("")}</ul></div>` : ""}</aside></div>
      ${sameRegion.length ? `<h2 style="margin-top:48px">More breaks in ${esc(b.region)}</h2><div class="grid">${sameRegion.map(breakCard).join("")}</div>` : ""}
      </div></section>`
    }));
  }

  // ---- /camps/ ----
  const gmaps = q => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`;
  const campPhoto = c => c.photo ? { p: c.photo, dir: "camps", cap: `${c.place}. ${credit(c.photo)}` } : (byId[c.near]?.photo ? { p: byId[c.near].photo, dir: "breaks", cap: `Nearby break: ${byId[c.near].name}. ${credit(byId[c.near].photo)}` } : null);
  const campCard = (c, i) => { const ph = campPhoto(c); return `<li class="camp" id="${c.id}"><div class="rk">${i + 1}</div>
    <div class="cph">${ph ? img(ph.p, ph.dir, "ph2") : ""}</div>
    <div><h2 class="h3">${esc(c.name)} <span class="score"><b>${c.score.toFixed(1)}</b>/10</span></h2>
    <p class="meta">${esc(c.place)}, ${esc(c.country)} · ${esc(c.style)}</p>
    <p><b>Waves:</b> ${esc(c.waves)}${c.near && byId[c.near] ? ` (see our <a href="/breaks/${c.near}/">${esc(byId[c.near].name)} guide</a>)` : ""}</p>
    <p><b>Best for:</b> ${esc(c.bestFor)}. <b>When:</b> ${esc(c.season)}.</p>
    <p class="meta">Google rating ${c.g.toFixed(1)} from ${c.n.toLocaleString("en-US")} reviews · <a href="${gmaps(c.q)}" target="_blank" rel="noopener">See the reviews</a></p>
    ${ph ? `<p class="note" style="margin:0">${ph.cap}</p>` : ""}</div></li>`; };
  add("/camps/", layout({
    path: "/camps/", title: "Top 20 surf camps in the world, scored from real reviews | BuddySurf",
    desc: "The 20 best-reviewed surf camps worldwide, scored out of 10 from public Google reviews, with the waves nearby and who each camp suits.",
    ld: { "@context": "https://schema.org", "@type": "ItemList", name: "Top 20 surf camps", itemListElement: camps.map((c, i) => ({ "@type": "ListItem", position: i + 1, name: c.name, url: url(`/camps/#${c.id}`) })) },
    body: `<section class="band"><div class="wrap prose-wide"><h1>Top 20 surf camps</h1>
    <p>These are the 20 best-reviewed surf camps we found across the world's main surf regions, ranked by a score out of 10 built from their public Google reviews. Each one lists the waves you'll surf and who the camp suits, with links to the reviews so you can read them yourself.</p>
    <div class="howscore"><b>How we score camps.</b> We take each camp's Google rating and number of reviews and blend them, so a 4.9 from 1,300 guests counts for more than a 5.0 from 20. The formula is a weighted average that adds 50 reviews at 4.3 stars (a typical surf-camp rating), then doubles it to a score out of 10. Ratings were checked on ${checked}. Nobody paid to be listed and we don't take booking commissions.</div>
    <ol class="ranked camps">${camps.map(campCard).join("")}</ol>
    </div></section>
    <section class="band crewexp" id="puro-surf"><div class="wrap prose-wide"><h2>Crew experience: Puro Surf, El Salvador</h2>
    <p>Puro Surf Hotel &amp; Performance Academy sits on the cliff above El Zonte, a right point on El Salvador's Surf City coast. We keep it out of the ranking above because one of our crew has stayed there, and our experience was very different from what the public reviews describe.</p>
    <div class="two-col"><div class="big"><h3>Public reviews</h3><p class="score-line"><span class="score"><b>${puro.score.toFixed(1)}</b>/10</span> on our formula</p><p class="meta">Google ${puro.g.toFixed(1)} from ${puro.n} reviews · Tripadvisor ${puro.ta.toFixed(1)} from ${puro.tan} reviews · checked ${checked} · <a href="${gmaps(puro.q)}" target="_blank" rel="noopener">See the reviews</a></p></div>
    <div class="big"><h3>Our crew's stay</h3><p>Our first-hand review is being written up now, with the dates of the stay and exactly what happened, and it will appear here. Until then, read the public reviews and compare.</p></div></div>
    <p class="note">For waves near Puro Surf, see our <a href="/breaks/punta-roca/">Punta Roca guide</a>.</p></div></section>`
  }));

  // ---- /crew/ ----
  add("/crew/", layout({
    path: "/crew/", title: "About the BuddySurf crew | BuddySurf", desc: "Who writes the BuddySurf break guides and reviews.",
    body: `<section class="band"><div class="wrap prose"><h1>About the crew</h1>
    <p>BuddySurf's break guides and crew reviews are written under a small set of crew pen names, one for each part of the world we cover. They're the BuddySurf crew's names on the page, the same way a band uses stage names, so you always know which corner of the surf world a guide comes from.</p>
    <ul>${Object.values(CREW).map(c => `<li><b>${esc(c.name)}</b>: ${esc(c.beat)}</li>`).join("")}</ul>
    <p>Board reviews say on each page whether the crew has ridden the board or whether it's a desk review from maker specs. Surf camp scores come only from public reviews, never from the crew. See <a href="/how-we-review/">how we review</a>.</p></div></section>`
  }));

  return { breaks, camps };
}
