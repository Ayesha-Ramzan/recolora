"use strict";
// Right-hand tool dock and its drawer: paint any feature, pick up colours, import, download, colour lists, swipe, favourites.
(() => {
  // [id, name, selector in your app, CSS property, value pattern]
  const FEATURES = {
    "Page": [["page-bg", "Page background", "body", "background"], ["section-bg", "Section background", "main, section", "background"]],
    "Text": [["text", "Text colour", "body, p, li", "color"], ["heading", "Heading colour", "h1, h2, h3, h4, h5, h6", "color"], ["small", "Small text", "small, label, figcaption, .muted", "color"],
      ["text-bg", "Text background", "h1, h2, h3, p", "background"], ["text-shadow", "Text shadow", "h1, h2, h3, h4, p, a, button, span", "text-shadow", "0 2px 6px %"],
      ["head-shadow", "Heading shadow", "h1, h2, h3, h4", "text-shadow", "2px 2px 0 %"], ["mark", "Highlighted words", "mark, em, strong", "background"],
      ["selection", "Selected text background", "::selection", "background"], ["link", "Link colour", "a, nav span", "color"], ["link-hover", "Link hover", "a:hover", "color"]],
    "Buttons": [["btn-bg", "Button background", "button", "background"], ["btn-text", "Button text", "button", "color"], ["btn-border", "Button border", "button", "border", "2px solid %"],
      ["btn-shadow", "Button shadow", "button", "box-shadow", "0 6px 16px %"], ["btn-hover", "Button hover", "button:hover", "background"]],
    "Forms": [["in-bg", "Input background", "input, select, textarea", "background"], ["in-text", "Input text", "input, select, textarea", "color"], ["in-border", "Input border", "input, select, textarea", "border", "1px solid %"],
      ["placeholder", "Placeholder text", "::placeholder", "color"], ["focus", "Focus ring", "input:focus, button:focus, a:focus", "outline", "2px solid %"], ["accent", "Checkbox and slider", "input, progress", "accent-color"], ["caret", "Typing cursor", "input, textarea", "caret-color"]],
    "Layout": [["nav-bg", "Top bar background", "header, nav", "background"], ["nav-text", "Top bar text", "header, nav, header a, nav a, nav span", "color"], ["side-bg", "Side panel", "aside, .w-side", "background"],
      ["card-bg", "Card background", "article, [class*=card]", "background"], ["card-text", "Card text", "article, article *, [class*=card], [class*=card] *", "color"], ["card-border", "Card border", "article, [class*=card]", "border", "1px solid %"],
      ["card-shadow", "Card shadow", "article, [class*=card]", "box-shadow", "0 10px 24px %"], ["foot-bg", "Footer background", "footer", "background"], ["foot-text", "Footer text", "footer, footer *", "color"],
      ["th", "Table header", "th", "background"], ["cell", "Table lines", "table, th, td", "border-color"]],
    "Small details": [["line", "Borders and lines", "hr, header, nav, section, article, [class*=card]", "border-color"], ["icon", "Icon fill", "svg, svg *, .dot", "fill"], ["icon-line", "Icon outline", "svg, svg *", "stroke"],
      ["bullet", "List bullets", "li::marker", "color"], ["scrollbar", "Scrollbar", "html", "scrollbar-color", "% transparent"], ["img-border", "Picture border", "img", "border", "3px solid %"]]
  };
  const stageSel = (sel) => sel.split(",").map((s) => { s = s.trim(); return s === "body" || s === "html" ? "#stage .pv, #stage .phone" : "#stage .pv " + s + (s === "button" ? ", #stage .pv button.b-pri" : ""); }).join(", ");
  const cssValue = (f, hex) => (f[4] || "%").replace("%", hex);

  // Feature colours for the built-in previews, one set per page.
  const own = {};
  const sheet = document.head.appendChild(document.createElement("style"));
  const key = () => (S.page === "preview" ? "preview-" + S.design : S.page);
  function paintSheet() {
    const set = own[key()] || {};
    const features = Object.values(FEATURES).flat().filter((f) => set[f[0]]).map((f) => `${stageSel(f[2])} { ${f[3]}: ${cssValue(f, set[f[0]])} !important; }`);
    const parts = Object.entries(set).filter(([k]) => k.startsWith("part:")).map(([k, v]) => {
      const at = `#stage [data-part="${CSS.escape(k.slice(5))}"]`;
      return v.prop === "fill" ? `${at}, ${at} * { fill: ${v.hex} !important; }` : `${at} { ${v.prop}: ${v.hex} !important; ${v.prop === "background" ? `color: ${onColor(v.hex)} !important;` : ""} }`;
    });
    sheet.textContent = [...features, ...parts].join("\n");
  }

  // ---------- Detecting what is really there ----------
  const visible = (el) => !el.closest("[data-ui], [hidden]") && el.getClientRects().length > 0;
  // What must exist before a feature is offered. Features that cannot be seen are left out.
  const NEEDS = { "page-bg": "body", "selection": "", "scrollbar": "", "link-hover": "a[href]", "btn-hover": "button, input[type=submit]", "placeholder": "input[placeholder], textarea[placeholder]",
    "focus": "input, select, textarea", "caret": "input[type=text], input:not([type]), textarea", "accent": "input[type=checkbox], input[type=radio], input[type=range], progress", "bullet": "ul li, ol li" };
  const need = (f) => NEEDS[f[0]] ?? f[2];
  // Extra effects that make sense on the built-in designs, besides their own parts.
  const EFFECTS = ["text-shadow", "head-shadow", "btn-border", "btn-shadow", "card-border", "card-shadow"];
  function onStage(sel) { try { return [...document.querySelectorAll(stageSel(sel))].some(visible); } catch { return false; } }
  function stageParts() {
    const found = new Map();
    $("stage").querySelectorAll("[data-part]").forEach((el) => { if (visible(el)) { const n = el.dataset.part; if (!found.has(n)) found.set(n, el); } });
    // The outer frames sit completely behind their contents.
    ["Frame", "Shadows"].forEach((n) => found.delete(n));
    return [...found].map(([name, el]) => {
      const id = "part:" + name, saved = own[key()]?.[id];
      return { name, now: saved?.hex, changed: !!saved, preview: partColour(el),
        set: (hex) => { const prop = saved?.prop || propFor(el); (own[key()] ||= {})[id] = { hex: hex.toUpperCase(), prop }; paintSheet(); render(); },
        clear: () => { delete own[key()]?.[id]; paintSheet(); render(); } };
    });
  }
  const clearish = (c) => !c || c === "transparent" || /rgba\(.*,\s*0\)$/.test(c);
  function propFor(el) {
    if (el instanceof SVGElement) return "fill";
    const cs = getComputedStyle(el);
    if (S.mode === "text") return "color";
    return clearish(cs.backgroundColor) && cs.backgroundImage === "none" && el.textContent.trim() ? "color" : "background";
  }
  const probeColour = document.createElement("canvas").getContext("2d");
  function toHex(c) {
    probeColour.fillStyle = "#000000"; probeColour.fillStyle = c;
    const v = probeColour.fillStyle; if (v.startsWith("#")) return v.toUpperCase();
    const n = c.match(/[\d.]+/g)?.map(Number); if (!n) return null;
    return hexOf(c.startsWith("color(") ? n.slice(0, 3).map((x) => x * 255) : n.slice(0, 3));
  }
  // The colour a part shows right now.
  function partColour(el) {
    if (el instanceof SVGElement) { const shape = el.matches("g") ? el.querySelector("path,circle,rect,ellipse") || el : el; return toHex(getComputedStyle(shape).fill); }
    const cs = getComputedStyle(el); return toHex(clearish(cs.backgroundColor) ? cs.color : cs.backgroundColor);
  }

  const inLab = () => S.page === "lab";
  
  const paletteColours = () => [...new Set([S.cur.roles.primary, S.cur.roles.accent, S.cur.roles.text, S.cur.roles.bg, S.cur.roles.surface])];

  // Every thing that can be coloured here, in one shape.
  function items() {
    const feature = (f) => {
      const now = inLab() ? window.Lab.featureColour(f[0]) : own[key()]?.[f[0]];
      return { name: f[1], now, changed: !!now,
        set: (hex) => { if (inLab()) window.Lab.setFeature(f, hex, cssValue(f, hex)); else { (own[key()] ||= {})[f[0]] = hex.toUpperCase(); paintSheet(); } render(); },
        clear: () => { if (inLab()) window.Lab.setFeature(f, null); else { delete own[key()]?.[f[0]]; paintSheet(); } render(); } };
    };
    const b = inLab() && window.Lab.box();
    if (b) {
      const rows = window.Lab.boxRows(b);
      return [["Selected: " + b.name, rows.map((r) => { const now = window.Lab.boxColour(r.sel, r.prop);
        return { name: r.label, now: now || r.was || "", changed: !!now, set: (hex) => { window.Lab.setBox(r, hex); render(); }, clear: () => { window.Lab.setBox(r, null); render(); } }; })]];
    }
    if (inLab()) return Object.entries(FEATURES).map(([group, list]) => [group, list.filter((f) => window.Lab.has(f[0])).map(feature)]).filter(([, list]) => list.length);
    const effects = S.page === "preview" ? Object.values(FEATURES).flat().filter((f) => EFFECTS.includes(f[0]) && onStage(need(f))).map(feature) : [];
    return [["Parts in this design", stageParts()], ["Effects", effects]].filter(([, list]) => list.length);
  }

  // ---------- Frame ----------
  const dock = document.createElement("nav"); dock.className = "dock"; dock.setAttribute("aria-label", "Tools");
  const drawer = document.createElement("section"); drawer.className = "drawer"; drawer.hidden = true;
  drawer.innerHTML = `<div class="drawer-grip" title="Drag to resize"></div><header><h3></h3><button class="mini-btn" type="button">✕ Close</button></header><div class="drawer-body"></div>`;
  // The tools sit in the left rail, under the pages.
  document.body.append(drawer);
  const rail = document.querySelector(".rail"); rail.querySelector(".spacer").before(Object.assign(document.createElement("span"), { className: "rail-label tools-label", textContent: "Tools" }), dock);
  const body = drawer.querySelector(".drawer-body"), title = drawer.querySelector("h3");
  let open = "";
  const TOOLS = [["paint", "<svg viewBox=\"0 0 24 24\" aria-hidden=\"true\"><path d=\"M14 4l6 6-8 8H6v-6z\"/><path d=\"M4 20h7\"/></svg>", "Paint"], ["files", "<svg viewBox=\"0 0 24 24\" aria-hidden=\"true\"><path d=\"M4 7a2 2 0 0 1 2-2h4l2 2h6a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z\"/><path d=\"M12 10v6M9.5 13.5 12 16l2.5-2.5\"/></svg>", "Files"], ["colours", "<svg viewBox=\"0 0 24 24\" aria-hidden=\"true\"><circle cx=\"12\" cy=\"12\" r=\"8.5\"/><circle cx=\"9\" cy=\"9.5\" r=\"1.3\"/><circle cx=\"14.5\" cy=\"8.5\" r=\"1.3\"/><circle cx=\"16\" cy=\"13.5\" r=\"1.3\"/><path d=\"M11 16.5a1.5 1.5 0 1 0 0 .1\"/></svg>", "Colours"], ["swipe", "<svg viewBox=\"0 0 24 24\" aria-hidden=\"true\"><path d=\"M4 8h13M14 4l4 4-4 4M20 16H7M10 12l-4 4 4 4\"/></svg>", "Swap"], ["size", "<svg viewBox=\"0 0 24 24\" aria-hidden=\"true\"><rect x=\"3\" y=\"5\" width=\"13\" height=\"10\" rx=\"1.5\"/><rect x=\"17.5\" y=\"9\" width=\"4\" height=\"9\" rx=\"1\"/><path d=\"M7 19h6\"/></svg>", "Size"]];
  TOOLS.forEach(([id, icon, label]) => {
    const b = document.createElement("button"); b.type = "button"; b.dataset.tool = id; b.innerHTML = `<i>${icon}</i><span>${label}</span>`;
    b.onclick = () => { if (id === "fav") keepCurrent(); if (id === "swipe") { if (open !== "swipe") show_("swipe"); return move(1); } show_(id === "fav" ? "fav" : open === id ? "" : id); };
    dock.append(b);
  });
  // One Size button: screens (desktop, tablet, mobile) and shapes (original, landscape, portrait, square) on every page.
  // [id, icon, name, shape, screen width]
  const SIZES = [["original", "⛶", "Original", null, null], ["desktop", "🖥", "Desktop", 16 / 10, null], ["tablet", "▭", "Tablet", 3 / 4, 820], ["mobile", "📱", "Mobile", 390 / 844, 390],
    ["landscape", "▬", "Landscape", 16 / 9, null], ["portrait", "▮", "Portrait", 9 / 16, null], ["square", "■", "Square", 1, null]];
  const sizes = { web: "original", ...store.get("pl3-size", {}) };
  const kind = () => "web";
  const sizeOf = () => SIZES.find((x) => x[0] === sizes[kind()]) || SIZES[0];
    function setSize(id) { sizes[kind()] = id; store.set("pl3-size", sizes); markSizes(); fitSize(); if (open === "size") render(); }
  function markSizes() { const b = dock.querySelector('[data-tool="size"] span'); if (b) { b.textContent = "Size"; b.parentElement.title = `Size: ${sizeOf()[2]}`; } }
  function sizePage() {
    const now = sizes[kind()];
    const group = (title, ids) => { body.append(heading(title)); ids.forEach((id) => { const [, icon, name, r, w] = SIZES.find((x) => x[0] === id);
      const b = document.createElement("button"); b.type = "button"; b.className = "act size-opt"; b.setAttribute("aria-pressed", id === now);
      b.innerHTML = `<i>${icon}</i><span>${name}</span><small>${{ original: "as it is", desktop: "full width · 16 : 10", tablet: "820 px · 3 : 4", mobile: "390 px · phone", landscape: "16 : 9", portrait: "9 : 16", square: "1 : 1" }[id]}</small>`;
      b.onclick = () => setSize(id); body.append(b); }); };
    group("Screens", ["original", "desktop", "tablet", "mobile"]);
    group("Shapes", ["landscape", "portrait", "square"]);
  }
  // Shape the preview: the chosen size, or the file's own shape.
  function fitSize() {
    const [id, , , shape, screen] = sizeOf(), set = (el, p, v) => el.style.setProperty(p, v, "important");
    if (S.page === "lab") {
      const f = $("lab-frame"), room = $("lab-wrap").clientWidth || innerWidth, tall = innerHeight - 22;
      f.style.removeProperty("height");
      if (id === "original" || id === "desktop") f.style.width = "100%";
      else if (screen) f.style.width = screen + "px";
      else { const w = Math.min(room, Math.max(240, tall * shape)); f.style.width = w + "px"; set(f, "height", w / shape + "px"); }
      return;
    }
    const root = $("stage").firstElementChild; if (!root || S.compare) return;
    const box = root;
    ["width", "height", "min-height", "max-width", "margin-left", "margin-right", "aspect-ratio"].forEach((p) => box.style.removeProperty(p));
    ["width", "height", "min-height", "overflow"].forEach((p) => root.style.removeProperty(p));
    root.style.removeProperty("max-width"); root.style.removeProperty("margin"); root.classList.remove("narrow", "mid");
    const room = $("stage").clientWidth;
    if (!room) return;
    if (screen) { set(root, "max-width", screen + "px"); set(root, "margin", "0 auto"); }
    else if (shape && id !== "desktop") {
      const tall = innerHeight - 24, w = Math.min(room, Math.max(240, tall * shape));
      set(root, "width", w + "px"); set(root, "max-width", "100%"); set(root, "margin", "0 auto"); set(root, "height", w / shape + "px"); set(root, "min-height", "0px"); set(root, "overflow", "auto");
    }
    const width = root.offsetWidth;
    root.classList.toggle("narrow", width < 560); root.classList.toggle("mid", width >= 560 && width < 900);
  }
  let lastRoom = 0;
  new ResizeObserver(() => { const w = $("stage").clientWidth; if (w !== lastRoom) { lastRoom = w; fitSize(); } }).observe($("stage"));
  addEventListener("resize", fitSize);
  const arrows = document.createElement("div"); arrows.className = "dock-arrows";
  arrows.innerHTML = `<button type="button" title="Previous palette" aria-label="Previous palette">‹</button><button type="button" title="Next palette" aria-label="Next palette">›</button>`;
  arrows.children[0].onclick = () => turn(-1); arrows.children[1].onclick = () => turn(1);
  dock.append(arrows);
  function turn(d) { step(d); if (inLab()) window.Lab.usePalette(); render(); }

  // ---------- Right-click colour menu ----------
  const menu = document.createElement("div"); menu.className = "colour-menu"; menu.hidden = true; document.body.append(menu);
  function colourMenu(e, item) {
    e.preventDefault(); menu.innerHTML = `<b>${esc(item.name)}</b>`;
    const row = (label, colours) => {
      if (!colours.length) return;
      menu.append(Object.assign(document.createElement("small"), { textContent: label }));
      const box = document.createElement("div");
      colours.forEach((c) => { const b = document.createElement("button"); b.type = "button"; b.style.background = c; b.title = `${Book.info(c).name} ${c}`; b.onclick = () => { menu.hidden = true; item.set(c); }; box.append(b); });
      menu.append(box);
    };
    row("In your bucket", S.bucket ? [S.bucket] : []);
    row("This palette", paletteColours());
    row("Favourites", [...new Set(S.likes.flatMap((p) => [p.roles.primary, p.roles.accent]))].slice(-10));
    const pick = document.createElement("label"); pick.className = "mini-btn"; pick.innerHTML = `Custom colour <input type="color" value="${(item.now || S.cur.roles.primary).toLowerCase()}">`;
    pick.querySelector("input").onchange = (ev) => { menu.hidden = true; item.set(ev.target.value.toUpperCase()); };
    const off = document.createElement("button"); off.type = "button"; off.className = "mini-btn"; off.textContent = "Remove colour"; off.disabled = !item.changed; off.onclick = () => { menu.hidden = true; item.clear(); };
    menu.append(pick, off); menu.hidden = false;
    menu.style.left = Math.max(8, Math.min(e.clientX, innerWidth - menu.offsetWidth - 8)) + "px";
    menu.style.top = Math.max(8, Math.min(e.clientY, innerHeight - menu.offsetHeight - 8)) + "px";
  }
  addEventListener("pointerdown", (e) => { if (!menu.contains(e.target)) menu.hidden = true; });
  addEventListener("keydown", (e) => { if (e.key === "Escape") menu.hidden = true; });

  // Swipe sideways on an element: left = next, right = previous.
  function swipeable(el, go) {
    let x = null;
    el.addEventListener("pointerdown", (e) => { x = e.clientX; });
    el.addEventListener("pointerup", (e) => { if (x === null) return; const d = e.clientX - x; x = null; if (Math.abs(d) > 40) { el.dataset.swiped = "1"; go(d < 0 ? 1 : -1); } });
  }

  // ---------- Drawer pages ----------
  function paletteStrip() {
    const strip = document.createElement("div"); strip.className = "pal-strip";
    const list = S.ctx.length > 1 ? S.ctx : ALL, at = Math.max(0, list.findIndex((p) => p.key === S.cur.key));
    list.slice(Math.max(0, at - 6), at + 30).forEach((p) => {
      const b = document.createElement("button"); b.type = "button"; b.title = p.name; b.setAttribute("aria-pressed", p.key === S.cur.key);
      b.innerHTML = barColours(p).map(([c, f]) => `<i style="background:${c};flex:${f}"></i>`).join("");
      b.onclick = () => { show(p, list); if (inLab()) window.Lab.usePalette(); render(); };
      strip.append(b);
    });
    strip.addEventListener("wheel", (e) => { if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) { e.preventDefault(); strip.scrollLeft += e.deltaY; } }, { passive: false });
    return strip;
  }
  // Bucket controls: mode, own colour, undo, reset, empty.
  function bucketControls() {
    const bar = document.createElement("div"); bar.className = "paint-tools";
    const c = S.bucket && Book.info(S.bucket);
    bar.innerHTML = `<p><i></i><b>${c ? `${esc(c.name)} · ${S.bucket}` : "Bucket is empty"}</b></p>
      <div class="seg" role="group" aria-label="Paint mode"><button type="button" data-m="fill" aria-pressed="${S.mode === "fill"}">Fill</button><button type="button" data-m="text" aria-pressed="${S.mode === "text"}">Text</button></div>
      <label class="mini-btn">Custom <input type="color" value="${(S.bucket || S.cur.roles.primary).toLowerCase()}"></label>
      <button class="mini-btn" type="button" data-a="empty" ${S.bucket ? "" : "disabled"}>✕ Empty</button>
      <button class="mini-btn" type="button" data-a="undo" ${$("undo").disabled ? "disabled" : ""}>Undo</button>
      <button class="mini-btn" type="button" data-a="reset">Reset</button>`;
    bar.querySelectorAll("[data-m]").forEach((b) => { b.onclick = () => { $("mode-" + b.dataset.m).click(); render(); }; });
    bar.querySelector("input").onchange = (e) => { setBucket(e.target.value); render(); };
    bar.querySelector('[data-a="empty"]').onclick = () => { emptyBucket(); render(); };
    bar.querySelector('[data-a="undo"]').onclick = () => { $("undo").click(); render(); };
    bar.querySelector('[data-a="reset"]').onclick = () => { $("reset-paint").disabled = false; $("reset-paint").click(); syncPaintUi(); render(); };
    return bar;
  }
  // Paint part: select a part, press its bucket, then click any colour. Only that part changes.
  let picked = "", armed = false;
  const findItem = (name) => items().flatMap(([, list]) => list).find((x) => x.name === name);
  function armFirst() { const first = items()[0]?.[1][0]; picked = first?.name || ""; armed = !!first; render(); }
  function paintPage() {
    const tools = document.createElement("div"); tools.className = "paint-tools";
    tools.innerHTML = `<button class="mini-btn" type="button" data-a="undo" ${$("undo").disabled ? "disabled" : ""}>Undo</button><button class="mini-btn" type="button" data-a="reset">Reset all</button>`;
    tools.querySelector('[data-a="undo"]').onclick = () => { $("undo").click(); render(); };
    tools.querySelector('[data-a="reset"]').onclick = () => { $("reset-paint").disabled = false; $("reset-paint").click(); syncPaintUi(); render(); };
    body.append(tools);
    if (!inLab()) body.append(note("1. Click a part.  2. Click any colour. The colour goes only into that part."));
    if (inLab() && !window.Lab.hasFiles()) body.append(note("Import your code first, then its parts will show here."));
    let into = body;
    if (inLab() && window.Lab.hasFiles()) {
      const b = window.Lab.box(), bar = document.createElement("div"); bar.className = "paint-tools box-tools";
      const sec = b && window.Lab.boxSection();
      if (b) bar.innerHTML = `<button class="mini-btn" type="button" data-b="done">← All sections</button>${sec && sec.name ? `<button class="mini-btn" type="button" data-b="sec" title="Select the whole section">↑ ${esc(sec.name.split(" · ")[0])}</button>` : ""}`;
      else bar.hidden = true;
      bar.querySelector('[data-b="up"]')?.addEventListener("click", () => { window.Lab.boxBigger(); armFirst(); });
      bar.querySelector('[data-b="down"]')?.addEventListener("click", () => { window.Lab.boxSmaller(); armFirst(); });
      bar.querySelector('[data-b="done"]')?.addEventListener("click", () => { window.Lab.boxDone(); picked = ""; armed = false; render(); });
      bar.querySelector('[data-b="sec"]')?.addEventListener("click", () => window.Lab.pickSection(sec.sel));
      bar.querySelectorAll("[data-m]").forEach((x) => { x.onclick = () => { window.Lab.setBoxMode(x.dataset.m); render(); }; });
      body.append(bar);
      if (!b) {
        const secs = window.Lab.sections();
        body.append(heading(`Sections of your page (${secs.length})`));
        if (!secs.length) body.append(note("Looking for sections…"));
        const wrap = document.createElement("div"); wrap.className = "sec-list";
        secs.forEach((x) => { const r = document.createElement("button"); r.type = "button"; r.className = "sec-item";
          r.innerHTML = `<i ${x.bg ? `style="background:${x.bg}"` : ""}></i><span>${esc(x.label)}</span><em>›</em>`; r.onclick = () => window.Lab.pickSection(x.sel);
          r.onmouseenter = r.onfocus = () => window.Lab.peek(x.sel); r.onmouseleave = r.onblur = () => window.Lab.peek(""); wrap.append(r); });
        body.append(wrap, note("Pick a section above, or click anything on your page. Ctrl+click follows a link."));
        const list = window.Lab.changes(); if (list.length) body.append(heading(`Your changes (${list.length})`));
        list.forEach((c) => { const r = document.createElement("div"); r.className = "feat on";
          r.innerHTML = `<i style="background:${c.color}"></i><span><b>${esc(c.label)}</b><small>${esc(Book.info(c.color).name)} · ${c.color} · ${c.where}</small></span><button type="button" aria-label="Remove">✕</button>`;
          r.querySelector("button").onclick = () => { c.remove(); render(); }; body.append(r); });
        into = document.createElement("details"); into.className = "app-feats"; into.innerHTML = "<summary>Colour a thing across the whole app</summary>"; body.append(into);
      }
    }
    items().forEach(([group, list]) => {
      into.append(heading(group));
      list.forEach((item) => {
        const shown = item.now || item.preview, sel = item.name === picked, wait = sel && armed;
        const row = document.createElement("div"); row.className = "feat" + (item.changed ? " on" : "") + (sel ? " picked" : "") + (wait ? " armed" : ""); row.tabIndex = 0;
        row.innerHTML = `<i ${shown ? `style="background:${shown}"` : ""}></i><span><b>${esc(item.name)}</b><small>${wait ? "Now click any colour…" : shown ? `${esc(Book.info(shown).name)} · ${Book.info(shown).no || "custom"} · ${shown}` : "follows the palette"}</small></span>
<button type="button" data-a="x" aria-label="Remove colour" ${item.changed ? "" : "disabled"}>✕</button>`;
        row.onkeydown = (e) => { if ((e.key === "Enter" || e.key === " ") && e.target === row) { e.preventDefault(); row.click(); } };
        row.onclick = () => { armed = !(picked === item.name && armed); picked = item.name; item.focus?.(armed); render(); };
        row.querySelector('[data-a="x"]').onclick = (e) => { e.stopPropagation(); item.clear(); };
        row.oncontextmenu = (e) => colourMenu(e, item);
        row.ondragover = (e) => e.preventDefault();
        row.ondrop = (e) => { e.preventDefault(); const hex = e.dataTransfer.getData("text/plain"); if (/^#[0-9a-f]{6}$/i.test(hex)) item.set(hex); };
        into.append(row);
        if (wait) {
          const box = document.createElement("div"); box.className = "part-pick";
          const add = (label, list) => { if (!list.length) return; box.append(Object.assign(document.createElement("small"), { textContent: label })); const r = document.createElement("div");
            list.forEach((c) => { const b = document.createElement("button"); b.type = "button"; b.style.background = c; b.title = `${Book.info(c).name} · ${c}`; b.onclick = () => setBucket(c); r.append(b); }); box.append(r); };
          add("This palette", paletteColours());
          add("Light colours", Book.catalogue().colours.filter((c) => rgb2hsl(c.hex)[2] > .8 && sat(c.hex) > 18).filter((c, i) => i % 6 === 0).slice(0, 18).map((c) => c.hex));
          add("Favourites", [...new Set(S.likes.flatMap((p) => [p.roles.primary, p.roles.accent]))].slice(-9));
          const own = document.createElement("label"); own.className = "mini-btn"; own.innerHTML = `Any colour <input type="color" value="${(shown || "#888888").toLowerCase()}">`;
          own.querySelector("input").onchange = (e) => setBucket(e.target.value);
          box.append(own, note("Or click a colour anywhere: All colours, the Colour Book, a palette…"));
          into.append(box);
        }
      });
    });
  }
  // Everything inside the chosen section, so each heading, text, button or card can be picked from a list too.
  function insideList() {
    if (!inLab() || !window.Lab.box()) return;
    const list = window.Lab.boxInside(), at = window.Lab.box().sel; if (!list.length) return;
    body.append(heading(`Inside this section (${list.length})`));
    const wrap = document.createElement("div"); wrap.className = "sec-list inside";
    list.forEach((x) => { const r = document.createElement("button"); r.type = "button"; r.className = "sec-item" + (x.sel === at ? " on" : "");
      r.innerHTML = `<b class="kind">${esc(x.word)}</b><span>${esc(x.name)}</span><em>›</em>`; r.onclick = () => window.Lab.pickSection(x.sel);
      r.onmouseenter = r.onfocus = () => window.Lab.peek(x.sel); r.onmouseleave = r.onblur = () => window.Lab.peek(""); wrap.append(r); });
    body.append(wrap);
  }
  function actions(list) {
    list.forEach(([label, run, off]) => { const b = document.createElement("button"); b.type = "button"; b.className = "act"; b.textContent = label; b.disabled = !!off; b.onclick = run; body.append(b); });
  }
  const click = (sel) => () => document.querySelector(sel)?.click();
  const absent = (sel) => { const el = document.querySelector(sel); return !el || el.disabled || el.hidden; };
  function importPage() {
    const lab = (k) => click(`[data-imp="${k}"]`);
    if (inLab()) return actions([["⤒ Import full folder", lab("folder")], ["⤒ Import files (HTML, CSS, JS)", lab("all")]]);
    actions([["⤒ Import colours from a file", click('.hero [data-import="colours"]')]]);
  }
  // Download what you have built on this page.
  const fileName = (name, fallback) => slug((name || fallback).replace(/\.[^.]+$/, ""));
  const saveCanvas = (canvas, name, type = "image/png") => canvas.toBlob((b) => { if (b) { download(name, b); toast(`${name} saved`); } }, type, .94);
  function colourText() {
    const list = inLab() ? window.Lab.current() : Object.values(S.cur.roles);
    download("my-colours.txt", [...new Set(list)].map((h) => { const c = Book.info(h); return `${c.name}\t${c.no || "custom"}\t${h}`; }).join("\n") + "\n");
  }
  // A copy of a preview that keeps its look outside the app: every style is written onto the element.
  const LOOK = ["display", "position", "top", "right", "bottom", "left", "width", "height", "min-width", "min-height", "max-width", "margin", "padding", "box-sizing", "flex", "flex-direction", "flex-wrap", "align-items", "align-self", "justify-content", "justify-items", "gap",
    "grid-template-columns", "grid-template-rows", "grid-column", "grid-row", "font", "letter-spacing", "line-height", "text-align", "text-transform", "text-shadow", "white-space", "color", "background", "border", "border-radius", "box-shadow", "opacity", "overflow", "transform", "z-index", "aspect-ratio", "fill", "stroke", "stroke-width", "stroke-linecap", "filter", "clip-path"];
  function frozen(el) {
    const copyEl = el.cloneNode(true), from = [el, ...el.querySelectorAll("*")], to = [copyEl, ...copyEl.querySelectorAll("*")];
    from.forEach((n, i) => { const cs = getComputedStyle(n); to[i].setAttribute("style", LOOK.map((k) => `${k}:${cs.getPropertyValue(k)}`).join(";")); });
    copyEl.querySelectorAll("[data-ui], input, [hidden]").forEach((n) => n.remove());
    [copyEl, ...copyEl.querySelectorAll("*")].forEach((n) => [...n.attributes].forEach((a) => { if (a.name.startsWith("data-")) n.removeAttribute(a.name); }));
    copyEl.style.margin = "0";
    return copyEl;
  }
  const preview = () => $("stage").firstElementChild;
  function designHtml() {
    const el = preview(), text = `<!DOCTYPE html>\n<html lang="en">\n<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${esc(S.cur.name)}</title></head>\n<body style="margin:0;display:flex;justify-content:center">\n${frozen(el).outerHTML}\n</body>\n</html>\n`;
    download(`${fileName(S.cur.name, "design")}-${S.design}.html`, text, "text/html");
  }
  function svgToPng(svg, w, h, name) {
    const img = new Image();
    img.onload = () => { const c = document.createElement("canvas"); c.width = w; c.height = h; c.getContext("2d").drawImage(img, 0, 0, w, h); try { saveCanvas(c, name); } catch { toast("This browser could not make the picture. Use the HTML or SVG download."); } };
    img.onerror = () => toast("Could not make the picture.");
    img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
  }
  function designPng() {
    const el = preview(), w = el.offsetWidth, h = el.offsetHeight, holder = document.createElement("div");
    holder.setAttribute("xmlns", "http://www.w3.org/1999/xhtml"); holder.append(frozen(el));
    const markup = new XMLSerializer().serializeToString(holder), name = `${fileName(S.cur.name, "design")}-${S.design}.png`;
    const save = (css) => svgToPng(`<svg xmlns="http://www.w3.org/2000/svg" width="${w * 2}" height="${h * 2}" viewBox="0 0 ${w} ${h}">${css ? `<style><![CDATA[${css}]]></style>` : ""}<foreignObject width="100%" height="100%">${markup}</foreignObject></svg>`, w * 2, h * 2, name);
    if (!window.Fonts?.chosen()) return save("");
    // The chosen font has to travel inside the picture.
    window.Fonts.embed(brand.font, el.textContent).then(save).catch(() => { toast("The font could not be packed into the picture (no internet?).", 3500); save(""); });
  }
  function downloadPage() {
    const one = (label, run, off) => actions([[label, run, off]]);
    const size = (w, h) => (w && h ? ` (${w} × ${h})` : "");
    if (inLab()) {
      const n = window.Lab.counts();
      if (!n.all) return body.append(note("Import your code first."));
      if (n.css) one(`⤓ Download CSS file${n.css > 1 ? "s" : ""}`, click('[data-dlk="css"]'));
      if (n.html) one(`⤓ Download HTML file${n.html > 1 ? "s" : ""}`, click('[data-dlk="html"]'));
      one("⤓ Download full folder (.zip)", click("#lab-zip"));
      return;
    }
    const el = $("stage").firstElementChild;
    one(`⤓ Download design${size(el.offsetWidth * 2, el.offsetHeight * 2)}`, designPng);
  }
  function colourList(list, empty) {
    if (!list.length) return body.append(note(empty));
    actions([[`Copy all ${list.length} colours`, () => copy(list.map(([hex]) => `${Book.info(hex).name} ${Book.info(hex).no || ""} ${hex}`.replace(/\s+/g, " ")).join("\n"), `${list.length} colours copied`)]]);
    list.forEach(([hex, extra]) => {
      const c = Book.info(hex), b = document.createElement("button"); b.type = "button"; b.className = "feat named"; b.draggable = true;
      b.innerHTML = `<i style="background:${hex}"></i><span><b>${esc(c.name)}</b><small>${c.no || "custom"} · ${hex}${extra ? " · " + esc(extra) : ""}</small></span>`;
      b.onclick = () => { setBucket(hex); toast(`${c.name} is in the bucket`); };
      b.ondragstart = (e) => dragStart(e, hex);
      body.append(b);
    });
  }
  function coloursPage() {
    body.append(heading("In use now")); currentPage();
    body.append(heading(inLab() ? "Original colours of your app" : "This palette")); originalPage();
    body.append(heading("Palette tools")); morePage();
  }
  function filesPage() { body.append(heading("Import")); importPage(); body.append(heading("Download")); downloadPage(); }
  function originalPage() {
    if (inLab()) return colourList(window.Lab.originals().map((h) => [h]), "Import your code to see its original colours.");
    colourList(S.cur.colors.map((h) => [h]), "No colours.");
  }
  function currentPage() {
    if (inLab()) return colourList(window.Lab.current().map((h) => [h]), "Import your code to see the colours in use.");
    const list = Object.entries(S.cur.roles).map(([k, h]) => [h, ROLE_NAMES[k]]);
    Object.entries(own[key()] || {}).forEach(([k, v]) => list.push(k.startsWith("part:") ? [v.hex, k.slice(5)] : [v, Object.values(FEATURES).flat().find((f) => f[0] === k)?.[1] || k]));
    $("stage").querySelectorAll("[data-pbg],[data-pfg]").forEach((el) => { [el.dataset.pbg, el.dataset.pfg].forEach((h) => { if (h) list.push([h.toUpperCase(), el.dataset.part]); }); });
    colourList(list, "No colours.");
  }
  // Swipe: the colours you already have change places with each other.
  function positions() {
    if (inLab()) return window.Lab.positions();
    const keys = Object.keys(ROLE_NAMES);
    return { list: keys.map((k) => [ROLE_NAMES[k], S.cur.roles[k]]), apply: (c) => show(edited(S.cur, Object.fromEntries(keys.map((k, i) => [k, c[i]])))) };
  }
  let tries = { id: "", list: [], at: 0 }, chosen = -1;
  function arrangements(now) {
    const id = S.page + [...now].sort().join("");
    if (tries.id !== id) tries = { id, list: [now], at: 0 };
    else if (tries.list[tries.at].join() !== now.join()) { tries.list.splice(++tries.at, Infinity, now); }
    return tries;
  }
  function place(next) { const p = positions(); p.apply(next); render(); }
  function move(d) {
    const now = positions().list.map((x) => x[1]); if (new Set(now).size < 2) return toast("There is only one colour to move.");
    const t = arrangements(now);
    if (d < 0) { if (!t.at) return toast("This is the first arrangement."); return place(t.list[--t.at]); }
    if (t.at < t.list.length - 1) return place(t.list[++t.at]);
    let next = now;
    for (let i = 0; i < 40 && t.list.some((a) => a.join() === next.join()); i++) { next = [...now]; for (let j = next.length - 1; j > 0; j--) { const k = Math.floor(Math.random() * (j + 1)); [next[j], next[k]] = [next[k], next[j]]; } }
    t.list.push(next); t.at++; place(next);
  }
  function swipePage() {
    const p = positions();
    if (!p.list.length) return body.append(note(inLab() ? "Import your code first." : "Still reading the colours…"));
    const now = p.list.map((x) => x[1]), t = arrangements(now);
    body.append(note("The colours already on your page trade places. Press New arrangement (or swipe the card), or tap two colours below to swap just those two."));
    const card = document.createElement("div"); card.className = "swipe-card";
    card.innerHTML = `<div>${now.map((c, i) => `<i style="background:${c};flex:${i ? 1 : 2.5}"></i>`).join("")}</div><b>Arrangement ${t.at + 1}</b><small>Swipe left for a new one, right to go back</small>`;
    swipeable(card, move);
    body.append(card);
    actions([["‹ Back", () => move(-1), !t.at], ["New arrangement ›", () => move(1)], ["↺ First arrangement", () => { t.at = 0; place(t.list[0]); }, !t.at]]);
    body.append(heading("Or swap two: tap one, then another"));
    p.list.forEach(([label, hex], i) => {
      const c = Book.info(hex), b = document.createElement("button"); b.type = "button"; b.className = "feat named" + (chosen === i ? " on" : "");
      b.setAttribute("aria-pressed", chosen === i);
      b.innerHTML = `<i style="background:${hex}"></i><span><b>${esc(label)}</b><small>${esc(c.name)} · ${c.no || "custom"} · ${hex}</small></span>`;
      b.onclick = () => {
        if (chosen < 0 || chosen === i) { chosen = chosen === i ? -1 : i; return render(); }
        const next = [...now]; [next[i], next[chosen]] = [next[chosen], next[i]]; chosen = -1; place(next);
      };
      body.append(b);
    });
  }
  // Everything coloured right now, ready to keep.
  function snapshot() {
    let colours = [], roles = null, extra = {};
    if (inLab()) { colours = window.Lab.current(); extra = { lab: window.Lab.snapshot() }; }
    else {
      roles = { ...S.cur.roles };
      const set = own[key()] || {};
      const painted = [...$("stage").querySelectorAll("[data-pbg],[data-pfg]")].flatMap((el) => [el.dataset.pbg, el.dataset.pfg]).filter(Boolean);
      colours = [...Object.values(roles), ...Object.values(set).map((v) => v.hex || v), ...painted];
      extra = { feat: JSON.parse(JSON.stringify(set)), featKey: key() };
    }
    colours = [...new Set(colours.map((c) => c.toUpperCase()))];
    if (!colours.length) return null;
    roles ||= deriveRoles(colours.length > 1 ? colours.slice(0, 8) : [colours[0], "#FFFFFF"], false);
    return { colours, roles, extra };
  }
  function keepCurrent() {
    const s = snapshot();
    if (!s) return toast(inLab() ? "Import your code first." : "No colours to save yet.");
    const id = "fav::" + S.page + s.colours.join("") + Object.values(s.roles).join("") + JSON.stringify(s.extra.feat || s.extra.lab || "");
    if (S.likes.some((p) => p.key === id)) return toast("These colours are already in Favourites.");
    const where = S.page === "lab" ? "My Page" : "Preview";
    const n = S.likes.filter((p) => String(p.key).startsWith("fav::")).length + 1;
    S.likes.push({ key: id, section: "Explore", use: `Saved from ${where}`, name: `My colours ${n}`, mode: lum(s.roles.bg) < .2 ? "dark" : "light", moods: [], roles: s.roles, colors: s.colours, why: "Colours you saved.", ...s.extra });
    saveLists(); updatePickCount(); if (S.tab === "picks") renderSide(); toast(`Saved as “My colours ${n}” in Favourites`);
  }
  // Put a favourite back, with the single changes it was saved with.
  function useFavourite(p) {
    if (p.media) return toast("This favourite came from a picture or video, which Recolora no longer edits.");
    show(p, S.likes);
    if (p.lab && inLab()) window.Lab.restore(p.lab);
    else if (inLab()) window.Lab.usePalette();
    if (p.feat && p.featKey === key()) { own[key()] = JSON.parse(JSON.stringify(p.feat)); paintSheet(); }
    render();
  }
  function favPage() {
    actions([["♥ Save current colours", () => { keepCurrent(); render(); }]]);
    body.append(heading(`Favourites (${S.likes.length})`));
    if (!S.likes.length) body.append(note("Nothing here yet."));
    S.likes.slice().reverse().forEach((p) => {
      const row = document.createElement("div"); row.className = "fav-row";
      const b = palCard(p); b.onclick = () => useFavourite(p);
      const x = document.createElement("button"); x.type = "button"; x.className = "mini-btn"; x.textContent = "Remove";
      x.onclick = () => { S.likes = S.likes.filter((q) => q.key !== p.key); saveLists(); updatePickCount(); if (S.tab === "picks") renderSide(); render(); };
      row.append(b, x); body.append(row);
    });
  }
  // Palette actions that used to sit on the card above the preview.
  // My Page: the page and view choices that used to sit above the preview.
  function labViews() {
    if (!window.Lab.hasFiles()) return;
    const again = (sel) => () => { click(sel)(); setTimeout(render, 60); };
    const on = (sel) => document.querySelector(sel)?.getAttribute("aria-pressed") === "true";
    const mark = (flag, text) => (flag ? "✓ " : "") + text;
    const pages = [...document.querySelectorAll("#lab-pages button")];
    if (pages.length > 1) {
      body.append(heading("Pages in your app"));
      actions([...pages.map((b) => [mark(b.getAttribute("aria-pressed") === "true", b.textContent), () => { b.click(); setTimeout(render, 60); }]), [mark(on("#lab-all"), "▦ All pages"), again("#lab-all")]]);
    }
    body.append(heading("View"));
    actions([[mark(on("#lab-edited"), "My colours"), again("#lab-edited")], [mark(on("#lab-original"), "Original"), again("#lab-original")],
      ["⛶ Full screen", () => { show_(""); $("lab-full").click(); }]]);
    body.append(heading("Colours and files"));
    actions([["Apply this palette to my app", again("#lab-apply")], ["Back to original colours", again("#lab-reset"), absent("#lab-reset")], ["Remove my files from here", again("#lab-clear")]]);
    body.append(heading("Palette"));
  }
  function morePage() {
    const p = S.cur;
    if (inLab()) labViews();
    else {
      body.append(heading("Sample designs"));
      actions([["website", "Website app"], ["landing", "Landing page"], ["mobile", "Mobile app"], ["thumbnail", "Thumbnail"]].map(([view, label]) =>
        [(S.page === "preview" && S.design === view ? "✓ " : "") + label, () => { if (S.page !== "preview") go("preview"); document.querySelector(`#view-studio [data-view="${view}"]`).click(); render(); }]));
      body.append(heading("Palette"));
    }
    body.append(Object.assign(document.createElement("p"), { className: "note", innerHTML: `<b>${esc(p.name)}</b><br>${Book.paletteNo(p) ? Book.paletteNo(p) + " · " : ""}${esc(p.use)} · ${p.mode}` }));
    actions([["Copy colours", click('.hero [data-copy="hex"]')], ["Copy as one line", click('.hero [data-copy="comma"]')],
      ["↻ Show similar palettes", () => { $("more").click(); render(); }], ["⇄ Swap primary and accent", () => { $("swap").click(); if (inLab()) window.Lab.usePalette(); render(); }],
      [isPinned(p) ? "📌 Pinned (press to unpin)" : "📌 Pin to compare", () => { $("pin").click(); render(); }],
      [`Compare pinned (${S.pins.length})`, () => { if (S.page !== "preview") go("preview"); $("compare-toggle").disabled = false; $("compare-toggle").click(); }, S.pins.length < 2],
      ["✕ Skip this palette", () => { $("skip").click(); render(); }]]);
    if (S.variants.length) {
      body.append(heading("Similar palettes"));
      S.variants.forEach((v) => { const b = palCard(v); b.onclick = () => { show(v); if (inLab()) window.Lab.usePalette(); render(); }; body.append(b); });
    }
  }
  const PAGES_ = { paint: ["Paint", () => { paintPage(); insideList(); }], files: ["Files", filesPage], colours: ["Colours", coloursPage], swipe: ["Swap colours", swipePage], fav: ["Favourites", favPage], size: ["Size", sizePage] };
  function render() {
    if (!open) return;
    const at = body.scrollTop, x = body.querySelector(".pal-strip")?.scrollLeft;
    body.innerHTML = ""; title.textContent = PAGES_[open][0]; PAGES_[open][1](); body.scrollTop = at;
    if (x !== undefined && body.querySelector(".pal-strip")) body.querySelector(".pal-strip").scrollLeft = x;
  }
  function show_(id) {
    if (id !== open) body.scrollTop = 0;
    // On a smaller screen the palette panel steps aside so the page keeps room.
    if (id && !open && innerWidth < 1400) { const t = $("side-toggle"); if (t && /^Hide/.test(t.title || "")) t.click(); }
    open = id; drawer.hidden = !id; document.body.classList.toggle("drawer-open", !!id);
    dock.querySelectorAll("[data-tool]").forEach((b) => b.setAttribute("aria-pressed", b.dataset.tool === id));
    render();
  }
  drawer.querySelector("header button").onclick = () => show_("");
  // Drag the left edge to resize the drawer.
  const grip = drawer.querySelector(".drawer-grip");
  const width = (w) => { w = Math.max(260, Math.min(560, w)); document.body.style.setProperty("--drawer", w + "px"); store.set("pl3-drawer-w", w); };
  width(store.get("pl3-drawer-w", 320));
  grip.onpointerdown = (e) => { grip.setPointerCapture(e.pointerId); grip.onpointermove = (ev) => width(innerWidth - ev.clientX); grip.onpointerup = () => { grip.onpointermove = null; }; };

  window.Dock = {
    // Which features the preview on My Page should look for.
    probes: () => Object.values(FEATURES).flat().map((f) => [f[0], need(f).replace(/:hover|:focus|::[\w-]+/g, "")]).filter(([, sel]) => sel),
    found() { if (open === "paint") render(); },
    // The bucket was filled or emptied.
    // A colour was picked: if a part's bucket is waiting, fill only that part.
    bucket() {
      if (armed && picked && S.bucket) { const it = findItem(picked); armed = false; if (it) { it.set(S.bucket); toast(`${picked}: ${Book.info(S.bucket).name} ${S.bucket}`); } }
      if (open === "paint") queueMicrotask(render);
    },
    // Keep the drawer in step with the page and the palette.
    refresh() { paintSheet(); markSizes(); fitSize(); if (open) queueMicrotask(render); },
    fit: () => fitSize(),
    ratio: () => shapeRatio(),
    fill: () => !!sizes.fill,
    reset() { delete own[key()]; paintSheet(); },
    open: show_,
    // Colours trade places: 1 = a new arrangement, -1 = back one.
    swap: (d) => move(d),
    // A dotted box on My Page was clicked: show its colours and wait for one.
    pickBox(arm = true) {
      if (open !== "paint") show_("paint");
      const z = window.Lab.boxZone(), rows = items()[0]?.[1] || [], all = window.Lab.boxRows(window.Lab.box() || {}) || [];
      const want = all.find((r) => r.id === z) || all.find((r) => r.id === (z === "media" ? "media" : "")) || all[0];
      picked = want?.label || rows[0]?.name || ""; armed = arm && !!picked; render();
      setTimeout(() => drawer.querySelector(".feat.picked")?.scrollIntoView({ block: "nearest" }), 60);
    },
    // A dot or part on a picture/video was clicked: select it and wait for a colour.
    pick(x) {
      const it = items().flatMap(([, list]) => list).find((y) => y.part === x); if (!it) return;
      picked = it.name; armed = true; it.focus?.(true);
      if (open !== "paint") show_("paint"); else render();
      setTimeout(() => drawer.querySelector(".feat.picked")?.scrollIntoView({ block: "nearest" }), 60);
    }
  };
  paintSheet(); markSizes(); fitSize();
  queueMicrotask(() => window.Lab?.redraw());
  // My Page opens with Paint ready: sections on the right, your website in the middle.
  if (S.page === "lab") show_("paint");
})();
