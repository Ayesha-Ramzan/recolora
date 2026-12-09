"use strict";
// Brightness, contrast, saturation and vignette for every preview.
(() => {
  const NAMES = [["brightness", "Brightness"], ["contrast", "Contrast"], ["saturation", "Saturation"], ["vignette", "Vignette"]];
  const zero = () => ({ brightness: 0, contrast: 0, saturation: 0, vignette: 0 });
  let v = zero();
  try { const saved = JSON.parse(localStorage.getItem("pl3-adjust")); Object.keys(v).forEach((k) => { const n = Number(saved?.[k]); if (Number.isFinite(n)) v[k] = Math.max(-100, Math.min(100, n)); }); } catch {}
  const sheet = document.head.appendChild(document.createElement("style"));
  // Numbers ready for CSS filters.
  const values = () => ({ brightness: 1 + v.brightness / 200, contrast: 1 + v.contrast / 200, saturation: 1 + v.saturation / 100, vignette: v.vignette / 100 * .85 });
  function apply() {
    const n = values(), parts = [];
    if (v.brightness || v.contrast || v.saturation) parts.push(`#stage > *, #lab-frame, #lab-grid iframe { filter:brightness(${n.brightness}) contrast(${n.contrast}) saturate(${n.saturation}); }`);
    if (v.vignette) {
      const tone = v.vignette > 0 ? "0,0,0" : "255,255,255";
      parts.push(`#stage > *, #lab-wrap { position:relative; }
        #stage > *::after, #lab-wrap::after { content:""; position:absolute; inset:0; z-index:5; pointer-events:none; border-radius:inherit; background:radial-gradient(ellipse at center, rgba(${tone},0) 45%, rgba(${tone},${Math.abs(n.vignette)}) 108%); }`);
    }
    sheet.textContent = parts.join("\n");
  }
  function controls() {
    const box = document.createElement("div"); box.className = "step adjust";
    box.innerHTML = `<h3>Adjust <span>brightness, contrast…</span></h3>${NAMES.map(([k, label]) => `<label><span>${label}<output>${v[k]}</output></span><input type="range" min="-100" max="100" value="${v[k]}" data-k="${k}"></label>`).join("")}
      <button class="mini-btn" type="button">Reset adjust</button>`;
    const sync = () => { box.querySelectorAll("input").forEach((i) => { i.value = v[i.dataset.k]; i.parentElement.querySelector("output").textContent = v[i.dataset.k]; }); apply(); try { localStorage.setItem("pl3-adjust", JSON.stringify(v)); } catch {} };
    box.querySelectorAll("input").forEach((i) => { i.oninput = () => { v[i.dataset.k] = Number(i.value); sync(); }; i.ondblclick = () => { v[i.dataset.k] = 0; sync(); }; });
    box.querySelector("button").onclick = () => { v = zero(); sync(); };
    return box;
  }
  window.Adjust = { values, controls };
  apply();
})();
