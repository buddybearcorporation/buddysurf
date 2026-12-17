// BuddySurf client: filters, saved boards, auth, community posts, moderation.
// Everything from the database is user content: always escape it or set it with textContent.
const CFG = window.BS_CONFIG || {};
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const txt = (v, n) => String(v ?? "").slice(0, n);
const fmtDate = s => { const d = new Date(s); return isNaN(d) ? "" : d.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" }); };
const stars = r => `<span class="score" role="img" aria-label="${r} out of 10"><b>${r % 1 ? (+r).toFixed(1) : r}</b>/10</span>`;
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, +v || 0));
const boardName = id => (CFG.boards || []).find(b => b.id === id)?.name;
const page = location.pathname;

// ---------- analytics (cookie-free, first-party, stored in Supabase) ----------
// No cookies or personal data: a random id in sessionStorage groups one tab's page views into a visit.
// Skipped for Do Not Track / Global Privacy Control, local previews, and browsers of moderators.
const NOTRACK = "bs-notrack";
const trackOK = (() => { try {
  return !!CFG.supabaseUrl && !/^(localhost|127\.|\[::1\])/.test(location.hostname) && navigator.doNotTrack !== "1" && !navigator.globalPrivacyControl
    && !localStorage.getItem(NOTRACK) && !/^\/(moderate|stats)\//.test(page);
} catch (e) { return false; } })();
const SID = (() => { try { let v = sessionStorage.getItem("bs-sid"); if (!v) sessionStorage.setItem("bs-sid", v = Math.random().toString(36).slice(2, 12)); return v; } catch (e) { return null; } })();
const DEVICE = /iPad|Tablet/i.test(navigator.userAgent) ? "tablet" : /Mobi|Android|iPhone/i.test(navigator.userAgent) ? "mobile" : "desktop";
function track(name, extra = {}) {
  if (!trackOK) return;
  const body = { name, path: page.slice(0, 200), sid: SID, device: DEVICE, ...extra };
  for (const [k, n] of [["board", 80], ["q", 60], ["ref", 100]]) if (body[k] != null) body[k] = String(body[k]).slice(0, n);
  fetch(CFG.supabaseUrl + "/rest/v1/events", { method: "POST", keepalive: true,
    headers: { apikey: CFG.supabaseKey, Authorization: "Bearer " + CFG.supabaseKey, "Content-Type": "application/json", Prefer: "return=minimal" },
    body: JSON.stringify(body) }).catch(() => { });
}
(() => {
  let ref = null; try { const r = new URL(document.referrer); if (r.hostname !== location.hostname) ref = r.hostname.replace(/^www\./, ""); } catch (e) { }
  const utm = new URLSearchParams(location.search).get("utm_source"); if (utm) ref = utm;
  track("pageview", ref ? { ref } : {});
  const bm = page.match(/^\/boards\/([^/]+)\/$/); if (bm) track("board_view", { board: bm[1] });
  if (page.startsWith("/board/")) { const id = new URLSearchParams(location.search).get("id"); if (id) track("board_view", { board: "c:" + id }); }
})();

// ---------- Supabase (optional until configured) ----------
let sb = null, session = null, profile = null;
const ready = (async () => {
  if (!CFG.supabaseUrl || !CFG.supabaseKey) return;
  try {
    const { createClient } = await import("https://esm.sh/@supabase/supabase-js@2.45.4");
    sb = createClient(CFG.supabaseUrl, CFG.supabaseKey);
    session = (await sb.auth.getSession()).data.session;
    if (session) await loadProfile();
    sb.auth.onAuthStateChange(async (ev, s) => {
      session = s; profile = null; if (s) await loadProfile(); renderAuthSlot();
      if (ev === "PASSWORD_RECOVERY" && !page.startsWith("/account/")) location.href = "/account/#password";
    });
  } catch (e) { console.error(e); sb = null; }
})();
async function loadProfile() {
  const { data } = await sb.from("profiles").select("id,display_name,height,weight,home_break,is_moderator").eq("id", session.user.id).maybeSingle();
  if (data?.is_moderator) try { localStorage.setItem(NOTRACK, "1"); } catch (e) { }
  profile = data;
}
const offline = () => `<div class="msg">Accounts and community posts aren't switched on yet. They'll appear here once the site is connected to its database.</div>`;
const photoUrl = p => /^[A-Za-z0-9_\-\/.]{1,200}$/.test(p) && !p.includes("..") ? `${CFG.supabaseUrl}/storage/v1/object/public/photos/${p}` : "";
const gallery = ps => { const v = (Array.isArray(ps) ? ps : []).map(photoUrl).filter(Boolean).slice(0, 4); return v.length ? `<div class="gal">${v.map(u => `<a href="${u}" target="_blank" rel="noopener"><img src="${u}" alt="Rider photo of the board" loading="lazy"></a>`).join("")}</div>` : ""; };
const who = p => esc(p?.profiles?.display_name || "A BuddySurf member");
const riderLine = p => { const f = p.profiles || {}, d = p.data || {}; return [f.height && esc(txt(f.height, 12)) + (f.weight ? ", " + esc(txt(f.weight, 12)) : ""), f.home_break && "home break " + esc(txt(f.home_break, 40)), d.sessions && esc(txt(d.sessions, 10)) + " sessions", d.waves && "rode it in " + esc(txt(d.waves, 30))].filter(Boolean).join(" · "); };
const POSTCOLS = "id,kind,board_id,data,photos,status,note,created_at,user_id,profiles(display_name,height,weight,home_break)";

// ---------- header ----------
function renderAuthSlot() {
  const el = $("#authslot"); if (!el) return;
  if (!session) { el.innerHTML = `<a href="/login/?next=${encodeURIComponent(location.pathname + location.search)}" class="signin">Sign in</a>`; return; }
  el.innerHTML = `${profile?.is_moderator ? '<a href="/moderate/">Moderate</a><a href="/stats/">Stats</a>' : ""}<a href="/account/" class="signin"></a>`;
  $("a.signin", el).textContent = profile?.display_name || "Your account";
}

// ---------- saved boards (no account needed) ----------
const SAVEKEY = "buddysurf-saved";
let SAVED = []; try { SAVED = JSON.parse(localStorage.getItem(SAVEKEY) || "[]"); } catch (e) { }
function initSave() {
  $$("[data-save]").forEach(b => { const on = SAVED.includes(b.dataset.save); b.setAttribute("aria-pressed", on); b.textContent = on ? "Saved" : "Save board"; });
  document.addEventListener("click", e => {
    const b = e.target.closest("[data-save]"); if (!b) return;
    const id = b.dataset.save; SAVED = SAVED.includes(id) ? SAVED.filter(x => x !== id) : [id, ...SAVED];
    try { localStorage.setItem(SAVEKEY, JSON.stringify(SAVED)); } catch (e) { }
    const on = SAVED.includes(id); b.setAttribute("aria-pressed", on); b.textContent = on ? "Saved" : "Save board";
    if (on) track("save_board", { board: id });
  });
}
function savedList(el) {
  if (!el) return;
  const items = SAVED.map(id => ({ id, name: boardName(id) })).filter(x => x.name);
  el.innerHTML = items.length ? `<ul>${items.map(x => `<li><a href="/boards/${esc(x.id)}/">${esc(x.name)}</a></li>`).join("")}</ul>` : '<p class="meta">Tap "Save board" on any board page to keep a list here. It stays in this browser, no account needed.</p>';
}

// ---------- board list filters ----------
function initFilters() {
  const res = $("#results"); if (!res) return;
  const st = { type: "All", q: "", len: "", lvl: "", wave: "", sort: "top" };
  const cards = $$(".card", res);
  const apply = () => {
    const show = cards.filter(c => {
      const d = c.dataset, L = +d.len, [l0, l1] = d.lv.split(",").map(Number), [w0, w1] = d.wv.split(",").map(Number);
      return (st.type === "All" || d.type === st.type) && (!st.q || d.text.includes(st.q))
        && (!st.len || (st.len === "s" ? L < 8.5 : st.len === "m" ? L >= 8.5 && L < 9.5 : L >= 9.5))
        && (!st.lvl || (+st.lvl >= l0 && +st.lvl <= l1))
        && (!st.wave || (st.wave === "small" ? w0 <= 2 : st.wave === "mid" ? w0 <= 5 && w1 >= 3 : w1 >= 6));
    });
    const cmp = st.sort === "top" ? (a, b) => b.dataset.rating - a.dataset.rating : st.sort === "name" ? (a, b) => a.dataset.name.localeCompare(b.dataset.name) : (a, b) => b.dataset.date.localeCompare(a.dataset.date);
    cards.forEach(c => c.hidden = true); show.sort(cmp).forEach(c => { c.hidden = false; res.appendChild(c); });
    $("#count").textContent = `${show.length} review${show.length === 1 ? "" : "s"}`; $("#none").hidden = !!show.length;
  };
  let qt = null; const logQ = () => { clearTimeout(qt); qt = null; if (st.q.length >= 2) track("search", { q: st.q }); };
  $$(".chip").forEach(c => c.addEventListener("click", () => { st.type = c.dataset.type; $$(".chip").forEach(b => b.setAttribute("aria-pressed", b === c)); apply(); track("filter", { q: "type:" + st.type }); }));
  $("#q").addEventListener("input", e => { st.q = e.target.value.toLowerCase().trim(); apply(); clearTimeout(qt); qt = setTimeout(logQ, 1500); });
  $("#q").addEventListener("blur", () => { if (qt) logQ(); });
  ["len", "lvl", "wave", "sort"].forEach(k => $("#" + k).addEventListener("change", e => { st[k] = e.target.value; apply(); if (e.target.value) track("filter", { q: k + ":" + e.target.value }); }));
}

// ---------- breaks map + region filter ----------
function initBreaks() {
  const list = $("#blist"); if (!list) return;
  const cards = $$(".bcard", list), marks = $$(".wmap .mk");
  $$(".rchip").forEach(c => c.addEventListener("click", () => {
    const r = c.dataset.region; $$(".rchip").forEach(b => b.setAttribute("aria-pressed", b === c));
    let n = 0; cards.forEach(k => { const on = r === "All" || k.dataset.region === r; k.hidden = !on; n += on; });
    marks.forEach(m => m.classList.toggle("dim", r !== "All" && m.dataset.region !== r));
    $("#bcount").textContent = `${n} break${n === 1 ? "" : "s"}`; track("filter", { q: "region:" + r });
  }));
  cards.forEach(k => { const m = marks.find(x => x.dataset.id === k.dataset.id); if (!m) return;
    k.addEventListener("mouseenter", () => m.classList.add("hot")); k.addEventListener("mouseleave", () => m.classList.remove("hot")); });
}

// ---------- community scores on cards ----------
async function decorateScores() {
  const tags = $$("[data-cs]"); if (!sb || !tags.length) return;
  const { data } = await sb.from("posts").select("board_id,data").eq("kind", "review").eq("status", "approved").limit(1000);
  const agg = {}; (data || []).forEach(p => { const a = agg[p.board_id] ||= [0, 0]; a[0] += clamp(p.data?.rating, 0, 10); a[1]++; });
  tags.forEach(t => { const a = agg[t.dataset.cs]; if (a) t.append(` · Community ${Math.round(a[0] / a[1] * 10) / 10}/10 (${a[1]})`); });
}
async function communityBoards() {
  const el = $("#cboards"); if (!el || !sb) return;
  const { data } = await sb.from("posts").select("id,data,photos").eq("kind", "board").eq("status", "approved").order("created_at", { ascending: false }).limit(200);
  if (!data?.length) return;
  el.innerHTML = data.map(p => { const d = p.data || {}, ph = photoUrl((p.photos || [])[0]);
    return `<a class="card" href="/board/?id=${encodeURIComponent(p.id)}"><div class="bd">${ph ? `<img class="ph" src="${ph}" alt="" loading="lazy" style="height:170px">` : ""}</div><div class="row" style="margin:0;justify-content:space-between"><span class="tag">${esc(txt(d.type, 20))}</span>${stars(clamp(d.rating, 0, 10))}</div><h3>${esc(txt(d.name, 60))}</h3><div class="meta">${esc(txt(d.shaper, 60))} · ${esc(txt(d.dims, 40))}</div><div class="cs">Community board</div><p style="margin:0">${esc(txt(d.verdict, 160))}</p></a>`; }).join("");
}

// ---------- board page: community reviews + comments ----------
async function boardCommunity(boardId, el) {
  if (!sb) { el.innerHTML = offline(); return; }
  const { data, error } = await sb.from("posts").select(POSTCOLS).eq("board_id", boardId).eq("status", "approved").in("kind", ["review", "comment"]).order("created_at", { ascending: true }).limit(500);
  if (error) { el.innerHTML = `<p class="note">Community posts can't be reached right now.</p>`; return; }
  const rv = data.filter(p => p.kind === "review").reverse(), cm = data.filter(p => p.kind === "comment");
  const avg = rv.length ? Math.round(rv.reduce((t, p) => t + clamp(p.data?.rating, 0, 10), 0) / rv.length * 10) / 10 : null;
  el.innerHTML = `${avg !== null ? `<p class="meta">Community average ${avg}/10 from ${rv.length} review${rv.length > 1 ? "s" : ""}</p>` : ""}
   ${rv.length ? rv.map(p => { const d = p.data || {}; return `<div class="crev"><div class="row" style="margin:0;justify-content:space-between;align-items:center"><h4>${esc(txt(d.verdict, 160))}</h4>${stars(clamp(d.rating, 0, 10))}</div>
     ${[].concat(d.body || []).slice(0, 6).map(b => `<p>${esc(txt(b, 3000))}</p>`).join("")}
     ${(d.pros || []).length ? `<p><b>Works:</b> ${(d.pros || []).slice(0, 8).map(x => esc(txt(x, 120))).join("; ")}</p>` : ""}${(d.cons || []).length ? `<p><b>Doesn't:</b> ${(d.cons || []).slice(0, 8).map(x => esc(txt(x, 120))).join("; ")}</p>` : ""}
     ${gallery(p.photos)}<p class="meta">${who(p)} · ${esc(txt(d.skill, 20))}${riderLine(p) ? " · " + riderLine(p) : ""} · ${fmtDate(p.created_at)}</p></div>`; }).join("") : `<p class="meta">No community reviews of this board yet. Ridden one? Be the first.</p>`}
   <h2 style="margin-top:32px">Comments</h2>
   ${cm.length ? cm.map(p => `<div class="ccom"><b>${who(p)}</b> <span class="meta">${fmtDate(p.created_at)}</span><p>${esc(txt(p.data?.text, 1000))}</p></div>`).join("") : `<p class="meta">No comments yet.</p>`}
   <form id="cf" class="ccom" novalidate><label>Add a comment<textarea name="text" rows="3" maxlength="1000" required></textarea></label><div id="cerr" class="msg" hidden role="alert"></div>
   <div class="row" style="margin:10px 0 0"><button class="btn solid" type="submit">Post comment</button><span class="note">${session ? "Comments show up once a moderator approves them." : `<a href="/login/?next=${encodeURIComponent(location.pathname)}">Sign in</a> to comment.`}</span></div></form>`;
  $("#cf").addEventListener("submit", async e => {
    e.preventDefault(); const f = e.target, t = f.text.value.trim(), m = $("#cerr"); m.hidden = false;
    if (!session) { location.href = "/login/?next=" + encodeURIComponent(location.pathname); return; }
    if (!t) { m.textContent = "Write something first."; return; }
    const { error } = await sb.from("posts").insert({ kind: "comment", board_id: boardId, data: { text: t.slice(0, 1000) } });
    if (!error) track("comment_submitted", { board: boardId });
    m.textContent = error ? "That didn't go through. Please try again." : "Thanks! Your comment is waiting for moderation. You can follow it on your account page.";
    if (!error) f.reset();
  });
}
async function communityBoardPage(el) {
  const id = new URLSearchParams(location.search).get("id");
  if (!sb) { el.innerHTML = offline(); return; }
  const { data: p } = await sb.from("posts").select(POSTCOLS).eq("id", id).eq("kind", "board").eq("status", "approved").maybeSingle();
  if (!p) { el.innerHTML = `<h1>Board not found</h1><p><a href="/boards/">Back to board reviews</a></p>`; return; }
  const d = p.data || {}; document.title = `${txt(d.name, 60)} review | BuddySurf`;
  el.innerHTML = `<nav class="crumbs"><a href="/boards/">Board reviews</a> › Community boards</nav>
   <div class="head" style="margin-top:8px"><div><span class="tag">${esc(txt(d.type, 20))}</span><h1 style="margin-top:10px">${esc(txt(d.name, 60))}</h1><div class="meta">Shaped by ${esc(txt(d.shaper, 60))} · ${esc(txt(d.dims, 40))}</div></div><div class="big-score">${stars(clamp(d.rating, 0, 10))}</div></div>
   ${gallery(p.photos)}<p class="verdict" style="margin-top:24px">${esc(txt(d.verdict, 160))}</p>
   ${[].concat(d.body || []).slice(0, 6).map(b => `<p>${esc(txt(b, 3000))}</p>`).join("")}
   <table style="max-width:520px"><tbody>${[["Volume", d.vol], ["Fins", d.fins], ...Object.entries(d.scores || {}).slice(0, 5).map(([k, v]) => [k, clamp(v, 0, 10) + "/10"])].map(([k, v]) => `<tr><th>${esc(txt(k, 20))}</th><td>${esc(txt(v || "Not given", 40))}</td></tr>`).join("")}</tbody></table>
   <p class="meta">Added by ${who(p)}${riderLine(p) ? " · " + riderLine(p) : ""} · ${fmtDate(p.created_at)}</p><p class="note">Community board, checked by BuddySurf moderation.</p>
   <div class="cbox"><div class="head"><h2 style="margin:0">Community reviews</h2><a class="btn solid" href="/review/?board=${encodeURIComponent(p.id)}">Review this board</a></div><div id="clist"></div></div>`;
  boardCommunity(p.id, $("#clist"));
}

// ---------- login forms ----------
function authForm(onDone) {
  const wrap = document.createElement("div");
  wrap.innerHTML = `<div class="tabs" role="tablist"><button type="button" role="tab" aria-selected="true" data-tab="in">Sign in</button><button type="button" role="tab" aria-selected="false" data-tab="up">Create account</button></div>
   <div class="authform">
    ${CFG.google ? `<button type="button" class="btn google" data-google><svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>Continue with Google</button><div class="or">or</div>` : ""}
    <label data-only="up">Display name<input name="name" autocomplete="nickname" maxlength="40" placeholder="Shown on your reviews"></label>
    <label>Email<input name="email" type="email" autocomplete="email" required></label>
    <label>Password<input name="password" type="password" autocomplete="current-password" minlength="8" required></label>
    <div class="amsg msg" hidden role="alert"></div>
    <button type="button" class="btn solid" data-go>Sign in</button>
    <div class="row" style="margin:0;gap:16px"><button type="button" class="linkbtn" data-magic>Email me a sign-in link instead</button><button type="button" class="linkbtn" data-forgot>Forgot password?</button></div>
   </div>`;
  let mode = "in";
  const msg = (t, ok) => { const m = $(".amsg", wrap); m.hidden = false; m.textContent = t; m.classList.toggle("ok", !!ok); };
  const val = n => $(`[name=${n}]`, wrap).value.trim();
  const setMode = m => { mode = m; $$("[data-tab]", wrap).forEach(b => b.setAttribute("aria-selected", b.dataset.tab === m)); $$("[data-only=up]", wrap).forEach(x => x.hidden = m !== "up"); $("[data-go]", wrap).textContent = m === "up" ? "Create account" : "Sign in"; $("[name=password]", wrap).autocomplete = m === "up" ? "new-password" : "current-password"; $("[data-forgot]", wrap).hidden = m === "up"; };
  $$("[data-tab]", wrap).forEach(b => b.addEventListener("click", () => setMode(b.dataset.tab))); setMode("in");
  const back = location.origin + location.pathname + location.search;
  $("[data-go]", wrap).addEventListener("click", async () => {
    const email = val("email"), password = $("[name=password]", wrap).value;
    if (!/^\S+@\S+\.\S+$/.test(email)) return msg("Enter a valid email address.");
    if (password.length < 8) return msg("Passwords need at least 8 characters.");
    if (mode === "up") {
      const name = val("name"); if (!name) return msg("Pick a display name. It's shown on your reviews.");
      const { data, error } = await sb.auth.signUp({ email, password, options: { data: { display_name: name }, emailRedirectTo: back } });
      if (error) return msg(error.message);
      track("signup");
      if (!data.session) return msg("Check your email to confirm your account, then come back here.", true);
    } else {
      const { error } = await sb.auth.signInWithPassword({ email, password });
      if (error) return msg(error.message === "Invalid login credentials" ? "That email and password don't match." : error.message);
    }
    session = (await sb.auth.getSession()).data.session; await loadProfile(); renderAuthSlot(); onDone && onDone();
  });
  $("[data-magic]", wrap).addEventListener("click", async () => {
    const email = val("email"); if (!/^\S+@\S+\.\S+$/.test(email)) return msg("Enter your email first.");
    const { error } = await sb.auth.signInWithOtp({ email, options: { emailRedirectTo: back } });
    msg(error ? error.message : "Check your email for a sign-in link.", !error);
  });
  $("[data-forgot]", wrap).addEventListener("click", async () => {
    const email = val("email"); if (!/^\S+@\S+\.\S+$/.test(email)) return msg("Enter your email first.");
    const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: location.origin + "/account/#password" });
    msg(error ? error.message : "Check your email for a link to reset your password.", !error);
  });
  $("[data-google]", wrap)?.addEventListener("click", () => sb.auth.signInWithOAuth({ provider: "google", options: { redirectTo: back } }));
  return wrap;
}
function loginPage() {
  const el = $("#loginbox");
  if (!sb) { $("#cfgmsg").innerHTML = offline(); return; }
  const next = new URLSearchParams(location.search).get("next");
  const go = () => { location.href = next && next.startsWith("/") && !next.startsWith("//") ? next : "/account/"; };
  if (session) return go();
  el.append(authForm(go));
}

// ---------- account ----------
async function accountPage() {
  const el = $("#account");
  if (!sb) { el.innerHTML = offline(); return; }
  if (!session) { location.href = "/login/?next=/account/"; return; }
  const p = profile || {};
  el.innerHTML = `<div class="side"><div>
   <h2>Your submissions</h2><div id="mine"><p class="meta">Loading…</p></div>
   <h2 style="margin-top:32px">Your saved boards</h2><div id="saved"></div></div>
   <aside><form id="pf" class="big authform"><h2 class="h3">Your rider profile</h2><p class="meta" style="margin:0">Shown with your reviews so readers can compare.</p>
    <label>Display name<input name="display_name" maxlength="40" required></label>
    <div class="two"><label>Height<input name="height" maxlength="12" placeholder="5'10&quot;"></label><label>Weight<input name="weight" maxlength="12" placeholder="170 lb"></label></div>
    <label>Home break<input name="home_break" maxlength="40"></label>
    <div class="pmsg msg" hidden role="status"></div><button class="btn solid">Save profile</button></form>
   <form id="pw" class="big authform" style="margin-top:16px"><h2 class="h3" id="password">Change password</h2><label>New password<input name="pw" type="password" minlength="8" autocomplete="new-password"></label><div class="wmsg msg" hidden role="status"></div><button class="btn">Update password</button></form>
   <button class="btn" id="out" style="margin-top:16px">Sign out</button></aside></div>`;
  const pf = $("#pf"); ["display_name", "height", "weight", "home_break"].forEach(k => pf[k].value = p[k] || "");
  pf.addEventListener("submit", async e => { e.preventDefault(); const m = $(".pmsg"); m.hidden = false;
    const upd = Object.fromEntries(["display_name", "height", "weight", "home_break"].map(k => [k, pf[k].value.trim()]));
    if (!upd.display_name) { m.textContent = "Add a display name."; return; }
    const { error } = await sb.from("profiles").update(upd).eq("id", session.user.id);
    m.textContent = error ? "Couldn't save. Please try again." : "Saved."; if (!error) { await loadProfile(); renderAuthSlot(); } });
  $("#pw").addEventListener("submit", async e => { e.preventDefault(); const m = $(".wmsg"); m.hidden = false; const v = e.target.pw.value;
    if (v.length < 8) { m.textContent = "Use at least 8 characters."; return; }
    const { error } = await sb.auth.updateUser({ password: v }); m.textContent = error ? error.message : "Password updated."; if (!error) e.target.reset(); });
  $("#out").addEventListener("click", async () => { await sb.auth.signOut(); location.href = "/"; });
  savedList($("#saved"));
  const { data } = await sb.from("posts").select("id,kind,board_id,data,photos,status,note,created_at").eq("user_id", session.user.id).order("created_at", { ascending: false }).limit(200);
  const tag = s => `<span class="stat ${s === "approved" ? "approved" : s === "rejected" ? "rejected" : "pending"}">${s === "approved" ? "Live" : s === "rejected" ? "Not approved" : "Waiting for moderation"}</span>`;
  const bn = id => esc(boardName(id) || "a community board");
  $("#mine").innerHTML = data?.length ? `<ul class="mine">${data.map(x => `<li>${tag(x.status)} ${x.kind === "board" ? `New board: ${esc(txt(x.data?.name, 60))}` : x.kind === "review" ? `Review of ${bn(x.board_id)}` : `Comment on ${bn(x.board_id)}`} <span class="meta">${fmtDate(x.created_at)}${x.photos?.length ? ` · ${x.photos.length} photo${x.photos.length > 1 ? "s" : ""}` : ""}</span>${x.status === "rejected" && x.note ? `<div class="note">${esc(txt(x.note, 300))}</div>` : ""}</li>`).join("")}</ul>` : `<p class="meta">You haven't posted anything yet. <a href="/review/">Review a board</a>.</p>`;
  if (location.hash === "#password") $("#pw [name=pw]").focus();
}

// ---------- review form: photos → review → sign in → send ----------
function shrink(file) {
  return new Promise((res, rej) => { const img = new Image(), u = URL.createObjectURL(file);
    img.onload = () => { const k = Math.min(1, 1600 / Math.max(img.width, img.height)), c = document.createElement("canvas"); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k); c.getContext("2d").drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(u); c.toBlob(b => b ? res(b) : rej(), "image/jpeg", 0.85); };
    img.onerror = () => { URL.revokeObjectURL(u); rej(); }; img.src = u; });
}
function reviewPage() {
  const f = $("#f"); if (!f) return;
  if (!sb) $("#cfgmsg").innerHTML = offline();
  const sel = f.board, nb = $("#nb"), pre = new URLSearchParams(location.search).get("board");
  if (pre) { if (![...sel.options].some(o => o.value === pre)) sel.add(new Option("This community board", pre)); sel.value = pre; }
  const sync = () => nb.hidden = sel.value !== "__new"; sel.addEventListener("change", sync); sync();
  const PICS = [], th = $("#thumbs"), inp = $("#pics"), drop = $("#drop");
  const draw = () => { th.innerHTML = ""; PICS.forEach((p, i) => { const fg = document.createElement("figure"), im = document.createElement("img"), x = document.createElement("button");
    im.src = p.url; im.alt = "Photo " + (i + 1); x.type = "button"; x.textContent = "×"; x.setAttribute("aria-label", "Remove photo " + (i + 1)); x.onclick = () => { URL.revokeObjectURL(p.url); PICS.splice(i, 1); draw(); }; fg.append(im, x); th.append(fg); }); };
  const addPics = async files => { for (const fl of [...files].filter(x => x.type.startsWith("image/")).slice(0, 4 - PICS.length)) { try { const b = await shrink(fl); PICS.push({ blob: b, url: URL.createObjectURL(b) }); } catch (e) { } } draw(); };
  inp.addEventListener("change", () => { addPics(inp.files); inp.value = ""; });
  drop.addEventListener("dragover", e => e.preventDefault()); drop.addEventListener("drop", e => { e.preventDefault(); addPics(e.dataTransfer.files); });
  const authbox = $("#authbox");
  const drawAuth = () => { authbox.innerHTML = ""; if (!sb) { authbox.innerHTML = '<p class="meta">Sign-in isn\'t switched on yet.</p>'; return; }
    if (session) { const p = document.createElement("p"); p.className = "msg ok"; p.textContent = `Signed in as ${profile?.display_name || session.user.email}. Your rider profile (height, weight, home break) is added from your account.`; authbox.append(p); }
    else authbox.append(authForm(drawAuth)); };
  drawAuth();
  f.addEventListener("submit", async e => {
    e.preventDefault(); const err = $("#err"), say = t => { err.hidden = false; err.textContent = t; };
    const d = Object.fromEntries(new FormData(f)), isNew = d.board === "__new";
    if (!PICS.length) { say("Please add at least one photo of your board."); drop.focus(); return; }
    const need = isNew ? ["name", "shaper", "verdict"] : ["verdict"], miss = need.filter(k => !String(d[k] || "").trim());
    if (miss.length) { say(isNew ? "Please add a board name, shaper and one-line verdict." : "Please add a one-line verdict."); f[miss[0]].focus(); return; }
    if (!sb) { say("Posting isn't switched on yet."); return; }
    if (!session) { say("Please sign in or create an account in step 3."); authbox.scrollIntoView({ block: "center" }); return; }
    const cl = v => Math.min(10, Math.max(1, Math.round(+v || 5))), lines = s => String(s || "").split("\n").map(x => x.trim().slice(0, 120)).filter(Boolean).slice(0, 8);
    const base = { rating: +d.rating, skill: d.skill, waves: d.waves.trim(), sessions: d.sessions, verdict: d.verdict.trim(), pros: lines(d.pros), cons: lines(d.cons), body: d.body.trim().split(/\n\s*\n/).map(x => x.trim()).filter(Boolean).slice(0, 6) };
    const data = isNew ? { ...base, name: d.name.trim(), shaper: d.shaper.trim(), type: d.type, dims: d.dims.trim(), vol: d.vol.trim(), fins: d.fins.trim(), scores: { Paddle: cl(d.sPaddle), Glide: cl(d.sGlide), Turns: cl(d.sTurns), Forgiveness: cl(d.sForgiveness) } } : base;
    const btn = $("#send"); btn.disabled = true; btn.textContent = "Uploading photos…";
    try {
      const photos = [];
      for (const p of PICS) { const path = `${session.user.id}/${crypto.randomUUID()}.jpg`; const { error } = await sb.storage.from("photos").upload(path, p.blob, { contentType: "image/jpeg" }); if (error) throw error; photos.push(path); }
      btn.textContent = "Sending…";
      const { error } = await sb.from("posts").insert({ kind: isNew ? "board" : "review", board_id: isNew ? null : d.board, data, photos });
      if (error) throw error;
      track(isNew ? "board_submitted" : "review_submitted", isNew ? {} : { board: d.board });
      f.innerHTML = `<div class="msg ok"><b>Thanks!</b> Your ${isNew ? "board" : "review"} is waiting for moderation, usually within a day. You can follow it on <a href="/account/">your account page</a>.</div>`;
    } catch (ex) { console.error(ex); say("That didn't go through. Check your connection and try again."); btn.disabled = false; btn.textContent = "Send for moderation"; }
  });
}

// ---------- community feed ----------
async function communityPage() {
  savedList($("#saved"));
  const el = $("#feed"); if (!sb) { el.innerHTML = offline(); return; }
  const { data, error } = await sb.from("posts").select(POSTCOLS).eq("status", "approved").order("created_at", { ascending: false }).limit(30);
  if (error) { el.innerHTML = '<p class="note">Community posts can\'t be reached right now.</p>'; return; }
  const link = p => p.kind === "board" ? `<a href="/board/?id=${encodeURIComponent(p.id)}">${esc(txt(p.data?.name, 60))}</a>` : boardName(p.board_id) ? `<a href="/boards/${esc(p.board_id)}/">${esc(boardName(p.board_id))}</a>` : `<a href="/board/?id=${encodeURIComponent(p.board_id)}">a community board</a>`;
  el.innerHTML = data.length ? data.map(p => `<div class="ccom"><b>${who(p)}</b> ${p.kind === "board" ? "added" : p.kind === "review" ? "reviewed" : "commented on"} ${link(p)} <span class="meta">${fmtDate(p.created_at)}</span>${p.kind === "comment" ? `<p>${esc(txt(p.data?.text, 1000))}</p>` : `<p><b>${clamp(p.data?.rating, 0, 10)}/10.</b> ${esc(txt(p.data?.verdict, 160))}</p>`}</div>`).join("") : '<p class="meta">Nothing here yet. Review a board or leave a comment to get things going.</p>';
}

// ---------- moderation ----------
async function moderatePage() {
  const el = $("#modq"); if (!sb) { el.innerHTML = offline(); return; }
  if (!session) { location.href = "/login/?next=/moderate/"; return; }
  if (!profile?.is_moderator) { el.innerHTML = '<p class="msg">This page is for BuddySurf moderators.</p>'; return; }
  const { data } = await sb.from("posts").select(POSTCOLS).eq("status", "pending").order("created_at", { ascending: true }).limit(100);
  if (!data?.length) { el.innerHTML = '<p class="meta">The queue is empty.</p>'; return; }
  el.innerHTML = data.map(p => { const d = p.data || {}; return `<div class="modi" data-id="${esc(p.id)}"><p><span class="tag">${esc(p.kind)}</span> by <b>${who(p)}</b> · ${fmtDate(p.created_at)} ${p.board_id ? `· board: ${esc(boardName(p.board_id) || p.board_id)}` : ""}</p>
    ${p.kind === "comment" ? `<p>${esc(txt(d.text, 1000))}</p>` : `<p><b>${esc(txt(d.name || "", 60))}</b> ${clamp(d.rating, 0, 10)}/10. ${esc(txt(d.verdict, 160))}</p>${[].concat(d.body || []).map(b => `<p>${esc(txt(b, 3000))}</p>`).join("")}<pre class="meta" style="white-space:pre-wrap">${esc(JSON.stringify(d, null, 1).slice(0, 2000))}</pre>`}
    ${gallery(p.photos)}<label>Reason if not approved<textarea name="note" maxlength="300"></textarea></label>
    <div class="row" style="margin:8px 0 0"><button class="btn solid" data-act="approved">Approve</button><button class="btn" data-act="rejected">Don't approve</button></div></div>`; }).join("");
  el.addEventListener("click", async e => { const b = e.target.closest("[data-act]"); if (!b) return; const box = b.closest(".modi"), note = $("textarea", box).value.trim();
    if (b.dataset.act === "rejected" && !note) { $("textarea", box).focus(); return; }
    const { error } = await sb.from("posts").update({ status: b.dataset.act, note: note || null, moderated_at: new Date().toISOString() }).eq("id", box.dataset.id);
    box.innerHTML = error ? `<p class="msg">Couldn't update: ${esc(error.message)}</p>` : `<p class="meta">${b.dataset.act === "approved" ? "Approved" : "Not approved"}.</p>`; });
}

// ---------- site stats (moderators) ----------
async function statsPage() {
  const el = $("#stats"); if (!sb) { el.innerHTML = offline(); return; }
  if (!session) { location.href = "/login/?next=/stats/"; return; }
  if (!profile?.is_moderator) { el.innerHTML = '<p class="msg">This page is for BuddySurf moderators.</p>'; return; }
  const sel = $("#days"), num = n => (+n || 0).toLocaleString();
  const list = (rows, label = x => esc(x)) => { const max = Math.max(1, ...rows.map(r => r.n));
    return rows.length ? rows.map(r => `<div class="bar"><span>${label(r.k)}</span><i><b style="width:${(100 * r.n / max).toFixed(1)}%"></b></i><span>${num(r.n)}</span></div>`).join("") : '<p class="meta">Nothing yet.</p>'; };
  const bname = id => id?.startsWith("c:") ? "Community board" : esc(boardName(id) || id);
  const draw = async () => {
    el.innerHTML = '<p class="meta">Loading…</p>';
    const { data: s, error } = await sb.rpc("site_stats", { days: +sel.value });
    if (error) { el.innerHTML = `<p class="msg">Couldn't load stats: ${esc(error.message)}</p>`; return; }
    const ev = s.events || {}, dmax = Math.max(1, ...s.daily.map(d => d.views));
    const tiles = [["Page views", s.pageviews], ["Visits", s.visits], ["Board views", ev.board_view], ["Searches", ev.search], ["Reviews sent", (ev.review_submitted || 0) + (ev.board_submitted || 0)], ["Comments sent", ev.comment_submitted], ["Sign-ups", ev.signup], ["Boards saved", ev.save_board]];
    el.innerHTML = `<div class="tiles">${tiles.map(([t, n]) => `<div><b>${num(n)}</b><span>${t}</span></div>`).join("")}</div>
      <h2>Page views by day</h2><div class="days">${s.daily.length ? s.daily.map(d => `<i title="${esc(d.day)}: ${d.views} views, ${d.visits} visits" style="height:${(100 * d.views / dmax).toFixed(1)}%"></i>`).join("") : '<p class="meta">No visits yet.</p>'}</div>
      <div class="scols"><div><h3>Top pages</h3>${list(s.pages)}</div><div><h3>Top boards</h3>${list(s.boards, bname)}</div>
      <div><h3>Where visitors come from</h3>${list(s.refs)}</div><div><h3>Searches</h3>${list(s.searches)}</div></div>
      <p class="meta">Devices: ${Object.entries(s.devices || {}).map(([k, n]) => `${esc(k)} ${num(n)}`).join(", ") || "none yet"}. Visits count browser tabs, not people. Visitors with Do Not Track on, and your own browser once you've signed in as a moderator, aren't counted.</p>`;
  };
  sel.addEventListener("change", draw); draw();
}

// ---------- boot ----------
initSave(); initFilters(); initBreaks();
ready.then(() => {
  renderAuthSlot();
  decorateScores(); communityBoards();
  const cbox = $("#cbox"); if (cbox) boardCommunity(cbox.dataset.board, $("#clist"));
  if ($("#cboard")) communityBoardPage($("#cboard"));
  if (page.startsWith("/login/")) loginPage();
  if (page.startsWith("/account/")) accountPage();
  if (page.startsWith("/review/")) reviewPage();
  if (page.startsWith("/community/")) communityPage();
  if (page.startsWith("/moderate/")) moderatePage();
  if (page.startsWith("/stats/")) statsPage();
});

// ---------- home hero carousel ----------
// Native horizontal scroll with snap does the swiping; this adds arrows, dots, keys and a gentle auto-advance
// that stops for good once the visitor touches it (and never runs with reduced motion).
(() => {
  const car = $(".hcar"); if (!car) return;
  const track = $(".track", car), dots = $$(".dots button", car), n = dots.length;
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const cur = () => Math.round(track.scrollLeft / track.clientWidth);
  const go = i => track.scrollTo({ left: ((i + n) % n) * track.clientWidth, behavior: still ? "auto" : "smooth" });
  let raf = 0;
  track.addEventListener("scroll", () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => { const c = cur(); dots.forEach((d, i) => d.setAttribute("aria-current", String(i === c))); }); }, { passive: true });
  let timer = 0, hover = false;
  const stop = () => clearInterval(timer);
  $(".prev", car).addEventListener("click", () => { stop(); go(cur() - 1); });
  $(".next", car).addEventListener("click", () => { stop(); go(cur() + 1); });
  dots.forEach((d, i) => d.addEventListener("click", () => { stop(); go(i); }));
  track.addEventListener("keydown", e => { if (e.key === "ArrowRight" || e.key === "ArrowLeft") { e.preventDefault(); stop(); go(cur() + (e.key === "ArrowRight" ? 1 : -1)); } });
  ["pointerdown", "wheel", "touchstart", "focusin"].forEach(ev => car.addEventListener(ev, stop, { passive: true }));
  car.addEventListener("mouseenter", () => hover = true); car.addEventListener("mouseleave", () => hover = false);
  if (!still) timer = setInterval(() => { if (!hover && !document.hidden) go(cur() + 1); }, 8000);
})();
