"use strict";
// Recolora: state, views, bucket painting and storage. Needs color.js and data.js first.

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const store = {
  // Saved data can be old or damaged: anything that is not the same kind of value as the default is ignored.
  get(k, d) {
    try {
      const v = JSON.parse(localStorage.getItem(k));
      if (v === null) return d;
      return d !== null && (typeof v !== typeof d || Array.isArray(v) !== Array.isArray(d)) ? d : v;
    } catch { return d; }
  },
  // Returns false when the browser could not keep the value (storage full or blocked).
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } }
};
const isHex = (h) => typeof h === "string" && /^#[0-9a-f]{6}$/i.test(h);
const MOODS = ["clean", "calm", "bold", "warm", "cool", "playful", "luxury", "natural", "techy"];
const ROLE_NAMES = { bg: "Background", surface: "Surface", text: "Text", primary: "Primary", accent: "Accent" };
// A saved palette, repaired where possible; null when it cannot be used.
function cleanPal(p) {
  if (!p || typeof p.key !== "string" || !p.roles || !Object.keys(ROLE_NAMES).every((k) => isHex(p.roles[k]))) return null;
  const colors = Array.isArray(p.colors) ? p.colors.filter(isHex) : [];
  const out = { ...p, name: String(p.name ?? "Palette"), use: String(p.use ?? ""), section: String(p.section ?? "Imported"), why: String(p.why ?? ""),
    mode: p.mode === "dark" ? "dark" : "light", moods: Array.isArray(p.moods) ? p.moods : [], colors: colors.length ? colors : Object.values(p.roles) };
  if (out.swaps && !(Array.isArray(out.swaps) && out.swaps.every(Array.isArray))) delete out.swaps;
  return out;
}
const savedPals = (k) => store.get(k, []).map(cleanPal).filter(Boolean);
const savedOneOf = (k, list, d) => { const v = store.get(k, d); return list.includes(v) ? v : d; };
const DESIGNS = ["website", "landing", "mobile", "thumbnail"];
const lines = (raw) => (raw || "").trim().split("\n").map((l) => l.trim()).filter(Boolean);
const hexes = (s) => s.trim().split(/\s+/).map((h) => "#" + h.replace("#", "").toUpperCase());

// ================= Build the palette list =================
function deriveMoods(colors, dark) {
  const info = colors.map((c) => rgb2hsl(c));
  const hues = info.filter(([, s, l]) => s > .25 && l > .15 && l < .9).map(([h]) => h);
  const warm = hues.filter((h) => h < 70 || h >= 300).length, cool = hues.filter((h) => h >= 160 && h < 300).length,
    green = hues.filter((h) => h >= 70 && h < 160).length, maxSat = Math.max(0, ...colors.map(sat)), m = new Set();
  if (warm > cool && warm >= green) m.add("warm");
  if (cool > warm && cool >= green) m.add("cool");
  if (green && green >= cool) m.add("natural");
  if (maxSat > 200) m.add("bold"); else if (maxSat < 140) m.add("calm");
  if (new Set(hues.map((h) => Math.round(h / 60) % 6)).size >= 3 && maxSat > 150) m.add("playful");
  if (dark && cool && maxSat > 170) m.add("techy");
  if (dark && hues.some((h) => h >= 30 && h < 55) && maxSat < 210) m.add("luxury");
  return [...m];
}

// Roles for a palette given as a loose list of colours (Explore 2–6 colour combos).
function deriveRoles(colors, dark) {
  const byLum = colors.slice().sort((a, b) => lum(b) - lum(a));
  const L = byLum[0], D = byLum[byLum.length - 1], n = colors.length;
  if (!dark) {
    const pool = colors.filter((c) => c !== L && (n < 3 || c !== D)).sort((a, b) => sat(b) - sat(a));
    const primary = pool[0] || D;
    const bg = L;
    return { bg, surface: mix(L, "#FFFFFF", .65), text: fixContrast(n >= 3 ? D : mix(D, "#000000", .3), bg, 4.5),
      primary, accent: pool[1] || mix(primary, L, .5) };
  }
  const pool = colors.filter((c) => c !== D).sort((a, b) => sat(b) - sat(a));
  const primary = pool[0] || L;
  return { bg: D, surface: mix(D, "#FFFFFF", .08), text: fixContrast(mix(L, "#FFFFFF", .5), D, 4.5),
    primary, accent: pool[1] || mix(primary, "#FFFFFF", .4) };
}

function autoWhy(p) {
  const r = p.roles;
  return `${p.mode === "dark" ? "Dark" : "Light"} base with ${groupOf(r.primary).replace(/s$/, "").toLowerCase()} as the main colour and ${groupOf(r.accent).replace(/s$/, "").toLowerCase()} as the accent. Mood: ${p.moods.join(", ") || "neutral"}.`;
}

const ALL = [];
lines(window.CURATED_RAW).forEach((l) => {
  const [section, use, name, mode, moods, hx, why] = l.split("|");
  const [bg, surface, text, primary, accent] = hexes(hx);
  ALL.push({ key: section + "::" + name, section, use, name, mode, moods: moods.split(" ").filter(Boolean), roles: { bg, surface, text, primary, accent }, why, colors: hexes(hx) });
});
lines(window.EXPLORE_FIVE_RAW).forEach((l) => {
  const [name, moodStr, hx] = l.split("|");
  const c = hexes(hx), dark = moodStr.includes("dark"), [bg, surface, primary, accent, deep] = c;
  const text = dark ? fixContrast(mix(bg, "#FFFFFF", .9), bg, 4.5) : fixContrast(deep, bg, 4.5);
  const moods = [...new Set([...moodStr.split(" ").filter((m) => MOODS.includes(m)), ...deriveMoods(c, dark)])];
  const p = { key: "Explore::" + name, section: "Explore", use: "5 colours", name, mode: dark ? "dark" : "light", moods, roles: { bg, surface, text, primary, accent }, colors: c };
  p.why = autoWhy(p); ALL.push(p);
});
lines(window.EXPLORE_MIXED_RAW).forEach((l) => {
  const [name, mode, hx] = l.split("|");
  const c = hexes(hx), dark = mode === "dark";
  const p = { key: "Explore::" + name, section: "Explore", use: `${c.length} colours`, name, mode, moods: deriveMoods(c, dark), roles: deriveRoles(c, dark), colors: c };
  p.why = autoWhy(p); ALL.push(p);
});
const SECTION_ORDER = ["Luxury", "Website", "Video", "Brand", "Explore"];
ALL.sort((a, b) => SECTION_ORDER.indexOf(a.section) - SECTION_ORDER.indexOf(b.section) ||
  (a.section === "Explore" ? a.colors.length - b.colors.length : 0));

// Load-time contrast check of the curated sets (reported in the console, and used by tests).
window.paletteCheck = ALL.filter((p) => p.section !== "Explore").map((p) => {
  const r = p.roles, res = { name: p.name, tb: ratio(r.text, r.bg), ts: ratio(r.text, r.surface), bp: ratio(onColor(r.primary), r.primary), pb: ratio(r.primary, r.bg) };
  res.ok = res.tb >= 4.5 && res.ts >= 4.5 && res.bp >= 4.5 && res.pb >= 3; return res;
});
window.paletteCheck.filter((r) => !r.ok).forEach((r) => console.warn("Palette fails contrast:", r));

// ================= State =================
const S = {
  tab: "all", shade: savedOneOf("pl3-shade", ["light", "dark", "either"], "either"), page: "home", design: savedOneOf("pl3-design", DESIGNS, "website"), view: savedOneOf("pl3-design", DESIGNS, "website"), cur: null, ctx: ALL, compare: false, fmt: "css",
  lib: { filter: "all", q: "" }, all: { filter: "all", q: "" }, col: { filter: "all", q: "" },
  bucket: null, mode: "fill",
  likes: savedPals("pl3-likes"), skips: new Set(store.get("pl3-skips", []).filter((x) => typeof x === "string")), pins: savedPals("pl3-pins"), winner: cleanPal(store.get("pl3-winner", null)),
  hue: Number(store.get("pl3-hue", 330)) || 0, make: ((m) => (isHex(m.base) ? m : { base: "#3B82F6", dark: false }))(store.get("pl3-make", { base: "#3B82F6", dark: false })), variantsFor: null, variants: []
};
const saveLists = () => { store.set("pl3-likes", S.likes); store.set("pl3-skips", [...S.skips]); store.set("pl3-pins", S.pins); store.set("pl3-winner", S.winner); };
const isLiked = (p) => S.likes.some((x) => x.key === p.key);
const isPinned = (p) => S.pins.some((x) => x.key === p.key);
const slim = (p) => ({ key: p.key, section: p.section, use: p.use, name: p.name, mode: p.mode, moods: p.moods, roles: p.roles, why: p.why, colors: p.colors });

// ================= Colour variables =================
function varsOf(r) {
  const dark = lum(r.bg) < .2;
  return { "--bg": r.bg, "--surface": r.surface, "--text": r.text, "--primary": r.primary, "--accent": r.accent,
    "--on-primary": onColor(r.primary), "--on-accent": onColor(r.accent), "--muted": fixContrast(mix(r.text, r.bg, .3), r.bg, 4.5),
    "--side": r.surface, "--on-side": r.text };
}
function setVars(el, r) { Object.entries(varsOf(r)).forEach(([k, v]) => el.style.setProperty(k, v)); }

// ================= Small UI helpers =================
function copy(text, msg) {
  const done = () => toast(msg);
  if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(text).then(done, fallback); else fallback();
  function fallback() { const t = document.createElement("textarea"); t.value = text; document.body.append(t); t.select(); try { document.execCommand("copy"); } catch {} t.remove(); done(); }
}
function toast(msg, ms = 1500) { const el = $("toast"); el.textContent = msg; el.classList.add("show"); clearTimeout(toast.t); toast.t = setTimeout(() => el.classList.remove("show"), ms); }

function barColours(p) {
  if (p.section === "Explore") return p.colors.map((c) => [c, 1]);
  const r = p.roles; return [[r.bg, 3], [r.surface, 1], [r.primary, 2], [r.accent, 1], [r.text, 1]];
}
function palCard(p, extraHtml = "") {
  const b = document.createElement("button");
  b.className = "pal"; b.dataset.key = p.key;
  if (S.cur && S.cur.key === p.key) b.setAttribute("aria-current", "true");
  if (S.winner && S.winner.key === p.key) b.classList.add("winner");
  b.innerHTML = `<div class="bar">${barColours(p).map(([c, f]) => `<i style="background:${c};flex:${f}"></i>`).join("")}</div>
    <div class="meta"><span>${isLiked(p) ? "♥ " : ""}${esc(p.name)}<small>${Book.paletteNo(p) ? Book.paletteNo(p) + " · " : ""}${esc(p.use)} · ${p.mode}</small></span>${extraHtml}</div>`;
  return b;
}
function heading(text) { const h = document.createElement("h3"); h.className = "ghead"; h.textContent = text; return h; }
function note(text) { const p = document.createElement("p"); p.className = "note"; p.textContent = text; return p; }

// ================= Showing a palette =================
function show(p, ctx) {
  if (S.cur && S.cur.key !== p.key && !String(p.key).startsWith("edit::")) window.Dock?.reset();
  S.cur = p; if (ctx) S.ctx = ctx;
  store.set("pl3-cur", slim(p));
  if (S.variantsFor !== p.key && !S.variants.some((v) => v.key === p.key)) { S.variantsFor = null; S.variants = []; }
  renderMain(); markCurrent();
  if (S.page === "lab") window.Lab?.usePalette();
  paletteToMedia(p);
}
// Your own picture or video takes the palette too: dark parts get its dark colours, light parts its light ones.
function paletteToMedia(p) {
  const m = window.activeMedia;
  if (!["image", "video"].includes(S.page) || !m?.box.isConnected || !m.state.colours?.length) return;
  const pal = [...new Set(Object.values(p.roles))].sort((a, b) => lum(a) - lum(b)), parts = m.state.colours.map((x, i) => [i, lum(x.from)]).sort((a, b) => a[1] - b[1]), out = [];
  parts.forEach(([i], r) => { out[i] = pal[Math.round(r / Math.max(1, parts.length - 1) * (pal.length - 1))]; });
  m.panel.arrange(out);
}
function markCurrent() {
  document.querySelectorAll(".pal").forEach((el) => el.toggleAttribute("aria-current", !!S.cur && el.dataset.key === S.cur.key));
  document.querySelector(`.pal[aria-current]`)?.scrollIntoView({ block: "nearest" });
}
function step(d) {
  const list = S.ctx.length ? S.ctx : ALL;
  const i = list.findIndex((p) => p.key === S.cur.key);
  show(list[(i + d + list.length) % list.length]);
}
function edited(p, roles) {
  const base = p.name.replace(/ \(edited\)$/, "");
  return { ...p, roles, name: base + " (edited)", key: "edit::" + Object.values(roles).join(""), colors: p.section === "Explore" ? p.colors : Object.values(roles) };
}

function renderMain() {
  const p = S.cur, r = p.roles;
  $("title").textContent = p.name;
  const pno = Book.paletteNo(p);
  $("use").textContent = `${pno ? pno + " · " : ""}${p.section} · ${p.use} · ${p.mode}`;
  $("why").textContent = p.why || autoWhy(p);
  $("like").setAttribute("aria-pressed", isLiked(p)); $("like").textContent = isLiked(p) ? "♥ Liked" : "♥ Like";
  $("pin").setAttribute("aria-pressed", isPinned(p)); $("pin").textContent = isPinned(p) ? "📌 Pinned" : "📌 Compare";
  $("compare-toggle").textContent = S.compare ? "Back to single preview" : `Compare pinned (${S.pins.length})`;
  $("compare-toggle").setAttribute("aria-pressed", S.compare);
  document.body.classList.toggle("comparing", S.compare);
  $("compare-toggle").disabled = !S.compare && S.pins.length < 2;

  // variants
  const vw = $("variants"); vw.innerHTML = ""; vw.hidden = !S.variants.length;
  if (S.variants.length) {
    vw.append(Object.assign(document.createElement("span"), { className: "note", textContent: "Variations:" }));
    S.variants.forEach((v) => {
      const b = document.createElement("button"); b.className = "vbtn";
      b.innerHTML = `<div class="bar">${barColours(v).map(([c, f]) => `<i style="background:${c};flex:${f}"></i>`).join("")}</div>${esc(v.name.split(" · ").pop())}`;
      b.onclick = () => show(v);
      vw.append(b);
    });
  }

  // swatches
  const sw = $("swatches"); sw.innerHTML = "";
  const info = { bg: `text ${ratio(r.text, r.bg).toFixed(1)}:1`, surface: `text ${ratio(r.text, r.surface).toFixed(1)}:1`, text: `on bg ${ratio(r.text, r.bg).toFixed(1)}:1`,
    primary: `on bg ${ratio(r.primary, r.bg).toFixed(1)}:1`, accent: `on bg ${ratio(r.accent, r.bg).toFixed(1)}:1` };
  Object.keys(ROLE_NAMES).forEach((k) => sw.append(colourButton(r[k], "sw", `<small>${ROLE_NAMES[k]}</small><b>${esc(Book.info(r[k]).name)}</b><span>${r[k]}</span><small>${Book.info(r[k]).no || "custom"}</small>`)));
  Object.keys(ROLE_NAMES).forEach((k, i) => { sw.children[i].title = `Click to copy · contrast ${info[k]}`; });
  const roleSet = new Set(Object.values(r));
  const extra = p.colors.filter((c) => !roleSet.has(c));
  $("orig").hidden = !extra.length && p.colors.length === 5;
  $("orig").innerHTML = ""; if (!$("orig").hidden) { $("orig").append(`Original colours of "${p.name}":`); p.colors.forEach((c) => $("orig").append(colourButton(c, "mini", c.slice(1)))); }

  renderStage(); renderChecks(); renderExport(); window.Lab?.paletteChanged(); window.Dock?.refresh();
}

// A colour you can click (fills bucket + copies) or drag onto the preview.
function colourButton(hex, cls, html) {
  const b = document.createElement("button");
  b.className = cls; b.style.background = hex; b.style.color = onColor(hex); b.innerHTML = html; b.draggable = true;
  b.setAttribute("aria-label", `Fill bucket with ${hex}`);
  b.onclick = () => { setBucket(hex); copy(hex, `${hex} copied · bucket filled`); };
  b.ondragstart = (e) => dragStart(e, hex);
  return b;
}

// ================= Stage / previews =================
function renderStage() {
  shownView = S.view;
  document.querySelectorAll("[data-view]").forEach((b) => b.setAttribute("aria-pressed", b.dataset.view === S.view));
  const stage = $("stage"), cmp = $("compare");
  stage.hidden = S.compare; cmp.hidden = !S.compare;
  undoStack.length = 0;
  if (S.compare) {
    cmp.innerHTML = "";
    S.pins.forEach((p) => {
      const cell = document.createElement("div"); cell.className = "cell stage";
      cell.innerHTML = `<header><span>${esc(p.name)}</span><span><button class="mini-btn" data-open>Open</button> <button class="mini-btn" data-unpin>Unpin</button></span></header><div class="pv-holder"></div>`;
      cell.querySelector(".pv-holder").append($("tpl-" + S.view).content.cloneNode(true));
      setVars(cell, p.roles); decorate(cell);
      cell.querySelector("[data-open]").onclick = () => { S.compare = false; show(p); };
      cell.querySelector("[data-unpin]").onclick = () => togglePin(p);
      cmp.append(cell);
    });
  } else {
    stage.innerHTML = ""; stage.append($("tpl-" + S.view).content.cloneNode(true));
    setVars(stage, S.cur.roles); decorate(stage);
  }
  fillParts(); syncPaintUi();
}

// ================= Bucket painting =================
const undoStack = [];
let shownView = null;
const partOf = (el) => (el instanceof Element && $("stage").contains(el)) ? el.closest("[data-part]") : null;
// The video or picture whose colours are being replaced right now, if any.
const media = () => (["video", "image"].includes(S.page) && window.activeMedia?.box.isConnected ? window.activeMedia : null);
// "Paint a part" lists whatever can be painted on the current page.
function fillParts() {
  const select = $("apply-to"), before = select.value, m = media();
  let list;
  if (S.page === "lab") list = window.Lab?.parts() || [];
  else if (m) list = (m.state.colours || []).map((x, i) => [String(i), `${i ? "" : "Background: "}${Book.info(x.from).name} ${x.from}${x.to ? " → " + x.to : ""}`]);
  else list = [...new Set([...$("stage").querySelectorAll("[data-part]")].map((e) => e.dataset.part))].map((n) => [n, n]);
  select.innerHTML = list.length ? list.map(([v, t]) => `<option value="${esc(v)}">${esc(t)}</option>`).join("") : `<option value="">${S.page === "lab" ? "Import your code first" : "Nothing to paint yet"}</option>`;
  if (list.some(([v]) => v === before)) select.value = before;
  select.disabled = !list.length;
}
function paint(el, hex, mode = S.mode) {
  if (!el) return;
  undoStack.push({ el, css: el.style.cssText, pbg: el.dataset.pbg, pfg: el.dataset.pfg });
  if (el instanceof SVGElement) { el.style.fill = hex; el.dataset.pbg = hex; }
  else if (mode === "text") { el.style.color = hex; el.dataset.pfg = hex; }
  else { el.style.background = hex; el.dataset.pbg = hex; el.style.color = onColor(hex); }
  syncPaintUi(); if (S.fmt === "mix") renderExport();
}
function undo() {
  if (S.page === "lab") return window.Lab.undo();
  if (media()) return media().panel.undo();
  const u = undoStack.pop(); if (!u) return;
  u.el.style.cssText = u.css;
  if (u.pbg === undefined) delete u.el.dataset.pbg; else u.el.dataset.pbg = u.pbg;
  if (u.pfg === undefined) delete u.el.dataset.pfg; else u.el.dataset.pfg = u.pfg;
  syncPaintUi(); if (S.fmt === "mix") renderExport();
}
function mixLines() {
  const seen = {};
  return [...$("stage").querySelectorAll("[data-pbg],[data-pfg]")].map((el) => {
    const n = el.dataset.part; seen[n] = (seen[n] || 0) + 1;
    const parts = []; if (el.dataset.pbg) parts.push(`fill ${el.dataset.pbg}`); if (el.dataset.pfg) parts.push(`text ${el.dataset.pfg}`);
    return `${n}${seen[n] > 1 ? " " + seen[n] : ""}: ${parts.join(", ")}`;
  });
}
function syncPaintUi() {
  const m = media(), can = S.page === "lab" ? !!window.Lab?.canUndo() : m ? m.panel.canUndo() : !!undoStack.length;
  $("undo").disabled = !can; $("reset-paint").disabled = !can;
  $("bucket").classList.toggle("empty", !S.bucket);
  $("apply-btn").disabled = S.compare;
  showBucketCursor();
  $("stage").classList.toggle("painting", !!S.bucket);
}
// While the bucket holds a colour, the pointer is a bucket with a drop of that colour.
function bucketCursor() {
  if (!S.bucket) return "";
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32"><text y="22" font-size="22">🪣</text><circle cx="23" cy="23" r="7.5" fill="${S.bucket}" stroke="#fff" stroke-width="2"/><circle cx="23" cy="23" r="8.7" fill="none" stroke="#222" stroke-width=".8"/></svg>`;
  return `url("data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}") 3 20, copy`;
}
function showBucketCursor() {
  document.body.classList.toggle("has-bucket", !!S.bucket);
  document.body.style.setProperty("--bucket-colour", S.bucket || "transparent");
  document.body.style.setProperty("--bucket-cursor", bucketCursor() || "auto");
}
function emptyBucket() {
  S.bucket = null; $("bswatch").style.background = ""; $("bswatch").classList.remove("full");
  $("bhint").textContent = "Pick a colour";
  syncPaintUi(); window.Lab?.bucketChanged(); window.Tray?.mark();
}
function setBucket(hex) {
  if (!isHex(hex)) return;
  S.bucket = hex.toUpperCase();
  $("bswatch").style.background = S.bucket; $("bswatch").classList.add("full");
  $("custom-color").value = S.bucket.toLowerCase();
  const info = Book.info(S.bucket);
  $("bhint").textContent = `${info.name} · ${S.bucket}`;
  $("bhint").title = `${info.name}${info.no ? " · " + info.no : ""} · ${S.bucket}. Now click what you want to paint.`;
  syncPaintUi(); window.Lab?.bucketChanged(); window.Tray?.mark(); window.Dock?.bucket();
}
function dragStart(e, hex) { e.dataTransfer.setData("text/plain", hex); e.dataTransfer.effectAllowed = "copy"; setBucket(hex); }

// ================= Like / skip / pin / variants =================
function toggleLike(p = S.cur) {
  if (isLiked(p)) S.likes = S.likes.filter((x) => x.key !== p.key);
  else { S.likes.push(slim(p)); S.skips.delete(p.key); toast(`Added "${p.name}" to Favourites`); }
  saveLists(); updatePickCount();
  renderSide(); renderMain();
}
function skip() {
  const p = S.cur; S.skips.add(p.key); S.likes = S.likes.filter((x) => x.key !== p.key); saveLists(); updatePickCount();
  step(1);
}
function togglePin(p = S.cur) {
  if (isPinned(p)) S.pins = S.pins.filter((x) => x.key !== p.key);
  else { if (S.pins.length >= 3) S.pins.shift(); S.pins.push(slim(p)); }
  if (S.pins.length < 2) S.compare = false;
  saveLists(); renderMain(); if (S.tab === "picks") renderSide();
}
function makeVariants(p) {
  const r = p.roles, dark = lum(r.bg) < .2;
  const mk = (label, roles) => ({ ...p, roles, name: `${p.name.replace(/ \(edited\)$/, "").split(" · ")[0]} · ${label}`, key: "gen::" + Object.values(roles).join(""),
    mode: lum(roles.bg) < .2 ? "dark" : "light", colors: Object.values(roles), why: `A variation of ${p.name.split(" · ")[0]}: ${label.toLowerCase()}.` });
  return [
    mk("Warmer", { ...r, primary: fixContrast(rotateHue(r.primary, -18), r.bg, 3), accent: rotateHue(r.accent, -18) }),
    mk("Cooler", { ...r, primary: fixContrast(rotateHue(r.primary, 18), r.bg, 3), accent: rotateHue(r.accent, 18) }),
    mk("Softer", { ...r, primary: fixContrast(mix(r.primary, r.bg, .25), r.bg, 3), accent: mix(r.accent, r.bg, .3) }),
    mk("Accent first", { ...r, primary: fixContrast(r.accent, r.bg, 3), accent: r.primary }),
    mk(dark ? "Light version" : "Dark version", rolesFrom(r.primary, r.accent, !dark))
  ];
}

// ================= Light / dark filter =================
const fitsShade = (p) => S.shade === "either" || p.mode === S.shade;
const colourFits = (hex) => S.shade === "either" || (rgb2hsl(hex)[2] >= .5) === (S.shade === "light");

// ================= Library =================
const LIB_CHIPS = ["all", "luxury", "website", "video", "brand", "explore", "light", "dark", ...MOODS.filter((m) => m !== "luxury")];
function renderLibrary(body) {
  const q = S.lib.q.trim().toLowerCase(), f = S.lib.filter;
  const items = ALL.filter((p) => (f === "all" || p.section.toLowerCase() === f || p.mode === f || (f !== "luxury" && p.moods.includes(f))) &&
    (!q || p.name.toLowerCase().includes(q) || p.use.toLowerCase().includes(q) || p.colors.some((c) => c.toLowerCase().includes(q.replace(/^#?/, "#")))));
  $("side-sub").textContent = `${items.length} palettes · researched sets first, then Explore`;
  let last = "";
  items.forEach((p) => {
    const g = p.section === "Explore" ? `Explore · ${p.use}` : `${p.section} · ${p.use}`;
    if (g !== last) { last = g; body.append(heading(g)); }
    const b = palCard(p); b.onclick = () => show(p, items); body.append(b);
  });
}

// ================= All palettes and 2–5 colour combos =================
// Every luxury palette also gives a 2, 3 and 4 colour combo.
let combos = null;
function allCombos() {
  if (combos) return combos;
  const extra = ALL.filter((p) => p.section === "Luxury").flatMap((p) => {
    const r = p.roles;
    return [[r.bg, r.primary], [r.bg, r.primary, r.accent], [r.bg, r.accent, r.primary, r.text]].map((colors) => ({ key: "combo::" + p.key + colors.length, section: "Explore",
      use: `${colors.length} colours`, name: p.name, mode: p.mode, moods: p.moods, colors, roles: deriveRoles(colors, false), why: `A ${colors.length} colour combo from ${p.name}.` }));
  });
  const size = (p) => new Set(p.colors).size;
  return (combos = [...ALL, ...extra].sort((a, b) => size(a) - size(b)));
}
const ALL_CHIPS = ["all", "2 colours", "3 colours", "4 colours", "5 colours", "6 colours"];
function renderAll(body) {
  const q = S.all.q.trim().toLowerCase(), want = parseInt(S.all.filter, 10);
  const items = allCombos().filter((p) => fitsShade(p) && (!want || new Set(p.colors).size === want) &&
    (!q || p.name.toLowerCase().includes(q) || p.colors.some((c) => c.toLowerCase().includes(q) || Book.info(c).name.toLowerCase().includes(q))));
  $("side-sub").textContent = `${items.length} combos · click one to colour everything with it · 🪣 on a colour takes just that colour`;
  let last = 0;
  items.forEach((p) => {
    const colours = [...new Set(p.colors)];
    if (colours.length !== last) { last = colours.length; body.append(heading(`${last} colour combos`)); }
    const card = document.createElement("div"); card.className = "combo";
    const row = document.createElement("div"); row.className = "combo-row";
    // Clicking anywhere on the combo uses the whole palette. The small 🪣 on a colour (or dragging it) takes that one colour.
    colours.forEach((c) => {
      const b = colourButton(c, "", ""); b.title = `${Book.info(c).name} · ${c} · click to use the whole palette`;
      b.onclick = () => { show(p, items); toast(`“${p.name}” applied`); };
      b.oncontextmenu = (e) => { e.preventDefault(); setBucket(c); toast(`${Book.info(c).name} ${c} in the bucket`); };
      const one = document.createElement("span"); one.className = "one-colour"; one.textContent = "🪣"; one.title = `Only this colour: ${Book.info(c).name} ${c}`;
      one.onclick = (e) => { e.stopPropagation(); setBucket(c); copy(c, `${Book.info(c).name} ${c} in the bucket. Now click or drop it on a part.`); };
      b.append(one); row.append(b);
    });
    const name = document.createElement("button"); name.className = "combo-name pal"; name.dataset.key = p.key;
    name.innerHTML = `<b>${esc(p.name)}</b><small>${colours.join(" · ")}</small>`;
    name.onclick = () => { show(p, items); toast(`“${p.name}” applied`); };
    card.append(row, name); body.append(card);
  });
  if (!items.length) body.append(note("Nothing matches that search."));
}

// ================= Colours =================
const ALL_COLOURS = [...new Set(ALL.flatMap((p) => [...p.colors, ...Object.values(p.roles)]))]
  .map((c) => ({ c, g: groupOf(c), l: lum(c), h: rgb2hsl(c)[0] }))
  .sort((a, b) => COLOUR_GROUPS.indexOf(a.g) - COLOUR_GROUPS.indexOf(b.g) || (a.g === "Neutrals" ? b.l - a.l : a.h - b.h || b.l - a.l));
function renderColours(body) {
  const q = S.col.q.trim().toLowerCase().replace(/^#/, "");
  const items = ALL_COLOURS.filter((o) => colourFits(o.c) && (S.col.filter === "all" || o.g === S.col.filter) && (!q || o.c.toLowerCase().includes(q)));
  $("side-sub").textContent = `${items.length} colours · click one to fill the bucket, or drag it onto the preview`;
  const grid = document.createElement("div"); grid.className = "cgrid"; body.append(grid);
  let last = "";
  items.forEach((o) => {
    if (o.g !== last) { last = o.g; grid.append(heading(o.g)); }
    const b = document.createElement("button");
    b.className = "cdot"; b.style.background = o.c; b.draggable = true; b.title = o.c; b.dataset.label = `${Book.info(o.c).name} · ${Book.info(o.c).no}`;
    b.onmouseenter = b.onfocus = () => { $("side-sub").textContent = `${b.dataset.label} · ${o.c}`; };
    b.setAttribute("aria-label", `Fill bucket with ${o.c}`); b.setAttribute("aria-pressed", o.c === S.bucket);
    b.onclick = () => { setBucket(o.c); grid.querySelectorAll(".cdot").forEach((x) => x.setAttribute("aria-pressed", x.title === o.c)); };
    b.ondragstart = (e) => dragStart(e, o.c);
    grid.append(b);
  });
}

// ================= Make =================
function renderMake(body) {
  const M = S.make; M.dark = S.shade === "dark";
  const top = document.createElement("div"); top.className = "step";
  top.innerHTML = `<h3>Start from one colour</h3><div class="make-pick">
    <input type="color" id="make-color" value="${M.base.toLowerCase()}" aria-label="Base colour">
    <button class="mini-btn" id="make-bucket" ${S.bucket ? "" : "disabled"}>Use bucket colour</button></div>
    <p class="note" style="margin-top:6px">Pick any colour. You get 5 ready palettes and a full shade scale.</p>`;
  body.append(top);
  const rerender = () => { store.set("pl3-make", M); renderSide(); };
  top.querySelector("#make-color").onchange = (e) => { M.base = e.target.value.toUpperCase(); rerender(); };
  top.querySelector("#make-bucket").onclick = () => { M.base = S.bucket; rerender(); };

  const list = harmonies(M.base, M.dark).map((p) => ({ ...p, key: "make::" + Object.values(p.roles).join(""), colors: Object.values(p.roles) }));
  body.append(heading("5 palettes from your colour"));
  list.forEach((p) => { const b = palCard(p); b.onclick = () => show(p, list); body.append(b); const w = note(p.why); w.style.margin = "-6px 4px 0"; body.append(w); });
  body.append(heading("Shades 50–900 (click = bucket, drag = paint)"));
  const row = document.createElement("div"); row.className = "scale-row";
  scale(M.base).forEach(({ step: s, hex }) => row.append(colourButton(hex, "", `${s}<br>${hex.slice(1)}`)));
  body.append(row);
}

// ================= Luxury wheel =================
function renderWheel(body) {
  const box = document.createElement("div"); box.className = "step wheel-box";
  box.innerHTML = `<div class="wheel" role="slider" tabindex="0" aria-label="Hue" aria-valuemin="0" aria-valuemax="359"><i></i><b></b></div>
    <div class="wheel-actions"><button class="btn primary" data-a="spin">⟳ Spin the wheel</button><button class="btn" data-a="all">Copy colours</button></div>
    <p class="note">Click or drag on the wheel (arrow keys work too). Light or Dark above sets the results.</p>`;
  const list = document.createElement("div"); list.className = "wheel-list";
  body.append(box, list);
  const wheel = box.querySelector(".wheel");
  let made = [];
  const draw = () => {
    const h = S.hue;
    wheel.style.setProperty("--h", h + "deg"); wheel.setAttribute("aria-valuenow", Math.round(h));
    wheel.querySelector("b").style.background = hsl2hex(h, .62, .62);
    made = luxuryFrom(h); list.innerHTML = "";
    if (S.shade === "dark") made = made.map((p) => { const roles = rolesFrom(p.roles.primary, p.roles.accent, true); return { ...p, roles, mode: "dark", why: "A dark take on this turn of the wheel.", key: "wheel::" + Object.values(roles).join(""), colors: Object.values(roles) }; });
    made.forEach((p) => { const b = palCard(p); b.onclick = () => show(p, made); list.append(b); });
  };
  const turn = (h) => { S.hue = ((h % 360) + 360) % 360; store.set("pl3-hue", S.hue); draw(); };
  const fromPointer = (e) => { const r = wheel.getBoundingClientRect(); turn(Math.atan2(e.clientX - r.x - r.width / 2, -(e.clientY - r.y - r.height / 2)) * 180 / Math.PI); };
  wheel.onpointerdown = (e) => { wheel.setPointerCapture(e.pointerId); fromPointer(e); };
  wheel.onpointermove = (e) => { if (wheel.hasPointerCapture(e.pointerId)) fromPointer(e); };
  wheel.onpointerup = () => show(made[0], made);
  wheel.onkeydown = (e) => { const d = { ArrowRight: 5, ArrowUp: 5, ArrowLeft: -5, ArrowDown: -5 }[e.key]; if (!d) return; e.preventDefault(); e.stopPropagation(); turn(S.hue + d); show(made[0], made); };
  box.querySelector('[data-a="spin"]').onclick = (e) => {
    const from = S.hue, by = 360 + 60 + Math.random() * 280, t0 = performance.now(), btn = e.currentTarget; btn.disabled = true;
    const frame = (now) => {
      if (!wheel.isConnected) return;
      const t = Math.min(1, (now - t0) / 1100); turn(from + by * (1 - (1 - t) ** 3));
      if (t < 1) requestAnimationFrame(frame); else { btn.disabled = false; show(made[0], made); }
    };
    requestAnimationFrame(frame);
  };
  box.querySelector('[data-a="all"]').onclick = () => copy(made.map((p) => `${p.name}: ${p.colors.join(", ")}`).join("\n"), "Wheel colours copied");
  draw();
}

// ================= Picks =================
function renderPicks(body) {
  $("side-sub").textContent = "Palettes you liked. Pin up to 3 to compare, then choose a winner.";
  if (S.winner) {
    body.append(heading("Your winner ★"));
    const b = palCard(S.winner); b.onclick = () => show(S.winner, [S.winner, ...S.likes]); body.append(b);
  }
  const liked = S.likes.filter(fitsShade);
  body.append(heading(`Liked (${liked.length})`));
  if (!S.likes.length) body.append(note("No likes yet. Press ♥ Like (or the L key) on any palette you enjoy."));
  if (S.likes.length && !liked.length) body.append(note("No liked palettes in this shade. Choose Either to see them all."));
  liked.slice().reverse().forEach((p) => {
    const wrap = document.createElement("div");
    const b = palCard(p); b.onclick = () => show(p, S.likes); wrap.append(b);
    const a = document.createElement("div"); a.className = "pick-actions";
    a.innerHTML = `<button class="mini-btn" data-a="pin" aria-pressed="${isPinned(p)}">📌 ${isPinned(p) ? "Pinned" : "Pin"}</button>
      <button class="mini-btn" data-a="win" aria-pressed="${S.winner?.key === p.key}">★ Winner</button><button class="mini-btn" data-a="rm">Remove</button>`;
    a.querySelector('[data-a="pin"]').onclick = () => togglePin(p);
    a.querySelector('[data-a="win"]').onclick = () => { S.winner = S.winner?.key === p.key ? null : p; saveLists(); renderSide(); if (S.winner) show(p, S.likes); };
    a.querySelector('[data-a="rm"]').onclick = () => { S.likes = S.likes.filter((x) => x.key !== p.key); saveLists(); updatePickCount(); renderSide(); renderMain(); };
    wrap.append(a); body.append(wrap);
  });
  if (S.likes.length) {
    const tools = document.createElement("div"); tools.className = "pick-actions";
    tools.innerHTML = `<button class="mini-btn" data-a="copy">Copy liked colours</button><button class="mini-btn" data-a="css">⤓ CSS</button><button class="mini-btn" data-a="json">⤓ JSON</button><button class="mini-btn" data-a="png">⤓ PNG</button>`;
    tools.querySelectorAll("button").forEach((b) => { b.onclick = () => b.dataset.a === "copy" ? copy(likedText(S.likes), "Liked colours copied") : downloadPalettes(S.likes, b.dataset.a, "liked-colours"); });
    body.append(tools);
  }
  const c = document.createElement("button"); c.className = "cta"; c.textContent = `Compare pinned (${S.pins.length})`; c.disabled = S.pins.length < 2;
  c.onclick = () => { S.compare = true; go("preview"); renderMain(); }; body.append(c);
  if (S.skips.size) { const k = document.createElement("button"); k.className = "mini-btn"; k.textContent = `Bring back ${S.skips.size} skipped`; k.onclick = () => { S.skips = new Set(); saveLists(); renderSide(); }; body.append(k); }
}
function updatePickCount() { $("pick-count").textContent = S.likes.length || ""; }

// ================= Sidebar router =================
const SUBS = { wheel: "Turn the wheel to create new light luxury palettes.", adjust: "Change the light and colour strength of the preview.", make: "Build palettes from any colour you like." };
function renderSide() {
  $("side-title").textContent = { all: "All palettes", colours: "All colours", picks: "Favourites", fonts: "Fonts" }[S.tab] || S.tab[0].toUpperCase() + S.tab.slice(1);
  $("shade").hidden = ["adjust", "fonts"].includes(S.tab);
  $("shade").querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", b.dataset.shade === S.shade));
  document.querySelectorAll("[data-tab]").forEach((b) => b.setAttribute("aria-selected", b.dataset.tab === S.tab));
  const tools = ["library", "colours", "all"].includes(S.tab);
  $("side-tools").hidden = !tools;
  if (S.tab === "fonts") $("side-sub").textContent = "Click a font to add it · click another to replace it";
  if (SUBS[S.tab]) $("side-sub").textContent = SUBS[S.tab];
  if (tools) {
    const st = { library: S.lib, colours: S.col, all: S.all }[S.tab];
    $("search").placeholder = { library: "Search name, use or hex (e.g. cafe, #2563eb)", colours: "Search a hex code (e.g. 2a9d8f)", all: "Search palette, colour name or hex" }[S.tab];
    if ($("search").value !== st.q) $("search").value = st.q;
    const chips = { library: LIB_CHIPS, colours: ["all", ...COLOUR_GROUPS], all: ALL_CHIPS }[S.tab];
    $("chips").innerHTML = "";
    chips.forEach((c) => {
      const b = document.createElement("button"); b.className = "chip"; b.textContent = c.toLowerCase();
      b.setAttribute("aria-pressed", st.filter === c); b.onclick = () => { st.filter = c; renderSide(); };
      $("chips").append(b);
    });
  }
  const body = $("side-body"); body.innerHTML = "";
  ({ adjust: (b) => b.append(Adjust.controls()), all: renderAll, wheel: (b) => { renderWheel(b); b.append(heading("Make from your colour")); renderMake(b); }, library: renderLibrary, colours: renderColours, make: renderMake, picks: renderPicks, fonts: (b) => b.append(window.Fonts.sideList()) })[S.tab](body);
  markCurrent();
}

// ================= Checks =================
function checksOf(r) {
  return [
    { label: "Text on background", fg: r.text, bg: r.bg, need: 4.5, fix: "text" },
    { label: "Text on cards", fg: r.text, bg: r.surface, need: 4.5, fix: "text" },
    { label: "Button text on primary", fg: onColor(r.primary), bg: r.primary, need: 4.5, fix: "primary-self" },
    { label: "Primary button on background", fg: r.primary, bg: r.bg, need: 3, fix: "primary" },
    { label: "Accent on background", fg: r.accent, bg: r.bg, need: 3, fix: "accent" }
  ];
}
function fixRoles(r, kind) {
  r = { ...r };
  if (kind === "text") { r.text = fixContrast(r.text, r.bg, 4.5); r.text = fixContrast(r.text, r.surface, 4.5); }
  if (kind === "primary-self") r.primary = fixContrast(r.primary, onColor(r.primary), 4.5);
  if (kind === "primary") r.primary = fixContrast(r.primary, r.bg, 3);
  if (kind === "accent") r.accent = fixContrast(r.accent, r.bg, 3);
  return r;
}
function renderChecks() {
  const box = $("checks"); box.innerHTML = "";
  const list = checksOf(S.cur.roles); let fails = 0;
  list.forEach((c) => {
    const v = ratio(c.fg, c.bg), ok = v >= c.need; if (!ok) fails++;
    const grade = !ok ? "Fail" : c.need === 3 ? "AA UI" : v >= 7 ? "AAA" : "AA";
    const row = document.createElement("div"); row.className = "check";
    row.innerHTML = `<span class="sample" style="background:${c.bg};color:${c.fg}">Aa</span><span>${c.label}</span>
      <span class="ratio">${v.toFixed(2)}:1</span><span class="badge ${ok ? "ok" : "bad"}">${grade}</span>`;
    const fx = document.createElement("button"); fx.className = "mini-btn fix"; fx.textContent = ok ? "OK" : "Fix"; fx.disabled = ok;
    fx.onclick = () => show(edited(S.cur, fixRoles(S.cur.roles, c.fix)));
    row.append(fx); box.append(row);
  });
  $("fix-all").disabled = !fails;
  $("check-status").textContent = fails ? `${fails} to fix` : "All pass ✓";
  $("check-status").className = fails ? "bad" : "ok";
}
$("fix-all").onclick = () => {
  let r = S.cur.roles;
  for (let i = 0; i < 3; i++) checksOf(r).forEach((c) => { if (ratio(c.fg, c.bg) < c.need) r = fixRoles(r, c.fix); });
  show(edited(S.cur, r)); toast("Fixed: every pair now passes.");
};

// ================= Export =================
function exportText() {
  const p = S.cur, r = p.roles;
  if (S.fmt === "css") return `/* ${p.name} */\n:root {\n${Object.entries(r).map(([k, v]) => `  --${k}: ${v};`).join("\n")}\n  --on-primary: ${onColor(r.primary)};\n  --on-accent: ${onColor(r.accent)};\n}`;
  if (S.fmt === "tailwind") {
    const sc = (h) => "{ " + scale(h).map((s) => `${s.step}: '${s.hex}'`).join(", ") + `, DEFAULT: '${h}' }`;
    return `// tailwind.config.js → theme.extend.colors  (${p.name})\ncolors: {\n  bg: '${r.bg}',\n  surface: '${r.surface}',\n  text: '${r.text}',\n  primary: ${sc(r.primary)},\n  accent: ${sc(r.accent)},\n}`;
  }
  if (S.fmt === "json") return JSON.stringify({ name: p.name, ...r, onPrimary: onColor(r.primary), onAccent: onColor(r.accent) }, null, 2);
  if (S.fmt === "hex") return Object.entries(r).map(([k, v]) => `${ROLE_NAMES[k].padEnd(11)} ${v}`).join("\n");
  const m = mixLines(); return m.length ? m.join("\n") : "Nothing painted yet. Fill the bucket and click parts of the preview.";
}
function renderExport() {
  document.querySelectorAll("[data-fmt]").forEach((b) => b.setAttribute("aria-pressed", b.dataset.fmt === S.fmt));
  $("code").textContent = exportText();
}

// ================= Events =================
function openTab(tab) { S.tab = tab; renderSide(); $("side-body").scrollTop = 0; }
document.querySelectorAll("[data-tab]").forEach((b) => { b.onclick = () => openTab(b.dataset.tab); });
$("shade").querySelectorAll("button").forEach((b) => { b.onclick = () => { S.shade = b.dataset.shade; store.set("pl3-shade", S.shade); renderSide(); $("side-body").scrollTop = 0; }; });
document.querySelectorAll("[data-view]").forEach((b) => { b.onclick = () => { S.view = S.design = b.dataset.view; store.set("pl3-design", S.design); renderStage(); }; });
document.querySelectorAll("[data-fmt]").forEach((b) => { b.onclick = () => { S.fmt = b.dataset.fmt; renderExport(); }; });
$("search").oninput = (e) => { ({ library: S.lib, colours: S.col, all: S.all })[S.tab].q = e.target.value; const pos = e.target.selectionStart; renderSide(); $("search").focus(); $("search").setSelectionRange(pos, pos); };
$("prev").onclick = () => step(-1);
$("next").onclick = () => step(1);
$("like").onclick = () => toggleLike();
$("skip").onclick = skip;
$("pin").onclick = () => togglePin();
$("swap").onclick = () => show(edited(S.cur, { ...S.cur.roles, primary: S.cur.roles.accent, accent: S.cur.roles.primary }));
$("more").onclick = () => { S.variants = makeVariants(S.cur); S.variantsFor = S.cur.key; renderMain(); toast("5 similar palettes made."); };
$("compare-toggle").onclick = () => { S.compare = !S.compare; renderMain(); };
$("copy-export").onclick = () => copy($("code").textContent, "Copied");
$("bswatch").onclick = () => S.bucket && copy(S.bucket, `Copied ${S.bucket}`);
$("custom-color").oninput = (e) => setBucket(e.target.value);
const setMode = (m) => { S.mode = m; $("mode-fill").setAttribute("aria-pressed", m === "fill"); $("mode-text").setAttribute("aria-pressed", m === "text"); };
$("mode-fill").onclick = () => setMode("fill");
$("mode-text").onclick = () => setMode("text");
$("undo").onclick = undo;
$("reset-paint").onclick = () => { if (S.page === "lab") return window.Lab.resetPaint(); if (media()) return media().panel.reset(); window.Dock?.reset(); renderStage(); toast("Preview reset to the palette"); };
$("apply-btn").onclick = () => {
  if (!S.bucket) return toast("First pick a colour for the bucket.");
  const name = $("apply-to").value, m = media();
  if (!name) return toast($("apply-to").selectedOptions[0]?.textContent || "Nothing to paint yet");
  if (S.page === "lab") return window.Lab.paintPart(name);
  if (m) return m.panel.replace(m.state.colours[Number(name)], S.bucket);
  $("stage").querySelectorAll("[data-part]").forEach((el) => { if (el.dataset.part === name) paint(el, S.bucket); });
};

const stage = $("stage");
stage.addEventListener("click", (e) => { if (!S.bucket || e.target.closest("[data-ui]")) return; e.preventDefault(); paint(partOf(e.target), S.bucket); });
stage.addEventListener("mouseover", (e) => { stage.querySelectorAll(".hl").forEach((x) => x.classList.remove("hl")); if (S.bucket && !e.target.closest("[data-ui]")) partOf(e.target)?.classList.add("hl"); });
stage.addEventListener("mouseleave", () => stage.querySelectorAll(".hl").forEach((x) => x.classList.remove("hl")));
stage.addEventListener("dragover", (e) => { e.preventDefault(); stage.querySelectorAll(".hl").forEach((x) => x.classList.remove("hl")); partOf(e.target)?.classList.add("hl"); });
stage.addEventListener("dragleave", (e) => { if (!stage.contains(e.relatedTarget)) stage.querySelectorAll(".hl").forEach((x) => x.classList.remove("hl")); });
stage.addEventListener("drop", (e) => {
  e.preventDefault(); stage.querySelectorAll(".hl").forEach((x) => x.classList.remove("hl"));
  if (e.dataTransfer.files.length) return importFiles([...e.dataTransfer.files], "any");
  const hex = (e.dataTransfer.getData("text/plain") || "").trim();
  if (/^#[0-9a-f]{6}$/i.test(hex)) paint(partOf(e.target), hex.toUpperCase());
});

document.addEventListener("keydown", (e) => {
  // Only on the design preview: elsewhere an arrow key would silently recolour your own page or file.
  if (S.page !== "preview" || e.ctrlKey || e.metaKey || e.altKey || e.target.closest?.("input, select, textarea, [contenteditable]")) return;
  const k = e.key.toLowerCase();
  if (k === "l") toggleLike(); else if (k === "s") skip(); else if (k === "m") $("more").click();
  else if (e.key === "ArrowRight") step(1); else if (e.key === "ArrowLeft") step(-1); else return;
  e.preventDefault();
});

// ================= Copy / download colours =================
$("copy-bucket").onclick = () => S.bucket && copy(S.bucket, `Copied ${S.bucket}`);
document.querySelectorAll("[data-copy]").forEach((b) => { b.onclick = () => {
  const list = [...new Set(S.cur.section === "Explore" ? S.cur.colors : Object.values(S.cur.roles))];
  copy(list.join(b.dataset.copy === "comma" ? ", " : "\n"), `${list.length} colours copied`);
}; });
document.querySelectorAll("[data-dl]").forEach((b) => { b.onclick = () => downloadPalettes([S.cur], b.dataset.dl, slug(S.cur.name)); });
$("dl-export").onclick = () => { const ext = { css: "css", tailwind: "js", json: "json", hex: "txt", mix: "txt" }[S.fmt]; download(`${slug(S.cur.name)}.${ext}`, $("code").textContent); };

// ================= Drop-down menus =================
document.addEventListener("click", (e) => {
  document.querySelectorAll("details.menu[open]").forEach((m) => { if (!m.contains(e.target) || e.target.closest(".pop button")) m.open = false; });
});
document.addEventListener("keydown", (e) => { if (e.key === "Escape" && S.bucket) emptyBucket(); });
$("drop-bucket").onclick = emptyBucket;
document.addEventListener("keydown", (e) => { if (e.key === "Escape") document.querySelectorAll("details.menu[open]").forEach((m) => { m.open = false; }); });

// ================= Import =================
const ROLE_KEYS = Object.keys(ROLE_NAMES);
// Reads our own JSON/CSS exports, or simply every hex code found in a text file.
function palettesFrom(text, fileName) {
  const valid = (h) => typeof h === "string" && /^#[0-9a-f]{6}$/i.test(h);
  const label = fileName.replace(/\.[^.]+$/, "").slice(0, 60);
  const make = (name, roles, colors) => ({ key: "import::" + name + colors.join(""), section: "Imported", use: "From your file", name,
    mode: lum(roles.bg) < .2 ? "dark" : "light", moods: [], roles, colors, why: `Imported from ${fileName}.` });
  const fromRoles = (name, o) => {
    if (!o || !ROLE_KEYS.every((k) => valid(o[k]))) return null;
    const roles = Object.fromEntries(ROLE_KEYS.map((k) => [k, o[k].toUpperCase()]));
    return make(name, roles, Object.values(roles));
  };
  try {
    const data = JSON.parse(text);
    const found = (Array.isArray(data) ? data : [data]).slice(0, 40).map((d) => fromRoles(String(d?.name || label).slice(0, 60), d?.roles || d)).filter(Boolean);
    if (found.length) return found;
  } catch {}
  const vars = {};
  for (const m of text.matchAll(/--(bg|surface|text|primary|accent)\s*:\s*(#[0-9a-f]{6})\b/gi)) vars[m[1].toLowerCase()] ??= m[2];
  const own = fromRoles(label, vars); if (own) return [own];
  const colors = [...new Set([...text.matchAll(/#([0-9a-f]{6}|[0-9a-f]{3})\b/gi)]
    .map((m) => "#" + (m[1].length === 3 ? [...m[1]].map((c) => c + c).join("") : m[1]).toUpperCase()))].slice(0, 12);
  if (!colors.length) return [];
  return [make(label, deriveRoles(colors.length > 1 ? colors : [colors[0], "#FFFFFF"], false), colors)];
}
async function importColours(files) {
  const found = [];
  for (const f of files) if (f.size <= 2e6) found.push(...palettesFrom(await f.text(), f.name));
  if (!found.length) return toast("No colours found. Use a .json, .css or .txt file with hex codes.");
  found.forEach((p) => { if (!isLiked(p)) S.likes.push(slim(p)); });
  saveLists(); updatePickCount(); S.tab = "picks"; go("preview"); renderSide(); show(found[0], found);
  toast(`${found.length} palette${found.length > 1 ? "s" : ""} imported into Favourites`);
}
// Each page imports only its own kind of file.
const IMPORTS = {
  preview: { label: "Colours", accept: ".json,.css,.txt", ok: (f) => /\.(json|css|txt)$/i.test(f.name), only: "colour files (JSON, CSS, TXT)" },
  image: { label: "Image", accept: "image/*", ok: (f) => f.type.startsWith("image/"), only: "pictures" },
  video: { label: "Video", accept: "video/*", ok: (f) => f.type.startsWith("video/"), only: "videos" },
  logo: { label: "Logo", accept: "image/*", ok: (f) => f.type.startsWith("image/"), only: "a logo picture" },
  lab: { label: "Code", accept: ".html,.htm,.css,.js,.mjs", ok: (f) => /\.(html?|css|m?js)$/i.test(f.name), only: "code (HTML, CSS, JS)" }
};
IMPORTS.book = IMPORTS.preview;
function importFiles(files, kind) {
  if (kind === "colours") return importColours(files);
  const rule = IMPORTS[S.page];
  if (!rule || !files.length) return;
  const mine = files.filter(rule.ok);
  if (!mine.length) return toast(`This page takes only ${rule.only}.`);
  if (S.page === "lab") return window.Lab.importCode(mine);
  if (S.page === "image") { setPicture(mine[0]); return renderStage(); }
  if (S.page === "video") { setClip(mine[0]); return renderStage(); }
  if (S.page === "logo") return setLogo(mine[0], renderStage);
  importColours(mine);
}
function labelImport() {
  const rule = IMPORTS[S.page], b = document.querySelector(".rail .import");
  b.hidden = !rule; if (!rule) return;
  b.querySelector("span").textContent = rule.label; b.title = `Import ${rule.only}`;
}
let importKind = "page";
document.querySelectorAll("[data-import]").forEach((b) => { b.onclick = () => {
  importKind = b.dataset.import;
  const input = $("import-input"), rule = importKind === "colours" ? IMPORTS.preview : IMPORTS[S.page];
  input.accept = rule.accept; input.multiple = importKind === "colours" || S.page === "lab" || rule === IMPORTS.preview;
  input.click();
}; });
$("import-input").onchange = (e) => { const files = [...e.target.files]; e.target.value = ""; importFiles(files, importKind); };
// Drop files anywhere on the page; the same rules apply.
document.addEventListener("dragover", (e) => { if (e.dataTransfer.types.includes("Files")) e.preventDefault(); });
document.addEventListener("drop", (e) => { if (e.defaultPrevented && e.target.closest("#stage")) return; if (!e.dataTransfer.files.length) return; e.preventDefault(); importFiles([...e.dataTransfer.files], "page"); });

// ================= Side panel: drag to resize, button to hide =================
const side = { w: Number(store.get("pl3-side-w", 320)) || 320, closed: !!store.get("pl3-side-closed", false) };
function setSide(w, closed = side.closed) {
  side.w = Math.round(Math.max(230, Math.min(560, w, innerWidth - 480))) || 230; side.closed = closed;
  document.body.style.setProperty("--side", side.w + "px");
  document.body.classList.toggle("side-closed", closed);
  const t = $("side-toggle"); t.textContent = closed ? "›" : "‹"; t.title = closed ? "Show side panel" : "Hide side panel (bigger view)"; t.setAttribute("aria-label", t.title);
  store.set("pl3-side-w", side.w); store.set("pl3-side-closed", closed);
}
const grip = $("side-grip");
grip.onpointerdown = (e) => { grip.setPointerCapture(e.pointerId); document.body.classList.add("resizing"); };
grip.onpointermove = (e) => { if (grip.hasPointerCapture(e.pointerId)) setSide(e.clientX - document.querySelector(".rail").offsetWidth); };
grip.onlostpointercapture = () => document.body.classList.remove("resizing");
grip.ondblclick = () => setSide(320);
grip.onkeydown = (e) => { const d = { ArrowLeft: -20, ArrowRight: 20 }[e.key]; if (!d) return; e.preventDefault(); e.stopPropagation(); setSide(side.w + d); };
$("side-toggle").onclick = () => { setSide(side.w, !side.closed); labelDiamond(); };
setSide(side.w);

// ================= Diamond: 1st click hides the panel, 2nd hides the menu strip, 3rd brings both back =================
let navTimer = 0, navClosed = !!store.get("pl3-nav-closed", false);
const hasPanel = () => !["home", "book"].includes(S.page);
function labelDiamond() {
  const b = $("diamond");
  b.title = navClosed ? "Show sidebar" : hasPanel() && !side.closed ? "Hide side panel" : "Hide menu strip";
  b.setAttribute("aria-label", b.title); b.setAttribute("aria-expanded", !navClosed);
}
// Slide a part out, then apply the change; or apply it and slide the part in.
function slide(kind, closing, apply) {
  const body = document.body.classList;
  clearTimeout(navTimer); body.remove("nav-leaving", "nav-entering", "side-leaving");
  if (closing) { body.add(kind + "-leaving"); navTimer = setTimeout(() => { body.remove(kind + "-leaving"); apply(); }, 220); }
  else { apply(); body.add("nav-entering"); navTimer = setTimeout(() => body.remove("nav-entering"), 260); }
}
function setNav(closed) {
  navClosed = closed; document.body.classList.toggle("nav-closed", closed);
  store.set("pl3-nav-closed", closed); labelDiamond();
}
$("diamond").onclick = () => {
  if (navClosed) slide("nav", false, () => { if (side.closed) setSide(side.w, false); setNav(false); });
  else if (hasPanel() && !side.closed) slide("side", true, () => { setSide(side.w, true); labelDiamond(); });
  else slide("nav", true, () => setNav(true));
};
setNav(navClosed);

// ================= Pages =================
const PAGES = ["home", "book", "preview", "logo", "lab"];
const STAGE_TEXT = { preview: ["Preview & paint", "See the palette on a real design"], image: ["Image", "Replace the colours inside your picture"], video: ["Video", "Replace the colours inside your video"], logo: ["Brand & logo", "Change the name and style, paint it, download it"] };
function setPage(page) {
  if (page === "palettes") page = "preview"; // old bookmarks
  if (page === "fonts") { page = "preview"; S.tab = "fonts"; renderSide(); } // fonts now live in the side panel
  if (!PAGES.includes(page)) page = "home";
  S.page = page; store.set("pl3-page", page); document.body.dataset.page = page;
  if (location.hash !== "#" + page) location.hash = page;
  const studio = ["preview", "image", "video", "logo"].includes(page);
  $("view-home").hidden = page !== "home";
  document.querySelector(".hero").hidden = ["home", "book", "lab"].includes(page);
  $("view-book").hidden = page !== "book";
  if (page === "book") window.Book.enter();
  $("view-studio").hidden = !studio;
  $("view-lab").hidden = page !== "lab";
  $("check-sec").hidden = page !== "preview";
  $("stage").closest(".sec").hidden = !studio;
  if (studio) {
    const view = { video: "video", logo: "brand", image: "image" }[page] || S.design;
    [$("stage-title").textContent, $("stage-sub").textContent] = STAGE_TEXT[page];
    if (page !== "preview") S.compare = false;
    S.view = view;
    if (shownView !== view || S.compare) renderMain();
  }
  if (page === "lab") { window.Lab?.enter(); }
  const slot = page === "lab" ? "slot-lab" : "slot-studio";
  $(slot).append($("bucket"));
  fillParts();
  document.querySelectorAll("[data-mode]").forEach((b) => b.setAttribute("aria-pressed", b.dataset.mode === page));
  labelImport(); labelDiamond();
  syncPaintUi(); window.Dock?.refresh();
  if (page === "home") window.Home?.render();
}
const go = (page) => { setPage(page); document.querySelector("main").scrollTop = 0; scrollTo(0, 0); };
document.querySelectorAll("[data-mode]").forEach((b) => { b.onclick = () => go(b.dataset.mode); });
document.querySelectorAll("[data-go]").forEach((b) => { b.onclick = () => go(b.dataset.go); });
addEventListener("hashchange", () => { const page = location.hash.slice(1); if (page !== S.page) go(page); });

// ================= Start =================
const saved = store.get("pl3-cur", null);
S.cur = (cleanPal(saved) && (ALL.find((p) => p.key === saved.key) || cleanPal(saved))) || ALL[0];
updatePickCount(); renderSide(); renderMain(); setPage(location.hash.slice(1) || "home");
