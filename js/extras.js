"use strict";
// Downloads, the saved font choice and ZIP files.

const slug = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "palette";
function download(name, data, type = "text/plain;charset=utf-8") {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(data instanceof Blob ? data : new Blob([data], { type }));
  a.download = name; document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
const coloursOf = (p) => [...new Set([...Object.values(p.roles), ...(p.colors || [])])];
const likedText = (list) => list.map((p) => `${p.name}: ${coloursOf(p).join(", ")}`).join("\n");

function downloadPalettes(list, kind, file) {
  if (kind === "json") return download(`${file}.json`, JSON.stringify(list.map((p) => ({ name: p.name, roles: p.roles, colors: coloursOf(p) })), null, 2));
  if (kind === "css") return download(`${file}.css`, list.map((p, i) => `/* ${p.name.replace(/\*\//g, "")} */\n${i ? `.theme-${slug(p.name)}` : ":root"} {\n${Object.entries(p.roles).map(([k, v]) => `  --${k}: ${v};`).join("\n")}\n}`).join("\n\n") + "\n");
  // PNG card: one row of swatches per palette
  const rows = list.slice(0, 40), W = 1200, H = 220, c = document.createElement("canvas");
  c.width = W; c.height = H * rows.length;
  const g = c.getContext("2d");
  rows.forEach((p, r) => {
    const y = r * H, cols = coloursOf(p), w = (W - 60) / cols.length;
    g.fillStyle = "#FFFEFB"; g.fillRect(0, y, W, H);
    g.fillStyle = "#1D1A16"; g.font = "600 30px Georgia, serif"; g.fillText(p.name, 30, y + 46);
    cols.forEach((hex, i) => {
      g.fillStyle = hex; g.fillRect(30 + i * w, y + 66, w - 6, 130);
      g.fillStyle = onColor(hex); g.font = `600 ${Math.min(20, w / 6)}px monospace`; g.fillText(hex, 38 + i * w, y + 182);
    });
  });
  c.toBlob((b) => b && download(`${file}.png`, b));
}

// ---------- Saved font choice ----------
// The font picked in the Font tab is remembered here (the store kept its old name, "pl3-brand").
const brand = (() => { try { const v = JSON.parse(localStorage.getItem("pl3-brand")); return v && typeof v === "object" && !Array.isArray(v) ? v : {}; } catch { return {}; } })(); // loads before app.js, so no store helper here
["font", "fontRow"].forEach((k) => { if (typeof brand[k] !== "string") delete brand[k]; });
const saveBrand = () => { try { localStorage.setItem("pl3-brand", JSON.stringify({ font: brand.font, fontRow: brand.fontRow })); } catch {} };
function decorate() {}

// ---------- ZIP (stored, no compression) ----------
function zip(files) {
  const table = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
  const crc = (d) => { let c = ~0; for (const b of d) c = table[(c ^ b) & 255] ^ (c >>> 8); return ~c >>> 0; };
  const u16 = (v) => [v & 255, (v >> 8) & 255], u32 = (v) => [...u16(v & 65535), ...u16(v >>> 16)];
  const enc = new TextEncoder(), parts = [], dir = []; let offset = 0;
  files.forEach(([name, text]) => {
    const n = enc.encode(name), d = typeof text === "string" ? enc.encode(text) : text;
    const common = [...u16(20), ...u16(0x0800), ...u16(0), ...u16(0), ...u16(0x21), ...u32(crc(d)), ...u32(d.length), ...u32(d.length), ...u16(n.length), ...u16(0)];
    const local = new Uint8Array([...u32(0x04034b50), ...common]);
    parts.push(local, n, d);
    dir.push(new Uint8Array([...u32(0x02014b50), ...u16(20), ...common, ...u16(0), ...u16(0), ...u16(0), ...u32(0), ...u32(offset)]), n);
    offset += local.length + n.length + d.length;
  });
  const size = dir.reduce((s, x) => s + x.length, 0);
  const end = new Uint8Array([...u32(0x06054b50), ...u32(0), ...u16(files.length), ...u16(files.length), ...u32(size), ...u32(offset), ...u16(0)]);
  return new Blob([...parts, ...dir, end], { type: "application/zip" });
}
