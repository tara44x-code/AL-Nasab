/* Nasab — leaf library.
   Every leaf is generated as SVG path data in a common frame: pointing up, stem end at (0, 34),
   tip near (0, -42), about 64 units wide. Each entry returns {body, veins, stem}:
   body = filled outline, veins = stroked lines, stem = stroked petiole/rachis. */
(function (global) {
  "use strict";
  const f = n => (Math.round(n * 10) / 10).toString();
  const P = pts => pts.map((p, i) => (i ? "L" : "M") + f(p[0]) + "," + f(p[1])).join(" ") + " Z";
  const TAU = Math.PI * 2;

  // Simple leaf from a half-width profile w(s), s = 0 at base .. 1 at tip, along length L from y0 upward.
  function simple(opts) {
    const { L = 72, y0 = 28, w, teeth = 0, tooth = 0, curve = 0, n = 140 } = opts;
    const right = [], left = [];
    for (let i = 0; i <= n; i++) {
      const s = i / n;
      let hw = w(s);
      if (teeth) { const ph = (s * teeth) % 1; hw *= 1 + tooth * (ph < 0.75 ? ph / 0.75 : (1 - ph) / 0.25) - tooth * 0.5; }
      const y = y0 - s * L, cx = curve * s * s * L * 0.25;
      right.push([cx + hw, y]); left.push([cx - hw, y]);
    }
    const body = P(right.concat(left.reverse()));
    // midrib + side veins
    const v = [];
    let mid = "M0," + f(y0);
    for (let i = 1; i <= 10; i++) { const s = i / 10; mid += " L" + f(curve * s * s * L * 0.25) + "," + f(y0 - s * L); }
    v.push(mid);
    for (let k = 1; k <= 4; k++) {
      const s = k / 5.2, y = y0 - s * L, cx = curve * s * s * L * 0.25, hw = w(Math.min(1, s + 0.1)) * 0.78;
      v.push(`M${f(cx)},${f(y)} Q${f(cx + hw * 0.5)},${f(y - L * 0.03)} ${f(cx + hw)},${f(y - L * 0.13)} M${f(cx)},${f(y)} Q${f(cx - hw * 0.5)},${f(y - L * 0.03)} ${f(cx - hw)},${f(y - L * 0.13)}`);
    }
    return { body, veins: v.join(" "), stem: `M0,${f(y0)} L0,${f(y0 + 8)}` };
  }

  // Palmate leaf from a polar profile r(theta), theta = 0 pointing up; centre c.
  function polar(opts) {
    const { r, cy = 4, n = 360, veinsAt = [] } = opts;
    const pts = [];
    for (let i = 0; i < n; i++) {
      const t = -Math.PI + (i / n) * TAU;
      const rr = r(t);
      pts.push([Math.sin(t) * rr, cy - Math.cos(t) * rr]);
    }
    const v = veinsAt.map(t => { const rr = r(t) * 0.92; return `M0,${f(cy)} L${f(Math.sin(t) * rr)},${f(cy - Math.cos(t) * rr)}`; }).join(" ");
    return { body: P(pts), veins: v, stem: `M0,${f(cy)} L0,${f(34)}` };
  }

  // Lobed outline: lobes = [[angle, amplitude, width]], sharp > 1 makes pointed lobes.
  function lobed(lobes, base, sharp, teethN, teethA) {
    return t => {
      let r = base;
      for (const [c, amp, wd] of lobes) { const d = Math.abs(t - c); r += amp * Math.exp(-Math.pow(d / wd, sharp)); }
      if (teethN) r *= 1 + teethA * Math.abs(Math.sin(t * teethN));
      return r;
    };
  }

  function ellipse(cx, cy, rx, ry, rot, teeth = 0) {
    const pts = [];
    const c = Math.cos(rot), s = Math.sin(rot);
    for (let i = 0; i < 48; i++) {
      const t = (i / 48) * TAU;
      let k = 1;
      if (teeth) k = 1 + 0.06 * Math.abs(Math.sin(t * teeth));
      // pointed tip: sharpen the end of the major axis
      const ex = Math.sin(t) * rx * k * (1 - 0.35 * Math.max(0, -Math.cos(t)) ** 3);
      const ey = -Math.cos(t) * ry * k;
      pts.push([cx + ex * c - ey * s, cy + ex * s + ey * c]);
    }
    return P(pts);
  }

  // Compound pinnate leaf (ash, rowan): rachis with pairs of leaflets and a terminal one.
  function pinnate(pairs, off, lw, ll, teeth) {
    const parts = [], veins = [];
    const top = -38, base = 28, len = base - top;
    for (let i = 0; i < pairs; i++) {
      const y = base - 8 - (i / Math.max(1, pairs - 0.4)) * (len - 16);
      const sc = 1 - i * 0.05;
      parts.push(ellipse(-off * sc, y - ll * 0.25, lw * sc, ll * sc, -1.2, teeth));
      parts.push(ellipse(off * sc, y - ll * 0.25, lw * sc, ll * sc, 1.2, teeth));
    }
    parts.push(ellipse(0, top + ll * 0.75, lw, ll * 1.05, 0, teeth));
    return { body: parts.join(" "), veins: veins.join(" "), stem: `M0,${f(base + 6)} L0,${f(top + 4)}` };
  }

  // Palmately compound (horse chestnut): obovate leaflets radiating from one point.
  function digitate(count, spread) {
    const parts = [], veins = [];
    for (let i = 0; i < count; i++) {
      const a = -spread / 2 + (spread * i) / (count - 1);
      const len = 30 - Math.abs(a) * 6;
      const cx = Math.sin(a) * len * 0.6, cy = 6 - Math.cos(a) * len * 0.6;
      parts.push(ellipse(cx, cy, 7.5 - Math.abs(a) * 1.2, len * 0.62, a, 9));
      veins.push(`M0,6 L${f(Math.sin(a) * len * 1.1)},${f(6 - Math.cos(a) * len * 1.1)}`);
    }
    return { body: parts.join(" "), veins: veins.join(" "), stem: "M0,6 L0,34" };
  }

  // Needle spray (yew).
  function needles() {
    const parts = [];
    for (let i = 0; i < 13; i++) {
      const y = 26 - i * 5.2, l = 22 - Math.abs(i - 5) * 1.4;
      for (const sd of [-1, 1]) {
        const x0 = 0, x1 = sd * l, y1 = y - 7;
        parts.push(`M${x0},${f(y + 1.3)} Q${f(sd * l * 0.5)},${f(y - 1)} ${f(x1)},${f(y1)} Q${f(sd * l * 0.5)},${f(y - 4.6)} ${x0},${f(y - 1.3)} Z`);
      }
    }
    parts.push(`M-1.6,-40 Q0,-48 1.6,-40 L1.6,30 L-1.6,30 Z`);
    return { body: parts.join(" "), veins: "", stem: "M0,30 L0,36" };
  }

  const sinp = (s, p = 1) => Math.pow(Math.sin(Math.PI * Math.min(1, Math.max(0, s))), p);

  const LEAVES = {
    flame:    { ar: "اللهب", en: "Flame", make: () => ({ body: "M0,30 C-5,24 -31,10 -29,-9 C-27,-27 -9,-35 0,-42 C9,-35 27,-27 29,-9 C31,10 5,24 0,30 Z",
                 veins: "M0,27 L0,-35 M0,10 L-15,-3 M0,-4 L15,-17 M0,-15 L-12,-26 M0,18 L13,6", stem: "" }) },
    alder:    { ar: "الجار", en: "Alder", make: () => simple({ w: s => 31 * sinp(Math.pow(s, 1.25) * 0.93 + 0.035, 0.75) * (s > 0.92 ? 0.8 : 1), teeth: 26, tooth: 0.07 }) },
    ash:      { ar: "الدردار", en: "Ash", make: () => pinnate(3, 12, 6.5, 13, 0) },
    beech:    { ar: "الزان", en: "Beech", make: () => simple({ w: s => 25 * sinp(Math.pow(s, 0.85), 0.9) * (1 + 0.04 * Math.sin(s * 40)) }) },
    cherry:   { ar: "الكرز", en: "Cherry", make: () => simple({ w: s => 22 * sinp(Math.pow(s, 0.95), 1.05), teeth: 34, tooth: 0.06 }) },
    oak:      { ar: "البلوط", en: "English oak", make: () => simple({ w: s => 29 * sinp(Math.pow(s, 0.9), 0.7) * (0.5 + 0.5 * Math.pow(Math.abs(Math.sin(Math.PI * s * 4.6)), 0.55)) + 2.5 }) },
    eucalyptus:{ ar: "الكينا", en: "Eucalyptus", make: () => simple({ L: 80, y0: 32, w: s => 9.5 * sinp(Math.pow(s, 0.8), 1.2), curve: 0.55 }) },
    fieldmaple:{ ar: "القيقب الحقلي", en: "Field maple", make: () => polar({ cy: 6, veinsAt: [0, -1.25, 1.25, -2.4, 2.4],
                 r: lobed([[0, 22, .55], [-1.25, 19, .5], [1.25, 19, .5], [-2.4, 10, .42], [2.4, 10, .42]], 12, 2, 0, 0) }) },
    hawthorn: { ar: "الزعرور", en: "Hawthorn", make: () => simple({ w: s => 30 * sinp(Math.pow(s, 0.75), 0.6) * (0.3 + 0.7 * Math.pow(Math.abs(Math.sin(Math.PI * s * 3.6)), 1.6)) + 2.5, teeth: 30, tooth: 0.08 }) },
    hazel:    { ar: "البندق", en: "Hazel", make: () => simple({ w: s => 32 * sinp(Math.pow(s, 0.85) * 0.96, 0.72) * (s > 0.9 ? 0.6 : 1), teeth: 30, tooth: 0.08 }) },
    holly:    { ar: "البهشية", en: "Holly", make: () => simple({ w: s => 22 * sinp(Math.pow(s, 0.9), 0.85), teeth: 6, tooth: 0.45 }) },
    horsechestnut:{ ar: "كستناء الحصان", en: "Horse chestnut", make: () => digitate(7, 3.4) },
    ivy:      { ar: "اللبلاب", en: "Ivy", make: () => polar({ cy: 8, veinsAt: [0, -1.2, 1.2, -2.3, 2.3],
                 r: lobed([[0, 24, .62], [-1.2, 18, .55], [1.2, 18, .55], [-2.3, 8, .5], [2.3, 8, .5]], 13, 2.2, 0, 0) }) },
    rowan:    { ar: "الغبيراء", en: "Rowan", make: () => pinnate(6, 8.5, 3.4, 8.5, 12) },
    birch:    { ar: "البتولا الفضية", en: "Silver birch", make: () => simple({ w: s => 30 * Math.min(1, s * 5.5) * Math.pow(1 - s, 0.85), teeth: 18, tooth: 0.12 }) },
    sycamore: { ar: "الجميز", en: "Sycamore", make: () => polar({ cy: 6, veinsAt: [0, -1.25, 1.25, -2.4, 2.4],
                 r: lobed([[0, 30, .4], [-1.25, 25, .38], [1.25, 25, .38], [-2.4, 12, .32], [2.4, 12, .32]], 9, 1.3, 18, .05) }) },
    yew:      { ar: "الطقسوس", en: "Yew", make: () => needles() },
  };
  const cache = {};
  function leafShape(kind) {
    if (!LEAVES[kind]) kind = "flame";
    return cache[kind] || (cache[kind] = LEAVES[kind].make());
  }

  // Colour schemes. Natural greens vary slightly per leaf (seed) so the tree looks alive.
  const NEON = {
    fire: "#ff6a00", cyan: "#00e5ff", violet: "#b14dff", lime: "#39ff14",
    pink: "#ff2bd6", gold: "#ffd400", ice: "#dff3ff", red: "#ff1744", blue: "#2979ff"
  };
  const NEON_NAMES = { fire: ["لهب", "Fire"], cyan: ["سماوي", "Cyan"], violet: ["بنفسجي", "Violet"], lime: ["أخضر نيون", "Lime"],
    pink: ["وردي", "Pink"], gold: ["ذهبي", "Gold"], ice: ["جليدي", "Ice"], red: ["أحمر", "Red"], blue: ["أزرق", "Blue"] };

  function hexToHsl(hex) {
    const n = parseInt(hex.slice(1), 16); let r = (n >> 16) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b); let h = 0, s = 0; const l = (mx + mn) / 2;
    if (mx !== mn) { const d = mx - mn; s = l > .5 ? d / (2 - mx - mn) : d / (mx + mn);
      h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h *= 60; }
    return [h, s * 100, l * 100];
  }
  const hsl = (h, s, l, a = 1) => `hsla(${f(h)},${f(s)}%,${f(l)}%,${a})`;

  /* Returns paint for one leaf: {fill stops [3], edge, vein, glow}. */
  function leafPaint(mode, color, seed) {
    const j = ((seed * 9301 + 49297) % 233280) / 233280; // 0..1 deterministic
    if (mode === "natural") {
      const h = 95 + j * 30, l = 30 + j * 14;
      return { stops: [hsl(h, 55, l + 18), hsl(h, 60, l + 6), hsl(h + 5, 62, l - 6)], edge: hsl(h, 55, l - 14), vein: hsl(h, 50, l - 16, .75), glow: null };
    }
    if (mode === "autumn") {
      const h = 8 + j * 40, l = 42 + j * 10;
      return { stops: [hsl(h + 12, 95, l + 18), hsl(h, 92, l), hsl(h - 6, 85, l - 16)], edge: hsl(h - 6, 70, l - 22), vein: hsl(h - 10, 70, l - 25, .7), glow: null };
    }
    // neon: luminous fill in the chosen colour with a bright edge and outer glow
    const [h, s] = hexToHsl(color || NEON.fire);
    return { stops: [hsl(h, Math.min(100, s), 92), hsl(h, Math.min(100, s), 62), hsl(h, Math.min(100, s), 30)], edge: hsl(h, 100, 80), vein: hsl(h, 80, 22, .6), glow: color || NEON.fire };
  }

  global.NasabLeaves = { LEAVES, leafShape, leafPaint, NEON, NEON_NAMES, hexToHsl };
})(typeof window !== "undefined" ? window : globalThis);
