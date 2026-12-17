// Dude of the Day: deadpan interviews with invented surfers. Everything here is fiction.
// Content lives in data/dudes/*.mjs; portraits (AI-generated) in public/img/dudes/<id>.jpg and <id>-sm.jpg.
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { CREW } from "./travel.mjs";

export async function dudesPages({ root, add: addPage, layout, esc, url, NAV, pages = [] }) {
  const dir = path.join(root, "data/dudes");
  const DUDES = (await Promise.all(fs.readdirSync(dir).filter(f => f.endsWith(".mjs")).sort()
    .map(f => import(pathToFileURL(path.join(dir, f)).href)))).flatMap(m => m.default);
  const N = DUDES.length;

  // Nav link after Shapers, on pages already built and on pages still to come.
  const link = '<a href="/dudes/">Dude of the Day</a>';
  for (const pg of pages) pg[1] = pg[1].replace(/(<nav aria-label="Main">(?:(?!<\/nav>).)*?<a href="\/shapers\/"[^>]*>[^<]*<\/a>)/s, "$1" + link);
  if (NAV && !NAV.some(([h]) => h === "/dudes/")) { const i = NAV.findIndex(([h]) => h === "/shapers/"); NAV.splice(i + 1, 0, ["/dudes/", "Dude of the Day"]); }
  const add = (p, html) => addPage(p, html.replace("</head>", '<link rel="stylesheet" href="/dudes.css">\n</head>'));

  const FICTION = `<p class="fiction" role="note"><b>Fiction.</b> Dude of the Day is satire. These people don't exist, the interviews are made up, and the portraits are AI-generated. Any resemblance to a real surfer is a coincidence.</p>`;
  const crew = k => CREW[k]?.name || "the BuddySurf crew";
  const pic = (d, sm, eager) => `<img class="dpic" src="/img/dudes/${d.id}${sm ? "-sm" : ""}.jpg" alt="AI-generated portrait of ${esc(d.name)}, a fictional surfer" width="${sm ? 256 : 512}" height="${sm ? 320 : 640}" ${eager ? 'fetchpriority="high"' : 'loading="lazy"'} decoding="async">`;
  const card = (d, i) => `<a class="card dcard" href="/dudes/${d.id}/" data-n="${i}">${pic(d, true)}<span class="tag">${esc(d.region)}</span><h3>${esc(d.name)}</h3><div class="meta">${d.age}, ${esc(d.spot)}</div><p>“${esc(d.pull)}”</p></a>`;
  // Today's dude: day number since 1 Jan 2026 (local time), mod N. Built pages show dude 0 until the script runs.
  const PICK = `<script>(()=>{const n=${N},t=new Date(),d=Math.floor((Date.UTC(t.getFullYear(),t.getMonth(),t.getDate())-Date.UTC(2026,0,1))/864e5),k=((d%n)+n)%n;document.querySelectorAll("[data-dotd]").forEach(b=>{b.querySelectorAll("[data-n]").forEach(e=>e.hidden=+e.dataset.n!==k)})})()</script>`;
  const feature = (d, i, h, top) => `<div class="dfeat" data-n="${i}"${i ? " hidden" : ""}><a href="/dudes/${d.id}/">${pic(d, false, top && !i)}</a><div><span class="kicker">Dude of the Day</span><${h}><a href="/dudes/${d.id}/">${esc(d.title)}</a></${h}><p class="dname">${esc(d.name)}, ${d.age} · ${esc(d.spot)}</p><p>${esc(d.standfirst)}</p><blockquote>“${esc(d.pull)}”</blockquote><a class="btn solid" href="/dudes/${d.id}/">Read the interview</a></div></div>`;

  add("/dudes/", layout({ path: "/dudes/", title: "Dude of the Day: interviews with surfers who don't exist | BuddySurf",
    desc: "A new fictional surfer every day: deadpan, completely serious interviews with invented characters from breaks around the world. Satire.",
    body: `<section class="band"><div class="wrap"><h1>Dude of the Day</h1>
    <p class="lede dlede">Every day, one surfer, one serious conversation. Our crew sat down with twelve people from breaks around the world and asked them about their lives in the water. None of them are real.</p>${FICTION}
    <div data-dotd>${DUDES.map((d, i) => feature(d, i, "h2", true)).join("")}</div></div></section>
    <div class="stripes" aria-hidden="true"></div>
    <section class="band"><div class="wrap"><h2>All twelve dudes</h2><div class="grid dgrid">${DUDES.map(card).join("")}</div></div></section>${PICK}` }));

  DUDES.forEach((d, i) => {
    const prev = DUDES[(i - 1 + N) % N], next = DUDES[(i + 1) % N];
    add(`/dudes/${d.id}/`, layout({ path: `/dudes/${d.id}/`, title: `${d.name}: ${d.title} | Dude of the Day | BuddySurf`,
      desc: `${d.standfirst.split(". ")[0]}. A fictional Dude of the Day interview (satire).`.slice(0, 158),
      image: `/img/dudes/${d.id}.jpg`,
      body: `<section class="band"><div class="wrap"><nav class="crumbs" aria-label="Breadcrumb"><a href="/dudes/">Dude of the Day</a> › ${esc(d.name)}</nav>
      <article class="dint">
        <div class="dhead"><figure>${pic(d, false, true)}<figcaption class="meta">${esc(d.caption)} AI-generated image.</figcaption></figure>
        <div><span class="kicker">Dude of the Day · ${esc(d.region)}</span><h1>${esc(d.title)}</h1><p class="dname">${esc(d.name)}, ${d.age}</p>
        <p class="lede">${esc(d.standfirst)}</p>
        <dl class="dfacts"><div><dt>Home break</dt><dd>${esc(d.spot)}</dd></div><div><dt>Board</dt><dd>${esc(d.board)}</dd></div><div><dt>Record</dt><dd>${esc(d.since)}</dd></div></dl>
        <p class="meta">Interview by ${esc(crew(d.by))}. Edited for length and clarity.</p></div></div>
        ${FICTION}
        <div class="qa">${d.qa.map(([q, a], k) => `<p class="q">${esc(q)}</p><p class="a">${esc(a)}</p>${k === Math.floor(d.qa.length / 2) - 1 ? `<blockquote class="dpull">“${esc(d.pull)}”</blockquote>` : ""}`).join("")}</div>
        <nav class="pn" aria-label="More dudes"><a href="/dudes/${prev.id}/">‹ ${esc(prev.name)}</a><a href="/dudes/">All twelve</a><a href="/dudes/${next.id}/">${esc(next.name)} ›</a></nav>
      </article></div></section>` }));
  });

  // Home page: today's dude, above the footer.
  const home = pages.find(([p]) => p === "/");
  if (home) home[1] = home[1].replace("</head>", '<link rel="stylesheet" href="/dudes.css">\n</head>').replace("</main>",
    `<section class="band dhome" aria-label="Dude of the Day"><div class="wrap"><div data-dotd>${DUDES.map((d, i) => feature(d, i, "h2")).join("")}</div>
    <p class="note">Dude of the Day is fiction: invented people, made-up interviews, AI-generated portraits. <a href="/dudes/">Meet all twelve</a>.</p></div></section>${PICK}</main>`);
}
