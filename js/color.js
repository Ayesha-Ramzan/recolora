// Colour maths. Plain functions, no dependencies.

// Parsed colours are cached: the same few thousand hex codes are read over and over.
const RGB_CACHE = new Map();
function rgb(hex) {
  let v = RGB_CACHE.get(hex);
  if (!v) { const n = parseInt(String(hex).slice(1, 7), 16); v = [(n >> 16) & 255, (n >> 8) & 255, n & 255]; if (RGB_CACHE.size > 20000) RGB_CACHE.clear(); RGB_CACHE.set(hex, v); }
  return v.slice();
}
const LUM_CACHE = new Map();
function hexOf(c) {
  return "#" + c.map(v => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, "0")).join("").toUpperCase();
}
function mix(a, b, t) { const x = rgb(a), y = rgb(b); return hexOf(x.map((v, i) => v + (y[i] - v) * t)); }

function lum(hex) {
  let l = LUM_CACHE.get(hex); if (l !== undefined) return l;
  const [r, g, b] = rgb(hex).map(v => v / 255).map(v => v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4);
  l = .2126 * r + .7152 * g + .0722 * b; if (LUM_CACHE.size > 20000) LUM_CACHE.clear(); LUM_CACHE.set(hex, l);
  return l;
}
function ratio(a, b) { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + .05) / (y + .05); }
// Text colour for a background: whichever of near-black / white reads better.
function onColor(hex) { return ratio(hex, "#111111") >= ratio(hex, "#FFFFFF") ? "#111111" : "#FFFFFF"; }
function sat(hex) { const [r, g, b] = rgb(hex); return Math.max(r, g, b) - Math.min(r, g, b); }

function rgb2hsl(hex) {
  const [r, g, b] = rgb(hex).map(v => v / 255), mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn;
  let h = 0, s = 0;
  if (d) {
    s = d / (1 - Math.abs(2 * l - 1));
    h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
    h = (h * 60 + 360) % 360;
  }
  return [h, s, l];
}
function hsl2hex(h, s, l) {
  h = ((h % 360) + 360) % 360; s = Math.max(0, Math.min(1, s)); l = Math.max(0, Math.min(1, l));
  const c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs((h / 60) % 2 - 1)), m = l - c / 2;
  const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  return hexOf([r, g, b].map(v => (v + m) * 255));
}
function rotateHue(hex, deg) { const [h, s, l] = rgb2hsl(hex); return hsl2hex(h + deg, s, l); }

const COLOUR_GROUPS = ["Neutrals", "Reds", "Oranges", "Yellows", "Greens", "Teals", "Blues", "Purples", "Pinks"];
function groupOf(hex) {
  const [h, s, l] = rgb2hsl(hex);
  if (s < .12 || l < .07) return "Neutrals";
  if (h >= 345 || h < 15) return "Reds"; if (h < 45) return "Oranges"; if (h < 70) return "Yellows"; if (h < 165) return "Greens";
  if (h < 200) return "Teals"; if (h < 255) return "Blues"; if (h < 300) return "Purples"; return "Pinks";
}

// Move `fg` toward black or white (whichever direction helps) until it reaches `target` against `bg`.
function fixContrast(fg, bg, target = 4.5) {
  if (ratio(fg, bg) >= target) return fg;
  const toward = lum(bg) > .18 ? "#000000" : "#FFFFFF";
  for (let t = .05; t <= 1.0001; t += .05) { const c = mix(fg, toward, t); if (ratio(c, bg) >= target) return c; }
  return toward;
}

// Tints and shades 50–900 around a base colour (500).
const SCALE_STEPS = [[50, "#FFFFFF", .92], [100, "#FFFFFF", .82], [200, "#FFFFFF", .64], [300, "#FFFFFF", .44], [400, "#FFFFFF", .22],
  [500, null, 0], [600, "#000000", .15], [700, "#000000", .3], [800, "#000000", .45], [900, "#000000", .6]];
function scale(hex) { return SCALE_STEPS.map(([step, to, t]) => ({ step, hex: to ? mix(hex, to, t) : hex.toUpperCase() })); }

// Build a full role set (light or dark) from a primary and accent colour.
function rolesFrom(primary, accent, dark) {
  const bg = dark ? mix(primary, "#0B0D12", .9) : mix(primary, "#FFFFFF", .93);
  const surface = dark ? mix(bg, "#FFFFFF", .06) : "#FFFFFF";
  const text = fixContrast(dark ? mix(primary, "#FFFFFF", .9) : mix(primary, "#0B0D12", .85), bg, 7);
  return { bg, surface, text, primary: fixContrast(primary, bg, 3), accent };
}

// Light luxury palettes for any hue on the wheel: pale ground, deep tinted ink, jewel action colour, luminous accent.
function luxuryFrom(hue) {
  const h = Math.round(((hue % 360) + 360) % 360);
  return [["Silk", 38], ["Golden turn", 137.5], ["Opposite", 180], ["Couture", 262]].map(([kind, turn]) => {
    const bg = hsl2hex(h, .42, .962), surface = hsl2hex(h, .5, .99);
    const text = fixContrast(hsl2hex(h, .3, .15), bg, 7);
    const primary = fixContrast(hsl2hex(h, .52, .34), bg, 4.6);
    const accent = hsl2hex(h + turn, .6, .74);
    const roles = { bg, surface, text, primary, accent };
    return { key: "wheel::" + Object.values(roles).join(""), section: "Luxury", use: "From the wheel", name: `${kind} ${h}°`, mode: "light", moods: ["luxury"],
      why: `${groupOf(primary).replace(/s$/, "")} on a pale tint of itself, with a ${groupOf(accent).replace(/s$/, "").toLowerCase()} glow turned ${turn}° around the wheel.`, roles, colors: Object.values(roles) };
  });
}

// Colour-wheel harmonies for one base colour.
function harmonies(hex, dark = false) {
  const base = hex.toUpperCase();
  return [
    ["Complementary", "Opposite colours: strongest contrast.", rotateHue(base, 180)],
    ["Analogous", "Neighbours on the wheel: calm and natural.", rotateHue(base, 30)],
    ["Triadic", "Three evenly spaced colours: lively but balanced.", rotateHue(base, 120)],
    ["Split complementary", "Softer than complementary, still punchy.", rotateHue(base, 150)],
    ["Monochrome", "One colour in different strengths: clean and safe.", mix(base, "#FFFFFF", .45)]
  ].map(([kind, why, accent]) => ({ name: `${kind} · ${base}`, use: "Made from your colour", why, mode: dark ? "dark" : "light",
    roles: rolesFrom(base, accent, dark), section: "Made by you", moods: [] }));
}
