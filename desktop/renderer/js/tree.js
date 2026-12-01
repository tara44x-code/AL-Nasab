/* Nasab — organic tree renderer.
   Draws a real-looking tree (tapered bark branches, flared trunk, small twigs) whose forks are the
   lineage. Group nodes (tribe/clan/fakhdh/bayt) become medallions on the branches; persons become leaves. */
(function (global) {
  "use strict";
  const NS = "http://www.w3.org/2000/svg";
  const L = global.NasabLeaves;
  const f = n => (Math.round(n * 10) / 10).toString();
  const GROUPS = { tribe: 4, clan: 3, fakhdh: 2, bayt: 1 };

  function E(tag, attrs, parent) {
    const e = document.createElementNS(NS, tag);
    if (attrs) for (const k in attrs) if (attrs[k] !== undefined && attrs[k] !== null) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  }
  function rng(seed) { let s = (seed * 2654435761) >>> 0 || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
  function hashStr(str) { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }

  /* ---------------- layout ---------------- */
  // model: {byId, kids(id) -> [nodes], roots: [nodes]}
  function layout(model, opts) {
    const pos = {};
    const roots = model.roots;
    const S = opts.spacing || 118;
    const leaves = {}, desc = {};
    const walk = (n, d, parent) => {
      const ks = model.kids(n.id);
      pos[n.id] = { d, parent };
      let lc = 0, dc = 0;
      for (const k of ks) { walk(k, d + 1, n.id); lc += leaves[k.id]; dc += 1 + desc[k.id]; }
      leaves[n.id] = Math.max(1, lc); desc[n.id] = dc;
    };
    // with several roots we hang them under a virtual crown point at the trunk top
    const virtual = roots.length > 1;
    roots.forEach(r => walk(r, virtual ? 1 : 0, virtual ? "__v" : null));
    const total = roots.reduce((a, r) => a + leaves[r.id], 0) || 1;
    const all = Object.keys(pos);
    const maxD = all.reduce((m, id) => Math.max(m, pos[id].d), 0);

    if (opts.layout === "levels") {
      let cursor = 0;
      const place = (n) => {
        const ks = model.kids(n.id);
        if (!ks.length) { pos[n.id].u = cursor; cursor += 1; }
        else { ks.forEach(place); pos[n.id].u = (pos[ks[0].id].u + pos[ks[ks.length - 1].id].u) / 2; }
      };
      roots.forEach((r, i) => { if (i) cursor += 0.6; place(r); });
      const mid = (cursor - 1) / 2, flip = opts.rtl ? -1 : 1;
      const SY = opts.levelGap || 190;
      for (const id of all) { const p = pos[id]; p.x = flip * (p.u - mid) * S; p.y = -(p.d * SY) - (p.d ? 60 : 0); p.ang = 0; }
    } else {
      // crown: angular sectors proportional to leaf counts, radius grows per generation as needed
      const span = (opts.spread || 150) * Math.PI / 180;
      const flip = opts.rtl ? -1 : 1;
      let a0 = -span / 2;
      const assign = (n, from, width) => {
        pos[n.id].a = flip * (from + width / 2);
        let cur = from;
        for (const k of model.kids(n.id)) { const w = width * leaves[k.id] / leaves[n.id]; assign(k, cur, w); cur += w; }
      };
      for (const r of roots) { const w = span * leaves[r.id] / total; assign(r, a0, w); a0 += w; }
      if (!virtual && roots[0]) pos[roots[0].id].a = 0;
      // radius per depth: consecutive nodes on the same ring must be S apart
      const rings = {};
      for (const id of all) (rings[pos[id].d] ||= []).push(pos[id].a);
      const R = [0];
      const Rmin = opts.ringGap || 165;
      for (let d = 1; d <= maxD; d++) {
        const as = (rings[d] || []).slice().sort((x, y) => x - y);
        let gap = Infinity; for (let i = 1; i < as.length; i++) gap = Math.min(gap, as[i] - as[i - 1]);
        const need = isFinite(gap) && gap > 0 ? S / (2 * Math.sin(gap / 2)) : 0;
        R[d] = Math.max(R[d - 1] + Rmin * (d === 1 ? 0.9 : 1), need);
      }
      for (const id of all) {
        const p = pos[id];
        const r = R[p.d] || 0;
        p.x = Math.sin(p.a) * r; p.y = -Math.cos(p.a) * r * 0.86 - (p.d ? 40 : 0); // slightly flattened dome
        p.ang = p.a * 180 / Math.PI;
      }
    }
    if (virtual) pos.__v = { x: 0, y: 0, d: 0, ang: 0, virtual: true };
    return { pos, desc, leaves, maxD, total };
  }

  /* ---------------- geometry ---------------- */
  function bez(p0, p1, p2, p3, t) {
    const u = 1 - t;
    return [u * u * u * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * p3[0],
            u * u * u * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * p3[1]];
  }
  // Tapered filled ribbon along a cubic curve.
  function ribbon(p0, p1, p2, p3, w0, w1, n = 18) {
    const L = [], R = [];
    let prev = p0;
    for (let i = 0; i <= n; i++) {
      const t = i / n, p = bez(p0, p1, p2, p3, t);
      const q = bez(p0, p1, p2, p3, Math.min(1, t + 0.02)), o = bez(p0, p1, p2, p3, Math.max(0, t - 0.02));
      let dx = q[0] - o[0], dy = q[1] - o[1]; const len = Math.hypot(dx, dy) || 1; dx /= len; dy /= len;
      const w = (w0 + (w1 - w0) * Math.pow(t, 0.8)) / 2;
      L.push([p[0] - dy * w, p[1] + dx * w]); R.push([p[0] + dy * w, p[1] - dx * w]);
      prev = p;
    }
    const end = R[R.length - 1], endL = L[L.length - 1];
    let d = "M" + L.map(p => f(p[0]) + "," + f(p[1])).join(" L");
    d += ` Q${f(prev[0] + (end[0] - endL[0]) * 0 + (prev[0] - p2[0]) * 0.05)},${f(prev[1] + (prev[1] - p2[1]) * 0.05)} ${f(end[0])},${f(end[1])}`;
    d += " L" + R.reverse().map(p => f(p[0]) + "," + f(p[1])).join(" L") + " Z";
    return d;
  }
  const dirOf = deg => [Math.sin(deg * Math.PI / 180), -Math.cos(deg * Math.PI / 180)];

  /* ---------------- render ---------------- */
  // opts: {layout, rtl, barkStyle:'natural'|'neon'|'both', neon:'#hex', twigs:bool, leafFor(node)->{kind,mode,color,png}, label(node)->[a,b],
  //        photoFor(node)->dataURI|null, deceased(node)->bool, groupLabel(type)->text, sel, highlight:Set}
  function render(svg, model, opts) {
    const world = svg.querySelector("#world");
    const gTrunk = world.querySelector("#g-trunk"), gBr = world.querySelector("#g-branches"), gRim = world.querySelector("#g-rim"),
          gTw = world.querySelector("#g-twigs"), gNodes = world.querySelector("#g-nodes"), gDefs = svg.querySelector("#leaf-defs");
    for (const g of [gTrunk, gBr, gRim, gTw, gNodes, gDefs]) g.textContent = "";
    const lay = layout(model, opts);
    const { pos, desc, total } = lay;
    const bark = opts.barkStyle || "both";
    const neon = opts.neon || "#ff6a00";
    const rimOn = bark !== "natural";
    const barkFill = bark === "neon" ? "#120604" : "url(#barkGrad)";
    gBr.setAttribute("filter", bark === "neon" ? "" : "url(#barkTex)");
    gTrunk.setAttribute("filter", bark === "neon" ? "" : "url(#barkTex)");
    gRim.setAttribute("stroke", neon);
    gRim.style.display = rimOn ? "" : "none";
    svg.classList.toggle("rim-neon", bark === "neon");
    svg.style.setProperty("--neon", neon);

    const widthOf = id => 8 + 5.4 * Math.sqrt((desc[id] || 0) + 1);
    const nodeR = n => !n ? 0 : GROUPS[n.type] ? 44 + GROUPS[n.type] * 6 : 32;
    const hl = opts.highlight || null;

    // trunk from ground to the crown point
    const top = pos.__v || pos[model.roots[0] && model.roots[0].id];
    if (top) {
      const tw = 34 + 8 * Math.sqrt(total + 1), H = 300 + Math.min(220, total * 2);
      const x = top.x, y = top.y, gy = y + H;
      const d = `M${f(x - tw * .42)},${f(y)} C${f(x - tw * .5)},${f(y + H * .45)} ${f(x - tw * .55)},${f(gy - H * .25)} ${f(x - tw * 1.25)},${f(gy)}
        L${f(x - tw * .35)},${f(gy - 8)} L${f(x + tw * .1)},${f(gy + 6)} L${f(x + tw * 1.3)},${f(gy)}
        C${f(x + tw * .55)},${f(gy - H * .22)} ${f(x + tw * .5)},${f(y + H * .45)} ${f(x + tw * .42)},${f(y)} Z`;
      E("path", { d, fill: barkFill }, gTrunk);
      E("path", { d }, gRim);
      // ground glow / shadow
      E("ellipse", { cx: f(x), cy: f(gy + 4), rx: f(tw * 6), ry: 34, fill: "url(#ground)", class: "ground" }, gTrunk).parentNode.insertBefore(gTrunk.lastChild, gTrunk.firstChild);
      // a few roots
      const rr = rng(7);
      for (const s of [-1, 1]) for (let i = 0; i < 2; i++) {
        const len = tw * (1.6 + rr() * 1.6), w = tw * (.32 - i * .1);
        const p0 = [x + s * tw * (.5 + i * .3), gy - 10], p3 = [x + s * (tw * .5 + len), gy + 10 + rr() * 12];
        const rd = ribbon(p0, [p0[0] + s * len * .3, gy - 2], [p3[0] - s * len * .3, p3[1] - 4], p3, w, 2);
        E("path", { d: rd, fill: barkFill }, gTrunk); E("path", { d: rd }, gRim);
      }
      if (pos.__v) pos.__v.y = y;
      top.trunkW = tw;
    }

    // branches
    const ids = Object.keys(pos).filter(id => id !== "__v");
    for (const id of ids) {
      const p = pos[id]; if (p.parent == null) continue;
      const q = pos[p.parent];
      const parentNode = model.byId[p.parent];
      const w1 = widthOf(id), w0 = Math.min(w1 * 1.35 + 2, q.virtual ? w1 * 1.6 : widthOf(p.parent) * 0.95);
      const dist = Math.hypot(p.x - q.x, p.y - q.y);
      const da = opts.layout === "levels" ? [0, -1] : dirOf(q.virtual ? p.ang * .6 : q.ang);
      const dc = opts.layout === "levels" ? [0, -1] : dirOf(p.ang);
      const r0 = q.virtual ? 0 : nodeR(parentNode) * .5, r1 = nodeR(model.byId[id]) * .55;
      const p0 = [q.x + da[0] * r0, q.y + da[1] * r0];
      const p3 = [p.x - dc[0] * r1, p.y - dc[1] * r1];
      const k = dist * .38;
      const p1 = [p0[0] + da[0] * k, p0[1] + da[1] * k], p2 = [p3[0] - dc[0] * k, p3[1] - dc[1] * k];
      const d = ribbon(p0, p1, p2, p3, w0, w1 * .7);
      const dim = hl && !hl.has(id);
      E("path", { d, fill: barkFill, "data-id": id, class: dim ? "dim" : null }, gBr);
      E("path", { d, "data-id": id, class: dim ? "dim" : hl ? "hl" : null }, gRim);
      // decorative twigs
      if (opts.twigs !== false) {
        const rr = rng(hashStr(id));
        const nt = dist > 140 ? 2 : 1;
        for (let i = 0; i < nt; i++) {
          const t = .35 + rr() * .4, b = bez(p0, p1, p2, p3, t), b2 = bez(p0, p1, p2, p3, t + .02);
          let ang = Math.atan2(b2[0] - b[0], -(b2[1] - b[1])) + (rr() < .5 ? -1 : 1) * (.45 + rr() * .4);
          const len = 22 + rr() * 34, w = Math.max(1.6, (w0 + (w1 - w0) * t) * .35);
          const e = [b[0] + Math.sin(ang) * len, b[1] - Math.cos(ang) * len];
          const m = [b[0] + Math.sin(ang - .25) * len * .5, b[1] - Math.cos(ang - .25) * len * .5];
          const td = ribbon(b, m, m, e, w, .6, 8);
          E("path", { d: td, fill: barkFill, class: dim ? "dim" : null }, gTw);
          if (rimOn) E("path", { d: td, class: dim ? "dim" : null }, gRim);
        }
      }
    }

    // nodes (leaves and medallions)
    let gi = 0;
    const order = ids.slice().sort((a, b) => pos[a].d - pos[b].d);
    for (const id of order) {
      const n = model.byId[id], p = pos[id];
      const g = E("g", { class: "node" + (opts.sel === id ? " sel" : "") + (hl && !hl.has(id) ? " dim" : ""), "data-id": id, transform: `translate(${f(p.x)},${f(p.y)})` }, gNodes);
      const lab = opts.label(n);
      if (GROUPS[n.type]) {
        const r = nodeR(n), col = opts.groupColor ? opts.groupColor(n) : neon;
        E("circle", { r: f(r + 6), class: "med-halo", stroke: col }, g);
        E("circle", { r: f(r), class: "med", stroke: col }, g);
        E("circle", { r: f(r - 6), class: "med-in", stroke: col }, g);
        const t1 = E("text", { y: f(-r * .36), class: "med-lvl", fill: col }, g); t1.textContent = opts.groupLabel(n.type);
        const nm = lab[0] || "";
        const fs = Math.min(20, (r * 1.7) / Math.max(3, [...nm].length) * 1.6);
        const t2 = E("text", { y: f(r * .14), class: "med-name", "font-size": f(fs) }, g); t2.textContent = nm;
        if (lab[1]) { const t3 = E("text", { y: f(r * .5), class: "med-alt" }, g); t3.textContent = lab[1]; }
        continue;
      }
      const lf = opts.leafFor(n);
      const sc = (p.d === 0 && !pos.__v ? 1.6 : 1.25) * (opts.leafScale || 1);
      const inner = E("g", { transform: `rotate(${f(p.ang * .85)}) scale(${sc})` }, g);
      if (lf.png) {
        const im = E("image", { x: -36, y: -46, width: 72, height: 80, preserveAspectRatio: "xMidYMid meet", class: lf.glow ? "pngleaf glow" : "pngleaf" }, inner);
        im.setAttribute("href", lf.png);
      } else {
        const shape = L.leafShape(lf.kind);
        const paint = L.leafPaint(lf.mode, lf.color, hashStr(id) % 1000);
        const gid = "lg" + (gi++);
        const rg = E("radialGradient", { id: gid, cx: "50%", cy: "60%", r: "70%" }, gDefs);
        paint.stops.forEach((c, i) => E("stop", { offset: [0, .55, 1][i], "stop-color": c }, rg));
        const body = E("g", { class: paint.glow ? "leafbody neon" : "leafbody", style: paint.glow ? `--glow:${paint.glow}` : null }, inner);
        if (shape.stem) E("path", { d: shape.stem, stroke: paint.edge, "stroke-width": 2.4, fill: "none", "stroke-linecap": "round" }, body);
        E("path", { d: shape.body, fill: `url(#${gid})`, stroke: paint.edge, "stroke-width": 1.2, class: "lb" }, body);
        if (shape.veins) E("path", { d: shape.veins, stroke: paint.vein, "stroke-width": .9, fill: "none" }, body);
      }
      if (opts.deceased && opts.deceased(n)) E("circle", { r: 5, cx: 0, cy: -30 * sc, class: "dead-dot" }, g);
      const photo = opts.photoFor && opts.photoFor(n);
      let ty = 0;
      if (photo) {
        const cid = "pc" + (gi++);
        const cp = E("clipPath", { id: cid }, gDefs); E("circle", { r: 15, cy: -9 }, cp);
        const im = E("image", { x: -15, y: -24, width: 30, height: 30, "clip-path": `url(#${cid})`, preserveAspectRatio: "xMidYMid slice" }, g);
        im.setAttribute("href", photo);
        E("circle", { r: 15, cy: -9, class: "photo-ring" }, g);
        ty = 17;
      }
      lab.forEach((s, i) => {
        const len = [...s].length;
        let fs = (len > 6 ? Math.max(9.5, 15 * 6 / len) : 15) * sc * (i ? .72 : 1);
        const y = ty + (lab.length > 1 ? (i ? 12 : -5) : 0) * sc;
        const t = E("text", { y: f(y), class: "lbl" + (i ? " lbl2" : ""), "font-size": f(fs), "stroke-width": f(fs / 3.4) }, g);
        t.textContent = s;
      });
    }
    return lay;
  }

  global.NasabTree = { render, layout, GROUPS };
})(window);
