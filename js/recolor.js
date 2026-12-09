"use strict";
// Replace real colours inside a video or picture (no tint layer on top).

// Distance between two colours (0..1 values). Hue differences count more than brightness.
function shade(c) { const y = .299 * c[0] + .587 * c[1] + .114 * c[2]; return [y, (c[2] - y) * 1.13, (c[0] - y) * 1.43]; }
const unit = (hex) => rgb(hex).map((v) => v / 255);
const apart = (a, b) => { const x = shade(unit(a)), y = shade(unit(b)); return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]); };

// ---------- Finding the colours ----------
function countColours(bins, source, w, h) {
  const c = document.createElement("canvas"); c.width = Math.min(360, w); c.height = Math.max(1, Math.round(c.width * h / w));
  const g = c.getContext("2d", { willReadFrequently: true }); g.drawImage(source, 0, 0, c.width, c.height);
  const d = g.getImageData(0, 0, c.width, c.height).data;
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] < 200) continue;
    const k = (d[i] >> 3) << 10 | (d[i + 1] >> 3) << 5 | d[i + 2] >> 3, b = bins.get(k) || [0, 0, 0, 0];
    b[0]++; b[1] += d[i]; b[2] += d[i + 1]; b[3] += d[i + 2]; bins.set(k, b);
  }
}
// Big areas first, but small vivid colours (buttons, headings) still make the list.
function mainColours(bins, max = 12) {
  const all = [...bins.values()].map((b) => ({ n: b[0], hex: hexOf([b[1] / b[0], b[2] / b[0], b[3] / b[0]]) }));
  const total = all.reduce((s, x) => s + x.n, 0) || 1, picked = [];
  all.filter((x) => x.n / total > .0004).sort((a, b) => b.n * (1 + sat(b.hex) / 25) - a.n * (1 + sat(a.hex) / 25)).forEach((x) => {
    if (picked.length < max && picked.every((p) => apart(p.hex, x.hex) > (sat(x.hex) > 40 ? .09 : .035))) picked.push({ hex: x.hex, n: 0 });
  });
  if (!picked.length) return [];
  all.forEach((x) => { let best = picked[0], d = Infinity; picked.forEach((p) => { const k = apart(p.hex, x.hex); if (k < d) { d = k; best = p; } }); if (d < .12) best.n += x.n; });
  return picked.sort((a, b) => b.n - a.n).map((p) => ({ from: p.hex, share: p.n / total, to: null, range: 0 }));
}
// ---------- Parts of a picture ----------
// Where to put a dot for each label: the point deepest inside its area.
function deepest(labels, W, H, K) {
  const n = W * H, dist = new Float32Array(n);
  for (let y = 0, i = 0; y < H; y++) for (let x = 0; x < W; x++, i++) {
    const l = labels[i];
    dist[i] = x && y && x < W - 1 && y < H - 1 && labels[i - 1] === l && labels[i + 1] === l && labels[i - W] === l && labels[i + W] === l ? 1e9 : 0;
  }
  for (let y = 1; y < H; y++) for (let x = 1; x < W; x++) { const i = y * W + x; if (dist[i]) dist[i] = Math.min(dist[i], dist[i - 1] + 1, dist[i - W] + 1); }
  for (let y = H - 2; y >= 0; y--) for (let x = W - 2; x >= 0; x--) { const i = y * W + x; if (dist[i]) dist[i] = Math.min(dist[i], dist[i + 1] + 1, dist[i + W] + 1); }
  const best = Array.from({ length: K }, () => [-1, 0, 0]), count = new Array(K).fill(0);
  for (let i = 0; i < n; i++) { const l = labels[i]; if (l >= K) continue; count[l]++; if (dist[i] > best[l][0]) best[l] = [dist[i], (i % W + .5) / W, (Math.floor(i / W) + .5) / H]; }
  return best.map((b, k) => ({ pin: [b[1], b[2]], share: count[k] / n }));
}
// Split a picture into parts: similar colours that touch each other. Small bits join the part around them.
function segment(source, seeds, maxParts = 20) {
  const W = Math.min(720, source.width), H = Math.max(1, Math.round(W * source.height / source.width)), n = W * H;
  const c = document.createElement("canvas"); c.width = W; c.height = H;
  const g = c.getContext("2d", { willReadFrequently: true }); g.drawImage(source, 0, 0, W, H);
  const d = g.getImageData(0, 0, W, H).data, px = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) px.set(shade([d[i * 4] / 255, d[i * 4 + 1] / 255, d[i * 4 + 2] / 255]), i * 3);
  // Colour groups (k-means, started from the main colours).
  let cent = seeds.map((h) => shade(unit(h)));
  const lab = new Uint8Array(n);
  for (let it = 0; it < 7; it++) {
    const acc = cent.map(() => [0, 0, 0, 0]);
    for (let i = 0; i < n; i++) {
      let best = 0, bd = Infinity;
      for (let k = 0; k < cent.length; k++) { const a = px[i * 3] - cent[k][0], b = px[i * 3 + 1] - cent[k][1], e = px[i * 3 + 2] - cent[k][2], dd = a * a + b * b + e * e; if (dd < bd) { bd = dd; best = k; } }
      lab[i] = best; const A = acc[best]; A[0] += px[i * 3]; A[1] += px[i * 3 + 1]; A[2] += px[i * 3 + 2]; A[3]++;
    }
    cent = acc.map((a, k) => (a[3] ? [a[0] / a[3], a[1] / a[3], a[2] / a[3]] : cent[k]));
  }
  // Smooth away speckles.
  const sm = lab.slice();
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
    const i = y * W + x, votes = {};
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const l = lab[i + dy * W + dx]; votes[l] = (votes[l] || 0) + 1; }
    let bl = lab[i], bv = 0; for (const l in votes) if (votes[l] > bv) { bv = votes[l]; bl = +l; } sm[i] = bl;
  }
  // Touching pixels of one group make one part.
  const comp = new Int32Array(n).fill(-1), sizes = [], stack = new Int32Array(n);
  for (let s = 0; s < n; s++) {
    if (comp[s] >= 0) continue;
    const id = sizes.length, l = sm[s]; let top = 0, size = 0; stack[top++] = s; comp[s] = id;
    while (top) {
      const i = stack[--top], x = i % W; size++;
      const near = [x > 0 ? i - 1 : -1, x < W - 1 ? i + 1 : -1, i - W, i + W];
      for (const j of near) if (j >= 0 && j < n && comp[j] < 0 && sm[j] === l) { comp[j] = id; stack[top++] = j; }
    }
    sizes.push(size);
  }
  const keep = sizes.map((s, id) => [s, id]).filter(([s]) => s >= n * .002).sort((a, b) => b[0] - a[0]).slice(0, maxParts);
  if (!keep.length) keep.push([n, comp[0]]);
  const newId = new Int32Array(sizes.length).fill(-1); keep.forEach(([, id], k) => { newId[id] = k; });
  // Every small bit joins the nearest big part.
  const parts = new Uint8Array(n).fill(255), queue = new Int32Array(n); let head = 0, tail = 0;
  for (let i = 0; i < n; i++) { const k = newId[comp[i]]; if (k >= 0) { parts[i] = k; queue[tail++] = i; } }
  while (head < tail) {
    const i = queue[head++], x = i % W;
    for (const j of [x > 0 ? i - 1 : -1, x < W - 1 ? i + 1 : -1, i - W, i + W]) if (j >= 0 && j < n && parts[j] === 255) { parts[j] = parts[i]; queue[tail++] = j; }
  }
  // Smooth shading (a sky, a wall in soft light) splits into bands of colour. Bands that blend into each other
  // without a real edge between them are one part.
  let K = keep.length;
  const jump = new Float64Array(K * K), along = new Uint32Array(K * K);
  for (let i = 0; i < n; i++) for (const j of [i % W < W - 1 ? i + 1 : -1, i + W < n ? i + W : -1]) {
    if (j < 0 || parts[i] === parts[j]) continue;
    const a = Math.min(parts[i], parts[j]), b = Math.max(parts[i], parts[j]), e = Math.hypot(px[i * 3] - px[j * 3], px[i * 3 + 1] - px[j * 3 + 1], px[i * 3 + 2] - px[j * 3 + 2]);
    jump[a * K + b] += e; along[a * K + b]++;
  }
  const root = Array.from({ length: K }, (_, k) => k), find = (k) => (root[k] === k ? k : (root[k] = find(root[k])));
  const avg = keep.map(() => [0, 0, 0, 0]);
  for (let i = 0; i < n; i++) { const A = avg[parts[i]]; A[0] += px[i * 3]; A[1] += px[i * 3 + 1]; A[2] += px[i * 3 + 2]; A[3]++; }
  avg.forEach((A) => { A[0] /= A[3] || 1; A[1] /= A[3] || 1; A[2] /= A[3] || 1; });
  // A band edge is a tiny step compared with how different the two bands are on average; a real edge is a big step.
  const pairs = [];
  for (let a = 0; a < K; a++) for (let b = a + 1; b < K; b++) {
    if (along[a * K + b] < 12) continue;
    const e = jump[a * K + b] / along[a * K + b], gap = Math.hypot(avg[a][0] - avg[b][0], avg[a][1] - avg[b][1], avg[a][2] - avg[b][2]);
    if (e < .03 && e < gap * .4) pairs.push([e / gap, a, b]);
  }
  // Joined bands may drift only so far apart, so a long soft fade does not swallow the whole picture.
  const lo = avg.map((A) => A.slice(0, 3)), hi = avg.map((A) => A.slice(0, 3));
  pairs.sort((x, y) => x[0] - y[0]).forEach(([, a, b]) => {
    const p = find(a), q = find(b); if (p === q) return;
    const L = [0, 1, 2].map((c) => Math.min(lo[p][c], lo[q][c])), Hh = [0, 1, 2].map((c) => Math.max(hi[p][c], hi[q][c]));
    if (Math.hypot(Hh[0] - L[0], Hh[1] - L[1], Hh[2] - L[2]) > .2) return;
    root[q] = p; lo[p] = L; hi[p] = Hh;
  });
  const size = new Array(K).fill(0); for (let i = 0; i < n; i++) size[find(parts[i])]++;
  const order = [...new Set(root.map((_, k) => find(k)))].sort((a, b) => size[b] - size[a]), merged = new Array(K);
  root.forEach((_, k) => { merged[k] = order.indexOf(find(k)); });
  for (let i = 0; i < n; i++) parts[i] = merged[parts[i]];
  K = order.length; keep.length = K;
  // Each part's own average colour.
  const sum = keep.map(() => [0, 0, 0, 0]);
  for (let i = 0; i < n; i++) { const S_ = sum[parts[i]]; S_[0] += d[i * 4]; S_[1] += d[i * 4 + 1]; S_[2] += d[i * 4 + 2]; S_[3]++; }
  // Edge pixels are often a blend of two parts: give them a share of the neighbour's change too, so no old colour is left on the edge.
  const mean = sum.map((s) => shade([s[0] / (s[3] || 1) / 255, s[1] / (s[3] || 1) / 255, s[2] / (s[3] || 1) / 255]));
  // Small details that joined a part (text, a face, lights) only follow it as far as their colour is close to it:
  // yellow letters on a black wall stay yellow when the wall turns red.
  const follow = new Uint8Array(n).fill(255);
  for (let i = 0; i < n; i++) {
    if (newId[comp[i]] >= 0) continue;
    const m = mean[parts[i]], dd = (px[i * 3] - m[0]) ** 2 + (px[i * 3 + 1] - m[1]) ** 2 + (px[i * 3 + 2] - m[2]) ** 2;
    follow[i] = Math.round(255 * Math.exp(-dd / .006));
  }
  const alt = new Uint8Array(n).fill(255), share = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    const x = i % W, k = parts[i]; let other = 255;
    for (const j of [x > 0 ? i - 1 : -1, x < W - 1 ? i + 1 : -1, i - W, i + W, x > 1 ? i - 2 : -1, x < W - 2 ? i + 2 : -1, i - 2 * W, i + 2 * W]) if (j >= 0 && j < n && parts[j] !== k) { other = parts[j]; break; }
    if (other === 255) continue;
    const p = [px[i * 3], px[i * 3 + 1], px[i * 3 + 2]], da = (p[0] - mean[k][0]) ** 2 + (p[1] - mean[k][1]) ** 2 + (p[2] - mean[k][2]) ** 2, db = (p[0] - mean[other][0]) ** 2 + (p[1] - mean[other][1]) ** 2 + (p[2] - mean[other][2]) ** 2;
    alt[i] = other; share[i] = Math.round(255 * da / (da + db + 1e-9));
  }
  const spots = deepest(parts, W, H, keep.length);
  const list = keep.map((_, k) => ({ id: k, from: hexOf(sum[k].slice(0, 3).map((v) => v / (sum[k][3] || 1))), share: spots[k].share, pin: spots[k].pin, to: null, range: 1 }));
  return { W, H, parts, alt, share, follow, list };
}
// The colour change of every part, as a picture the shader reads (128 means "no change").
function partMap(seg, list, selected, clean) {
  const out = new Uint8Array(seg.W * seg.H * 4), delta = list.map((x) => { const a = rgb(x.from), b = rgb(x.to || x.from); return [0, 1, 2].map((i) => Math.round(128 + (b[i] - a[i]) / 255 * 127)); });
  const sel = clean || !selected ? -1 : selected.id;
  for (let i = 0; i < seg.parts.length; i++) {
    const k = seg.parts[i], q = delta[k], a = seg.alt[i], f = seg.follow ? seg.follow[i] / 255 : 1;
    if (a === 255) { for (let c = 0; c < 3; c++) out[i * 4 + c] = Math.round(128 + (q[c] - 128) * f); out[i * 4 + 3] = k === sel ? 255 : 0; continue; }
    const t = seg.share[i] / 255, o = delta[a];
    for (let c = 0; c < 3; c++) out[i * 4 + c] = Math.round(128 + (q[c] * (1 - t) + o[c] * t - 128) * f);
    out[i * 4 + 3] = Math.round(255 * ((k === sel) * (1 - t) + (a === sel) * t));
  }
  return out;
}

// How wide a replacement reaches before it would touch a neighbouring colour.
const defaultRange = (list, item) => Math.max(.03, Math.min(.16, .75 * Math.min(1, ...list.filter((x) => x !== item).map((x) => apart(x.from, item.from)))));

// ---------- Drawing with replaced colours ----------
const SLOTS = 16;
function painter(canvas) {
  const gl = canvas.getContext("webgl", { preserveDrawingBuffer: true, premultipliedAlpha: false });
  if (!gl) return null;
  const make = (type, code) => { const s = gl.createShader(type); gl.shaderSource(s, code); gl.compileShader(s); return s; };
  const prog = gl.createProgram();
  gl.attachShader(prog, make(gl.VERTEX_SHADER, "attribute vec2 p; varying vec2 uv; void main(){ uv = vec2(p.x+1.0, 1.0-p.y)*0.5; gl_Position = vec4(p,0.0,1.0); }"));
  gl.attachShader(prog, make(gl.FRAGMENT_SHADER, `precision mediump float; varying vec2 uv; uniform vec2 crop; uniform sampler2D img; uniform sampler2D map; uniform float useMap; uniform float sel; uniform float hasSel; uniform vec3 src[${SLOTS}]; uniform vec3 dst[${SLOTS}]; uniform float reach[${SLOTS}]; uniform vec4 adj;
    vec3 shade(vec3 c){ float y = dot(c, vec3(.299,.587,.114)); return vec3(y, (c.b-y)*1.13, (c.r-y)*1.43); }
    void main(){
      vec2 st = (uv - 0.5) * crop + 0.5; vec4 p; vec2 mst = st; vec3 add = vec3(0.0); float picked = 0.0;
      bool side = st.x < 0.0 || st.x > 1.0, cap = st.y < 0.0 || st.y > 1.0;
      if (side || cap) {
        // Fit mode: the space around the file takes the average colour of that edge, so it blends in.
        vec2 e = clamp(st, 0.004, 0.996); vec3 acc = vec3(0.0);
        for (int i = 0; i < 24; i++) { float t = (float(i) + 0.5) / 24.0; acc += texture2D(img, side ? vec2(e.x, t) : vec2(t, e.y)).rgb; }
        p = vec4(acc / 24.0, 1.0); mst = side ? vec2(e.x, 0.004) : vec2(0.004, e.y);
      } else p = texture2D(img, st);
      if (useMap > 0.5) { vec4 m = texture2D(map, mst); add = (m.rgb * 255.0 - 128.0) / 127.0; picked = m.a; }
      else {
        // Each pixel belongs to its nearest colour group, so a change never leaks into other colours.
        float sum = 0.0; vec3 ps = shade(p.rgb);
        for (int i = 0; i < ${SLOTS}; i++) {
          if (reach[i] <= 0.0) continue;
          float dd = distance(ps, shade(src[i])); float w = exp(-dd * dd / 0.0012);
          add += w * (dst[i] - src[i]); sum += w; if (float(i) == sel) picked += w;
        }
        add /= max(sum, 1e-5); picked /= max(sum, 1e-5);
      }
      vec3 c = clamp(p.rgb + add, 0.0, 1.0);
      c = mix(c, c * 0.35 + 0.06, (1.0 - picked) * hasSel);
      c = (c * adj.x - 0.5) * adj.y + 0.5;
      c = mix(vec3(dot(c, vec3(.299,.587,.114))), c, adj.z);
      float edge = smoothstep(0.28, 0.75, distance(uv, vec2(0.5)));
      c = mix(c, vec3(adj.w > 0.0 ? 0.0 : 1.0), edge * abs(adj.w));
      gl_FragColor = vec4(clamp(c, 0.0, 1.0), p.a);
    }`));
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null;
  gl.useProgram(prog);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const at = gl.getAttribLocation(prog, "p"); gl.enableVertexAttribArray(at); gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0);
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]].forEach(([k, v]) => gl.texParameteri(gl.TEXTURE_2D, k, v));
  const loc = (n) => gl.getUniformLocation(prog, n), U = { src: loc("src"), dst: loc("dst"), reach: loc("reach"), adj: loc("adj"), crop: loc("crop"), useMap: loc("useMap"), sel: loc("sel"), hasSel: loc("hasSel") };
  gl.uniform1i(loc("img"), 0); gl.uniform1i(loc("map"), 1);
  const mapTex = gl.createTexture(); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, mapTex);
  [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]].forEach(([k, v]) => gl.texParameteri(gl.TEXTURE_2D, k, v));
  gl.activeTexture(gl.TEXTURE0);
  return {
    // opts.map: picture parts {W,H,data}; opts.sel: index of the picked colour group (video), -1 for none.
    draw(source, w, h, list, original, opts = {}) {
      // A chosen shape either holds the whole file ("fit") or fills the shape and trims the rest. Downloads match.
      const want = window.Dock?.ratio(), own = w / h, fill = window.Dock?.fill();
      const cx = !want ? 1 : fill ? Math.min(1, want / own) : Math.max(1, want / own), cy = !want ? 1 : fill ? Math.min(1, own / want) : Math.max(1, own / want);
      const k = Math.min(1, 1920 / Math.max(w * cx, h * cy)), cw = Math.max(2, Math.round(w * cx * k / 2) * 2), ch = Math.max(2, Math.round(h * cy * k / 2) * 2);
      canvas.dataset.cx = cx; canvas.dataset.cy = cy; canvas.dataset.full = own;
      if (canvas.width !== cw || canvas.height !== ch) { canvas.width = cw; canvas.height = ch; }
      gl.viewport(0, 0, cw, ch);
      const src = new Float32Array(SLOTS * 3), dst = new Float32Array(SLOTS * 3), reach = new Float32Array(SLOTS);
      if (!original && !opts.map) list.slice(0, SLOTS).forEach((x, i) => { src.set(unit(x.from), i * 3); dst.set(unit(x.to || x.from), i * 3); reach[i] = 1; });
      gl.uniform1f(U.useMap, opts.map ? 1 : 0); gl.uniform1f(U.sel, opts.sel ?? -1); gl.uniform1f(U.hasSel, opts.hasSel ? 1 : 0);
      if (opts.map) { gl.activeTexture(gl.TEXTURE1); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, opts.map.W, opts.map.H, 0, gl.RGBA, gl.UNSIGNED_BYTE, original ? new Uint8Array(opts.map.W * opts.map.H * 4).fill(128) : opts.map.data); gl.activeTexture(gl.TEXTURE0); }
      const a = original ? { brightness: 1, contrast: 1, saturation: 1, vignette: 0 } : Adjust.values();
      gl.uniform4f(U.adj, a.brightness, a.contrast, a.saturation, a.vignette);
      gl.uniform2f(U.crop, cx, cy);
      gl.uniform3fv(U.src, src); gl.uniform3fv(U.dst, dst); gl.uniform1fv(U.reach, reach);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    },
    free() { gl.getExtension("WEBGL_lose_context")?.loseContext(); }
  };
}

// ---------- Shared "colours in this file" panel ----------
function colourPanel(box, state, kind, redraw) {
  const past = state.past || (state.past = []);
  const reset = () => { (state.colours || []).forEach((x) => { if (x.to) past.push([x, x.to]); x.to = null; }); render(); redraw(); };
  const undo = () => { const step = past.pop(); if (!step) return; step[0].to = step[1]; render(); redraw(); };
  const render = () => {
    const list = state.colours || [];
    box.innerHTML = `<div class="swap-head"><h4>Colours found in this ${kind}</h4>
        <button class="btn sm" type="button" data-s="dots" aria-pressed="${!state.noDots}">${kind === "image" ? (state.noDots ? "Show borders" : "Hide borders") : state.noDots ? "Show dots" : "Hide dots"}</button>
        <button class="btn sm" type="button" data-s="orig" aria-pressed="${!!state.original}">${state.original ? "Showing original" : "Show original"}</button>
        <button class="btn sm" type="button" data-s="reset" ${list.some((x) => x.to) ? "" : "disabled"}>Reset colours</button>
        <button class="btn sm" type="button" data-s="save" ${list.length ? "" : "disabled"}>Save as palette</button></div>
      <p class="note">${kind === "image" ? "Every dashed border is one part. Click inside a part," : "Every numbered dot is one part. Click a dot (or the part itself),"} press its bucket, then click any colour: only that part changes.</p>
      <div class="swap-grid"></div>`;
    const grid = box.querySelector(".swap-grid");
    if (!state.colours) grid.append(note("Reading the colours…"));
    list.forEach((x, i) => {
      const card = document.createElement("div"); card.className = "swap-card" + (x.to ? " done" : "");
      const label = `Part ${i + 1}` + (x.share >= .005 ? ` · ${Math.round(x.share * 100)}% of the ${kind}` : " · small detail");
      card.innerHTML = `<div class="swap-chips"><i style="background:${x.from}"></i><span>→</span><i class="new" ${x.to ? `style="background:${x.to}"` : ""}>${x.to ? "" : "?"}</i></div>
        <b>${i + 1}. ${esc(Book.info(x.from).name)}</b><small>${label} · ${x.from}</small>${x.to ? `<small>now ${esc(Book.info(x.to).name)} · ${x.to}</small>` : ""}
        <div class="swap-acts"><button class="mini-btn" type="button" data-a="put">Replace</button><label class="mini-btn">Custom<input type="color" value="${(x.to || x.from).toLowerCase()}"></label>${x.to ? '<button class="mini-btn" type="button" data-a="undo">Undo</button>' : ""}</div>`;
      card.querySelector('[data-a="put"]').onclick = () => (S.bucket ? replace(x, S.bucket) : toast("First pick a colour in the bucket."));
      card.querySelector('input[type="color"]').onchange = (e) => replace(x, e.target.value);
      card.querySelector('[data-a="undo"]')?.addEventListener("click", () => { past.push([x, x.to]); x.to = null; render(); redraw(); });
      card.onclick = (e) => { if (!e.target.closest("button, label")) window.Dock?.pick(x); };
      card.ondragover = (e) => e.preventDefault();
      card.ondrop = (e) => { const hex = e.dataTransfer.getData("text/plain"); if (!/^#[0-9a-f]{6}$/i.test(hex)) return; e.preventDefault(); e.stopPropagation(); replace(x, hex); };
      grid.append(card);
    });
    queueMicrotask(() => { if (box.isConnected) { fillParts(); syncPaintUi(); window.Dock?.refresh(); api.pins?.(); } });
    box.querySelector('[data-s="orig"]').onclick = () => { state.original = !state.original; render(); redraw(); };
    box.querySelector('[data-s="reset"]').onclick = reset;
    box.querySelector('[data-s="dots"]').onclick = () => { state.noDots = !state.noDots; render(); api.pins?.(); };
    box.querySelector('[data-s="save"]').onclick = () => savePalette(list.map((x) => x.to || x.from), state.name);
  };
  function replace(x, hex) {
    past.push([x, x.to]); x.to = hex.toUpperCase(); if (!x.range) x.range = 1; state.selected = null;
    state.original = false; render(); redraw(); toast(`${Book.info(x.from).name} replaced with ${Book.info(x.to).name}`);
  }
  // A colour clicked on the picture itself.
  function clicked(hex) {
    const list = state.colours || [];
    let x = list.reduce((best, c) => (!best || apart(c.from, hex) < apart(best.from, hex) ? c : best), null);
    if (!x || apart(x.from, hex) > .045) { list.push(x = { from: hex, share: 0, to: null, range: 0 }); state.colours = list; }
    if (S.bucket) replace(x, S.bucket); else { render(); toast(`That is ${Book.info(x.from).name} ${x.from}. Pick a new colour in the bucket, then click again.`); }
  }
  const clear = (x) => { past.push([x, x.to]); x.to = null; render(); redraw(); };
  const select = (x) => { state.selected = x || null; redraw(); api.pins?.(); };
  // Hand the colours out again: position i now shows colours[i].
  const arrange = (colours) => { state.colours.forEach((x, i) => { past.push([x, x.to]); x.to = colours[i] === x.from ? null : colours[i]; x.range = 1; }); state.original = false; render(); redraw(); };
  const api = { render, clicked, replace, arrange, clear, undo, reset, select, canUndo: () => past.length > 0 };
  const draw0 = render; api.render = () => { draw0(); api.pins?.(); };
  window.activeMedia = { box, state, panel: api };
  return api;
}
function savePalette(colours, fileName) {
  const list = [...new Set(colours)].slice(0, 8); if (!list.length) return;
  const roles = deriveRoles(list.length > 1 ? list : [list[0], "#FFFFFF"], false), name = fileName.replace(/\.[^.]+$/, "").slice(0, 40) || "My file";
  const p = { key: "media::" + name + list.join(""), section: "Imported", use: "From your file", name, mode: lum(roles.bg) < .2 ? "dark" : "light", moods: [], roles, colors: list, why: `Colours taken from ${fileName}.` };
  if (!isLiked(p)) S.likes.push(slim(p));
  saveLists(); updatePickCount(); S.tab = "picks"; renderSide(); show(p, [p]); toast("Saved in Favourites");
}
// Which pixel of the original sits under the pointer (the canvas is letter-boxed).
function pixelAt(e, canvas, source, w, h) {
  const r = canvas.getBoundingClientRect(), k = Math.min(r.width / canvas.width, r.height / canvas.height);
  const u = (e.clientX - r.left - (r.width - canvas.width * k) / 2) / (canvas.width * k), v = (e.clientY - r.top - (r.height - canvas.height * k) / 2) / (canvas.height * k);
  if (u < 0 || v < 0 || u >= 1 || v >= 1) return null;
  const fx = (u - .5) * (Number(canvas.dataset.cx) || 1) + .5, fy = (v - .5) * (Number(canvas.dataset.cy) || 1) + .5;
  if (fx < 0 || fy < 0 || fx >= 1 || fy >= 1) return null; // the space around a fitted file
  const x = w * fx, y = h * fy;
  const c = document.createElement("canvas"); c.width = c.height = 1; const g = c.getContext("2d"); g.drawImage(source, Math.floor(x), Math.floor(y), 1, 1, 0, 0, 1, 1);
  return hexOf([...g.getImageData(0, 0, 1, 1).data].slice(0, 3));
}
// Numbered dots on top of the picture or video, one per part.
function dotLayer(own, canvas, state, panel, getSeg) {
  const layer = own.querySelector(".part-dots") || own.appendChild(Object.assign(document.createElement("div"), { className: "part-dots" }));
  const place = () => {
    layer.innerHTML = ""; if (state.noDots || !canvas.width) return;
    const r = canvas.getBoundingClientRect(), o = own.getBoundingClientRect(), k = Math.min(r.width / canvas.width, r.height / canvas.height);
    const cw = canvas.width * k, ch = canvas.height * k, left = r.left - o.left + (r.width - cw) / 2, top = r.top - o.top + (r.height - ch) / 2;
    const cx = Number(canvas.dataset.cx) || 1, cy = Number(canvas.dataset.cy) || 1;
    const seg = getSeg?.();
    if (seg) return outline(layer, seg, state, left, top, cw, ch, cx, cy);
    (state.colours || []).forEach((x, i) => {
      if (!x.pin || x.hidden) return;
      const u = (x.pin[0] - .5) / cx + .5, v = (x.pin[1] - .5) / cy + .5; if (u < .02 || v < .02 || u > .98 || v > .98) return;
      const b = document.createElement("button"); b.type = "button"; b.className = "part-dot" + (state.selected === x ? " on" : "") + (x.to ? " done" : "");
      b.style.left = left + u * cw + "px"; b.style.top = top + v * ch + "px"; b.style.setProperty("--c", x.to || x.from); b.style.color = onColor(x.to || x.from);
      b.textContent = i + 1; b.title = `Part ${i + 1} · ${Book.info(x.to || x.from).name} ${x.to || x.from}`;
      b.onclick = (e) => { e.stopPropagation(); window.Dock?.pick(x); };
      b.ondragover = (e) => e.preventDefault();
      b.ondrop = (e) => { const hex = e.dataTransfer.getData("text/plain"); if (/^#[0-9a-f]{6}$/i.test(hex)) { e.preventDefault(); e.stopPropagation(); panel.replace(x, hex); } };
      layer.append(b);
    });
  };
  new ResizeObserver(place).observe(own);
  panel.pins = place;
  return place;
}
// Pictures: every part gets a dashed border instead of a numbered dot; the picked part's border is bold.
function outline(layer, seg, state, left, top, cw, ch, cx, cy) {
  const dpr = devicePixelRatio || 1, c = document.createElement("canvas");
  c.width = Math.round(cw * dpr); c.height = Math.round(ch * dpr);
  Object.assign(c.style, { position: "absolute", left: left + "px", top: top + "px", width: cw + "px", height: ch + "px" });
  const g = c.getContext("2d"), { W, H, parts } = seg, sel = state.selected ? (state.colours || []).indexOf(state.selected) : -1;
  const sx = c.width / W / cx, sy = c.height / H / cy, ox = c.width * (1 - 1 / cx) / 2, oy = c.height * (1 - 1 / cy) / 2;
  const dot = Math.max(1.2, 1.3 * dpr), dash = Math.max(3, Math.round(6 * dpr / Math.max(sx, sy)));
  const ring = [], bold = [];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x, k = parts[i];
    const edge = (x < W - 1 && parts[i + 1] !== k) || (y < H - 1 && parts[i + W] !== k);
    if (!edge) continue;
    const on = sel >= 0 && (k === sel || (x < W - 1 && parts[i + 1] === sel) || (y < H - 1 && parts[i + W] === sel));
    if (on) bold.push(x, y); else if (Math.floor((x + y) / dash) % 2 === 0) ring.push(x, y);
  }
  const paint = (list, size, colour) => { g.fillStyle = colour; for (let j = 0; j < list.length; j += 2) g.fillRect(ox + list[j] * sx - size / 2, oy + list[j + 1] * sy - size / 2, size, size); };
  paint(ring, dot + 1.6 * dpr, "rgba(0,0,0,.55)"); paint(ring, dot, "rgba(255,255,255,.95)");
  const gold = []; for (let j = 0; j < bold.length; j += 2) if (Math.floor((bold[j] + bold[j + 1]) / dash) % 2 === 0) gold.push(bold[j], bold[j + 1]);
  paint(bold, dot * 2 + 2 * dpr, "#1F1C18"); paint(gold, dot * 2, "#F2C14E");
  layer.append(c);
}
// Which part of a picture sits under the pointer.
function partAt(e, canvas, seg) {
  const r = canvas.getBoundingClientRect(), k = Math.min(r.width / canvas.width, r.height / canvas.height);
  const u = (e.clientX - r.left - (r.width - canvas.width * k) / 2) / (canvas.width * k), v = (e.clientY - r.top - (r.height - canvas.height * k) / 2) / (canvas.height * k);
  if (u < 0 || v < 0 || u >= 1 || v >= 1) return -1;
  const x = (u - .5) * (Number(canvas.dataset.cx) || 1) + .5, y = (v - .5) * (Number(canvas.dataset.cy) || 1) + .5;
  if (x < 0 || y < 0 || x >= 1 || y >= 1) return -1;
  return seg.parts[Math.min(seg.H - 1, Math.floor(y * seg.H)) * seg.W + Math.min(seg.W - 1, Math.floor(x * seg.W))];
}
function wireCanvas(canvas, panel, source, size) {
  const hit = (e) => { const [w, h] = size(); return w ? pixelAt(e, canvas, source, w, h) : null; };
  canvas.onclick = (e) => { const hex = hit(e); if (!hex) return; const list = window.activeMedia?.state.colours || [];
    const x = list.reduce((best, c) => (!best || apart(c.from, hex) < apart(best.from, hex) ? c : best), null); if (x) window.Dock?.pick(x); else panel.clicked(hex); };
  canvas.ondragover = (e) => e.preventDefault();
  canvas.ondrop = (e) => { const hex = e.dataTransfer.getData("text/plain"), under = hit(e); if (!under || !/^#[0-9a-f]{6}$/i.test(hex)) return; e.preventDefault(); e.stopPropagation(); setBucket(hex); panel.clicked(under); };
}

// ---------- Video page ----------
// Put each colour group's dot where it is on the current frame.
const dotCanvas = document.createElement("canvas");
function videoDots(vid, list) {
  const W = 160, H = Math.max(1, Math.round(W * vid.videoHeight / vid.videoWidth)); dotCanvas.width = W; dotCanvas.height = H;
  const g = dotCanvas.getContext("2d", { willReadFrequently: true }); g.drawImage(vid, 0, 0, W, H);
  const d = g.getImageData(0, 0, W, H).data, labels = new Uint8Array(W * H), cs = list.map((x) => shade(unit(x.from)));
  for (let i = 0; i < W * H; i++) {
    const p = shade([d[i * 4] / 255, d[i * 4 + 1] / 255, d[i * 4 + 2] / 255]); let best = 0, bd = Infinity;
    cs.forEach((c, k) => { const dd = (p[0] - c[0]) ** 2 + (p[1] - c[1]) ** 2 + (p[2] - c[2]) ** 2; if (dd < bd) { bd = dd; best = k; } }); labels[i] = best;
  }
  deepest(labels, W, H, list.length).forEach((s, k) => { list[k].pin = s.pin; list[k].hidden = s.share < .004; });
}
// Look at several moments of the clip, using a second hidden player.
function scanVideo(url) {
  return new Promise((ok, no) => {
    const v = document.createElement("video"), bins = new Map(); v.muted = true; v.preload = "auto";
    let times = null;
    const next = () => (times.length ? (v.currentTime = times.shift()) : ok(mainColours(bins)));
    setTimeout(() => (bins.size ? ok(mainColours(bins)) : no(new Error("slow"))), 20000); // never wait for ever on a stubborn file
    v.onloadeddata = () => { if (times) return; const d = isFinite(v.duration) ? v.duration : 0; times = d ? [.08, .3, .5, .72, .92].map((t) => t * d) : []; countColours(bins, v, v.videoWidth, v.videoHeight); next(); };
    v.onseeked = () => { countColours(bins, v, v.videoWidth, v.videoHeight); next(); };
    v.onerror = no; v.src = url;
  });
}
function setupVideo(root) {
  const player = root.querySelector(".player"); if (!player) return;
  const q = (s) => player.querySelector(s);
  const screen = q(".video"), own = q(".v-own"), vid = own.querySelector("video"), canvas = own.querySelector("canvas"), box = q(".swap");
  const play = q(".v-play"), seek = q(".v-seek"), remove = q(".v-remove"), save = q(".v-save"), has = !!videoState.url;
  screen.classList.toggle("own", has); own.hidden = !has; box.hidden = !has; remove.hidden = !has; save.hidden = !has; seek.hidden = !has;
  player.querySelectorAll(".v-scene, .v-rec, .v-sub, .v-lower, .v-time, .v-hint").forEach((x) => { x.hidden = has; });
  const label = () => { const paused = has ? vid.paused : videoState.paused; play.textContent = paused ? "▶ Play" : "❚❚ Pause"; player.classList.toggle("paused", videoState.paused); };
  q(".v-file").onchange = (e) => { if (e.target.files[0]) { setClip(e.target.files[0]); renderStage(); } };
  play.onclick = () => { videoState.paused = !videoState.paused; if (has) videoState.paused ? vid.pause() : vid.play().catch(() => {}); label(); };
  label();
  if (!has) return;
  const draw = painter(canvas);
  if (!draw) { box.hidden = true; return toast("This browser cannot recolour video (WebGL is off)."); }
  const panel = colourPanel(box, videoState, "video", () => {});
  let recorder = null, ready = false, lastDots = 0;
  const dots = dotLayer(own, canvas, videoState, panel);
  vid.onloadedmetadata = () => { window.Dock?.fit(); vid.currentTime = videoState.time || 0; };
  vid.onloadeddata = () => { ready = true; if (!videoState.paused) vid.play().catch(() => {}); label(); };
  vid.onplay = vid.onpause = label;
  const clip = videoState.url;
  const drop = () => { recorder?.cancel(); URL.revokeObjectURL(videoState.url); Object.assign(videoState, { url: null, colours: null, time: 0, past: null, selected: null }); renderStage(); };
  vid.onerror = () => { if (videoState.url !== clip) return; drop(); toast("This browser cannot play that video format. Try MP4 or WebM.", 3000); };
  vid.src = clip;
  seek.oninput = () => { if (vid.duration) vid.currentTime = seek.value / 1000 * vid.duration; };
  let attached = false;
  (function frame() {
    if (canvas.isConnected) attached = true;
    else if (attached) { vid.pause(); recorder?.cancel(); draw.free(); return; }
    if (ready && vid.videoWidth && vid.readyState >= 2 && (recorder || canvas.offsetParent)) {
      const list = videoState.colours || [];
      draw.draw(vid, vid.videoWidth, vid.videoHeight, list, videoState.original && !recorder, { sel: recorder ? -1 : list.indexOf(videoState.selected), hasSel: !recorder && !!videoState.selected });
      if (!recorder && performance.now() - lastDots > 900 && list.length) { lastDots = performance.now(); videoDots(vid, list); dots(); }
      if (!recorder) videoState.time = vid.currentTime;
      if (vid.duration && document.activeElement !== seek) seek.value = vid.currentTime / vid.duration * 1000;
      if (recorder) save.textContent = `● Recording ${Math.round(vid.currentTime / (vid.duration || 1) * 100)}% (click to cancel)`;
    }
    requestAnimationFrame(frame);
  })();
  wireCanvas(canvas, panel, vid, () => [vid.videoWidth, vid.videoHeight]);
  panel.render();
  if (!videoState.colours) {
    const url = videoState.url;
    scanVideo(url).then((c) => { if (videoState.url === url) { videoState.colours ||= c; if (box.isConnected) panel.render(); } }).catch(() => toast("Could not read colours from this video."));
  }
  // The new video is recorded while it plays once from the start.
  save.onclick = () => {
    if (recorder) return recorder.cancel();
    if (!window.MediaRecorder || !canvas.captureStream) return toast("This browser cannot record video.");
    const stream = canvas.captureStream(30);
    try { (vid.captureStream?.() || vid.mozCaptureStream?.())?.getAudioTracks().forEach((t) => stream.addTrack(t)); } catch {}
    const rec = new MediaRecorder(stream, { videoBitsPerSecond: 8e6 }), parts = [], name = videoState.name;
    let keep = true;
    const end = () => { if (rec.state !== "inactive") rec.stop(); };
    recorder = { cancel() { keep = false; end(); } };
    rec.ondataavailable = (e) => e.data.size && parts.push(e.data);
    rec.onstop = () => {
      recorder = null; vid.loop = true; vid.onended = null; save.textContent = "⤓ Download video";
      if (keep) { download(slug(name.replace(/\.[^.]+$/, "")) + "-recoloured.webm", new Blob(parts, { type: "video/webm" })); toast("Video saved"); }
      if (canvas.isConnected && !videoState.paused) vid.play().catch(() => {});
    };
    vid.pause(); vid.loop = false; vid.onended = end;
    vid.onseeked = () => { vid.onseeked = null; rec.start(500); vid.play().catch(() => { keep = false; end(); }); };
    vid.currentTime = 0.001;
    toast("Recording the new video. Keep this tab open until it finishes.");
  };
  remove.onclick = drop;
}

// ---------- Image page ----------
// Browsers allow only a few graphics contexts, so the previous picture's one is released first.
let imagePainter = null, imageCache = null;
function setupImage(root) {
  imagePainter?.free(); imagePainter = null;
  const box = root.querySelector(".shotter"); if (!box) return;
  const q = (s) => box.querySelector(s);
  const own = q(".i-own"), canvas = own.querySelector("canvas"), list = q(".swap"), has = !!imageState.url;
  own.hidden = !has; list.hidden = !has; q(".i-empty").hidden = has; q(".i-sample").style.display = has ? "none" : "";
  box.querySelectorAll(".i-save, .i-remove").forEach((x) => { x.hidden = !has; });
  q(".i-file").onchange = (e) => { if (e.target.files[0]) { setPicture(e.target.files[0]); renderStage(); } };
  const drop = () => { URL.revokeObjectURL(imageState.url); imageCache = null; Object.assign(imageState, { url: null, colours: null, past: null, selected: null }); renderStage(); };
  q(".i-remove").onclick = drop;
  if (!has) return;
  const draw = painter(canvas);
  if (!draw) { list.hidden = true; return toast("This browser cannot recolour pictures (WebGL is off)."); }
  imagePainter = draw;
  const url = imageState.url, img = new Image();
  const size = () => [img.naturalWidth || 1200, img.naturalHeight || 800];
  let source = img;
  let seg = null;
  const redraw = (clean) => { if (img.complete && source) draw.draw(source, source.width || size()[0], source.height || size()[1], imageState.colours || [], imageState.original, seg ? { map: { W: seg.W, H: seg.H, data: partMap(seg, imageState.colours, imageState.selected, clean) }, hasSel: !clean && !!imageState.selected } : {}); };
  const panel = colourPanel(list, imageState, "image", redraw);
  window.activeMedia.redraw = redraw;
  const dots = dotLayer(own, canvas, imageState, panel, () => seg);
  const ready = () => {
    panel.render(); redraw(); window.Dock?.fit(); dots();
    canvas.onclick = (e) => { const k = partAt(e, canvas, seg); if (k >= 0) window.Dock?.pick(imageState.colours[k]); };
    canvas.ondragover = (e) => e.preventDefault();
    canvas.ondrop = (e) => { const hex = e.dataTransfer.getData("text/plain"), k = partAt(e, canvas, seg); if (k < 0 || !isHex(hex)) return; e.preventDefault(); e.stopPropagation(); panel.replace(imageState.colours[k], hex); };
  };
  img.onload = () => {
    if (!box.isConnected || imageState.url !== url) return; // a newer picture or page replaced this one
    const [w, h] = size(), k = Math.min(1, 2400 / Math.max(w, h));
    source = document.createElement("canvas"); source.width = Math.round(w * k); source.height = Math.round(h * k); source.getContext("2d").drawImage(img, 0, 0, source.width, source.height);
    const bins = new Map(); countColours(bins, source, source.width, source.height);
    seg = segment(source, mainColours(bins, 12).map((x) => x.from));
    // Keep earlier changes when the same picture comes back (same parts in the same order).
    const old = imageState.colours; imageState.colours = seg.list;
    if (old?.length === seg.list.length) old.forEach((x, i) => { seg.list[i].to = x.to; });
    imageState.selected = null;
    imageCache = { url, source, seg };
    ready();
  };
  img.onerror = () => { if (imageState.url !== url) return; drop(); toast("This browser cannot show that picture."); };
  if (imageCache?.url === url && imageState.colours === imageCache.seg.list) { ({ source, seg } = imageCache); img.src = url; img.onload = null; img.onerror = null; queueMicrotask(() => img.decode().catch(() => {}).then(() => { if (box.isConnected) ready(); })); }
  else img.src = url;
  panel.render();
  q(".i-save").onclick = () => { redraw(true); canvas.toBlob((b) => b && download(slug(imageState.name.replace(/\.[^.]+$/, "")) + "-recoloured.png", b)); };
}
