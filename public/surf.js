// SoCal conditions strip: waves and swell from the Open-Meteo Marine API, tides from NOAA CO-OPS.
// Runs in the visitor's browser, caches for 3 hours, and hides itself quietly if a source is down.
const BREAKS = [
  // name, lat, lon (a little offshore so the wave model has open water), NOAA tide station
  ["Rincon", 34.37, -119.48, "9411340"],
  ["Malibu", 34.03, -118.68, "9410840"],
  ["Huntington", 33.64, -118.01, "9410660"],
  ["Trestles", 33.38, -117.60, "9410230"],
  ["San Onofre", 33.37, -117.57, "9410230"],
  ["Oceanside", 33.19, -117.40, "9410230"],
  ["Swamis", 33.03, -117.31, "9410230"],
  ["La Jolla", 32.83, -117.29, "9410230"],
];
const KEY = "bs-cond-v2", MAX_AGE = 3 * 3600e3, TZ = "America/Los_Angeles";
const el = document.getElementById("conditions");

const compass = d => ["N", "NNE", "NE", "ENE", "E", "ESE", "SE", "SSE", "S", "SSW", "SW", "WSW", "W", "WNW", "NW", "NNW"][Math.round(((d % 360) + 360) % 360 / 22.5) % 16];
const ft = v => (v == null || isNaN(v) ? "–" : Math.round(v * 2) / 2);
const laDate = (d = new Date()) => d.toLocaleDateString("en-CA", { timeZone: TZ }).replace(/-/g, "");
const clock = s => { const [, h, m] = s.match(/ (\d+):(\d+)/) || []; if (!h) return ""; const hh = +h % 12 || 12; return `${hh}:${m} ${+h < 12 ? "AM" : "PM"}`; };
const nowLA = () => { const p = new Date().toLocaleString("sv-SE", { timeZone: TZ }); return p.slice(0, 16); }; // "YYYY-MM-DD HH:MM"

async function getJSON(u) { const r = await fetch(u); if (!r.ok) throw new Error(r.status); return r.json(); }

async function load() {
  try { const c = JSON.parse(localStorage.getItem(KEY) || "null"); if (c && Date.now() - c.at < MAX_AGE) return c; } catch (e) { }
  const marine = "https://marine-api.open-meteo.com/v1/marine?" + new URLSearchParams({
    latitude: BREAKS.map(b => b[1]).join(","), longitude: BREAKS.map(b => b[2]).join(","),
    current: "wave_height,wave_period,wave_direction,swell_wave_height,swell_wave_period,swell_wave_direction",
    daily: "wave_height_max", forecast_days: "1", timezone: TZ, length_unit: "imperial",
  });
  const stations = [...new Set(BREAKS.map(b => b[3]))];
  const tideUrl = s => "https://api.tidesandcurrents.noaa.gov/api/prod/datagetter?" + new URLSearchParams({
    product: "predictions", station: s, begin_date: laDate(), range: "48", datum: "MLLW", interval: "hilo",
    units: "english", time_zone: "lst_ldt", format: "json", application: "buddysurf",
  });
  const [waves, ...tides] = await Promise.all([getJSON(marine), ...stations.map(s => getJSON(tideUrl(s)).catch(() => null))]);
  const tideBy = Object.fromEntries(stations.map((s, i) => [s, tides[i]?.predictions || []]));
  const data = { at: Date.now(), waves: Array.isArray(waves) ? waves : [waves], tides: tideBy };
  try { localStorage.setItem(KEY, JSON.stringify(data)); } catch (e) { }
  return data;
}

function render(d) {
  const now = nowLA();
  const cards = BREAKS.map(([name, , , st], i) => {
    const w = d.waves[i] || {}, c = w.current || {}, max = w.daily?.wave_height_max?.[0];
    const dir = c.wave_direction ?? c.swell_wave_direction, per = c.wave_period ?? c.swell_wave_period;
    const next = (d.tides[st] || []).find(t => t.t > now);
    const tide = next ? `${next.type === "H" ? "High" : "Low"} ${clock(next.t)}` : "";
    return `<li class="cond-c">
      <b>${name}</b>
      <span class="cond-h">${ft(c.wave_height)}<small> ft</small></span>
      ${max != null ? `<span class="cond-s">up to ${ft(max)} ft</span>` : ""}
      <span class="cond-s">${per ? Math.round(per) + "s" : ""} ${dir != null ? `<i class="cond-a" style="transform:rotate(${Math.round(dir + 180)}deg)" aria-hidden="true">↑</i>${compass(dir)}` : ""}</span>
      ${tide ? `<span class="cond-t">${tide}</span>` : ""}
    </li>`;
  }).join("");
  const upd = new Date(d.at).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZone: TZ });
  el.innerHTML = `<div class="wrap">
    <p class="cond-k"><strong>SoCal today</strong><span>Updated ${upd}</span></p>
    <ul class="cond-l">${cards}</ul>
    <p class="cond-n">Offshore wave model and tide predictions, not a surf report. Data: <a href="https://open-meteo.com/" rel="noopener">Open-Meteo</a>, <a href="https://tidesandcurrents.noaa.gov/" rel="noopener">NOAA</a>.</p>
  </div>`;
  el.hidden = false;
}

if (el) load().then(render).catch(() => { el.hidden = true; });
