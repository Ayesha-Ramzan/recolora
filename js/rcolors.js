"use strict";
// R Colors (My Page): choose any colour, it goes into the bucket, then drag the bucket onto any part of your page.
(() => {
  const wrap = $("lab-wrap"); if (!wrap) return;
  const bar = document.createElement("div"); bar.className = "rcolors"; bar.id = "rcolors";
  bar.innerHTML = `<button class="btn sm" type="button" id="rc-open" aria-expanded="false">🎨 R Colors</button>
    <span class="rc-bucket" id="rc-bucket" draggable="true" title="Drag this bucket onto any part of your page"><i></i><b>🪣 Drag me</b></span>
    <span class="rc-swap" role="group" aria-label="Swap colours"><button class="btn sm" type="button" data-sw="-1" title="Previous arrangement">‹</button><button class="btn sm" type="button" data-sw="1" title="Colours trade places">⇄ Swap colours</button><button class="btn sm" type="button" data-sw="open" title="Choose which two colours swap">Pick two</button></span>
    <button class="btn sm primary rc-import" type="button" data-imp="folder">⤒ Import your app</button><span class="rc-sample" id="rc-sample" hidden>Sample app</span>`;
  const pop = document.createElement("div"); pop.className = "rc-pop"; pop.id = "rc-pop"; pop.hidden = true;
  wrap.before(bar); wrap.append(pop);
  const chip = $("rc-bucket"), recent = store.get("pl3-recent", []).filter(isHex);
  const now = () => S.bucket || S.cur.roles.primary;
  bar.querySelectorAll("[data-sw]").forEach((b) => { b.onclick = () => { if (b.dataset.sw === "open") return window.Dock?.open("swipe"); window.Dock?.swap(Number(b.dataset.sw)); }; });
  bar.querySelector(".rc-import").onclick = () => document.querySelector('#lab-empty [data-imp="folder"]').click();
  function sync() {
    $("rc-sample").hidden = !window.Lab?.isSample?.();
    chip.style.setProperty("--rc", now());
    chip.querySelector("b").textContent = S.bucket ? `🪣 ${S.bucket}` : "🪣 Drag me";
    chip.title = `${Book.info(now()).name} · ${now()}. Drag this bucket onto any part of your page.`;
    if (!pop.hidden) draw();
  }
  function pick(hex) {
    hex = hex.toUpperCase(); const i = recent.indexOf(hex); if (i >= 0) recent.splice(i, 1); recent.unshift(hex); recent.length = Math.min(recent.length, 12); store.set("pl3-recent", recent);
    setBucket(hex);
  }
  function draw() {
    const c = now();
    pop.innerHTML = `<b>R Colors</b><div class="rc-pick"><input type="color" value="${c.toLowerCase()}" aria-label="Choose any colour"><input type="text" value="${c}" maxlength="7" aria-label="Hex code"></div>
      <small>${esc(Book.info(c).name)} · ${c} — now drag the 🪣 bucket onto your page</small>`;
    const [picker, text] = pop.querySelectorAll("input");
    picker.oninput = () => { text.value = picker.value.toUpperCase(); };
    picker.onchange = () => pick(picker.value);
    text.onchange = () => { const v = text.value.trim().replace(/^([^#])/, "#$1"); if (/^#[0-9a-f]{6}$/i.test(v)) pick(v); else toast("Use a hex code like #3B5BDB"); };
    const row = (label, list) => { if (!list.length) return; pop.append(Object.assign(document.createElement("small"), { textContent: label })); const r = document.createElement("div"); r.className = "rc-row";
      list.forEach((h) => { const b = document.createElement("button"); b.type = "button"; b.style.background = h; b.title = `${Book.info(h).name} · ${h}`; b.onclick = () => pick(h); r.append(b); }); pop.append(r); };
    row("Recent", recent);
    row("This palette", Object.values(S.cur.roles));
    row("Light colours", Book.catalogue().colours.filter((x) => rgb2hsl(x.hex)[2] > .8 && sat(x.hex) > 18).filter((x, i) => i % 7 === 0).slice(0, 20).map((x) => x.hex));
    row("Deep colours", Book.catalogue().colours.filter((x) => rgb2hsl(x.hex)[2] < .35 && sat(x.hex) > 30).filter((x, i) => i % 7 === 0).slice(0, 10).map((x) => x.hex));
  }
  $("rc-open").onclick = () => { pop.hidden = !pop.hidden; $("rc-open").setAttribute("aria-expanded", !pop.hidden); if (!pop.hidden) { draw(); pop.querySelector("input[type=color]").focus(); } };
  document.addEventListener("pointerdown", (e) => { if (!pop.hidden && !pop.contains(e.target) && !bar.contains(e.target)) { pop.hidden = true; $("rc-open").setAttribute("aria-expanded", false); } });
  chip.ondragstart = (e) => { e.dataTransfer.setData("text/plain", now()); e.dataTransfer.effectAllowed = "copy"; pop.hidden = true; };
  // Every colour chosen anywhere fills this bucket too.
  const was = window.setBucket; window.setBucket = function (hex) { was(hex); sync(); };
  window.RColors = { sync, pick };
  sync();
})();
