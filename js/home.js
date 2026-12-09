"use strict";
// Home page: a showcase of the current palette, featured palettes and the studios.
(() => {
  const view = $("view-home");
  const featured = () => ALL.filter((p) => p.section === "Luxury").filter((p, i) => i % 4 === 0).slice(0, 8);
  const ICONS = {
    book: "M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3zM5 17a3 3 0 0 1 3-3h11M9 8h6",
    preview: "M3 4h18v14H3zM8 21h8M3 9h18",
    image: "M3 4h18v16H3zM4 18l5-5 4 4 3-3 4 4",
    video: "M3 5h18v14H3zM10 9l5 3-5 3z",
    logo: "M12 3l9 9-9 9-9-9zM12 8l4 4-4 4-4-4z",
    lab: "M8 7l-5 5 5 5M16 7l5 5-5 5M14 4l-4 16"
  };
  // A small picture for each studio, drawn in that card's own palette.
  const MINIS = {
    book: `<div class="m-book">${"<i></i>".repeat(10)}</div>`,
    preview: `<div class="m-web"><b></b><span></span><span></span><em></em><u></u><u></u></div>`,
    image: `<div class="m-img"><i></i><b></b><span></span></div>`,
    video: `<div class="m-vid"><i></i><b>▶</b><span></span></div>`,
    logo: `<div class="m-logo"><b>M</b><span>MAISON</span></div>`,
    lab: `<div class="m-code"><i></i><i></i><i></i><i></i><i></i></div>`
  };
  const STUDIOS = [
    ["preview", "Preview", "See colours on a website, landing page, app or thumbnail."],
    ["logo", "Logo", "Try a sample logo, or bring your own."],
    ["lab", "My Page", "Practise on your own HTML, CSS and JS."],
    ["book", "Colour Book", "Every colour and palette with its name and number."]
  ];
  function art(box) {
    const svg = $("tpl-image").content.querySelector(".i-sample").cloneNode(true);
    svg.querySelectorAll("[id]").forEach((el) => { el.id = "home-" + el.id; });
    svg.querySelectorAll("[clip-path], [fill^='url']").forEach((el) => ["clip-path", "fill"].forEach((a) => { const v = el.getAttribute(a); if (v?.startsWith("url(#")) el.setAttribute(a, v.replace("url(#", "url(#home-")); }));
    box.prepend(svg);
  }
  function render() {
    const p = S.cur, list = featured(), roles = Object.entries(ROLE_NAMES);
    view.innerHTML = `<div class="home">
      <section class="home-hero">
        <div class="home-copy">
          <small>Recolora</small>
          <h2>Find colours you love,<br>and see them at work.</h2>
          <p>Choose a palette and try it on a real design, your logo or code. Then copy or download it.</p>
          <div class="home-cta"><button class="home-btn solid" type="button" data-to="preview">Start choosing colours</button><button class="home-btn" type="button" data-to="book">Colour Book</button></div>
          <dl><div><dt>${Book.catalogue().colours.length}</dt><dd>Colours</dd></div><div><dt>${ALL.length}</dt><dd>Palettes</dd></div><div><dt>${ALL.filter((x) => x.section === "Luxury").length}</dt><dd>Light luxury</dd></div></dl>
        </div>
        <figure class="home-spec">
          <figcaption><b>${esc(p.name)}</b><span>${Book.paletteNo(p) || ""}</span></figcaption>
          <div class="spec-cols">${roles.map(([k, label]) => { const c = Book.info(p.roles[k]); return `<button type="button" class="spec" style="--c:${c.hex};color:${onColor(c.hex)}" data-hex="${c.hex}" title="Copy ${c.hex}"><small>${label}</small><b>${esc(c.name)}</b><span>${c.hex}</span></button>`; }).join("")}</div>
        </figure>
      </section>
      <div class="home-label"><h3>Featured palettes</h3><small>Pick one to preview it above</small></div>
      <div class="home-pals"></div>
      <div class="home-label"><h3>Studios</h3><small>Choose where to try your colours</small></div>
      <div class="home-studios"></div>
    </div>`;
    view.querySelectorAll(".spec").forEach((b) => { b.onclick = () => { setBucket(b.dataset.hex); copy(b.dataset.hex, `${b.dataset.hex} copied`); }; });
    const pals = view.querySelector(".home-pals");
    list.forEach((q) => {
      const b = document.createElement("button"); b.type = "button"; b.className = "home-pal"; b.setAttribute("aria-pressed", q.key === p.key);
      b.innerHTML = `<span>${Object.values(q.roles).map((c) => `<i style="background:${c}"></i>`).join("")}</span><b>${esc(q.name)}</b><small>${Book.paletteNo(q) || ""}</small>`;
      b.onclick = () => { const y = document.querySelector("main").scrollTop; show(q, list); render(); document.querySelector("main").scrollTop = y; };
      pals.append(b);
    });
    const grid = view.querySelector(".home-studios");
    STUDIOS.forEach(([id, name, text]) => {
      const b = document.createElement("button"); b.type = "button"; b.className = "studio"; b.dataset.to = id;
      b.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${ICONS[id]}"/></svg><span><b>${name}</b><small>${text}</small></span><i aria-hidden="true">→</i>`;
      grid.append(b);
    });
    view.querySelectorAll("[data-to]").forEach((b) => { b.onclick = () => go(b.dataset.to); });
  }
  window.Home = { render };
  render();
})();
