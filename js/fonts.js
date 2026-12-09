"use strict";
// Fonts: free fonts and your own font files, for the preview and My Page.
// Loaded before app.js, so nothing from app.js is used until a function is called.
(() => {
  const FREE = {
    "Luxury serif": ["Italiana", "Cormorant Garamond", "Bellefair", "Marcellus", "Forum", "Gloock", "Prata", "Playfair Display", "DM Serif Display", "Bodoni Moda", "Fraunces", "Castoro", "Cinzel", "Cinzel Decorative", "Yeseva One", "Rozha One"],
    "Unique display": ["Poiret One", "Limelight", "Federo", "Julius Sans One", "Megrim", "Syne", "Unbounded", "Monoton", "Bungee Shade", "Major Mono Display"],
    "Script": ["Great Vibes", "Parisienne", "Allura", "Pinyon Script", "Italianno", "Sacramento", "Tangerine", "Dancing Script"],
    "Clean modern": ["Tenor Sans", "Josefin Sans", "Outfit", "Urbanist", "Space Grotesk", "Montserrat", "Poppins"]
  };
  const ALL_FREE = Object.values(FREE).flat();
  // Five signature display fonts. Their files are not shipped with the app: see the licence note.
  const VIDEO = [
    { name: "Blore", like: "Gloock", licence: "Listed as free for personal use only. Commercial use needs a licence from the designer." },
    { name: "Fugi", like: "Forum", licence: "No official source found. Check who made it before using it." },
    { name: "Listian", like: "Italiana", licence: "Mostly listed as personal use only (sites disagree). Check before commercial use." },
    { name: "Kaftan", like: "Marcellus", licence: "Listed as free for personal use only. Commercial licence from the designer." },
    { name: "Qwergi", like: "Bellefair", licence: "Listed as free for personal use only. Commercial licence needed for client work." }
  ];
  const sheetUrl = (families, text) => "https://fonts.googleapis.com/css2?" + families.map((f) => "family=" + f.replace(/ /g, "+")).join("&") + (text ? "&text=" + encodeURIComponent(text) : "") + "&display=swap";

  // Fonts from your own files, kept in this browser.
  let mine = [];
  try { const v = JSON.parse(localStorage.getItem("pl3-fonts")); if (Array.isArray(v)) mine = v.filter((f) => f && typeof f.name === "string" && /^[\w -]+$/.test(f.name) && String(f.data).startsWith("data:")); } catch {}
  const own = (name) => mine.find((f) => f.name === name);
  const register = async (f) => { const face = new FontFace("PL " + f.name, `url(${f.data})`); await face.load(); document.fonts.add(face); };
  mine.forEach((f) => register(f).catch(() => {}));

  const loaded = new Set();
  function ensure(families) {
    const need = families.filter((f) => ALL_FREE.includes(f) && !loaded.has(f));
    if (!need.length) return;
    need.forEach((f) => loaded.add(f));
    const link = Object.assign(document.createElement("link"), { rel: "stylesheet", href: sheetUrl(need) });
    link.onerror = () => { need.forEach((f) => loaded.delete(f)); link.remove(); window.toast?.("Free fonts need the internet. Check your connection.", 3000); };
    document.head.append(link);
  }
  // What the logo should use for a saved choice; null means the app's normal serif.
  function logoFont(choice) {
    if (own(choice)) return { name: choice, css: `'PL ${choice}'`, script: false, own: true };
    if (!ALL_FREE.includes(choice)) return null;
    ensure([choice]);
    return { name: choice, css: `'${choice}'`, script: FREE.Script.includes(choice), own: false };
  }
  const asData = (blob) => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = no; r.readAsDataURL(blob); });
  // The @font-face rule with the font inside it, so a downloaded logo looks the same on any computer.
  async function embed(choice, text) {
    const f = logoFont(choice); if (!f) return "";
    if (f.own) return `@font-face{font-family:'PL ${f.name}';src:url(${own(f.name).data})}`;
    const res = await fetch(sheetUrl([f.name], text)); if (!res.ok) throw new Error("font");
    let css = await res.text();
    for (const [, url] of [...css.matchAll(/url\((https:\/\/fonts\.gstatic\.com\/[^)]+)\)/g)]) {
      const file = await fetch(url); if (!file.ok) throw new Error("font");
      css = css.split(url).join(await asData(await file.blob()));
    }
    return css;
  }

  async function addFile(file, name) {
    if (!/\.(ttf|otf|woff2?)$/i.test(file.name)) return toast("Choose a font file: .ttf, .otf, .woff or .woff2");
    if (file.size > 2e6) return toast("That font file is larger than 2 MB.");
    const clean = (name || file.name.replace(/\.[^.]+$/, "")).replace(/[^\w -]+/g, " ").trim().slice(0, 40) || "My font";
    try {
      const f = { name: clean, data: await asData(file) };
      await register(f);
      mine = [...mine.filter((x) => x.name !== clean), f];
      let kept = true; try { localStorage.setItem("pl3-fonts", JSON.stringify(mine)); } catch { kept = false; }
      apply({ id: clean, font: clean }); reload();
      if (!kept) toast(`${clean} added for now. It is too large to remember after a reload.`, 3500);
    } catch { toast("This file could not be read as a font."); }
  }
  function removeOwn(name) {
    mine = mine.filter((x) => x.name !== name);
    try { localStorage.setItem("pl3-fonts", JSON.stringify(mine)); } catch {}
    if (brand.font === name) apply(null);
    reload();
  }

  const state = { group: "All" };
  const el = (tag, cls, text) => Object.assign(document.createElement(tag), { className: cls || "", textContent: text || "" });
  const button = (label, fn, cls = "btn sm") => { const b = el("button", cls, label); b.type = "button"; b.onclick = fn; return b; };
  function picker(label, fn, cls = "btn sm") {
    const wrap = el("label", cls, label), input = Object.assign(document.createElement("input"), { type: "file", accept: ".ttf,.otf,.woff,.woff2", hidden: true });
    input.onchange = () => { if (input.files[0]) fn(input.files[0]); input.value = ""; };
    wrap.append(input); return wrap;
  }
  const groupOfFont = (name) => Object.keys(FREE).find((g) => FREE[g].includes(name));
  // Every row of the list: what it is called, and which font it really puts on the page.
  function rows() {
    const video = VIDEO.map((v) => ({ id: v.name, group: "Signature", font: own(v.name) ? v.name : v.like, video: v, hint: own(v.name) ? "your file" : `similar: ${v.like}` }));
    const others = mine.filter((f) => !VIDEO.some((v) => v.name === f.name)).map((f) => ({ id: f.name, group: "My fonts", font: f.name, mine: true, hint: "your file" }));
    return [...video, ...others, ...Object.entries(FREE).flatMap(([group, list]) => list.map((n) => ({ id: n, group, font: n, hint: "free" })))];
  }
  const current = () => (logoFont(brand.font) ? rows().find((r) => r.id === brand.fontRow && r.font === brand.font) || rows().find((r) => r.font === brand.font) : null);

  // ----- Putting the chosen font on the work -----
  // Script and decorative fonts are only readable large, so they go on headings; the others go on all the text.
  const headingsOnly = (name) => ["Script", "Unique display"].includes(groupOfFont(name));
  const stack = (f) => `${f.css}, ${f.script ? "cursive" : "serif"}`;
  const sheet = document.head.appendChild(document.createElement("style"));
  function paintStage() {
    const f = logoFont(brand.font);
    if (!f) { sheet.textContent = ""; return; }
    const heads = "h1, h2, h3, h4, b";
    const pick = headingsOnly(f.name)
      ? `#stage .pv:not(.i-frame) :is(${heads}):not([data-ui] *), #stage .video :is(.v-lower b)`
      : `#stage .pv:not(.i-frame), #stage .pv:not(.i-frame) *:not(svg *):not([data-ui]):not([data-ui] *), #stage .video .v-lower *, #stage .video .v-sub`;
    sheet.textContent = `${pick} { font-family:${stack(f)} !important; }`;
  }
  // CSS that puts the font into an imported app (My Page and its downloads). The original files are never edited.
  function pageCss() {
    const f = logoFont(brand.font); if (!f) return null;
    const mineFile = own(f.name);
    const load = f.own ? `@font-face { font-family:'PL ${f.name}'; src:url(${mineFile.data}); }` : `@import url("${sheetUrl([f.name])}");`;
    const pick = headingsOnly(f.name) ? "h1, h2, h3, h4, h5, h6" : "body, body *:not(i):not(svg *):not(code):not(pre):not([class*=icon]):not([class*=fa-])";
    return { load, rule: `${pick} { font-family:${stack(f)} !important; }`, own: f.own };
  }
  // Click a font and it is added; a font that is already there is replaced.
  function apply(row) {
    if (row) { brand.font = row.font; brand.fontRow = row.id; } else { delete brand.font; delete brand.fontRow; }
    saveBrand(); paintStage();
    window.Lab?.fontChanged();
    mark(); window.Dock?.refresh();
    toast(row ? `${row.id} added` : "Font removed", 2200);
  }

  // ----- The Font button of the side panel: every font in one vertical list -----
  function list(shown) {
    const box = el("div", "font-list"); let group = "";
    shown.forEach((r) => {
      if (r.group !== group) box.append(el("h4", "font-group", group = r.group));
      const line = el("div", "font-row"); line.dataset.font = r.id;
      const main = button("", () => apply(r), "font-pick"), f = logoFont(r.font);
      const name = el("span", "font-name", r.id); name.style.fontFamily = stack(f);
      main.append(name, el("small", "", r.hint), el("em", "", "✓"));
      const tools = el("div", "font-tools");
      if (!f.own) { const c = button("CSS", () => copy(`@import url("${sheetUrl([r.font])}");\nfont-family: "${r.font}", ${f.script ? "cursive" : "serif"};`, "CSS copied"), "font-tool"); c.title = `Copy the CSS for ${r.font}`; tools.append(c); }
      if (r.video && !own(r.id)) {
        const add = picker("⤒", (file) => addFile(file, r.id), "font-tool"); add.title = "Add the real font file. " + r.video.licence; add.setAttribute("aria-label", `Add the ${r.id} font file`);
        const find = Object.assign(el("a", "font-tool", "↗"), { href: "https://www.google.com/search?q=" + encodeURIComponent(r.id + " font official licence"), target: "_blank", rel: "noopener noreferrer", title: "Find it. " + r.video.licence });
        find.setAttribute("aria-label", `Search for the ${r.id} font`); tools.append(add, find);
      }
      if (own(r.id)) { const x = button("✕", () => removeOwn(r.id), "font-tool"); x.title = "Remove this file"; x.setAttribute("aria-label", `Remove ${r.id}`); tools.append(x); }
      line.append(main, tools); box.append(line);
    });
    return box;
  }
  // Tick the font in use and say what it is doing.
  function mark() {
    const now = current();
    document.querySelectorAll(".font-row").forEach((x) => { const on = x.dataset.font === now?.id; x.classList.toggle("on", on); x.querySelector(".font-pick").setAttribute("aria-pressed", on); });
    const note = document.querySelector(".font-note"); if (!note) return;
    note.textContent = now ? `Added: ${now.id}${now.id !== now.font ? ` (shown with ${now.font})` : ""}.${headingsOnly(now.font) ? " This style goes on headings only." : ""}${now.video ? " " + now.video.licence : ""}` : "No font added yet.";
    const remove = document.querySelector(".font-remove"); if (remove) remove.disabled = !now;
  }
  function sideList() {
    ensure(ALL_FREE);
    const box = el("div", "font-panel"), bar = el("div", "font-actions"), chips = el("div", "font-chips"), holder = el("div");
    const remove = button("Remove font", () => apply(null)); remove.classList.add("font-remove");
    bar.append(picker("⤒ Import my font", (f) => addFile(f)), remove);
    const fill = () => {
      const shown = rows().filter((r) => state.group === "All" || r.group === state.group);
      holder.replaceChildren(shown.length ? list(shown) : el("p", "font-empty", "No fonts here yet. Use “Import my font”."));
      mark();
    };
    ["All", "Signature", ...Object.keys(FREE), "My fonts"].forEach((g) => { const b = button(g, () => { state.group = g; chips.querySelectorAll("button").forEach((x) => x.setAttribute("aria-pressed", x === b)); fill(); }, "chip"); b.setAttribute("aria-pressed", state.group === g); chips.append(b); });
    box.append(bar, el("p", "font-note"), chips, holder); fill();
    queueMicrotask(mark);
    return box;
  }
  // Draw the list again (after adding or removing a file) without losing your place.
  function reload() { if (S.tab !== "fonts") return; const body = document.getElementById("side-body"), at = body.scrollTop; renderSide(); body.scrollTop = at; }
  paintStage();
  window.Fonts = { sideList, logoFont, embed, ensure, pageCss, apply, repaint: paintStage, chosen: () => current(), _free: ALL_FREE };
})();
