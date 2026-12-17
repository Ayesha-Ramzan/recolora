"use strict";
// My Page: practise colours on your own app (many HTML, CSS and JS files). Works on copies only.
(() => {
  const KINDS = ["html", "css", "js"];
  const DEF = { html: "index.html", css: "style.css", js: "script.js" };
  const kindOf = (n) => /\.html?$/i.test(n) ? "html" : /\.css$/i.test(n) ? "css" : /\.m?js$/i.test(n) ? "js" : null;
  const fresh = () => ({ files: [], page: "", map: {}, over: [] });
  const saved = store.get("pl3-lab", null);
  const L = Object.assign(fresh(), Array.isArray(saved?.files) ? saved : {});
  // Drop anything damaged in the saved copy.
  L.files = L.files.filter((f) => f && typeof f.name === "string" && typeof f.text === "string");
  L.over = (Array.isArray(L.over) ? L.over : []).filter((o) => o && typeof o.sel === "string" && typeof o.prop === "string" && isHex(o.color));
  L.map = Object.fromEntries(Object.entries(L.map && typeof L.map === "object" ? L.map : {}).filter(([, c]) => isHex(c)));
  if (typeof L.page !== "string") L.page = "";
  // Picking parts is always on now (the on/off switch was removed); Ctrl+click still follows links.
  if (L.boxes === false) L.boxes = true;
  // Files saved by the earlier one-page version.
  if (saved?.src) L.files = KINDS.filter((k) => saved.src[k]).map((k) => ({ name: saved.names?.[k] || DEF[k], text: saved.src[k] }));
  const history = [];
  let showOriginal = false, painting = false, allPages = false, scroll = [0, 0], editing = "";
  // Dotted boxes: every section and every piece of text gets its own box you can pick and paint.
  let boxChain = [], boxAt = 0, boxZone = "", pageSections = [], boxSection = null, boxInside = [];
  const boxMode = () => (L.boxes === false ? "off" : L.boxes === "all" ? "all" : "hover");
  const ZONE = /^(text|fill|media|background|border-(top|right|bottom|left))$/, HEX = /^#[0-9A-F]{6}$/;
  // Every colour you can change on one element, in the words you would use for it.
  function boxRows(b, zone) {
    const s = b.sel, inside = `${s}, ${s} *`, hasB = b.sides.some(Boolean), rows = [];
    const add = (id, label, sel, prop, was, value) => rows.push({ id, label, sel, prop, was: was || "", value: value || null });
    const border = (label) => add("border", label, s, hasB ? "border-color" : "border", b.sides.find(Boolean), hasB ? null : "2px solid {c}");
    const T = /^h\d$/.test(b.tag) ? "Heading colour" : { p: "Paragraph colour", a: "Link colour", li: "List text colour", label: "Label colour", td: "Cell text colour", th: "Cell text colour", blockquote: "Quote colour" }[b.tag] || "Text colour";
    if (b.kind === "text") { add("text", T, inside, "color", b.color); add("background", "Highlight behind text", s, "background", b.bg); if (b.tag === "a") add("underline", "Underline colour", s, "text-decoration-color", b.color); border("Border colour"); }
    else if (b.kind === "button") { add("fill", "Button colour", s, "background", b.bg); add("text", "Button text", inside, "color", b.color); border("Button border"); add("shadow", "Button shadow", s, "box-shadow", "", "0 8px 20px {c}"); }
    else if (b.kind === "input") { add("fill", "Field background", s, "background", b.bg); add("text", "Field text", s, "color", b.color); border("Field border"); add("focus", "Focus ring", s + ":focus", "outline", "", "2px solid {c}"); }
    else if (b.kind === "media") {
      const N = b.tag === "video" ? "Video" : b.tag === "svg" ? "Icon" : b.tag === "iframe" ? "Embed" : "Image";
      add("media", N + " border", s, hasB ? "border-color" : "border", b.sides.find(Boolean), hasB ? null : "3px solid {c}");
      add("background", N + " background", s, "background", b.bg); add("shadow", N + " shadow", s, "box-shadow", "", "0 12px 30px {c}"); add("outline", N + " outline", s, "outline", "", "3px solid {c}");
      if (b.tag === "svg") add("text", "Icon colour", inside, "fill", "");
    } else {
      add("background", "Background", s, "background", b.bg); add("text", "All text inside", inside, "color", b.color);
      if (b.has.h) add("headings", "Headings inside", ["h1", "h2", "h3", "h4", "h5", "h6"].map((h) => `${s} ${h}`).join(", "), "color", "");
      if (b.has.p) add("paragraphs", "Paragraphs inside", `${s} p`, "color", "");
      if (b.has.a) add("links", "Links inside", `${s} a`, "color", "");
      if (b.has.btn) add("buttons", "Buttons inside", `${s} button, ${s} .btn, ${s} input[type=submit]`, "background", "");
      if (b.has.media) add("media-in", "Image & video borders inside", `${s} img, ${s} video`, "border", "", "3px solid {c}");
      border("Border colour"); add("shadow", "Shadow colour", s, "box-shadow", "", "0 12px 30px {c}");
    }
    const side = /^border-(\w+)$/.exec(zone || "")?.[1];
    if (side) { const w = b.sides[["top", "right", "bottom", "left"].indexOf(side)]; rows.unshift({ id: zone, label: side[0].toUpperCase() + side.slice(1) + " border", sel: s, prop: w ? `border-${side}-color` : `border-${side}`, was: w, value: w ? null : "3px solid {c}" }); }
    return rows;
  }
  const rowFor = (rows, zone) => rows.find((r) => r.id === zone) || (zone === "media" && rows.find((r) => r.id === "media")) || rows[0];
  function cleanChain(chain) {
    return chain.filter((b) => b && safeSelector(b.sel) && typeof b.name === "string").slice(0, 12).map((b) => ({
      sel: b.sel, kind: ["text", "box", "media", "button", "input"].includes(b.kind) ? b.kind : "box", tag: String(b.tag || "").replace(/[^a-z0-9]/g, "").slice(0, 12), name: String(b.name).slice(0, 80),
      color: HEX.test(b.color) ? b.color : "", bg: HEX.test(b.bg) ? b.bg : "", sides: [0, 1, 2, 3].map((i) => (HEX.test(b.sides?.[i]) ? b.sides[i] : "")),
      has: { h: !!b.has?.h, p: !!b.has?.p, btn: !!b.has?.btn, a: !!b.has?.a, media: !!b.has?.media }, page: current()?.name || "" }));
  }

  const of = (kind) => L.files.filter((f) => kindOf(f.name) === kind);
  const file = (name) => L.files.find((f) => f.name === name);
  const current = () => file(L.page) || of("html").find((f) => /(^|\/)index\.html?$/i.test(f.name)) || of("html")[0];

  // ---------- Finding and replacing colours ----------
  const probe = document.createElement("canvas").getContext("2d");
  function named(word) {
    if (/^(transparent|currentcolor|inherit|initial|unset|none)$/i.test(word) || !CSS.supports("color", word)) return null;
    probe.fillStyle = "#010203"; probe.fillStyle = word;
    return /^#[0-9a-f]{6}$/i.test(probe.fillStyle) && probe.fillStyle !== "#010203" ? probe.fillStyle.toUpperCase() : null;
  }
  // Returns { key: "#RRGGBB", alpha } or null.
  function parse(tok) {
    if (tok[0] === "#") {
      let h = tok.slice(1);
      if (![3, 4, 6, 8].includes(h.length)) return null;
      if (h.length < 5) h = [...h].map((c) => c + c).join("");
      return { key: "#" + h.slice(0, 6).toUpperCase(), alpha: h.length === 8 ? parseInt(h.slice(6), 16) / 255 : 1 };
    }
    const m = tok.match(/^(rgb|hsl)a?\(([^()]*)\)$/i);
    if (!m) { const k = named(tok); return k && { key: k, alpha: 1 }; }
    const v = m[2].trim().split(/[\s,\/]+/);
    if (v.length < 3 || v.some((x) => !/^-?[\d.]+(%|deg)?$/.test(x))) return null;
    const num = (x, full) => x.endsWith("%") ? parseFloat(x) / 100 * full : parseFloat(x);
    const key = m[1].toLowerCase() === "rgb" ? hexOf(v.slice(0, 3).map((x) => num(x, 255))) : hsl2hex(parseFloat(v[0]), parseFloat(v[1]) / 100, parseFloat(v[2]) / 100);
    return { key, alpha: v[3] === undefined ? 1 : num(v[3], 1) };
  }
  const TOKEN = /#[0-9a-fA-F]{3,8}(?![\w-])|(?:rgb|hsl)a?\([^()]*\)/;
  // visit(key, property) returns a replacement hex or undefined.
  function swapToken(tok, prop, visit) {
    const c = parse(tok); if (!c) return tok;
    const next = visit(c.key, prop); if (!next) return tok;
    return c.alpha >= 1 ? next : `rgba(${rgb(next).join(", ")}, ${+c.alpha.toFixed(3)})`;
  }
  function swapValue(value, prop, visit) {
    const words = /color|background|border|outline|shadow|fill|stroke|^--/i.test(prop);
    const re = new RegExp(`("(?:\\\\.|[^"\\\\])*"|'(?:\\\\.|[^'\\\\])*'|url\\([^)]*\\)|var\\(\\s*--[\\w-]+)|(${TOKEN.source})${words ? "|(?<![\\w#.-])([a-zA-Z]{3,})(?![\\w(-])" : ""}`, "g");
    return value.replace(re, (all, skip, tok, word) => skip ? all : swapToken(tok || word, prop, visit));
  }
  function swapDecl(seg, visit) {
    const m = seg.match(/^((?:\s|\/\*[\s\S]*?\*\/)*)([-\w]+)(\s*:)([\s\S]*)$/);
    return m ? m[1] + m[2] + m[3] + swapValue(m[4], m[2], visit) : seg;
  }
  // Split CSS into segments; a segment followed by "{" is a selector, everything else is a declaration.
  function swapCss(css, visit) {
    const re = /\/\*[\s\S]*?(?:\*\/|$)|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|\(|\)|[{};]/g;
    let out = "", start = 0, depth = 0, m;
    while ((m = re.exec(css))) {
      const t = m[0];
      if (t === "(") depth++; else if (t === ")") depth = Math.max(0, depth - 1);
      else if (t.length === 1 && "{};".includes(t) && (!depth || t !== ";")) {
        const seg = css.slice(start, m.index);
        out += (t === "{" ? seg : swapDecl(seg, visit)) + t; start = re.lastIndex; depth = 0;
      }
    }
    return out + swapDecl(css.slice(start), visit);
  }
  function swapJs(js, visit) {
    return js.replace(/(["'`])(#[0-9a-fA-F]{3,8}|(?:rgb|hsl)a?\([^()"'`]*\))\1/g, (all, q, tok, at) =>
      /(querySelector(All)?|closest|matches|\$)\s*\(\s*$/.test(js.slice(Math.max(0, at - 30), at)) ? all : q + swapToken(tok, "js", visit) + q);
  }
  function swapHtml(html, visit) {
    return html.replace(/(<!--[\s\S]*?-->)|(<style\b[^>]*>)([\s\S]*?)(<\/style>)|(<script\b[^>]*>)([\s\S]*?)(<\/script>)|(<[a-zA-Z](?:"[^"]*"|'[^']*'|[^'">])*>)/gi,
      (all, comment, so, css, sc, jo, js, jc, tag) => {
        if (comment) return all;
        if (so) return so + swapCss(css, visit) + sc;
        if (jo) return jo + swapJs(js, visit) + jc;
        return tag.replace(/(\s)(style|fill|stroke|color|bgcolor|stop-color)(\s*=\s*)(["'])([\s\S]*?)\4/gi, (x, sp, attr, eq, q, val) =>
          sp + attr + eq + q + (attr.toLowerCase() === "style" ? val.split(";").map((d) => swapDecl(d, visit)).join(";") : swapValue(val, attr, visit)) + q);
      });
  }
  const swapFile = (f, visit) => ({ css: swapCss, html: swapHtml, js: swapJs })[kindOf(f.name)](f.text, visit);
  function scan() {
    const found = new Map();
    const visit = (key, prop) => {
      const c = found.get(key) || { key, n: 0, bg: 0 };
      c.n++; if (/background/i.test(prop)) c.bg++;
      found.set(key, c);
    };
    L.files.forEach((f) => swapFile(f, visit));
    return [...found.values()].sort((a, b) => b.n - a.n);
  }

  // ---------- Building the practice copy ----------
  const isLocal = (url) => !/^([a-z]+:)?\/\//i.test(url) && !/^data:/i.test(url);
  const base = (url) => url.split(/[?#]/)[0].split("/").pop();
  const before = (html, tag, add) => { const i = html.toLowerCase().lastIndexOf(tag); return i < 0 ? html + add : html.slice(0, i) + add + html.slice(i); };
  const inHead = (html, add) => /<\/head>/i.test(html) ? before(html, "</head>", add) : html.replace(/^(\s*<!doctype[^>]*>)?/i, (d) => d + add);
  const rules = (list) => list.map((o) => `${o.sel} { ${o.prop}: ${o.value || o.color} !important; }`).join("\n");
  const recolour = (f) => swapFile(f, (k) => L.map[k]);
  // Which of your files does a link inside a page point to?
  function target(page, url) {
    if (!url || !isLocal(url)) return null;
    let path; try { path = decodeURIComponent(new URL(url, "http://app/" + page).pathname.slice(1)); } catch { return null; }
    return file(path) || L.files.find((f) => base(f.name) === base(path)) || null;
  }
  const LINK = /<link\b[^>]*>/gi, SCRIPT = /<script\b([^>]*)>\s*<\/script>/gi;
  const attr = (tag, name) => tag.match(new RegExp(`\\s${name}\\s*=\\s*["']([^"']+)`, "i"))?.[1];
  const referenced = () => new Set(of("html").flatMap((p) => [
    ...(p.text.match(LINK) || []).map((t) => target(p.name, attr(t, "href"))?.name),
    ...(p.text.match(SCRIPT) || []).map((t) => target(p.name, attr(t, "src"))?.name)]));
  // Files no page links to are still applied to every page.
  const loose = (kind) => { const used = referenced(); return of(kind).filter((f) => !used.has(f.name)); };
  // Painted parts: page-specific ones go into that page, general ones into the CSS.
  const pageRules = (name) => rules(L.over.filter((o) => o.page === name));
  const appRules = () => rules(L.over.filter((o) => !o.page));

  // Runs inside the sandboxed preview. It can only talk to Recolora through messages.
  function helper(paint, at, cursor, probes, mode, picked) {
    let on = paint, last = null;
    // ----- Hover editing: each element, and each side of its border, is its own dotted zone -----
    const TEXT_TAGS = /^(h[1-6]|p|a|li|label|span|small|b|strong|em|td|th|summary|blockquote|dt|dd|figcaption|caption|legend|q|cite|code)$/;
    const BOX_TAGS = /^(header|nav|main|section|article|aside|footer|form|table|details|figure|ul|ol)$/;
    const MEDIA_TAGS = /^(img|video|picture|canvas|svg|iframe|audio)$/;
    const NAMES = { header: "Top bar", nav: "Menu", main: "Main area", section: "Section", article: "Card", aside: "Side panel", footer: "Footer", form: "Form", table: "Table", details: "Question box", figure: "Figure", ul: "List", ol: "List", input: "Input box", select: "Dropdown", textarea: "Text area",
      h1: "Heading", h2: "Heading", h3: "Heading", h4: "Heading", h5: "Heading", h6: "Heading", p: "Paragraph", a: "Link", button: "Button", li: "List item", label: "Label", span: "Text", small: "Small text", b: "Bold text", strong: "Bold text", em: "Italic text", td: "Table cell", th: "Table heading", summary: "Question", blockquote: "Quote", div: "Box",
      img: "Image", video: "Video", picture: "Image", canvas: "Canvas", svg: "Icon", iframe: "Embedded page", audio: "Audio" };
    const SIDES = ["top", "right", "bottom", "left"], cap = (s) => s[0].toUpperCase() + s.slice(1);
    const hasText = (el) => [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
    const painted = (cs) => (cs.backgroundColor !== "rgba(0, 0, 0, 0)" && cs.backgroundColor !== "transparent") || parseFloat(cs.borderTopWidth) > 0 || parseFloat(cs.borderLeftWidth) > 0 || cs.boxShadow !== "none";
    const kindOf = (el) => {
      if (!el || el.nodeType !== 1 || el === document.body || el === document.documentElement || el.closest("#pl-edit, #pl-all")) return "";
      const t = el.localName, r = el.getBoundingClientRect();
      if (r.width < 6 || r.height < 6) return "";
      if (MEDIA_TAGS.test(t)) return t === "svg" && el.parentElement?.closest("button, a") ? "" : "media";
      if (t === "button" || (t === "input" && /^(submit|button|reset)$/.test(el.type)) || (t === "a" && /\b(btn|button)/.test(el.className))) return "button";
      if (/^(input|select|textarea)$/.test(t)) return "input";
      if (TEXT_TAGS.test(t) && hasText(el)) return "text";
      if (t === "a") return "text";
      if (BOX_TAGS.test(t)) return "box";
      if (t === "div" || t === "span" || t === "i") { const cs = getComputedStyle(el); if (painted(cs)) return "box"; if (hasText(el)) return "text"; }
      return "";
    };
    const nameOf = (el) => {
      let n = NAMES[el.localName] || el.localName;
      const cls = [...el.classList].find((c) => !/^(active|on|is-|has-)/.test(c));
      if (cls) n += " ." + cls;
      const words = el.getAttribute("alt") || (hasText(el) ? el.textContent.trim().replace(/\s+/g, " ") : "");
      if (words) n += " “" + (words.length > 24 ? words.slice(0, 22) + "…" : words) + "”";
      return n;
    };
    const hex = (c) => { const m = c.match(/[\d.]+/g); if (!m || (m.length > 3 && +m[3] === 0)) return ""; return "#" + m.slice(0, 3).map((v) => Math.round(+v).toString(16).padStart(2, "0")).join("").toUpperCase(); };
    const owner = (node) => { let el = node && node.nodeType === 1 ? node : node?.parentElement; while (el && el !== document.body && !kindOf(el)) el = el.parentElement; return el && el !== document.body ? el : null; };
    // Which zone of the element is under the pointer: one side of its border, or its inside.
    const zoneAt = (el, x, y) => {
      const r = el.getBoundingClientRect(), k = kindOf(el), cs = getComputedStyle(el);
      const d = { top: y - r.top, right: r.right - x, bottom: r.bottom - y, left: x - r.left };
      const side = SIDES.reduce((a, b) => (d[a] <= d[b] ? a : b)), w = parseFloat(cs["border" + cap(side) + "Width"]) || 0;
      const reach = Math.min(Math.max(6, w + 4), Math.min(r.width, r.height) / 4);
      if (d[side] <= reach && (k !== "text" || w > 0)) return "border-" + side;
      return { text: "text", button: "fill", input: "fill", media: "media", box: "background" }[k] || "background";
    };
    const zoneName = (el, zone) => {
      const k = kindOf(el), N = NAMES[el.localName] || "Element";
      if (zone.startsWith("border-")) return cap(zone.slice(7)) + " border";
      return { text: /^h\d$/.test(el.localName) ? "Heading colour" : el.localName === "p" ? "Paragraph colour" : el.localName === "a" ? "Link colour" : "Text colour",
        fill: k === "button" ? "Button colour" : "Field background", media: N + " border", background: "Background" }[zone] || zone;
    };
    // The editing layer: hover outline, chosen outline, border side marks and a small label.
    const ui = document.createElement("div"); ui.id = "pl-edit"; ui.style.cssText = "position:fixed;inset:0;pointer-events:none;z-index:2147483646";
    const mk = () => { const d = document.createElement("div"); d.style.cssText = "position:fixed;box-sizing:border-box;pointer-events:none;display:none"; ui.append(d); return d; };
    const hoverBox = mk(), hoverEdge = mk(), selBox = mk(), selEdge = mk(), tip = mk();
    tip.style.cssText += ";background:#1F1C18;color:#fff;font:600 11px/1.2 system-ui,sans-serif;padding:5px 8px;border-radius:6px;white-space:nowrap;box-shadow:0 4px 12px rgba(0,0,0,.25)";
    const COL = { box: "166,124,48", text: "59,107,219", media: "124,58,237", button: "13,148,136", input: "13,148,136" };
    const place = (d, r) => { d.style.display = "block"; d.style.left = r.left + "px"; d.style.top = r.top + "px"; d.style.width = r.width + "px"; d.style.height = r.height + "px"; };
    const edge = (d, r, side, colour) => {
      const t = 6, across = side === "top" || side === "bottom";
      place(d, { left: side === "right" ? r.right - t : r.left, top: side === "bottom" ? r.bottom - t : r.top, width: across ? r.width : t, height: across ? t : r.height });
      d.style.border = "none"; d.style.borderRadius = "3px"; d.style.background = `repeating-linear-gradient(${across ? 90 : 0}deg, ${colour} 0 7px, transparent 7px 11px)`;
    };
    const show = (el, zone, boxD, edgeD, strong) => {
      const k = kindOf(el) || "box", r = el.getBoundingClientRect();
      place(boxD, r); boxD.style.borderRadius = "4px";
      boxD.style.border = strong ? "2.5px solid #1F1C18" : (k === "text" ? "1.5px dotted" : "1.5px dashed") + ` rgba(${COL[k]},.95)`;
      boxD.style.boxShadow = strong ? "0 0 0 4px rgba(255,255,255,.8)" : "none";
      if (zone && zone.startsWith("border-")) edge(edgeD, r, zone.slice(7), strong ? "#E8590C" : "#F59F00"); else edgeD.style.display = "none";
    };
    const hideHover = () => { hoverBox.style.display = hoverEdge.style.display = tip.style.display = "none"; };
    const tipAt = (text, x, y) => { tip.textContent = text; tip.style.display = "block"; tip.style.left = Math.max(4, Math.min(innerWidth - tip.offsetWidth - 6, x + 14)) + "px"; tip.style.top = (y > 40 ? y - 32 : y + 18) + "px"; };
    let chosen = picked && picked.sel ? picked : null;
    const drawChosen = () => { const el = chosen && mode !== "off" ? document.querySelector(chosen.sel) : null; if (el) show(el, chosen.zone, selBox, selEdge, true); else selBox.style.display = selEdge.style.display = "none"; };
    const track = (x, y, dragging) => {
      if (mode === "off") return hideHover();
      const under = document.elementFromPoint(x, y), sec = secOf(under), now = chosenEl();
      if (sec && !dragging && !(now && (now === sec || sec.contains(now)))) { show(sec, "", hoverBox, hoverEdge, false); return tipAt((secLabel.get(sec) || "Section") + " · click to select", x, y); }
      const el = owner(under); if (!el) return hideHover();
      const zone = zoneAt(el, x, y); show(el, zone, hoverBox, hoverEdge, false);
      tipAt((dragging ? "Drop to colour → " : "") + nameOf(el) + " · " + zoneName(el, zone), x, y);
    };
    // "Show all boxes": every editable element outlined at once.
    const drawAll = () => {
      document.getElementById("pl-all")?.remove(); if (mode !== "all") return;
      const layer = document.createElement("div"); layer.id = "pl-all"; layer.style.cssText = "position:absolute;left:0;top:0;width:0;height:0;pointer-events:none;z-index:2147483645";
      document.body.querySelectorAll("*").forEach((el) => {
        const k = kindOf(el); if (!k) return;
        const r = el.getBoundingClientRect(), d = document.createElement("div");
        d.style.cssText = `position:absolute;left:${r.left + scrollX}px;top:${r.top + scrollY}px;width:${r.width}px;height:${r.height}px;box-sizing:border-box;border-radius:4px;border:${k === "text" ? "1px dotted" : "1.5px dashed"} rgba(${COL[k]},.8)`;
        layer.append(d);
      });
      document.body.append(layer);
    };
    const entry = (x) => {
      const cs = getComputedStyle(x), q = (s) => !!x.querySelector(s);
      return { sel: sel(x), kind: x === document.body ? "box" : kindOf(x), tag: x.localName, name: x === document.body ? "Whole page" : nameOf(x), color: hex(cs.color), bg: hex(cs.backgroundColor),
        sides: SIDES.map((s) => (parseFloat(cs["border" + cap(s) + "Width"]) > 0 ? hex(cs["border" + cap(s) + "Color"]) || "#000000" : "")),
        has: { h: q("h1,h2,h3,h4,h5,h6"), p: q("p"), btn: q("button,.btn,input[type=submit]"), a: q("a"), media: q("img,video") } };
    };
    const chainOf = (el) => { const out = []; for (let x = el; x && x !== document.documentElement; x = x.parentElement) if (x === document.body || kindOf(x)) out.push(entry(x)); return out; };
    let timer = 0;
    addEventListener("resize", () => { clearTimeout(timer); timer = setTimeout(() => { drawChosen(); drawAll(); }, 120); });
    addEventListener("scroll", drawChosen, true);
    let moveAt = null; addEventListener("mousemove", (e) => { const first = !moveAt; moveAt = [e.clientX, e.clientY]; if (first) requestAnimationFrame(() => { const [x, y] = moveAt; moveAt = null; track(x, y); }); }, true);
    document.addEventListener("mouseleave", hideHover);
    addEventListener("message", (e) => {
      if (e.source !== parent || !e.data) return;
      if (e.data.pl === "boxes") { mode = e.data.mode; hideHover(); drawChosen(); drawAll(); }
      if (e.data.pl === "choose") { chosen = e.data.sel ? { sel: e.data.sel, zone: e.data.zone || "" } : null; drawChosen(); }
    });
    const pointer = document.createElement("style");
    const point = (c) => { pointer.textContent = on && c ? "*{cursor:" + c + " !important}" : ""; if (!pointer.isConnected) document.documentElement.append(pointer); };
    point(cursor);
    // Tell Recolora which parts this page has, for "Paint a part".
    const parts = () => {
      const list = [["Page background", "body"]];
      [["Top bar", "header, nav"], ["Headings", "h1, h2, h3, h4, h5, h6"], ["Paragraph text", "p, li"], ["Links", "a"], ["Buttons", "button, input[type=submit], input[type=button]"],
        ["Input boxes", "input, select, textarea"], ["Sections", "main, section"], ["Cards", "article, [class*=card]"], ["Side panel", "aside"], ["Tables", "table, th, td"], ["Footer", "footer"]]
        .forEach((p) => { if (document.querySelector(p[1])) list.push(p); });
      const count = new Map();
      document.body.querySelectorAll("[class]").forEach((el) => el.classList.forEach((c) => count.set(c, (count.get(c) || 0) + 1)));
      [...count].sort((a, b) => b[1] - a[1]).slice(0, 40).forEach(([c, n]) => list.push(["." + c + " (" + n + ")", "." + CSS.escape(c)]));
      const found = probes.filter(([, q]) => { try { return [...document.querySelectorAll(q)].some((el) => el === document.body || el.getClientRects().length); } catch { return false; } }).map(([id]) => id);
      parent.postMessage({ pl: "parts", list, found }, "*");
      sections();
    };
    // The big blocks of the page, top to bottom: bar, hero, each section, footer. Falls back to the page's top-level blocks.
    let secEls = []; const secLabel = new Map();
    const sections = () => {
      const seen = new Set(), out = [];
      const label = (el, i) => {
        const t = el.localName, h = el.querySelector("h1,h2,h3,h4"), cls = (typeof el.className === "string" && el.className.split(/\s+/)[0] || "").replace(/[-_]+/g, " ").trim();
        const words = ((h && h.textContent) || (t === "header" || t === "nav" || t === "footer" ? "" : cls) || "").replace(/\s+/g, " ").trim().slice(0, 34);
        const base = { header: "Top bar", nav: "Menu", footer: "Footer", aside: "Side panel", main: "Main area", form: "Form" }[t] || (i === 0 ? "Top section" : "Section");
        return words ? base + " · " + words : base;
      };
      const add = (el) => { if (!el || seen.has(el) || el === document.body || el.closest("#pl-edit, #pl-all") || !el.getClientRects().length) return; const r = el.getBoundingClientRect(); if (r.height < 24 || r.width < 120) return; seen.add(el); out.push(el); };
      let pool = [...document.body.querySelectorAll("header, nav, section, aside, footer, form, main > *")];
      if (pool.length < 3) { let root = document.body; while (root.children.length === 1 && root.firstElementChild.children.length) root = root.firstElementChild; pool = [...root.children]; }
      pool = pool.filter((el) => !pool.some((o) => o !== el && el.contains(o) && /^(main|div)$/.test(el.localName) && !/^(header|nav|section|footer|aside)$/.test(el.localName)));
      pool.forEach(add);
      out.sort((a, b) => a.getBoundingClientRect().top + scrollY - (b.getBoundingClientRect().top + scrollY));
      secEls = out.slice(0, 40);
      secEls.forEach((el, i) => secLabel.set(el, label(el, i)));
      parent.postMessage({ pl: "sections", list: out.slice(0, 40).map((el, i) => ({ label: label(el, i), sel: sel(el), bg: hex(getComputedStyle(el).backgroundColor) })) }, "*");
    };
    // Two steps: the first click takes the whole section, a click inside a chosen section takes one thing in it.
    const secOf = (el) => (el ? secEls.find((x) => x === el || x.contains(el)) || null : null);
    const chosenEl = () => { try { return chosen ? document.querySelector(chosen.sel) : null; } catch { return null; } };
    const KIND_WORD = { text: "Text", button: "Button", input: "Field", media: "Picture", box: "Box" };
    const insideOf = (sec) => {
      if (!sec) return [];
      const seen = new Set(), out = [];
      sec.querySelectorAll("*").forEach((x) => {
        if (out.length >= 48 || x === sec) return; const k = kindOf(x); if (!k) return;
        if (k === "text" && x.parentElement && kindOf(x.parentElement) === "text" && x.parentElement !== sec) return;
        const key = x.localName + "|" + (x.className || "") + "|" + (x.textContent || "").trim().slice(0, 20); if (seen.has(key)) return; seen.add(key);
        out.push({ sel: sel(x), name: nameOf(x).replace(/ \.[\w-]+(?= “)/, ""), kind: k, word: KIND_WORD[k] || "Box" });
      });
      return out;
    };
    const choose = (el, zone, scroll) => {
      if (!el) return;
      if (scroll) scrollTo({ top: Math.max(0, el.getBoundingClientRect().top + scrollY - 12), behavior: "smooth" });
      chosen = { sel: sel(el), zone: zone || "" }; drawChosen();
      const sec = secOf(el) || el;
      parent.postMessage({ pl: "box", chain: chainOf(el), zone: zone || "", section: sel(sec), sectionName: sec === el ? "" : (secLabel.get(sec) || nameOf(sec)), inside: insideOf(sec) }, "*");
    };
    addEventListener("message", (e) => {
      if (e.source !== parent || !e.data) return;
      if (e.data.pl === "peek") { let el = null; try { el = e.data.sel && document.querySelector(e.data.sel); } catch {} if (el) { show(el, "", hoverBox, hoverEdge, false); tip.style.display = "none"; } else hideHover(); return; }
      if (e.data.pl !== "section") return;
      let el = null; try { el = document.querySelector(e.data.sel); } catch {} if (!el) return;
      choose(el, "", true);
    });
    const sel = (el) => {
      const path = [];
      while (el && el.nodeType === 1 && el !== document.body && el !== document.documentElement) {
        if (el.id) { path.unshift("#" + CSS.escape(el.id)); return path.join(" > "); }
        let n = 1, s = el; while ((s = s.previousElementSibling)) if (s.localName === el.localName) n++;
        path.unshift(CSS.escape(el.localName) + ":nth-of-type(" + n + ")"); el = el.parentElement;
      }
      return ["body", ...path].join(" > ");
    };
    const clear = () => { if (last) { last.style.outline = last.dataset.plOutline || ""; delete last.dataset.plOutline; } last = null; };
    addEventListener("message", (e) => { if (e.source === parent && e.data && e.data.pl === "paint") { on = e.data.on; if (!on) clear(); point(e.data.cursor); } });
    addEventListener("mouseover", (e) => { if (!on) return; clear(); last = e.target; last.dataset.plOutline = last.style.outline; last.style.outline = "2px dashed #8A6A2F"; }, true);
    addEventListener("click", (e) => {
      if (mode !== "off" && !(e.ctrlKey || e.metaKey)) {
        e.preventDefault(); e.stopImmediatePropagation();
        const el = owner(document.elementFromPoint(e.clientX, e.clientY)), sec = secOf(el || document.elementFromPoint(e.clientX, e.clientY));
        const now = chosenEl(), inChosen = now && sec && (now === sec || sec.contains(now));
        if (sec && !inChosen) return choose(sec, "", false);
        if (!el) return;
        return choose(el, zoneAt(el, e.clientX, e.clientY), false);
      }
      if (on) { e.preventDefault(); e.stopImmediatePropagation(); clear(); parent.postMessage({ pl: "pick", sel: sel(e.target) }, "*"); return; }
      const a = e.target.closest && e.target.closest("a[href]"); if (!a) return;
      const href = a.getAttribute("href"); if (/^javascript:/i.test(href)) return;
      e.preventDefault();
      if (href[0] === "#") { const t = href.length > 1 && document.getElementById(href.slice(1)); if (t) t.scrollIntoView(); }
      else parent.postMessage({ pl: "nav", href }, "*");
    }, true);
    // A colour dragged from Recolora and dropped on the page.
    addEventListener("dragover", (e) => { e.preventDefault(); track(e.clientX, e.clientY, true); }, true);
    addEventListener("dragleave", (e) => { if (!e.relatedTarget) hideHover(); }, true);
    addEventListener("drop", (e) => {
      e.preventDefault(); hideHover(); const c = e.dataTransfer.getData("text/plain"); if (!/^#[0-9a-f]{6}$/i.test(c)) return;
      if (mode === "off") return parent.postMessage({ pl: "drop", sel: sel(e.target), color: c }, "*");
      const el = owner(document.elementFromPoint(e.clientX, e.clientY)) || document.body, zone = el === document.body ? "background" : zoneAt(el, e.clientX, e.clientY);
      chosen = { sel: sel(el), zone }; drawChosen(); parent.postMessage({ pl: "boxdrop", chain: chainOf(el), zone, color: c }, "*");
    }, true);
    addEventListener("scroll", () => parent.postMessage({ pl: "scroll", x: scrollX, y: scrollY }, "*"));
    addEventListener("load", () => { document.documentElement.append(ui); scrollTo(at[0], at[1]); parts(); drawChosen(); drawAll(); setTimeout(() => { parts(); drawChosen(); drawAll(); }, 800);
      // An app that draws itself with JavaScript from its own server shows nothing here: say so.
      setTimeout(() => { const t = (document.body.innerText || "").replace(/\s+/g, "").length; parent.postMessage({ pl: "blank", blank: t < 20 && !document.querySelector("img, video, canvas, svg, input, button") }, "*"); }, 2500); });
  }
  function previewDoc(page, original = showOriginal, live = true) {
    const text = (f) => original ? f.text : recolour(f);
  // ES modules (import/export) can't load sibling files from inside the preview, so each file gets an import-map entry and its imports point at it.
  const IS_MODULE = /(^|[\n;}])\s*(import\s*[\w{*'"]|export\s+(default|const|let|var|function|class|async|\{|\*))/;
  function moduleKit(text) {
    const ROOT = "http://app/";
    const resolve = (from, spec) => {
      if (!/^\.{0,2}\//.test(spec)) return null;
      let path; try { path = decodeURIComponent(new URL(spec, ROOT + from).pathname.slice(1)); } catch { return null; }
      const hit = [path, path + ".js", path + ".mjs", path + "/index.js"].map((n) => file(n)).find(Boolean) || L.files.find((f) => base(f.name) === base(path));
      return hit || null;
    };
    const rewrite = (from, code) => code.replace(/(\bfrom\s*|\bimport\s*\(?\s*|^\s*import\s+)(["'])([^"'\n]+)\2/gm, (m, pre, q, spec) => { const f = resolve(from, spec); return f ? `${pre}${q}${ROOT}${f.name}${q}` : m; });
    const imports = {};
    of("js").forEach((f) => { if (IS_MODULE.test(f.text)) imports[ROOT + f.name] = "data:text/javascript;charset=utf-8," + encodeURIComponent(rewrite(f.name, text(f))); });
    return { imports, rewrite, ROOT };
  }
    const style = (css) => `<style>\n${css.replace(/<\/style/gi, "<\\/style")}\n</style>`;
    const script = (code, type = "") => `<script${type}>\n${code.replace(/<\/script/gi, "<\\/script")}\n<\/script>`;
    const asModule = (tag) => /type\s*=\s*["']module/i.test(tag) ? ' type="module"' : "";
    const later = [], kit = moduleKit(text);
    let h = page ? text(page) : "<body></body>";
    h = h.replace(LINK, (t) => { const f = /stylesheet/i.test(t) && target(page?.name || "", attr(t, "href")); return f ? style(text(f)) : t; });
    h = h.replace(SCRIPT, (t) => {
      const f = target(page?.name || "", attr(t, "src")); if (!f) return t;
      // Deferred and module scripts run after the page is built, so move them to the end.
      const mod = asModule(t) || (IS_MODULE.test(f.text) ? ' type="module"' : "");
      if (mod) { later.push(script(kit.rewrite(f.name, text(f)), mod)); return ""; }
      if (/\s(defer)/i.test(t)) { later.push(script(text(f))); return ""; }
      return script(text(f));
    });
    h = inHead(h, (Object.keys(kit.imports).length ? `<script type="importmap">${JSON.stringify({ imports: kit.imports })}<\/script>` : "") + loose("css").map((f) => style(text(f))).join(""));
    if (!original) {
      const extra = [appRules(), pageRules(page?.name)].filter(Boolean).join("\n"); if (extra) h = before(h, "</body>", style(extra));
      const font = window.Fonts?.pageCss(); if (font) h = before(h, "</body>", style(font.load + "\n" + font.rule));
    }
    return before(h, "</body>", later.join("") + loose("js").map((f) => IS_MODULE.test(f.text) ? script(kit.rewrite(f.name, text(f)), ' type="module"') : script(text(f))).join("") + (live ? script(`(${helper})(${painting}, ${JSON.stringify(scroll)}, ${JSON.stringify(bucketCursor())}, ${JSON.stringify(window.Dock?.probes() || [])}, ${JSON.stringify(boxMode())}, ${JSON.stringify(boxChain[boxAt] ? { sel: boxChain[boxAt].sel, zone: boxAt ? "" : boxZone } : null)})`) : ""));
  }
  // Files picked one by one lose their folders. Point the page's links at where each file really is in the download.
  function relink(page, html) {
    const fix = (name) => (tag) => {
      const url = attr(tag, name), found = target(page.name, url); if (!found) return tag;
      let path; try { path = decodeURIComponent(new URL(url, "http://app/" + page.name).pathname.slice(1)); } catch { return tag; }
      if (path === found.name) return tag;
      const from = page.name.split("/").slice(0, -1), to = found.name.split("/");
      while (from.length && to.length > 1 && from[0] === to[0]) { from.shift(); to.shift(); }
      return tag.replace(url, () => "../".repeat(from.length) + to.join("/"));
    };
    return html.replace(LINK, fix("href")).replace(/<script\b[^>]*>/gi, fix("src")).replace(/<a\b[^>]*>/gi, fix("href"));
  }
  // Files as downloaded: your own names and folders, with the new colours.
  function outputs() {
    const css = loose("css"), js = loose("js"), general = appRules(), font = window.Fonts?.pageCss(), out = [];
    const lastCss = of("css").at(-1)?.name, newCss = general && !lastCss && !of("html").length ? "palette-paint.css" : null;
    L.files.forEach((f) => {
      let t = recolour(f);
      const kind = kindOf(f.name);
      if (kind === "html") {
        t = relink(f, t);
        const up = "../".repeat(f.name.split("/").length - 1);
        const add = [...css.map((c) => c.name), ...(newCss ? [newCss] : [])].map((n) => `<link rel="stylesheet" href="${esc(up + n)}">\n`).join("");
        if (add) t = inHead(t, add);
        const painted = [lastCss ? "" : general, pageRules(f.name)].filter(Boolean).join("\n");
        if (painted) t = before(t, "</body>", `<style>\n/* Painted in Recolora */\n${painted}\n</style>\n`);
        if (font && !lastCss) t = before(t, "</body>", `<style>\n${font.load}\n${font.rule}\n</style>\n`);
        if (js.length) t = before(t, "</body>", js.map((s) => `<script src="${esc(up + s.name)}"><\/script>\n`).join(""));
      }
      if (f.name === lastCss && general) t += `\n\n/* Painted in Recolora */\n${general}\n`;
      if (f.name === lastCss && font) {
        // @import only works at the top of a stylesheet (after @charset, if there is one).
        const charset = t.match(/^\s*@charset[^;]*;/i)?.[0] || "";
        t = charset + (charset ? "\n" : "") + (font.own ? "" : font.load + "\n") + t.slice(charset.length) + `\n\n/* Font added in Recolora */\n${font.own ? font.load + "\n" : ""}${font.rule}\n`;
      }
      out.push([f.name, t]);
    });
    if (newCss) out.push([newCss, general + "\n"]);
    return out;
  }
  const myColours = () => [...new Set([...scan().map((c) => L.map[c.key] || c.key), ...L.over.map((o) => o.color)])];
  const coloursCss = () => `:root {\n${myColours().map((c, i) => `  --colour-${i + 1}: ${c};`).join("\n")}\n}\n`;

  // ---------- UI ----------
  let frame = $("lab-frame");
  // Too large for the browser to remember: it still works, but say so once instead of losing it silently.
  let warned = false;
  const save = () => {
    if (store.set("pl3-lab", L)) { warned = false; return; }
    if (!warned) { warned = true; setTimeout(() => toast("These files are too large to remember after a reload. Download your work before closing.", 5000), 1700); }
  };
  function remember() { history.push(JSON.stringify({ map: L.map, over: L.over })); if (history.length > 60) history.shift(); }
  function refresh() { save(); renderBar(); renderPreview(); renderColourList(); renderEditor(); syncPaintUi(); }
  function renderBar() {
    const has = !!L.files.length;
    ["lab-zip", "lab-apply", "lab-copy-colours", "lab-dl-colours", "lab-paint", "lab-all"].forEach((id) => { $(id).disabled = !has; });
    $("lab-reset").disabled = !Object.keys(L.map).length && !L.over.length;
    document.querySelectorAll("[data-dlk]").forEach((b) => {
      const n = of(b.dataset.dlk).length; b.disabled = !n;
      b.textContent = `⤓ ${b.dataset.dlk.toUpperCase()}${n > 1 ? ` (${n})` : ""}`;
    });
    const box = $("lab-pal"); box.innerHTML = "";
    [...new Set(Object.values(S.cur.roles))].forEach((c) => box.append(colourButton(c, "mini", c.slice(1))));
    const tabs = $("lab-pages"); tabs.innerHTML = "";
    of("html").forEach((p) => {
      const b = document.createElement("button"); b.className = "chip"; b.textContent = p.name;
      b.setAttribute("aria-pressed", !allPages && p === current());
      b.onclick = () => openPage(p.name);
      tabs.append(b);
    });
  }
  function openPage(name) { boxChain = []; boxAt = 0; L.page = name; allPages = false; scroll = [0, 0]; save(); renderBar(); renderPreview(); }
  function renderPreview() {
    const has = !!L.files.length;
    $("lab-empty").hidden = has && !L.sample; $("lab-empty").classList.toggle("over-sample", !!L.sample); window.RColors?.sync(); $("rcolors") && ($("rcolors").hidden = !has);
    $("lab-all").setAttribute("aria-pressed", allPages);
    $("lab-wrap").hidden = allPages; const grid = $("lab-grid"); grid.hidden = !allPages; grid.innerHTML = "";
    // A fresh iframe each time, so redrawing the preview does not fill the browser's Back history.
    pageSections = []; if ($("lab-blank")) $("lab-blank").hidden = true; const next = frame.cloneNode(); next.srcdoc = has && !allPages ? previewDoc(current()) : "";
    frame.replaceWith(next); frame = next;
    if (allPages) of("html").forEach((p) => {
      const card = document.createElement("button"); card.className = "shot"; card.title = `Open ${p.name}`;
      const view = document.createElement("iframe"); view.setAttribute("sandbox", ""); view.tabIndex = -1; view.title = p.name; view.srcdoc = previewDoc(p, showOriginal, false);
      const holder = document.createElement("span"); holder.append(view);
      card.append(holder, Object.assign(document.createElement("b"), { textContent: p.name }));
      card.onclick = () => openPage(p.name);
      grid.append(card);
    });
    $("lab-edited").setAttribute("aria-pressed", !showOriginal); $("lab-original").setAttribute("aria-pressed", showOriginal);
  }
  let colourLimit = 60;
  $("lab-colour-box").addEventListener("toggle", () => { if ($("lab-colour-box").open && $("lab-colour-box").dataset.stale) renderColourList(); });
  function renderColourList() {
    const box = $("lab-colours"), fold = $("lab-colour-box");
    fold.hidden = !L.files.length;
    // Building one row per colour is slow on big apps: only do it while the list is open, and a page at a time.
    if (!fold.open) { box.innerHTML = ""; $("lab-count").textContent = L.files.length ? scan().length : ""; fold.dataset.stale = "1"; return; }
    delete fold.dataset.stale;
    const all = scan(), list = all.slice(0, colourLimit); box.innerHTML = "";
    $("lab-count").textContent = all.length;
    if (!list.length) box.append(note("No colours are written in these files. Apply a palette, or paint parts of the page."));
    const set = (key, hex) => { remember(); if (!hex || hex === key) delete L.map[key]; else L.map[key] = hex.toUpperCase(); showOriginal = false; refresh(); };
    list.forEach((c) => {
      const now = L.map[c.key] || c.key, row = document.createElement("div");
      row.className = "fc" + (L.map[c.key] ? " changed" : "");
      row.innerHTML = `<i style="background:${c.key}" title="Original ${c.key}"></i><span>→</span><input type="color" value="${now.toLowerCase()}" aria-label="New colour for ${c.key}">
        <code>${now}<small>was ${c.key}</small></code><button class="mini-btn" data-a="b" title="Use bucket colour" ${S.bucket ? "" : "disabled"}>🪣</button><button class="mini-btn" data-a="c">Copy</button>`;
      row.querySelector("input").onchange = (e) => set(c.key, e.target.value.toUpperCase());
      row.querySelector('[data-a="b"]').onclick = () => set(c.key, S.bucket);
      row.querySelector('[data-a="c"]').onclick = () => copy(now, `Copied ${now}`);
      box.append(row);
    });
    if (all.length > list.length) { const more = document.createElement("button"); more.className = "mini-btn"; more.type = "button"; more.textContent = `Show ${Math.min(60, all.length - list.length)} more of ${all.length - list.length}`;
      more.onclick = () => { colourLimit += 60; renderColourList(); }; box.append(more); }
    const ov = $("lab-overrides"); ov.innerHTML = ""; ov.className = "ov";
    if (L.over.length) ov.append(Object.assign(document.createElement("span"), { className: "note", textContent: "Painted parts (click to remove):" }));
    L.over.forEach((o, i) => {
      const b = document.createElement("button"); b.className = "mini"; b.style.background = o.color; b.style.color = onColor(o.color);
      b.textContent = `${o.page ? o.page + ": " : ""}${o.fid ? o.prop + " · " : ""}${o.sel.split(" > ").pop()} ✕`;
      b.onclick = () => { remember(); L.over.splice(i, 1); refresh(); };
      ov.append(b);
    });
  }
  function renderEditor() {
    const sel = $("lab-file");
    if (!editing.startsWith("+") && !file(editing)) editing = current()?.name || L.files[0]?.name || "+html";
    sel.innerHTML = L.files.map((f) => `<option value="${esc(f.name)}">${esc(f.name)}</option>`).join("") + KINDS.map((k) => `<option value="+${k}">+ New ${k.toUpperCase()} file</option>`).join("");
    sel.value = editing;
    $("lab-code").value = file(editing)?.text || "";
    ["lab-dl-file", "lab-remove", "lab-copy-code"].forEach((id) => { $(id).disabled = !file(editing); });
  }

  // ---------- Adding files ----------
  const reset = () => { L.map = {}; L.over = []; history.length = 0; scroll = [0, 0]; showOriginal = false; };
  // New files replace the old files of the same kind; the other kinds stay.
  function add(list, replaceAll = false) {
    if (L.sample) { replaceAll = true; L.sample = false; }
    // Files with the same name are replaced; the rest of your app stays, with the colours you already chose.
    const names = new Set(list.map((f) => f.name));
    L.files = (replaceAll ? [] : L.files.filter((f) => !names.has(f.name))).concat(list);
    if (!file(L.page)) L.page = "";
    editing = ""; allPages = false; if (replaceAll) reset(); refresh();
  }
  // A folder import keeps only what the browser runs: the front end's HTML, CSS and JS. Server code, tests, tooling and dependencies stay out.
  const SKIP_DIR = /(^|\/)(node_modules|\.[^/]+|coverage|tests?|__tests__|e2e|cypress|migrations|seeds?|server|backend|functions)\//i;
  const SKIP_FILE = /(\.(test|spec|stories)\.[mc]?[jt]sx?$|\.config\.[mc]?[jt]s$|(^|\/)(server|app|index|main|worker)\.(server|node)\.js$|(^|\/)(gulpfile|gruntfile|webpack|rollup|vite|babel|jest|eslint|postcss|tailwind)[^/]*\.[mc]?js$|\.min\.(js|css)$)/i;
  const SERVER_CODE = /\brequire\(\s*['"](express|fs|path|http|https|os|child_process|mongoose|sequelize|pg|mysql2?|dotenv|cors|body-parser|jsonwebtoken|bcrypt\w*|multer|nodemailer|socket\.io|koa|fastify)['"]|from\s+['"](express|fs|path|http|node:[\w/]+|mongoose|dotenv|cors|fastify|koa)['"]|\.listen\(\s*(process\.env|\d{3,5})|process\.env\.|__dirname/;
  const BROWSER_CODE = /\b(document|window|navigator|localStorage|sessionStorage|addEventListener|customElements|getElementById|querySelector|requestAnimationFrame|createRoot|ReactDOM|alpine|Vue|petite-vue)\b/;
  // Plain helper modules (only import/export, no document/window) are kept too, because the page imports them.
  const ESM_FILE = /(^|[\n;}])\s*(import\s*[\w{*'"]|export\s+(default|const|let|var|function|class|async|\{|\*))/;
  const isFrontEnd = (name, text) => kindOf(name) !== "js" || (!SERVER_CODE.test(text) && (BROWSER_CODE.test(text) || ESM_FILE.test(text)));
  async function importCode(files, folder = false) {
    const list = []; let skipped = 0, size = 0, left = 0;
    let picked = [...files].map((f) => { let name = f.webkitRelativePath || f.name; if (folder) name = name.split("/").slice(1).join("/") || f.name; return { f, name }; });
    // The site may live in a sub-folder (public/, dist/, client/): use the folder that holds the shallowest index.html as the root.
    let root = "", buildNeeded = false;
    if (folder) {
      const pages = picked.filter((x) => /(^|\/)index\.html?$/i.test(x.name) && !SKIP_DIR.test(x.name));
      pages.sort((a, b) => a.name.split("/").length - b.name.split("/").length);
      // A Vite/React source index.html only points at /src/main.jsx and is empty until built; a built folder (dist, build, out) is the real site.
      const BUILT = /(^|\/)(dist|build|out|web-dist|_site|public_html|www)\/(?:[^/]+\/)?index\.html?$/i;
      const devEntry = async (x) => /<script[^>]+type=["']module["'][^>]+src=["'][^"']*\.(jsx|tsx|ts)["']|<script[^>]+src=["']\/?src\/(main|index)\.[jt]sx?["']|%PUBLIC_URL%/i.test(await x.f.text());
      let best = pages[0];
      if (best && await devEntry(best)) {
        const built = pages.find((x) => BUILT.test(x.name));
        if (built) best = built;
        else { buildNeeded = true; }
      }
      if (best) root = best.name.replace(/index\.html?$/i, "");
      if (root) picked = picked.filter((x) => x.name.startsWith(root)).map((x) => ({ f: x.f, name: x.name.slice(root.length) }));
    }
    for (const { f, name } of picked) {
      if (!kindOf(name)) continue;
      if (folder && (SKIP_DIR.test(name) || SKIP_FILE.test(name))) { left++; continue; }
      if (f.size > 2e6 || size + f.size > 8e6 || list.length >= 80) { skipped++; continue; }
      const text = await f.text();
      if (folder && !isFrontEnd(name, text)) { left++; continue; }
      size += f.size; list.push({ name, text });
    }
    // React, Next.js, Vue, Svelte, Angular… have no plain HTML page until they are built. Say what to import instead.
    if (folder && (buildNeeded || !list.some((f) => kindOf(f.name) === "html"))) {
      const names = [...files].map((f) => f.webkitRelativePath || f.name);
      const pkg = [...files].find((f) => /(^|\/)package\.json$/.test(f.webkitRelativePath || f.name) && !/node_modules/.test(f.webkitRelativePath || ""));
      const deps = pkg ? await pkg.text().catch(() => "") : "";
      const fw = /"next"/.test(deps) || names.some((n) => /next\.config\./.test(n)) ? "Next.js" : /"nuxt"/.test(deps) ? "Nuxt" : /"@angular\/core"/.test(deps) ? "Angular" : /"svelte"/.test(deps) ? "Svelte" : /"vue"/.test(deps) ? "Vue" : /"react"/.test(deps) || names.some((n) => /\.[jt]sx$/.test(n)) ? "React" : "";
      const out = fw === "Next.js" ? "out" : fw === "Angular" ? "dist/<name>/browser" : "dist";
      return showNoPage(fw
        ? `This is a ${fw} project. It has no HTML page until it is built. In the project folder run <code>npm run build</code>${fw === "Next.js" ? " with <code>output: \"export\"</code> in next.config" : ""}, then import the <b>${out}</b> folder.`
        : "There is no HTML page in this folder. Import the folder that holds your <b>index.html</b>.");
    }
    if (!list.length) return toast("My Page takes code only: HTML, CSS and JS files.");
    list.sort((a, b) => a.name.localeCompare(b.name));
    add(list, folder);
    toast(`${list.length} file${list.length > 1 ? "s" : ""} imported${left ? `, ${left} server/tooling file${left > 1 ? "s" : ""} left out` : ""}${skipped ? `, ${skipped} too large and skipped` : ""}`);
  }
  const input = $("lab-input");
  document.querySelectorAll("[data-imp]").forEach((b) => { b.onclick = () => {
    const k = b.dataset.imp;
    input.webkitdirectory = k === "folder"; input.multiple = true; input.dataset.kind = k;
    input.accept = { html: ".html,.htm", css: ".css", js: ".js,.mjs", all: ".html,.htm,.css,.js,.mjs", folder: "" }[k];
    input.click();
  }; });
  input.onchange = () => { const files = [...input.files]; input.value = ""; if (files.length) importCode(files, input.dataset.kind === "folder"); };

  // ---------- Colouring ----------
  // Map the colours found in your files onto the current palette.
  function applyPalette(quiet) {
    if (!L.files.length) return;
    const r = S.cur.roles, list = scan(); remember(); showOriginal = false;
    if (!list.length) {
      L.over = L.over.filter((o) => o.page).concat([["body", "background", r.bg], ["body", "color", r.text], ["a", "color", r.primary], ["button", "background", r.primary], ["button", "color", onColor(r.primary)]]
        .map(([sel, prop, color]) => ({ page: "", sel, prop, color })));
    } else {
      const L1 = (h) => rgb2hsl(h)[2];
      const isNeutral = (h) => sat(h) < 45 || L1(h) > .93 || L1(h) < .12;
      const neutrals = list.filter((c) => isNeutral(c.key)), vivid = list.filter((c) => !isNeutral(c.key));
      const map = {};
      if (neutrals.length) {
        const ground = neutrals.slice().sort((a, b) => b.bg - a.bg || L1(b.key) - L1(a.key))[0];
        const g = L1(ground.key) > .5 ? Math.max(...neutrals.map((c) => L1(c.key))) : Math.min(...neutrals.map((c) => L1(c.key)));
        const far = Math.max(.001, ...neutrals.map((c) => Math.abs(L1(c.key) - g)));
        neutrals.forEach((c) => {
          const t = Math.abs(L1(c.key) - g) / far;
          map[c.key] = c === ground || (t < .02 && c.bg) ? r.bg : t < .15 ? (c.bg ? r.surface : mix(r.bg, r.text, .12)) : t > .6 ? mix(r.text, r.bg, (1 - t) * .5) : mix(r.bg, r.text, t);
        });
      }
      const slots = [r.primary, r.accent], groups = [];
      const gap = (a, b) => Math.min(Math.abs(a - b), 360 - Math.abs(a - b));
      vivid.forEach((c) => {
        const h = rgb2hsl(c.key)[0];
        let i = groups.findIndex((x) => gap(x.h, h) < 30);
        if (i < 0 && groups.length < slots.length) i = groups.push({ h, l: L1(c.key) }) - 1;
        if (i < 0) i = gap(groups[0].h, h) <= gap(groups[1].h, h) ? 0 : 1;
        const diff = L1(c.key) - groups[i].l;
        map[c.key] = Math.abs(diff) < .04 ? slots[i] : mix(slots[i], diff > 0 ? "#FFFFFF" : "#000000", Math.min(.8, Math.abs(diff) * 1.6));
      });
      L.map = map; L.over = L.over.filter((o) => o.page);
      keepReadable();
    }
    refresh(); if (!quiet) toast(`“${S.cur.name}” applied to your app`);
  }
  // Text and its background, as written in your files: [selector or "", text colour, background colour].
  function pairs() {
    const vars = {}, out = [], blocks = [];
    const first = (v, prop) => { let k; v = v.replace(/var\(\s*(--[\w-]+)[^)]*\)/g, (a, n) => vars[n] || a); swapValue(v, prop, (key) => { k ??= key; }); return k; };
    const decls = (body) => Object.fromEntries(body.split(";").map((d) => d.match(/^\s*([-\w]+)\s*:([\s\S]*)$/)).filter(Boolean).map((m) => [m[1].toLowerCase(), m[2]]));
    const css = (t) => { for (const m of t.replace(/\/\*[\s\S]*?\*\//g, "").matchAll(/([^{}]*)\{([^{}]*)\}/g)) blocks.push([m[1].trim(), decls(m[2])]); };
    L.files.forEach((f) => {
      const k = kindOf(f.name);
      if (k === "css") css(f.text);
      if (k === "html") {
        for (const m of f.text.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)) css(m[1]);
        for (const m of f.text.matchAll(/\sstyle\s*=\s*(["'])([\s\S]*?)\1/gi)) blocks.push(["", decls(m[2])]);
      }
    });
    blocks.forEach(([, d]) => Object.entries(d).forEach(([n, v]) => { if (n.startsWith("--")) vars[n] = v; }));
    let ground;
    blocks.forEach(([sel, d]) => { const bg = d["background-color"] || d.background; if (bg && /^(html|body|:root)\b/i.test(sel)) ground = first(bg, "background") || ground; });
    blocks.forEach(([sel, d]) => {
      if (!d.color || /^@/.test(sel)) return;
      const t = first(d.color, "color"), bg = d["background-color"] || d.background, b = (bg && first(bg, "background")) || ground;
      if (t && b) out.push([sel, t, b]);
    });
    return out;
  }
  // After a palette: text that would vanish into its new background is made readable again.
  function keepReadable() {
    const bgKeys = new Set(scan().filter((c) => c.bg).map((c) => c.key));
    const fixes = new Map();
    pairs().forEach(([sel, t, b]) => {
      const nt = L.map[t] || t, nb = L.map[b] || b;
      if (ratio(nt, nb) >= 4.5) return;
      const good = fixContrast(nt, nb).toUpperCase();
      if (sel && safeSelector(sel)) fixes.set(sel, good);
      else if (!bgKeys.has(t)) L.map[t] = good;
    });
    if (fixes.size) {
      L.over = L.over.filter((o) => !(!o.page && o.prop === "color" && fixes.has(o.sel)));
      fixes.forEach((color, sel) => L.over.push({ page: "", sel, prop: "color", color, label: "Readable text" }));
    }
  }
  let pageParts = [], pageFound = [];
  const safeSelector = (s) => typeof s === "string" && s.length <= 600 && !/[{}<;@]/.test(s);
  // One property of one element. The row's value pattern (like "2px solid {c}") adds a border or shadow that was not there.
  function setBox(row, color) {
    const page = current()?.name || "", b = boxChain[boxAt]; remember();
    L.over = L.over.filter((o) => !(o.page === page && o.sel === row.sel && o.prop === row.prop));
    if (color) L.over.push({ page, sel: row.sel, prop: row.prop, color: color.toUpperCase(), value: row.value ? row.value.replace("{c}", color.toUpperCase()) : undefined, label: `${b ? b.name.replace(/ “.*/, "") + " · " : ""}${row.label}` });
    showOriginal = false; refresh();
  }
  function override(page, sel, prop) {
    remember(); L.over = L.over.filter((o) => !(o.page === page && o.sel === sel && o.prop === prop)); L.over.push({ page, sel, prop, color: S.bucket }); showOriginal = false; refresh();
  }
  addEventListener("message", (e) => {
    if (e.source !== frame.contentWindow || !e.data) return;
    if (e.data.pl === "parts" && Array.isArray(e.data.list)) {
      pageParts = e.data.list.filter((x) => Array.isArray(x) && typeof x[0] === "string" && safeSelector(x[1])).slice(0, 60);
      if (S.page === "lab") fillParts();
      if (Array.isArray(e.data.found)) { const next = e.data.found.filter((x) => typeof x === "string"); if (next.join() !== pageFound.join()) { pageFound = next; window.Dock?.found(); } }
    }
    if ((e.data.pl === "box" || e.data.pl === "boxdrop") && Array.isArray(e.data.chain)) {
      const chain = cleanChain(e.data.chain); if (!chain.length) return;
      boxChain = chain; boxAt = 0; boxZone = ZONE.test(e.data.zone) ? e.data.zone : "";
      boxSection = typeof e.data.section === "string" && safeSelector(e.data.section) ? { sel: e.data.section, name: String(e.data.sectionName || "").slice(0, 60) } : null;
      boxInside = Array.isArray(e.data.inside) ? e.data.inside.filter((x) => x && typeof x.sel === "string" && safeSelector(x.sel)).slice(0, 48).map((x) => ({ sel: x.sel, name: String(x.name || "").slice(0, 70), word: String(x.word || "") })) : [];
      if (e.data.pl === "box") window.Dock?.pickBox(true);
      else if (/^#[0-9a-f]{6}$/i.test(e.data.color)) {
        const row = rowFor(boxRows(chain[0], boxZone), boxZone), c = e.data.color.toUpperCase();
        window.Dock?.pickBox(false); setBucket(c); setBox(row, c); toast(`${row.label}: ${Book.info(c).name} ${c}`);
      }
    }
    if (e.data.pl === "blank") { const n = $("lab-blank"); if (n && n.hidden) n.hidden = !(e.data.blank === true && L.files.length && !allPages); if (n && !n.hidden && !of("html").length) showNoPage("These files have no HTML page, so there is nothing to draw. Import the folder that holds your <b>index.html</b> (for React, Next.js or Vue: the built <b>dist</b> or <b>out</b> folder)."); }
    if (e.data.pl === "sections" && Array.isArray(e.data.list)) {
      pageSections = e.data.list.filter((x) => x && typeof x.label === "string" && safeSelector(x.sel)).map((x) => ({ label: x.label.slice(0, 60), sel: x.sel, bg: isHex(x.bg) ? x.bg : "" }));
      window.Dock?.found();
    }
    if (e.data.pl === "scroll") scroll = [Number(e.data.x) || 0, Number(e.data.y) || 0];
    if (e.data.pl === "nav" && typeof e.data.href === "string") {
      const f = target(current()?.name || "", e.data.href.split(/[?#]/)[0]);
      if (f && kindOf(f.name) === "html") openPage(f.name); else toast("That link goes outside the files you added.");
    }
    if (e.data.pl === "drop" && typeof e.data.sel === "string" && /^#[0-9a-f]{6}$/i.test(e.data.color) && safeSelector(e.data.sel)) { setBucket(e.data.color); override(current()?.name || "", e.data.sel, S.mode === "text" ? "color" : "background"); }
    if (e.data.pl === "pick" && painting && S.bucket && typeof e.data.sel === "string") {
      const sel = e.data.sel, page = current()?.name || "";
      if (safeSelector(sel)) override(page, sel, S.mode === "text" ? "color" : "background");
    }
  });
  function setPaint(on) {
    painting = on; $("lab-paint").setAttribute("aria-pressed", on);
    frame.contentWindow?.postMessage({ pl: "paint", on, cursor: bucketCursor() }, "*");
  }
  function setFull(on) { $("lab-view").classList.toggle("full", on); $("lab-full").setAttribute("aria-pressed", on); $("lab-full").textContent = on ? "✕ Close full screen" : "⛶ Full screen"; }
  $("lab-paint").onclick = () => { if (!painting && !S.bucket) setBucket(S.cur.roles.primary); setPaint(!painting); if (painting) { if (allPages) openPage(current()?.name); toast("Click any part of your page to paint it"); } };
  $("lab-full").onclick = () => setFull(!$("lab-view").classList.contains("full"));
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") setFull(false); });
  addEventListener("hashchange", () => setFull(false));
  $("lab-all").onclick = () => { allPages = !allPages; if (allPages) setPaint(false); renderBar(); renderPreview(); };
  $("lab-edited").onclick = () => { showOriginal = false; renderPreview(); };
  $("lab-original").onclick = () => { showOriginal = true; renderPreview(); };
  document.querySelectorAll("[data-w]").forEach((b) => { b.onclick = () => { frame.style.width = b.dataset.w; document.querySelectorAll("[data-w]").forEach((x) => x.setAttribute("aria-pressed", x === b)); }; });
  $("lab-apply").onclick = () => applyPalette();
  $("lab-reset").onclick = () => { remember(); L.map = {}; L.over = []; refresh(); };
  $("lab-clear").onclick = () => { if (!confirm("Remove the files from this practice page? Your real files are not touched.")) return; Object.assign(L, fresh()); history.length = 0; editing = ""; allPages = false; loadSample(); };
  // The sample app: shown whenever no code of your own is here. Importing your code replaces it.
  function loadSample() { add(window.SAMPLE_APP.map((f) => ({ ...f })), true); L.sample = true; L.page = "index.html"; save(); renderPreview(); }
  $("lab-sample").onclick = () => { if (L.files.length && !L.sample && !confirm("Replace the files here with the sample app?")) return; loadSample(); };
  // ---------- Downloading ----------
  function downloadKind(kind) {
    const list = outputs().filter(([n]) => kindOf(n) === kind);
    if (list.length === 1) download(base(list[0][0]), list[0][1]); else if (list.length) download(`my-${kind}-files.zip`, zip(list));
  }
  document.querySelectorAll("[data-dlk]").forEach((b) => { b.onclick = () => downloadKind(b.dataset.dlk); });
  $("lab-zip").onclick = () => download("my-app-recoloured.zip", zip([...outputs(), ["recolora-colours.css", coloursCss()]]));
  $("lab-copy-colours").onclick = () => { const c = myColours(); copy(c.join("\n"), `${c.length} colours copied`); };
  $("lab-dl-colours").onclick = () => download("my-colours.css", coloursCss());
  // ---------- Code editor ----------
  $("lab-file").onchange = (e) => { editing = e.target.value; renderEditor(); };
  $("lab-save").onclick = () => {
    const text = $("lab-code").value;
    let f = file(editing);
    if (!f) {
      if (!text.trim()) return toast("Paste some code first.");
      const kind = editing.slice(1); let name = DEF[kind], n = 2;
      while (file(name)) name = DEF[kind].replace(".", `-${n++}.`);
      L.files.push(f = { name, text }); editing = name;
    } else f.text = text;
    refresh(); toast(`${f.name} saved in the practice copy`);
  };
  $("lab-copy-code").onclick = () => { const o = outputs().find(([n]) => n === editing); if (o) copy(o[1], "Recoloured code copied"); };
  $("lab-dl-file").onclick = () => { const o = outputs().find(([n]) => n === editing); if (o) download(base(o[0]), o[1]); };
  $("lab-remove").onclick = () => { const gone = editing; L.files = L.files.filter((f) => f.name !== gone); L.over = L.over.filter((o) => o.page !== gone); if (L.page === gone) L.page = ""; editing = ""; refresh(); };

  const blank = Object.assign(document.createElement("div"), { id: "lab-blank", hidden: true, className: "lab-blank" });
  blank.innerHTML = `<b>Nothing to show here</b><p>This app draws itself with JavaScript and needs its own server (like server.js), so the preview stays empty. Recolora can only preview apps that work as plain files. Try a static HTML + CSS version, or the sample.</p><div><button class="btn sm primary" type="button" data-x="clear">Clear and start over</button><button class="btn sm" type="button" data-x="sample">Try the sample</button></div>`;
  blank.querySelector('[data-x="clear"]').onclick = () => $("lab-clear").click();
  blank.querySelector('[data-x="sample"]').onclick = () => $("lab-sample").click();
  $("lab-wrap").append(blank);
  const blankText = blank.innerHTML;
  function showNoPage(html) {
    blank.innerHTML = `<b>No page to show yet</b><p>${html}</p><div><button class="btn sm primary" type="button" data-x="again">⤒ Import another folder</button><button class="btn sm" type="button" data-x="close">Close</button></div>`;
    blank.querySelector('[data-x="again"]').onclick = () => { reset(); document.querySelector('#lab-empty [data-imp="folder"]').click(); };
    blank.querySelector('[data-x="close"]').onclick = () => reset();
    blank.hidden = false;
    function reset() { blank.hidden = true; blank.innerHTML = blankText; blank.querySelector('[data-x="clear"]').onclick = () => $("lab-clear").click(); blank.querySelector('[data-x="sample"]').onclick = () => $("lab-sample").click(); }
  }
  window.Lab = {
    redraw: () => { if (L.files.length) renderPreview(); },
    fontChanged: () => { if (!L.files.length) return; showOriginal = false; renderPreview(); },
    importCode,
    has: (id) => !!L.files.length && pageFound.includes(id),
    snapshot: () => JSON.parse(JSON.stringify({ map: L.map, over: L.over })),
    restore(s) { if (!L.files.length) return; remember(); L.map = { ...s.map }; L.over = s.over.map((o) => ({ ...o })); showOriginal = false; refresh(); },
    counts: () => ({ html: of("html").length, css: of("css").length, js: of("js").length, all: L.files.length }),
    // The colours of your app in their places, so they can trade places.
    positions() {
      const keys = scan().map((c) => c.key);
      return { list: keys.map((k, i) => [`Place ${i + 1} (was ${k})`, L.map[k] || k]),
        apply(colours) { remember(); keys.forEach((k, i) => { if (colours[i] === k) delete L.map[k]; else L.map[k] = colours[i]; }); showOriginal = false; refresh(); } };
    },
    // The open page with its styles and scripts inside, ready to double-click.
    single() { const page = current(); if (page) download(base(page.name).replace(/\.html?$/i, "") + "-recoloured.html", previewDoc(page, false, false), "text/html"); },
    hasFiles: () => !!L.files.length,
    sections: () => (L.files.length ? pageSections : []),
    pickSection(sel) { frame.contentWindow?.postMessage({ pl: "section", sel }, "*"); },
    peek(sel) { frame.contentWindow?.postMessage({ pl: "peek", sel: sel || "" }, "*"); },
    boxSection: () => boxSection,
    boxInside: () => boxInside,
    isSample: () => !!L.sample,
    // ----- Dotted boxes -----
    boxesOn: () => L.boxes !== false,
    boxMode,
    setBoxMode(m) { L.boxes = m === "off" ? false : m === "all" ? "all" : true; save(); if (m === "off") boxChain = []; frame.contentWindow?.postMessage({ pl: "boxes", mode: boxMode() }, "*"); if (m === "off") frame.contentWindow?.postMessage({ pl: "choose", sel: "" }, "*"); },
    showBoxes(on) { window.Lab.setBoxMode(on ? "hover" : "off"); },
    boxZone: () => (boxAt ? "" : boxZone),
    boxRows: (b) => boxRows(b, boxAt ? "" : boxZone),
    setBox: (row, color) => setBox(row, color),
    // Everything painted on this page, newest first, so you can see and remove each change.
    changes: () => L.over.map((o, i) => ({ o, i })).filter(({ o }) => !o.page || o.page === (current()?.name || "")).reverse().map(({ o, i }) => ({ label: o.label || o.fid || o.sel, where: o.page ? "this page" : "whole app", color: o.color,
      remove() { remember(); L.over.splice(i, 1); refresh(); } })),
    box: () => (boxChain[boxAt] && boxChain[boxAt].page === (current()?.name || "") ? boxChain[boxAt] : null),
    boxBigger() { if (boxAt < boxChain.length - 1) boxAt++; frame.contentWindow?.postMessage({ pl: "choose", sel: boxChain[boxAt].sel, zone: boxAt ? "" : boxZone }, "*"); },
    boxSmaller() { if (boxAt > 0) boxAt--; frame.contentWindow?.postMessage({ pl: "choose", sel: boxChain[boxAt].sel, zone: boxAt ? "" : boxZone }, "*"); },
    boxDone() { boxChain = []; boxAt = 0; frame.contentWindow?.postMessage({ pl: "choose", sel: "" }, "*"); },
    // One colour on one box only. "inside" text reaches every word inside the box.
    boxColour(sel, prop) { return L.over.find((o) => o.page === (current()?.name || "") && o.sel === sel && o.prop === prop)?.color; },
    boxSet(sel, prop, color) {
      const page = current()?.name || ""; remember(); L.over = L.over.filter((o) => !(o.page === page && o.sel === sel && o.prop === prop));
      if (color) L.over.push({ page, sel, prop, color: color.toUpperCase() }); showOriginal = false; refresh();
    },
    originals: () => scan().map((c) => c.key),
    current: () => (L.files.length ? myColours() : []),
    featureColour: (id) => L.over.find((o) => o.fid === id)?.color,
    // One feature (text shadow, button border, ...) painted across the whole app.
    setFeature(f, color, value) {
      if (!L.files.length) return toast("Import your code first.");
      remember(); L.over = L.over.filter((o) => o.fid !== f[0]);
      if (color) L.over.push({ page: "", sel: f[2], prop: f[3], color: color.toUpperCase(), value, fid: f[0] });
      showOriginal = false; refresh();
    },
    parts: () => (L.files.length ? pageParts.map(([label, sel]) => [sel, label]) : []),
    // Text-like parts get a text colour; everything else is filled.
    paintPart(sel) {
      if (!safeSelector(sel)) return;
      const textual = /^(h1,|p, li|a$)/.test(sel);
      override(current()?.name || "", sel, S.mode === "text" || textual ? "color" : "background");
      toast("Part painted. Press Undo to take it back.");
    },
    canUndo: () => history.length > 0,
    undo() { const h = history.pop(); if (h) { Object.assign(L, JSON.parse(h)); refresh(); } },
    resetPaint() { remember(); L.map = {}; L.over = []; refresh(); },
    // A single colour chosen anywhere: get ready to paint with it.
    bucketChanged() {
      document.querySelectorAll('.fc [data-a="b"]').forEach((b) => { b.disabled = !S.bucket; });
      if (S.page !== "lab" || !L.files.length) return;
      if (!S.bucket) return setPaint(false);
      if (allPages) openPage(current()?.name);
      setPaint(true);
    },
    // A palette chosen in the side panel: recolour the whole app with it.
    usePalette() { setPaint(false); applyPalette(); renderBar(); },
    enter() { renderBar(); setTimeout(() => { if (S.page === "lab" && !document.body.classList.contains("drawer-open")) window.Dock?.open("paint"); }, 0); },
    paletteChanged() {},
    _test: { swapCss, swapHtml, swapJs, scan, outputs, applyPalette, add, L }
  };
  $("lab-reset").after(Object.assign(document.createElement("span"), { className: "spacer" }), $("lab-sample"), $("lab-clear"));
  // The old three-page "Atelier" sample, saved by an earlier version, is swapped for the new one.
  const oldSample = L.files.length && L.files.every((f) => ["index.html", "shop.html", "about.html", "style.css", "script.js"].includes(f.name)) && /<nav><b>Atelier<\/b>/.test(file("index.html")?.text || "");
  // The sample is only shown when asked for ("Try a sample"); a new visit starts empty, not on the demo.
  // No app of your own yet: show the sample website so there is always something to select and colour.
  if (oldSample || !L.files.length || !of("html").length) loadSample();
  else { if (L.sample && window.SAMPLE_APP) L.files = window.SAMPLE_APP.map((f) => ({ ...f })); refresh(); }
})();
