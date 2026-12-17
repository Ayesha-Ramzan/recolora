"use strict";
// Colour Book: every colour and palette with a name and a catalogue number.
(() => {
  // Reference shades. Each colour is named after the closest one.
  const NAMES = `White FFFFFF|Snow FCFCFC|Porcelain F8F7F5|Alabaster F4F1EA|Pearl F2EFEA|Ivory FBF7EC|Cream FFF6DE|Vanilla F6EBC4|Linen F5EDE0|Oat EADFC8|Parchment F8EDDA|Shell FCEDE6|Rice Paper F7F5E8|Cloud EDEFF2|Frost EDF5F8|Glacier DFF0F4|Mint Cream EEF9F3|Lavender Mist F0EDF9|Blush Milk FCEFF2|Petal White FAF0F8
Silver C9CCD1|Dove B8B5B0|Pebble A8A29A|Ash 9CA3AF|Pewter 8A8D91|Mushroom A99888|Taupe 8B7B6E|Stone D9D3C8|Greige C4BCB0|Fog D6DBE0|Slate 64748B|Steel 475467|Graphite 374151|Charcoal 2E2E32|Onyx 17171A|Ink 111827|Black 050505
Powder Pink F9D5DC|Rose Quartz F4C2C9|Peony EFA8C0|Bubblegum FF8FB1|Flamingo F26C8E|Watermelon F4506A|Raspberry B5205C|Cerise D6336C|Hot Pink FF2E93|Fuchsia C81E96|Magenta A4167F|Mulberry 7E2B66|Plum 5B2A5E|Aubergine 3D1F3F|Wine 6D1027|Burgundy 59171B|Oxblood 4A0F14|Dusty Rose C48A92|Old Rose A35763|Mauve 8E6B7E|Berry 8E1E52
Scarlet E11D2A|Poppy E63946|Cherry B3261E|Brick A83E3A|Guava D96459|Coral FF7F6B|Salmon F59C8B|Terracotta C2563F|Rust A8432A|Mahogany 6B2A22|Crimson 9C1C2E
Apricot FFC49B|Peach FFD9C0|Melon FFB38A|Papaya FF8F5E|Tangerine F97316|Persimmon D9541A|Pumpkin E8742C|Burnt Orange B4531A|Amber F59E0B|Marigold F7B32B|Copper B87344|Cognac 8A4B22|Caramel B98250|Camel C19A6B|Sand E3CFAE|Biscuit D9B48F|Clay B46A52|Tobacco 7A5A3E|Coffee 4B3326|Espresso 2E1F18|Walnut 5C4033|Toffee 9A6A43
Champagne ECD9B0|Gold C9A227|Antique Gold A8864A|Brass B5995C|Bronze 7D6232|Honey E8B54A|Saffron F4A300|Mustard C99A06|Butter FFEFA6|Lemon FFE14D|Canary F7D916|Limoncello EFDF5C|Straw DCCB84|Khaki A89F68|Ochre B97F00|Maize F2D58A
Chartreuse C6DB4A|Lime A3E635|Neon Lime C6F432|Pear D1D872|Pistachio C3DB8F|Celery D5E4A8|Matcha 8FAF5E|Moss 6A7D3B|Olive 5F6334|Fern 4F8A3C|Leaf 3FA34D|Sage 9CB59A|Eucalyptus 7E9F8E|Celadon AEDCC6|Mint 9FE3C4|Spearmint 4ECB9A|Emerald 0E9F6E|Jade 0F7354|Forest 2F5D45|Pine 14382C|Bottle Green 0E2A21|Spring Green 22C55E
Seafoam BFE9E0|Aqua 8ED8D6|Turquoise 2EC4B6|Lagoon 1AA6B7|Teal 0D7C7A|Deep Teal 0B4F55|Petrol 0F3D4A|Verdigris 4C9A91|Cyan 22D3EE|Pool 5EE6FF
Powder Blue C5E0F5|Sky 8EC5FF|Cornflower 6C8FE0|Azure 2E90E8|Cerulean 1E78B4|Denim 3D5A80|Steel Blue 5B84A8|Ocean 0E5F8A|Cobalt 2447C8|Royal Blue 1D4ED8|Sapphire 1F3C88|Lapis 24429C|Navy 0F2347|Midnight 0B1220|Electric Blue 3F5EFB
Periwinkle A5B4FC|Iris 5B55C0|Indigo 3730A3|Violet 7C3AED|Amethyst 6B3FA0|Grape 6A00F4|Lilac C8B6F0|Wisteria B7A2DD|Lavender A78BCE|Orchid D78CD8|Heather 9A86AE|Eggplant 2A1A3A|Ube 7A4B96`
    .split(/[|\n]/).map((s) => { const i = s.lastIndexOf(" "); return [s.slice(0, i).trim(), "#" + s.slice(i + 1)]; });
  // "Redmean" distance: close to how different two colours look.
  const dist = (a, b) => { const x = rgb(a), y = rgb(b), m = (x[0] + y[0]) / 2, [r, g, bl] = x.map((v, i) => v - y[i]); return (2 + m / 256) * r * r + 4 * g * g + (2 + (255 - m) / 256) * bl * bl; };
  const found = new Map(), NAME_RGB = NAMES.map((n) => rgb(n[1]));
  const nearest = (hex) => {
    let name = found.get(hex);
    if (name === undefined) {
      const x = rgb(hex); let best = Infinity, at = 0;
      for (let i = 0; i < NAME_RGB.length; i++) {
        const y = NAME_RGB[i], m = (x[0] + y[0]) / 2, r = x[0] - y[0], g = x[1] - y[1], bl = x[2] - y[2];
        const d = (2 + m / 256) * r * r + 4 * g * g + (2 + (255 - m) / 256) * bl * bl;
        if (d < best) { best = d; at = i; }
      }
      name = NAMES[at][0]; if (found.size > 4000) found.clear(); found.set(hex, name);
    }
    return name;
  };

  let cat = null;
  function catalogue() {
    if (cat) return cat;
    const used = {};
    const colours = ALL_COLOURS.map((o, i) => {
      const base = nearest(o.c); used[base] = (used[base] || 0) + 1;
      return { hex: o.c, group: o.g, no: "C-" + String(i + 1).padStart(4, "0"), name: used[base] > 1 ? `${base} ${used[base]}` : base };
    });
    const palettes = ALL.map((p, i) => ({ p, no: "P-" + String(i + 1).padStart(3, "0") }));
    return (cat = { colours, palettes, byHex: new Map(colours.map((c) => [c.hex, c])), byKey: new Map(palettes.map((x) => [x.p.key, x.no])) });
  }
  // Colours outside the book (wheel, imports, your edits) get a name but no number.
  const info = (hex) => catalogue().byHex.get(hex.toUpperCase()) || { hex: hex.toUpperCase(), name: nearest(hex), no: "", group: groupOf(hex) };

  const B = { tab: "colours", group: "all", section: "all", q: "" };
  const matches = (text) => !B.q || text.toLowerCase().includes(B.q.trim().toLowerCase());
  function chip(c, small) {
    const b = colourButton(c.hex, small ? "bk-mini" : "bk-card", "");
    b.style.background = ""; b.style.color = "";
    b.innerHTML = `<i style="background:${c.hex}"></i><span><b>${esc(c.name)}</b><code>${c.no ? c.no + " · " : ""}${c.hex}</code></span>`;
    b.onclick = () => { setBucket(c.hex); copy(c.hex, `${c.name} ${c.hex} copied`); };
    return b;
  }
  function render() {
    const { colours, palettes } = catalogue(), body = $("book-body"); body.innerHTML = "";
    document.querySelectorAll("[data-book]").forEach((b) => b.setAttribute("aria-pressed", b.dataset.book === B.tab));
    const isCol = B.tab === "colours", key = isCol ? "group" : "section";
    const options = ["all", ...(isCol ? COLOUR_GROUPS : SECTION_ORDER)];
    const chips = $("book-chips"); chips.innerHTML = "";
    options.forEach((o) => {
      const b = document.createElement("button"); b.className = "chip"; b.textContent = o === "all" ? "All" : o;
      b.setAttribute("aria-pressed", B[key] === o); b.onclick = () => { B[key] = o; render(); }; chips.append(b);
    });
    const section = (title, n, cls) => {
      const s = document.createElement("section"); s.className = "sec";
      s.innerHTML = `<h3 class="bk-title">${esc(title)} <em>${n}</em></h3><div class="${cls}"></div>`;
      body.append(s); return s.lastElementChild;
    };
    let shown = 0;
    if (isCol) {
      COLOUR_GROUPS.filter((g) => B.group === "all" || B.group === g).forEach((g) => {
        const list = colours.filter((c) => c.group === g && matches(`${c.name} ${c.no} ${c.hex}`)); if (!list.length) return;
        shown += list.length; const grid = section(g, list.length, "bk-grid"); list.forEach((c) => grid.append(chip(c)));
      });
    } else {
      SECTION_ORDER.filter((s) => B.section === "all" || B.section === s).forEach((s) => {
        const list = palettes.filter(({ p, no }) => p.section === s && matches(`${p.name} ${no} ${p.use} ${coloursOf(p).map((h) => info(h).name + " " + h + " " + info(h).no).join(" ")}`));
        if (!list.length) return;
        shown += list.length; const wrap = section(s, list.length, "bk-pals");
        list.forEach(({ p, no }) => {
          const card = document.createElement("article"); card.className = "bk-pal";
          card.innerHTML = `<header><span><code>${no}</code><b>${esc(p.name)}</b><small>${esc(p.use)} · ${esc(p.mode)}</small></span><span><button class="mini-btn" data-a="copy">Copy</button> <button class="mini-btn" data-a="open">Open</button></span></header><div class="bk-row"></div>`;
          coloursOf(p).forEach((h) => card.lastElementChild.append(chip(info(h), true)));
          card.querySelector('[data-a="copy"]').onclick = () => copy(coloursOf(p).map((h) => `${info(h).name} ${h}`).join("\n"), `${p.name} copied`);
          card.querySelector('[data-a="open"]').onclick = () => { show(p, ALL); go("preview"); };
          wrap.append(card);
        });
      });
    }
    $("book-count").textContent = `${shown} ${isCol ? "colours" : "palettes"}`;
    if (!shown) body.append(note("Nothing matches that search."));
  }
  const csv = (rows) => rows.map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(",")).join("\n") + "\n";
  function downloadBook() {
    const { colours, palettes } = catalogue();
    if (B.tab === "colours") return download("colour-book.csv", csv([["Number", "Name", "Hex", "Group"], ...colours.map((c) => [c.no, c.name, c.hex, c.group])]), "text/csv");
    download("palette-book.csv", csv([["Number", "Palette", "Section", "Colour number", "Colour name", "Hex"],
      ...palettes.flatMap(({ p, no }) => coloursOf(p).map((h) => [no, p.name, p.section, info(h).no, info(h).name, h]))]), "text/csv");
  }
  window.Book = {
    info, catalogue,
    paletteNo: (p) => catalogue().byKey.get(p.key) || "",
    enter() {
      document.querySelectorAll("[data-book]").forEach((b) => { b.onclick = () => { B.tab = b.dataset.book; render(); }; });
      $("book-search").oninput = (e) => { B.q = e.target.value; render(); };
      $("book-dl").onclick = downloadBook;
      render();
    }
  };
})();
