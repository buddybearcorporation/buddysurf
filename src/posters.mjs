// Original poster art for each shaper: their signature board over a sunburst and a wave.
// No likenesses; everything is drawn here from a few numbers per board.

// L/W: board length and width in poster units. p: wide point (0 = nose, 1 = tail).
// nose: curve exponent, 0.2 (round) to 0.9 (pointed). tail: pin | squash | swallow | square | round. fins: 1, 2, 3, keel.
const B = {
  gun:        { L: 250, W: 46, p: 0.42, nose: 0.9, tail: "pin", fins: 1 },
  pintail:    { L: 238, W: 50, p: 0.44, nose: 0.85, tail: "pin", fins: 1 },
  thruster:   { L: 196, W: 56, p: 0.48, nose: 0.72, tail: "squash", fins: 3 },
  roundpin:   { L: 196, W: 56, p: 0.47, nose: 0.72, tail: "round", fins: 3 },
  vee:        { L: 190, W: 66, p: 0.55, nose: 0.42, tail: "square", fins: 1 },
  pig:        { L: 250, W: 66, p: 0.62, nose: 0.55, tail: "round", fins: 1 },
  log:        { L: 252, W: 68, p: 0.5, nose: 0.22, tail: "square", fins: 1 },
  spoon:      { L: 250, W: 64, p: 0.5, nose: 0.28, tail: "round", fins: 1 },
  twin:       { L: 180, W: 64, p: 0.52, nose: 0.6, tail: "swallow", fins: 2 },
  sting:      { L: 200, W: 58, p: 0.42, nose: 0.7, tail: "swallow", fins: 1, sting: true },
  fish:       { L: 166, W: 72, p: 0.55, nose: 0.45, tail: "swallow", fins: "keel" },
  rnf:        { L: 166, W: 70, p: 0.5, nose: 0.3, tail: "swallow", fins: 3 },
  hybrid:     { L: 176, W: 72, p: 0.5, nose: 0.35, tail: "squash", fins: 3 },
  hull:       { L: 214, W: 64, p: 0.5, nose: 0.35, tail: "pin", fins: 1 },
  soap:       { L: 150, W: 76, p: 0.5, nose: 0.2, tail: "square", fins: 2 },
};
// Per shaper: board, deck color, sky theme (0 blue, 1 black, 2 deep blue, 3 sea blue)
const ART = {
  "dick-brewer": ["gun", "#ffffff", 1], "al-merrick": ["thruster", "#ffffff", 0], "simon-anderson": ["thruster", "#8fc2ff", 1],
  "bob-mctavish": ["vee", "#cfe4ff", 2], "gerry-lopez": ["pintail", "#8fc2ff", 0], "dale-velzy": ["pig", "#eef2f7", 3],
  "mark-richards": ["twin", "#0b63f6", 2], "ben-aipa": ["sting", "#8fc2ff", 3], "skip-frye": ["fish", "#cfe4ff", 0],
  "donald-takayama": ["log", "#5aa9ff", 1], "renny-yater": ["spoon", "#eef2f7", 0], "rusty-preisendorfer": ["roundpin", "#8fc2ff", 3],
  "matt-biolos": ["rnf", "#ffffff", 1], "darren-handley": ["thruster", "#cfe4ff", 0], "jon-pyzel": ["roundpin", "#ffffff", 3],
  "hayden-cox": ["hybrid", "#1d1d1d", 2], "marcio-zouvi": ["thruster", "#8fc2ff", 1], "chris-christenson": ["fish", "#5aa9ff", 3],
  "ryan-lovelace": ["hull", "#2f7dff", 1], "tyler-warren": ["soap", "#cfe4ff", 0],
};
const SKY = [["#0b63f6", "#2f7dff"], ["#0a0a0a", "#1a1d24"], ["#0743b0", "#0b55d6"], ["#0a7bc2", "#1f93da"]];

function outline(b) {
  const n = 48, pts = [];
  const a = Math.log(0.5) / Math.log(b.p); // remap so the widest point sits at t = p
  const tailW = { pin: 0.04, round: 0.18, squash: 0.3, swallow: 0.36, square: 0.42 }[b.tail];
  for (let i = 0; i <= n; i++) {
    const t = i / n, s = Math.pow(t, a);
    let f = Math.pow(Math.sin(Math.PI * s), t < b.p ? b.nose : 0.75);
    if (t > b.p) f = Math.max(f, tailW * (1 - (t - b.p) / (1 - b.p)) + tailW * 0.9 * ((t - b.p) / (1 - b.p)));
    if (b.sting && t > 0.7 && t < 0.78) f *= 0.86 + (t - 0.7) * 0.8;
    if (b.sting && t >= 0.78) f *= 0.72;
    pts.push([f * b.W / 2, t * b.L]);
  }
  const R = pts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`);
  const Lft = pts.slice().reverse().map(([x, y]) => `${(-x).toFixed(1)},${y.toFixed(1)}`);
  const end = pts[n][0];
  const tailPts = b.tail === "swallow" ? [`${(end * 0.15).toFixed(1)},${(b.L - 16).toFixed(1)}`, `${(-end * 0.15).toFixed(1)},${(b.L - 16).toFixed(1)}`] : [];
  return `M0,0 L${R.join(" ")} ${tailPts.join(" ")} ${Lft.join(" ")}Z`;
}
function fins(b) {
  const y = b.L - 30, f = (x, h, w) => `<path d="M${x - w},${y} L${x},${y - h} L${x + w},${y}Z" fill="#0a0a0a" opacity=".8"/>`;
  if (b.fins === 1) return f(0, 26, 5);
  if (b.fins === 2) return f(-b.W * 0.26, 18, 5) + f(b.W * 0.26, 18, 5);
  if (b.fins === "keel") return f(-b.W * 0.24, 30, 7) + f(b.W * 0.24, 30, 7);
  return f(-b.W * 0.25, 17, 4) + f(b.W * 0.25, 17, 4) + f(0, 15, 4);
}

export function poster(p, size, esc) {
  const [kind, deck, sky] = ART[p.slug] || ["thruster", "#ffffff", 0];
  const b = B[kind], [c1, c2] = SKY[sky], id = "pg-" + p.slug;
  const rays = Array.from({ length: 12 }, (_, i) => { const a0 = (i * 30 - 90) * Math.PI / 180, a1 = ((i * 30 + 15) - 90) * Math.PI / 180; return `<path d="M150,190 L${(150 + 260 * Math.cos(a0)).toFixed(0)},${(190 + 260 * Math.sin(a0)).toFixed(0)} L${(150 + 260 * Math.cos(a1)).toFixed(0)},${(190 + 260 * Math.sin(a1)).toFixed(0)}Z" fill="${c2}"/>`; }).join("");
  return `<svg class="poster" viewBox="0 0 300 300" width="${size}" height="${size}" role="img" aria-label="${esc(p.name)}: retro poster of ${esc(p.board.name)}">
<defs><clipPath id="${id}"><rect width="300" height="300" rx="22"/></clipPath><linearGradient id="${id}-d" x1="0" x2="1"><stop offset="0" stop-color="${deck}"/><stop offset=".55" stop-color="${deck}"/><stop offset="1" stop-color="#000" stop-opacity=".1"/></linearGradient></defs>
<g clip-path="url(#${id})"><rect width="300" height="300" fill="${c1}"/>${rays}<circle cx="150" cy="190" r="70" fill="#ffffff" opacity=".92"/><circle cx="150" cy="190" r="56" fill="#8fc2ff" opacity=".45"/>
<path d="M0,214 C40,196 70,196 100,212 S160,232 200,212 S260,192 300,210 V300 H0Z" fill="#ffffff"/>
<path d="M0,230 C40,214 70,214 100,228 S160,248 200,228 S260,210 300,226 V300 H0Z" fill="#0a0a0a"/>
<path d="M0,256 C50,244 90,246 130,258 S210,270 250,256 S290,248 300,252 V300 H0Z" fill="#0b63f6"/>
<g transform="translate(150 ${138 - b.L * 0.44}) scale(0.88) rotate(-24 0 ${b.L / 2})"><path d="${outline(b)}" transform="translate(5 6)" fill="#000" opacity=".22"/><path d="${outline(b)}" fill="url(#${id}-d)" stroke="#0a0a0a" stroke-width="3" stroke-linejoin="round"/><line x1="0" y1="8" x2="0" y2="${b.L - 10}" stroke="#0a0a0a" stroke-width="1.4" opacity=".5"/>${fins(b)}</g>
<rect x="0" y="0" width="300" height="300" fill="none" stroke="#ffffff" stroke-width="10"/><rect x="11" y="11" width="278" height="278" rx="14" fill="none" stroke="#0a0a0a" stroke-width="2.5" stroke-dasharray="6 5" opacity=".55"/>
<g transform="translate(150 272)"><rect x="-58" y="-15" width="116" height="26" rx="4" fill="#ffffff" stroke="#0a0a0a" stroke-width="2"/><text y="5" text-anchor="middle" font-family="Archivo, sans-serif" font-weight="800" font-size="15" fill="#0a0a0a">No. ${p.rank}</text></g></g></svg>`;
}
