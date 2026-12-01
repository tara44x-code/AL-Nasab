/* Nasab — exports: print-size PNG (tiled, streamed, up to 32000 px), SVG, and the lineage book (HTML → PDF). */
(function (global) {
  "use strict";
  const NS = "http://www.w3.org/2000/svg";

  function buildSVG(svg, opts) {
    const world = svg.querySelector("#world");
    const bb = world.getBBox();
    const pad = 120, titleH = opts.title ? Math.max(200, bb.width * 0.07) : 0;
    const box = { x: bb.x - pad, y: bb.y - pad - titleH, w: bb.width + 2 * pad, h: bb.height + 2 * pad + titleH };
    const c = svg.cloneNode(true);
    c.removeAttribute("id"); c.removeAttribute("class");
    c.style.cssText = "--neon:" + (opts.neon || "#ff6a00");
    const w = c.querySelector("#world"); w.removeAttribute("transform");
    c.querySelectorAll(".dim").forEach(e => e.classList.remove("dim"));
    c.querySelectorAll(".sel").forEach(e => e.classList.remove("sel"));
    c.querySelectorAll("#g-rim .hl").forEach(e => e.classList.remove("hl"));
    const back = document.createElementNS(NS, "g");
    const defs = c.querySelector("defs");
    if (opts.bg === "night" || opts.bg === "paper") {
      const rg = document.createElementNS(NS, "radialGradient");
      rg.setAttribute("id", "bgx"); rg.setAttribute("cx", "50%"); rg.setAttribute("cy", opts.bg === "night" ? "100%" : "45%"); rg.setAttribute("r", "95%");
      const stops = opts.bg === "night" ? [["0", "#3a1205"], [".42", "#170603"], [".78", "#070201"], ["1", "#030100"]] : [["0", "#fbf6ec"], ["1", "#ebe0cb"]];
      stops.forEach(([o, col]) => { const s = document.createElementNS(NS, "stop"); s.setAttribute("offset", o); s.setAttribute("stop-color", col); rg.appendChild(s); });
      defs.appendChild(rg);
      const r = document.createElementNS(NS, "rect");
      Object.entries({ x: box.x - 5, y: box.y - 5, width: box.w + 10, height: box.h + 10, fill: "url(#bgx)" }).forEach(([k, v]) => r.setAttribute(k, v));
      back.appendChild(r);
      if (opts.bg === "night" && opts.embers) {
        let seed = 11; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
        const n = Math.min(600, Math.round(box.w * box.h / 40000));
        for (let i = 0; i < n; i++) {
          const cc = document.createElementNS(NS, "circle");
          cc.setAttribute("cx", box.x + rnd() * box.w); cc.setAttribute("cy", box.y + box.h * (0.2 + 0.8 * Math.pow(rnd(), 0.6)));
          cc.setAttribute("r", 1 + rnd() * 3); cc.setAttribute("fill", opts.neon || "#ff8a00"); cc.setAttribute("opacity", (0.25 + rnd() * 0.6).toFixed(2));
          back.appendChild(cc);
        }
      }
    }
    if (opts.title) {
      const fs = titleH * 0.4;
      const t = document.createElementNS(NS, "text");
      Object.entries({ x: box.x + box.w / 2, y: box.y + titleH * 0.5, "font-size": fs.toFixed(0), "text-anchor": "middle", "font-weight": "800",
        "font-family": "Segoe UI, Tahoma, Arial, sans-serif", fill: opts.bg === "paper" ? "#2a1a0c" : "#fff3d6", filter: opts.bg === "paper" ? "" : "url(#neonGlow)" }).forEach(([k, v]) => t.setAttribute(k, v));
      t.textContent = opts.title; back.appendChild(t);
      if (opts.subtitle) {
        const s = t.cloneNode(false); s.setAttribute("y", box.y + titleH * 0.5 + fs * 0.75); s.setAttribute("font-size", (fs * 0.32).toFixed(0));
        s.setAttribute("font-weight", "600"); s.removeAttribute("filter"); s.setAttribute("fill", opts.bg === "paper" ? "#6d5135" : "#e9c79c"); s.textContent = opts.subtitle; back.appendChild(s);
      }
    }
    w.parentNode.insertBefore(back, w);
    c.setAttribute("preserveAspectRatio", "none");
    c.setAttribute("viewBox", "__VB__"); c.setAttribute("width", "__W__"); c.setAttribute("height", "__H__");
    c.setAttribute("xmlns", NS); c.setAttribute("xmlns:xlink", "http://www.w3.org/1999/xlink");
    if (opts.bg === "paper") c.setAttribute("class", "paper");
    return { str: new XMLSerializer().serializeToString(c), box };
  }

  function svgFile(svg, opts) {
    const { str, box } = buildSVG(svg, opts);
    return new Blob([str.replace("__VB__", `${box.x} ${box.y} ${box.w} ${box.h}`).replace('"__W__"', `"${Math.round(box.w)}"`).replace('"__H__"', `"${Math.round(box.h)}"`)], { type: "image/svg+xml" });
  }

  const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  const crc32 = b => { let c = 0xFFFFFFFF; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
  function chunk(type, data) {
    const o = new Uint8Array(12 + data.length), dv = new DataView(o.buffer);
    dv.setUint32(0, data.length); for (let i = 0; i < 4; i++) o[4 + i] = type.charCodeAt(i); o.set(data, 8);
    dv.setUint32(8 + data.length, crc32(o.subarray(4, 8 + data.length))); return o;
  }
  const loadImg = url => new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = rej; im.src = url; });

  async function png(svg, opts, longSide, onProgress) {
    const { str, box } = buildSVG(svg, opts);
    const scale = longSide / Math.max(box.w, box.h);
    const W = Math.round(box.w * scale), H = Math.round(box.h * scale);
    const stripH = Math.max(64, Math.min(4096, Math.floor(12e6 / W)));
    const canvas = document.createElement("canvas"); canvas.width = W; canvas.height = Math.min(stripH, H);
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    const strip = async (y0, h) => {
      const s = str.replace("__VB__", `${box.x} ${box.y + y0 / scale} ${box.w} ${h / scale}`).replace('"__W__"', `"${W}"`).replace('"__H__"', `"${h}"`);
      const url = URL.createObjectURL(new Blob([s], { type: "image/svg+xml" }));
      try { const im = await loadImg(url); ctx.clearRect(0, 0, W, canvas.height); ctx.drawImage(im, 0, 0, W, h); return ctx.getImageData(0, 0, W, h); }
      finally { URL.revokeObjectURL(url); }
    };
    const cs = new CompressionStream("deflate"), wr = cs.writable.getWriter(), parts = [];
    const reading = (async () => { const rd = cs.readable.getReader(); for (;;) { const { value, done } = await rd.read(); if (done) break; parts.push(chunk("IDAT", value)); } })();
    const row = W * 4;
    for (let y0 = 0; y0 < H; y0 += stripH) {
      const h = Math.min(stripH, H - y0), img = await strip(y0, h);
      const buf = new Uint8Array(h * (row + 1));
      for (let r = 0; r < h; r++) { buf[r * (row + 1)] = 0; buf.set(img.data.subarray(r * row, (r + 1) * row), r * (row + 1) + 1); }
      await wr.write(buf); onProgress && onProgress((y0 + h) / H);
      await new Promise(r => setTimeout(r, 0));
    }
    await wr.close(); await reading;
    const ih = new Uint8Array(13), dv = new DataView(ih.buffer); dv.setUint32(0, W); dv.setUint32(4, H); ih[8] = 8; ih[9] = 6;
    const ph = new Uint8Array(9), dp = new DataView(ph.buffer); dp.setUint32(0, 11811); dp.setUint32(4, 11811); ph[8] = 1;
    return { blob: new Blob([new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ih), chunk("pHYs", ph), ...parts, chunk("IEND", new Uint8Array(0))], { type: "image/png" }), W, H };
  }

  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  /* Lineage book: cover with the tree picture, then one chapter per unit, each listing its members by generation. */
  function bookHTML(store, t, opts) {
    const lang = store.settings.lang, rtl = lang !== "en";
    const nm = n => (lang === "en" ? n.name_en || n.name : n.name || n.name_en) || "—";
    const roots = opts.rootId ? [store.byId[opts.rootId]] : store.roots();
    const isGroup = n => n.type !== "person";
    const chapters = [];
    const visit = n => { if (isGroup(n)) { chapters.push(n); store.kids(n.id).forEach(visit); } };
    roots.forEach(r => isGroup(r) ? visit(r) : chapters.push(r));
    const personLine = p => {
      const anc = store.ancestors(p.id).filter(a => a.type === "person").map(nm).join(t.bin);
      const bits = [];
      if (p.title) bits.push(esc(p.title));
      if (p.born) bits.push(esc(t.f_born) + ": " + esc(p.born));
      if (p.deceased || p.died) bits.push(esc(t.deceasedTag) + (p.died ? " " + esc(p.died) : ""));
      return `<tr><td class="g">${store.ancestors(p.id).filter(a => a.type === "person").length}</td><td><b>${esc(anc)}</b>${bits.length ? `<div class="m">${bits.join(" · ")}</div>` : ""}${p.notes ? `<div class="m">${esc(p.notes)}</div>` : ""}</td></tr>`;
    };
    const chapterHTML = ch => {
      // persons directly in this unit (not inside a sub-unit)
      const people = [];
      const walk = n => store.kids(n.id).forEach(k => { if (k.type === "person") { people.push(k); walk(k); } });
      if (ch.type === "person") { people.push(ch); walk(ch); } else walk(ch);
      if (!people.length && ch.type !== "person") return `<section class="ch"><h2><span>${esc(t[ch.type])}</span> ${esc(nm(ch))}</h2><p class="m">${esc(store.ancestors(ch.id).slice(1).map(a => t[a.type] + " " + nm(a)).join(" · "))}</p></section>`;
      return `<section class="ch"><h2><span>${esc(t[ch.type] || "")}</span> ${esc(nm(ch))}</h2>
        <p class="m">${esc(store.ancestors(ch.id).slice(1).filter(isGroup).map(a => t[a.type] + " " + nm(a)).join(" · "))} — ${people.length} ${esc(t.persons)}</p>
        <table>${people.map(personLine).join("")}</table></section>`;
    };
    const title = roots.length === 1 ? (t[roots[0].type] || "") + " " + nm(roots[0]) : t.appName;
    return `<!DOCTYPE html><html lang="${lang}" dir="${rtl ? "rtl" : "ltr"}"><head><meta charset="utf-8"><title>${esc(title)}</title><style>
      @page{size:${opts.paper || "A4"} portrait;margin:16mm 14mm}
      body{font:11.5pt/1.7 "Segoe UI",Tahoma,Arial,sans-serif;color:#1d140b;margin:0}
      .cover{height:257mm;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;page-break-after:always}
      .cover h1{font-size:34pt;margin:0 0 4mm}.cover p{color:#6d5135;margin:0}
      .cover img{max-width:100%;max-height:170mm;margin:8mm 0;border-radius:4mm}
      .ch{page-break-before:always}.ch h2{font-size:20pt;margin:0 0 2mm;border-bottom:2px solid #c36a1c;padding-bottom:2mm}
      .ch h2 span{font-size:12pt;color:#c36a1c;font-weight:700}
      table{width:100%;border-collapse:collapse}td{padding:2.2mm 2mm;border-bottom:1px solid #e5d8c3;vertical-align:top}
      td.g{width:9mm;color:#c36a1c;font-weight:700;text-align:center}.m{color:#6d5135;font-size:10pt}
      footer{position:fixed;bottom:-10mm;width:100%;text-align:center;font-size:9pt;color:#9a8468}
    </style></head><body>
      <div class="cover"><h1>${esc(title)}</h1><p>${esc(t.book.replace(/\s*\(PDF\)/, ""))}</p>${opts.image ? `<img src="${opts.image}">` : ""}<p>${esc(opts.subtitle || "")}</p><p style="margin-top:6mm">${new Date().toLocaleDateString(lang === "en" ? "en-GB" : "ar-IQ")}</p></div>
      ${chapters.map(chapterHTML).join("")}
      <footer>${esc(t.appName)}</footer>
    </body></html>`;
  }

  global.NasabExport = { buildSVG, svgFile, png, bookHTML };
})(window);
