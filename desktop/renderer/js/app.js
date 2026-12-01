/* Nasab — application UI. */
(function () {
  "use strict";
  const S = window.NasabStore, TR = window.NasabTree, LV = window.NasabLeaves, X = window.NasabExport;
  const $ = id => document.getElementById(id);
  const svg = $("stage"), world = $("world");
  const GROUP = { tribe: 1, clan: 1, fakhdh: 1, bayt: 1 };
  const view = { rootId: null, sel: null, k: 1, tx: 0, ty: 0, touched: false };
  let T = window.NasabI18n.ar;
  const t = (k, vars) => { let s = T[k] != null ? T[k] : k; if (vars) for (const v in vars) s = s.replace("{" + v + "}", vars[v]); return s; };

  /* ---------- small DOM helpers ---------- */
  function H(tag, props, ...kids) {
    const e = document.createElement(tag);
    if (props) for (const k in props) {
      const v = props[k]; if (v == null || v === false) continue;
      if (k === "class") e.className = v; else if (k === "text") e.textContent = v;
      else if (k.startsWith("on")) e.addEventListener(k.slice(2), v); else if (k === "style") e.style.cssText = v;
      else if (k in e && typeof v !== "string") e[k] = v; else e.setAttribute(k, v === true ? "" : v);
    }
    kids.flat().forEach(c => c != null && c !== false && e.append(c.nodeType ? c : String(c)));
    return e;
  }
  const icon = name => { const s = document.createElementNS("http://www.w3.org/2000/svg", "svg"); s.setAttribute("class", "ic");
    const u = document.createElementNS("http://www.w3.org/2000/svg", "use"); u.setAttribute("href", "#i-" + name); s.appendChild(u); return s; };
  function toast(msg) { const e = $("toast"); e.textContent = msg; e.hidden = false; clearTimeout(toast._t); toast._t = setTimeout(() => e.hidden = true, 2600); }

  let modalClose = null;
  function modal(title, body, opts = {}) {
    const card = $("modalBody"); card.textContent = "";
    card.append(H("h2", { text: title }), body);
    $("modal").hidden = false;
    card.parentElement.style.width = opts.wide ? "min(980px,100%)" : "";
    const close = () => { $("modal").hidden = true; card.textContent = ""; modalClose = null; };
    modalClose = close;
    setTimeout(() => { const f = card.querySelector("input,textarea,select"); if (f && !opts.noFocus) f.focus(); }, 30);
    return close;
  }
  $("modalX").onclick = () => modalClose && modalClose();
  $("modal").addEventListener("mousedown", e => { if (e.target === $("modal") && modalClose) modalClose(); });
  function confirmBox(msg) {
    return new Promise(res => {
      const close = modal("", H("div", null, H("p", { text: msg, style: "font-size:16px" }),
        H("div", { class: "row", style: "justify-content:flex-end;margin-top:14px" },
          H("button", { class: "btn", text: t("cancel"), onclick: () => { close(); res(false); } }),
          H("button", { class: "btn fire", text: "OK", onclick: () => { close(); res(true); } }))), { noFocus: true });
    });
  }
  const field = (label, input, cls) => H("label", { class: "f" + (cls ? " " + cls : "") }, label, input);
  function pickImage(maxSide, keepPng) {
    return new Promise(res => {
      const i = H("input", { type: "file", accept: "image/png,image/jpeg,image/webp,image/svg+xml" });
      i.onchange = () => {
        const file = i.files[0]; if (!file) return res(null);
        const r = new FileReader();
        r.onload = () => {
          if (file.type === "image/svg+xml") return res(r.result);
          const im = new Image();
          im.onload = () => { const s = Math.min(1, maxSide / Math.max(im.width, im.height));
            const c = H("canvas", { width: Math.round(im.width * s), height: Math.round(im.height * s) });
            c.getContext("2d").drawImage(im, 0, 0, c.width, c.height);
            res(keepPng ? c.toDataURL("image/png") : c.toDataURL("image/jpeg", 0.86)); };
          im.src = r.result;
        };
        r.readAsDataURL(file);
      };
      i.click();
    });
  }

  /* ---------- naming ---------- */
  const set = () => S.settings;
  const nm = n => !n ? "" : (set().lang === "en" ? n.name_en || n.name : n.name || n.name_en) || "—";
  function labels(n) {
    let m = set().nameMode; if (m === "auto") m = set().lang === "en" ? "alt" : "main";
    const a = n.name || n.name_en || "—", b = n.name_en || n.name || "—";
    return m === "main" ? [a] : m === "alt" ? [b] : a === b ? [a] : [a, b];
  }
  const typeLabel = ty => t(ty);
  function lineage(id) {
    const anc = S.ancestors(id);
    const persons = anc.filter(a => a.type === "person"), groups = anc.filter(a => GROUP[a.type]);
    return { persons, groups, text: persons.map(nm).join(t("bin")) + (groups.length ? " — " + groups.map(g => typeLabel(g.type) + " " + nm(g)).join(" · ") : "") };
  }
  const personGen = id => S.ancestors(id).filter(a => a.type === "person").length;

  /* ---------- leaf resolution ---------- */
  function unitOf(n) { return S.ancestors(n.id).find(a => a.type === "fakhdh") || S.ancestors(n.id).find(a => a.type === "clan") || S.ancestors(n.id).find(a => GROUP[a.type]); }
  const unitHue = id => { const all = S.db.nodes.filter(n => n.type === "fakhdh" || n.type === "clan"); const i = Math.max(0, all.findIndex(n => n.id === id)); return (i * 137.508 + 20) % 360; };
  const hslHex = (h, s, l) => { s /= 100; l /= 100; const k = n => (n + h / 30) % 12, a = s * Math.min(l, 1 - l);
    const c = n => Math.round(255 * (l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1)))).toString(16).padStart(2, "0"); return "#" + c(0) + c(8) + c(4); };
  function leafFor(n) {
    const st = set();
    let r = { kind: st.leafKind, mode: st.leafMode === "unit" ? "neon" : st.leafMode, color: st.leafColor || st.neon, png: st.customLeaf, glow: st.leafGlow };
    if (st.leafMode === "unit") { const u = unitOf(n); if (u) r.color = hslHex(unitHue(u.id), 100, 55); }
    const anc = S.ancestors(n.id);
    for (let i = anc.length - 1; i >= 0; i--) {   // farthest first, nearest wins
      const a = anc[i], lf = a.leaf; if (!lf || (a !== n && !lf.branch)) continue;
      if (lf.kind) { r.kind = lf.kind; r.png = null; }
      if (lf.png) r.png = lf.png;
      if (lf.mode) r.mode = lf.mode;
      if (lf.color) { r.color = lf.color; if (!lf.mode) r.mode = "neon"; }
    }
    if (st.markDeceased && (n.deceased || n.died)) { r.mode = "neon"; r.color = "#b8c2cc"; }
    return r;
  }
  function groupColor(n) {
    if (n.leaf && n.leaf.color) return n.leaf.color;
    if (set().leafMode === "unit" && (n.type === "fakhdh" || n.type === "clan")) return hslHex(unitHue(n.id), 100, 60);
    return set().neon;
  }

  /* ---------- render ---------- */
  function model() {
    let roots = S.roots();
    if (view.rootId && S.byId[view.rootId]) roots = [S.byId[view.rootId]]; else view.rootId = null;
    return { byId: S.byId, kids: id => S.kids(id), roots };
  }
  let lastLayout = null;
  function render() {
    const st = set();
    let hl = null;
    if (view.sel && S.byId[view.sel]) { hl = new Set(S.ancestors(view.sel).map(a => a.id)); S.kids(view.sel).forEach(k => hl.add(k.id)); }
    lastLayout = TR.render(svg, model(), {
      layout: st.layout, rtl: st.lang !== "en", barkStyle: st.barkStyle, neon: st.neon, twigs: st.twigs,
      leafFor, label: labels, groupLabel: typeLabel, groupColor, sel: view.sel, highlight: hl,
      photoFor: n => st.showPhotos && st.fields.photo ? n.photo : null,
      deceased: n => st.markDeceased && (n.deceased || n.died),
    });
    svg.querySelectorAll("#ground stop").forEach(s => s.setAttribute("stop-color", st.background === "paper" ? "#6b4a2a" : st.neon));
    svg.classList.toggle("paper", st.background === "paper");
    $("empty").hidden = S.db.nodes.length > 0;
    renderCounts(); renderOutline(); renderCrumbs();
  }
  function renderCounts() {
    const c = { tribe: 0, clan: 0, fakhdh: 0, bayt: 0, person: 0 }; S.db.nodes.forEach(n => c[n.type]++);
    let gens = 0; S.db.nodes.forEach(n => { if (n.type === "person") gens = Math.max(gens, personGen(n.id)); });
    $("counts").textContent = [["tribe", "tribes"], ["clan", "clans"], ["fakhdh", "fakhdhs"], ["bayt", "bayts"], ["person", "persons"]]
      .filter(([k]) => c[k]).map(([k, l]) => t(l) + ": " + c[k]).concat(gens ? [t("gens") + ": " + gens] : []).join("  ·  ");
  }
  function renderStatus() {
    const e = $("saveState"); e.className = S.status;
    e.textContent = (S.locked ? t("locked") + "  ·  " : "") + (S.status === "saving" ? t("saving") : S.status === "error" ? t("saveErr") : t("saved"));
    $("undoBtn").disabled = !S.undo.length; $("redoBtn").disabled = !S.redo.length;
  }
  function renderCrumbs() {
    const c = view.rootId ? S.ancestors(view.rootId).reverse().map(a => (GROUP[a.type] ? typeLabel(a.type) + " " : "") + nm(a)).join(" › ") : "";
    $("crumbs").textContent = c;
  }
  function renderOutline() {
    const box = $("outline"); box.textContent = "";
    const count = id => S.descendants(id).filter(d => d.type === "person").length;
    const item = (n, depth) => {
      const kids = S.kids(n.id).filter(k => GROUP[k.type]);
      const b = H("button", { class: "ol-item" + (view.rootId === n.id ? " on" : ""), onclick: () => setView(n.id) },
        H("span", { class: "lv", text: typeLabel(n.type) }), H("span", { text: nm(n) }), H("span", { class: "cnt", text: count(n.id) + (n.type === "person" ? 1 : 0) }));
      const wrap = H("div", null, b);
      if (kids.length && depth < 6) wrap.append(H("div", { class: "ol-kids" }, kids.map(k => item(k, depth + 1))));
      return wrap;
    };
    S.roots().forEach(r => box.append(item(r, 0)));
  }

  /* ---------- view: pan / zoom ---------- */
  const apply = () => world.setAttribute("transform", `translate(${view.tx},${view.ty}) scale(${view.k})`);
  function fit() {
    const bb = world.getBBox(); if (!bb.width) return;
    const r = svg.getBoundingClientRect();
    const k = Math.min(r.width / (bb.width + 80), r.height / (bb.height + 80), 1.1);
    view.k = k; view.tx = r.width / 2 - (bb.x + bb.width / 2) * k; view.ty = r.height / 2 - (bb.y + bb.height / 2) * k; apply();
  }
  function animateTo(k, tx, ty) {
    const s = { k: view.k, tx: view.tx, ty: view.ty }, t0 = performance.now();
    const step = now => { const u = Math.min(1, (now - t0) / 350), e = 1 - Math.pow(1 - u, 3);
      view.k = s.k + (k - s.k) * e; view.tx = s.tx + (tx - s.tx) * e; view.ty = s.ty + (ty - s.ty) * e; apply(); if (u < 1) requestAnimationFrame(step); };
    requestAnimationFrame(step);
  }
  function focusNode(id) {
    const p = lastLayout && lastLayout.pos[id]; if (!p) return;
    const r = svg.getBoundingClientRect(), k = Math.max(view.k, 0.9);
    animateTo(k, r.width / 2 - p.x * k, r.height * 0.45 - p.y * k);
  }
  const ptr = new Map(); let drag = null, pinch = null, moved = false, downNode = null;
  svg.addEventListener("pointerdown", e => {
    svg.setPointerCapture(e.pointerId); ptr.set(e.pointerId, { x: e.clientX, y: e.clientY }); view.touched = true;
    if (ptr.size === 1) { moved = false; downNode = e.target.closest(".node"); drag = { x: e.clientX, y: e.clientY, tx: view.tx, ty: view.ty }; }
    if (ptr.size === 2) { const [a, b] = [...ptr.values()]; moved = true; pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), k: view.k, cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2, tx: view.tx, ty: view.ty }; }
  });
  svg.addEventListener("pointermove", e => {
    if (!ptr.has(e.pointerId)) return; ptr.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (ptr.size === 2 && pinch) { const [a, b] = [...ptr.values()]; const k = Math.max(.02, Math.min(6, pinch.k * Math.hypot(a.x - b.x, a.y - b.y) / pinch.d));
      const wx = (pinch.cx - pinch.tx) / pinch.k, wy = (pinch.cy - pinch.ty) / pinch.k; view.k = k; view.tx = (a.x + b.x) / 2 - wx * k; view.ty = (a.y + b.y) / 2 - wy * k; apply(); }
    else if (ptr.size === 1 && drag) { const dx = e.clientX - drag.x, dy = e.clientY - drag.y; if (Math.hypot(dx, dy) > 5) moved = true; if (moved) { view.tx = drag.tx + dx; view.ty = drag.ty + dy; apply(); } }
  });
  const up = e => { if (!ptr.has(e.pointerId)) return; ptr.delete(e.pointerId);
    if (!ptr.size) { if (!moved) { if (downNode) select(downNode.dataset.id); else select(null); } drag = pinch = null; }
    else { const [a] = [...ptr.values()]; drag = { x: a.x, y: a.y, tx: view.tx, ty: view.ty }; pinch = null; } };
  svg.addEventListener("pointerup", up); svg.addEventListener("pointercancel", up);
  svg.addEventListener("dblclick", e => { const n = e.target.closest(".node"); if (n) editDialog(n.dataset.id); else fit(); });
  svg.addEventListener("wheel", e => { e.preventDefault(); view.touched = true;
    const r = svg.getBoundingClientRect(), mx = e.clientX - r.left, my = e.clientY - r.top;
    const k = Math.max(.02, Math.min(6, view.k * Math.exp(-e.deltaY * .0015))); const wx = (mx - view.tx) / view.k, wy = (my - view.ty) / view.k;
    view.k = k; view.tx = mx - wx * k; view.ty = my - wy * k; apply(); }, { passive: false });
  new ResizeObserver(() => { if (!view.touched) fit(); }).observe(svg);

  function setView(id) { view.rootId = id; view.sel = null; $("panel").hidden = true; render(); view.touched = false; fit(); }

  /* ---------- selection panel ---------- */
  function select(id) {
    view.sel = id && S.byId[id] ? id : null;
    render();
    const panel = $("panel");
    if (!view.sel) { panel.hidden = true; return; }
    const n = S.byId[view.sel], st = set();
    panel.textContent = ""; panel.hidden = false;
    panel.append(H("button", { class: "x", text: "×", "aria-label": t("close"), onclick: () => select(null) }));
    const other = set().lang === "en" ? (n.name && n.name_en ? n.name : "") : (n.name && n.name_en ? n.name_en : "");
    const head = H("div", { class: "ph-row" },
      st.fields.photo && n.photo ? H("img", { class: "photo", src: n.photo, alt: "" }) : null,
      H("div", null, H("h2", { text: nm(n) }), other ? H("div", { class: "note", text: other }) : null,
        H("div", null, H("span", { class: "badge", text: typeLabel(n.type) }), n.title && st.fields.title ? H("span", { class: "badge", text: n.title }) : null,
          (n.deceased || n.died) && st.fields.deceased ? H("span", { class: "badge", text: t("deceasedTag") }) : null)));
    panel.append(head);
    const lin = lineage(n.id);
    panel.append(H("h3", { text: t("lineage") }));
    const lp = H("div", { class: "lineage" });
    lin.persons.forEach((a, i) => { if (i) lp.append(t("bin")); lp.append(i ? H("a", { text: nm(a), onclick: () => { select(a.id); focusNode(a.id); } }) : H("b", { text: nm(a) })); });
    if (lin.groups.length) { if (lin.persons.length) lp.append(H("br")); lin.groups.forEach((g, i) => { if (i || lin.persons.length) lp.append(i ? " · " : ""); lp.append(typeLabel(g.type) + " ", H("a", { text: nm(g), onclick: () => setView(g.id) })); }); }
    panel.append(lp);
    const desc = S.descendants(n.id), persons = desc.filter(d => d.type === "person");
    panel.append(H("div", { class: "stats3" },
      n.type === "person" ? H("div", null, H("b", { text: personGen(n.id) }), H("span", { text: t("gen") })) : H("div", null, H("b", { text: S.kids(n.id).filter(k => GROUP[k.type]).length }), H("span", { text: t("structure") })),
      H("div", null, H("b", { text: S.kids(n.id).filter(k => k.type === "person").length }), H("span", { text: n.type === "person" ? t("sons") : t("members") })),
      H("div", null, H("b", { text: persons.length }), H("span", { text: t("desc") }))));
    // profile fields
    const kv = H("div", { class: "kv" });
    const add = (k, v) => { if (v != null && v !== "" && v !== false) kv.append(H("b", { text: k }), H("span", { text: v === true ? "✓" : String(v), style: "white-space:pre-wrap" })); };
    if (n.name_en && n.name) add(t("name_en"), n.name_en);
    for (const f of ["born", "died", "phone", "job", "residence", "mother", "wives", "daughters", "notes"]) if (st.fields[f]) add(t("f_" + f), n[f]);
    (st.customFields || []).forEach(cf => add(cf.label, (n.extra || {})[cf.id]));
    if (kv.childNodes.length) panel.append(H("h3", { text: "—" }), kv);
    // children
    const kids = S.kids(n.id);
    panel.append(H("h3", { text: n.type === "person" ? t("sons") : t("members") }));
    const chips = H("div", { class: "chips" });
    kids.forEach(k => chips.append(H("button", { class: "chip", text: (GROUP[k.type] ? typeLabel(k.type) + " " : "") + nm(k), onclick: () => { select(k.id); focusNode(k.id); } })));
    if (!kids.length) chips.append(H("span", { class: "note", text: t("noSons") }));
    panel.append(chips);
    // actions
    const acts = H("div", { class: "actions" });
    if (n.type === "person") acts.append(H("button", { class: "btn fire", onclick: () => addPersonsDialog(n.id) }, icon("plus"), t("addSons")));
    else {
      acts.append(H("button", { class: "btn fire", onclick: () => addPersonsDialog(n.id) }, icon("plus"), t("addChildPerson")));
      if (S.ALLOWED[n.type].some(x => GROUP[x])) acts.append(H("button", { class: "btn", onclick: () => addUnitDialog(n.id) }, icon("plus"), t("addUnit")));
    }
    acts.append(H("button", { class: "btn", onclick: () => editDialog(n.id) }, icon("edit"), t("edit")),
      H("button", { class: "btn", onclick: () => leafDialog(n.id) }, icon("leaf"), t("leafBtn")),
      H("button", { class: "btn", onclick: () => moveDialog(n.id) }, icon("move"), t("move")),
      H("button", { class: "btn", onclick: () => setView(n.id) }, icon("eye"), t("focus")),
      H("button", { class: "btn", onclick: () => { S.reorder(n.id, -1); } }, icon("up"), t("up")),
      H("button", { class: "btn", onclick: () => { S.reorder(n.id, 1); } }, icon("down"), t("down")),
      H("button", { class: "btn danger", onclick: () => removeNode(n.id) }, icon("trash"), t("del")));
    panel.append(acts);
  }

  /* ---------- add / edit dialogs ---------- */
  function addRootDialog(type) {
    const types = S.ALLOWED.root;
    const sel = H("select", null, types.map(ty => H("option", { value: ty, text: typeLabel(ty), selected: ty === (type || "tribe") })));
    const name = H("input", { required: true }), en = H("input", { dir: "ltr" });
    const form = H("form", { class: "form" }, field(t("type"), sel), field(t("name"), name), field(t("name_en"), en),
      H("div", { class: "row full", style: "justify-content:flex-end" }, H("button", { class: "btn fire", type: "submit", text: t("save") })));
    const close = modal(t("newRoot"), form);
    form.onsubmit = e => { e.preventDefault(); if (!name.value.trim()) return;
      const n = S.add(null, sel.value, { name: name.value.trim(), name_en: en.value.trim() || undefined }); close(); view.touched = false; select(n.id); fit(); };
    setTimeout(() => name.focus(), 40);
  }
  function addUnitDialog(parentId) {
    const p = S.byId[parentId];
    const types = S.ALLOWED[p.type].filter(x => GROUP[x]);
    const sel = H("select", null, types.map(ty => H("option", { value: ty, text: typeLabel(ty) })));
    const names = H("textarea", { required: true, placeholder: t("sonsHint") });
    const form = H("form", { class: "form" }, field(t("type"), sel, "full"), field(t("name"), names, "full"),
      H("div", { class: "row full", style: "justify-content:flex-end" }, H("button", { class: "btn fire", type: "submit", text: t("save") })));
    const close = modal(t("addUnitTitle") + " " + typeLabel(p.type) + " " + nm(p), form);
    form.onsubmit = e => { e.preventDefault(); const list = splitNames(names.value); if (!list.length) return;
      S.addMany(parentId, sel.value, list.map(x => ({ name: x }))); close(); select(parentId); };
  }
  const splitNames = s => s.split(/[,،\n;؛]+/).map(x => x.trim()).filter(Boolean);
  function addPersonsDialog(parentId) {
    const p = S.byId[parentId];
    const names = H("textarea", { required: true, placeholder: "علي، محمد، أحمد" }), en = H("textarea", { dir: "ltr", placeholder: "Ali, Mohammed, Ahmed" });
    const form = H("form", { class: "form" }, H("p", { class: "note full", text: t("sonsHint") }), field(t("name"), names, "full"), field(t("sonsEnHint"), en, "full"),
      H("div", { class: "row full", style: "justify-content:flex-end" }, H("button", { class: "btn fire", type: "submit", text: t("save") })));
    const close = modal(t("addSonsTitle") + " " + (p.type === "person" ? lineage(p.id).persons.map(nm).join(t("bin")) : typeLabel(p.type) + " " + nm(p)), form);
    form.onsubmit = e => { e.preventDefault(); const list = splitNames(names.value); if (!list.length) return;
      const ens = splitNames(en.value);
      S.addMany(parentId, "person", list.map((x, i) => ({ name: x, name_en: ens[i] || undefined }))); close(); select(parentId); toast("+" + list.length); };
  }
  function editDialog(id) {
    const n = S.byId[id], st = set(); if (!n) return;
    const inputs = {};
    const inp = (k, props) => (inputs[k] = H("input", Object.assign({ value: n[k] || "" }, props || {})));
    const form = H("form", { class: "form" });
    form.append(field(t("name"), inp("name", { required: true })), field(t("name_en"), inp("name_en", { dir: "ltr" })));
    let photo = n.photo || null;
    if (n.type === "person") {
      if (st.fields.photo) {
        const img = H("img", { class: "photo", src: photo || "", alt: "", hidden: !photo });
        form.append(H("div", { class: "full ph-row" }, img,
          H("button", { class: "btn", type: "button", onclick: async () => { const d = await pickImage(420); if (d) { photo = d; img.src = d; img.hidden = false; } } }, t("choosePhoto")),
          H("button", { class: "btn", type: "button", onclick: () => { photo = null; img.hidden = true; } }, t("removePhoto"))));
      }
      if (st.fields.title) form.append(field(t("f_title"), inp("title")));
      if (st.fields.born) form.append(field(t("f_born"), inp("born")));
      if (st.fields.deceased) { inputs.deceased = H("input", { type: "checkbox", checked: !!n.deceased }); form.append(H("label", { class: "chk" }, inputs.deceased, t("f_deceased"))); }
      if (st.fields.died) form.append(field(t("f_died"), inp("died")));
      for (const k of ["phone", "job", "residence", "mother"]) if (st.fields[k]) form.append(field(t("f_" + k), inp(k, k === "phone" ? { dir: "ltr", inputmode: "tel" } : null)));
      for (const k of ["wives", "daughters"]) if (st.fields[k]) { inputs[k] = H("textarea", { value: n[k] || "" }); form.append(field(t("f_" + k), inputs[k], "full")); }
      (st.customFields || []).forEach(cf => { inputs["x_" + cf.id] = H("input", { value: (n.extra || {})[cf.id] || "" }); form.append(field(cf.label, inputs["x_" + cf.id])); });
    }
    if (st.fields.notes || n.type !== "person") { inputs.notes = H("textarea", { value: n.notes || "" }); form.append(field(t("f_notes"), inputs.notes, "full")); }
    form.append(H("div", { class: "row full", style: "justify-content:flex-end" }, H("button", { class: "btn fire", type: "submit", text: t("save") })));
    const close = modal(t("edit") + " — " + nm(n), form, { wide: true });
    form.onsubmit = e => {
      e.preventDefault();
      const out = {};
      for (const k in inputs) {
        if (k.startsWith("x_")) continue;
        out[k] = inputs[k].type === "checkbox" ? inputs[k].checked : inputs[k].value.trim();
      }
      if (n.type === "person") {
        out.photo = photo || "";
        const extra = Object.assign({}, n.extra || {}); (st.customFields || []).forEach(cf => { const v = inputs["x_" + cf.id].value.trim(); if (v) extra[cf.id] = v; else delete extra[cf.id]; });
        out.extra = Object.keys(extra).length ? extra : "";
      }
      S.update(id, out); close(); select(id);
    };
  }
  function moveDialog(id) {
    const n = S.byId[id];
    const q = H("input", { placeholder: t("typeHere") }), list = H("div", { class: "pop", style: "position:static;max-height:50vh" });
    const forbidden = new Set([id, ...S.descendants(id).map(d => d.id)]);
    const targets = S.db.nodes.filter(x => !forbidden.has(x.id) && S.ALLOWED[x.type].includes(n.type));
    const draw = () => {
      list.textContent = ""; const qq = norm(q.value);
      if (S.ALLOWED.root.includes(n.type)) list.append(H("button", { onclick: () => doMove(null) }, t("rootLevel")));
      targets.filter(x => !qq || norm(x.name).includes(qq) || norm(x.name_en).includes(qq)).slice(0, 60).forEach(x =>
        list.append(H("button", { onclick: () => doMove(x.id) }, (GROUP[x.type] ? typeLabel(x.type) + " " : "") + nm(x), H("small", { text: lineage(x.id).text }))));
    };
    const doMove = pid => { if (S.move(id, pid)) { toast(t("moved")); close(); select(id); } else toast(t("cantMove")); };
    q.oninput = draw;
    const close = modal(t("moveTitle", { n: nm(n) }), H("div", null, H("p", { class: "note", text: t("moveHint") }), q, list));
    draw();
  }
  async function removeNode(id) {
    const n = S.byId[id], c = S.descendants(id).length;
    if (!(await confirmBox(t("confirmDel", { n: nm(n), c })))) return;
    S.remove(id); select(null); toast(t("deleted"));
  }

  /* ---------- leaf pictures (settings + per node) ---------- */
  function leafPreview(kind, mode, color, png, seed = 3) {
    const s = document.createElementNS("http://www.w3.org/2000/svg", "svg"); s.setAttribute("viewBox", "-45 -50 90 92");
    if (png) { s.innerHTML = `<image x="-36" y="-46" width="72" height="80" href="${png.replace(/"/g, "")}" preserveAspectRatio="xMidYMid meet"/>`; return s; }
    const sh = LV.leafShape(kind), p = LV.leafPaint(mode, color, seed), gid = "pv" + Math.random().toString(36).slice(2, 8);
    s.innerHTML = `<defs><radialGradient id="${gid}" cx="50%" cy="60%" r="70%"><stop offset="0" stop-color="${p.stops[0]}"/><stop offset=".55" stop-color="${p.stops[1]}"/><stop offset="1" stop-color="${p.stops[2]}"/></radialGradient></defs>
      <g style="${p.glow ? `filter:drop-shadow(0 0 5px ${p.glow})` : ""}"><path d="${sh.stem}" stroke="${p.edge}" stroke-width="2.4" fill="none"/><path d="${sh.body}" fill="url(#${gid})" stroke="${p.edge}" stroke-width="1.2"/><path d="${sh.veins}" stroke="${p.vein}" stroke-width=".9" fill="none"/></g>`;
    return s;
  }
  function leafGrid(current, onPick, mode, color, withDefault) {
    const g = H("div", { class: "grid-leaves" });
    if (withDefault) g.append(H("button", { type: "button", class: "leafopt" + (!current ? " on" : ""), onclick: () => onPick(null) }, H("div", { style: "height:58px;display:grid;place-items:center;font-size:26px", text: "⟲" }), t("useDefault")));
    Object.keys(LV.LEAVES).forEach((k, i) => g.append(H("button", { type: "button", class: "leafopt" + (current === k ? " on" : ""), onclick: () => onPick(k) },
      leafPreview(k, mode, color, null, i * 7), set().lang === "en" ? LV.LEAVES[k].en : LV.LEAVES[k].ar)));
    return g;
  }
  function swatches(current, onPick, allowNone) {
    const box = H("div", { class: "swatches" });
    if (allowNone) box.append(H("button", { type: "button", class: "btn tiny" + (!current ? " fire" : ""), text: t("useDefault"), onclick: () => onPick(null) }));
    Object.entries(LV.NEON).forEach(([k, c]) => box.append(H("button", { type: "button", class: "sw" + (current === c ? " on" : ""), style: `background:${c};--c:${c}`, title: LV.NEON_NAMES[k][set().lang === "en" ? 1 : 0], onclick: () => onPick(c) })));
    const custom = H("input", { type: "color", value: current || "#ff6a00", title: t("custom"), style: "width:44px;height:38px;border:0;background:none;cursor:pointer" });
    custom.oninput = () => onPick(custom.value);
    box.append(custom);
    return box;
  }
  function leafDialog(id) {
    const n = S.byId[id];
    const lf = Object.assign({ branch: n.type !== "person" || S.kids(id).length > 0 }, n.leaf || {});
    const body = H("div");
    const draw = () => {
      body.textContent = "";
      const scope = H("div", { class: "seg" }, H("button", { type: "button", class: !lf.branch ? "on" : "", text: t("leafScopeSelf"), onclick: () => { lf.branch = false; draw(); } }),
        H("button", { type: "button", class: lf.branch ? "on" : "", text: t("leafScopeBranch"), onclick: () => { lf.branch = true; draw(); } }));
      const modeSeg = H("div", { class: "seg" }, [["", t("useDefault")], ["neon", t("lmNeon")], ["natural", t("lmNatural")], ["autumn", t("lmAutumn")]].map(([m, l]) =>
        H("button", { type: "button", class: (lf.mode || "") === m ? "on" : "", text: l, onclick: () => { lf.mode = m || undefined; draw(); } })));
      body.append(scope, H("h3", { text: t("leafColors") }), modeSeg, H("div", { style: "height:8px" }), swatches(lf.color, c => { lf.color = c || undefined; draw(); }, true),
        H("h3", { text: t("leafShape") }), leafGrid(lf.kind, k => { lf.kind = k || undefined; lf.png = undefined; draw(); }, lf.mode || set().leafMode === "unit" ? lf.mode || "neon" : set().leafMode, lf.color || set().leafColor || set().neon, true),
        H("div", { class: "row", style: "margin-top:12px" },
          H("button", { type: "button", class: "btn", onclick: async () => { const d = await pickImage(512, true); if (d) { lf.png = d; draw(); } } }, icon("leaf"), t("pngUpload")),
          lf.png ? H("span", { style: "width:60px;height:60px;display:inline-block" }, leafPreview(null, null, null, lf.png)) : null,
          lf.png ? H("button", { type: "button", class: "btn tiny", text: "×", onclick: () => { lf.png = undefined; draw(); } }) : null),
        H("div", { class: "row", style: "justify-content:flex-end;margin-top:16px" },
          H("button", { type: "button", class: "btn", text: t("useDefault"), onclick: () => { S.update(id, { leaf: "" }); close(); select(id); } }),
          H("button", { type: "button", class: "btn fire", text: t("save"), onclick: () => {
            const clean = {}; for (const k of ["kind", "mode", "color", "png"]) if (lf[k]) clean[k] = lf[k]; clean.branch = !!lf.branch;
            S.update(id, { leaf: Object.keys(clean).length > 1 ? clean : "" }); close(); select(id); } })));
    };
    const close = modal(t("leafTitle", { n: nm(n) }), body, { wide: true, noFocus: true });
    draw();
  }

  /* ---------- settings ---------- */
  function settingsDialog(tab) {
    const body = H("div");
    let cur = tab || "look";
    const seg = (key, opts) => H("div", { class: "seg" }, opts.map(([v, l]) => H("button", { type: "button", class: set()[key] === v ? "on" : "", text: l, onclick: () => { S.setSetting(key, v); draw(); } })));
    const chk = (key, label) => { const c = H("input", { type: "checkbox", checked: !!set()[key] }); c.onchange = () => S.setSetting(key, c.checked); return H("label", { class: "chk" }, c, label); };
    const draw = () => {
      body.textContent = "";
      const tabs = H("div", { class: "tabs" }, [["look", "s_look"], ["leaves", "s_leaves"], ["profile", "s_profile"], ["security", "s_security"]].map(([k, l]) =>
        H("button", { type: "button", class: cur === k ? "on" : "", text: t(l), onclick: () => { cur = k; draw(); } })));
      body.append(tabs);
      const st = set();
      if (cur === "look") {
        body.append(H("h3", { text: t("layout") }), seg("layout", [["crown", t("layoutCrown")], ["levels", t("layoutLevels")]]),
          H("h3", { text: t("bark") }), seg("barkStyle", [["natural", t("barkNatural")], ["neon", t("barkNeon")], ["both", t("barkBoth")]]),
          H("h3", { text: t("neonColor") }), swatches(st.neon, c => { S.setSetting("neon", c); draw(); }),
          H("h3", { text: t("background") }), seg("background", [["night", t("bgNight")], ["paper", t("bgPaper")]]),
          H("h3", { text: t("nameMode") }), seg("nameMode", [["auto", t("nmAuto")], ["main", t("nmMain")], ["alt", t("nmAlt")], ["both", t("nmBoth")]]),
          H("h3", { text: "✦" }), H("div", { class: "row" }, chk("twigs", t("twigs")), chk("embers", t("embers")), chk("leafGlow", t("glow"))),
          H("h3", { text: t("language") }), seg("lang", [["ar", "العربية"], ["en", "English"]]));
      } else if (cur === "leaves") {
        body.append(H("h3", { text: t("leafColors") }), seg("leafMode", [["neon", t("lmNeon")], ["natural", t("lmNatural")], ["autumn", t("lmAutumn")], ["unit", t("lmUnit")]]));
        if (st.leafMode === "neon") body.append(H("div", { style: "height:8px" }), swatches(st.leafColor, c => { S.setSetting("leafColor", c); draw(); }, true));
        body.append(H("h3", { text: t("leafShape") }), leafGrid(st.customLeaf ? null : st.leafKind, k => { S.setSetting("leafKind", k); S.setSetting("customLeaf", null); draw(); }, st.leafMode === "unit" ? "neon" : st.leafMode, st.leafColor || st.neon, false),
          H("h3", { text: t("customLeaf") }),
          H("div", { class: "row" }, H("button", { type: "button", class: "btn fire", onclick: async () => { const d = await pickImage(512, true); if (d) { S.setSetting("customLeaf", d); draw(); } } }, icon("leaf"), t("pngUpload")),
            st.customLeaf ? H("span", { style: "width:64px;height:64px;display:inline-block" }, leafPreview(null, null, null, st.customLeaf)) : null,
            st.customLeaf ? H("button", { type: "button", class: "btn", text: t("removeCustom"), onclick: () => { S.setSetting("customLeaf", null); draw(); } }) : null));
      } else if (cur === "profile") {
        body.append(H("h3", { text: t("profileFields") }));
        const g = H("div", { class: "form" });
        Object.keys(st.fields).forEach(k => { const c = H("input", { type: "checkbox", checked: !!st.fields[k] });
          c.onchange = () => { st.fields[k] = c.checked; S.setSetting("fields", st.fields); }; g.append(H("label", { class: "chk" }, c, t("f_" + k))); });
        body.append(g, H("div", { class: "row", style: "margin-top:10px" }, chk("showPhotos", t("showPhotos")), chk("markDeceased", t("markDeceased"))),
          H("h3", { text: t("customFields") }));
        const list = H("div", { class: "chips" });
        (st.customFields || []).forEach(cf => list.append(H("span", { class: "chip" }, cf.label + "  ", H("button", { type: "button", class: "btn tiny", text: "×", onclick: () => { S.setSetting("customFields", st.customFields.filter(x => x !== cf)); draw(); } }))));
        const nf = H("input", { class: "inp", placeholder: t("fieldName") });
        body.append(list, H("div", { class: "row", style: "margin-top:8px" }, nf, H("button", { type: "button", class: "btn", onclick: () => {
          const v = nf.value.trim(); if (!v) return; S.setSetting("customFields", [...(st.customFields || []), { id: "c" + Date.now().toString(36), label: v }]); draw(); } }, icon("plus"), t("addField"))));
      } else if (cur === "security") {
        const p1 = H("input", { type: "password", class: "inp", placeholder: t("newPass"), autocomplete: "new-password" }), p2 = H("input", { type: "password", class: "inp", placeholder: t("repeatPass"), autocomplete: "new-password" });
        body.append(H("h3", { text: t("password") }), H("p", { class: "note", text: t("passNote") }),
          H("div", { class: "row" }, p1, p2, H("button", { type: "button", class: "btn fire", onclick: async () => {
            if (!p1.value || p1.value !== p2.value) return toast(t("passMismatch")); await S.setPassword(p1.value); toast(t("passSet")); renderStatus(); draw(); } }, icon("lock"), S.locked ? t("changePass") : t("setPass")),
            S.locked ? H("button", { type: "button", class: "btn", text: t("removePass"), onclick: async () => { await S.setPassword(null); toast(t("passRemoved")); renderStatus(); draw(); } }) : null),
          H("h3", { text: t("backups") }), H("p", { class: "note", text: t("autoBackupNote") }));
        const bl = H("div", { class: "chips" });
        S.platform.listBackups().then(list => list.slice(0, 30).forEach(b => bl.append(H("button", { type: "button", class: "chip", text: b.name, onclick: () => restoreBackup(b.name) }))));
        body.append(bl, H("div", { class: "row", style: "margin-top:10px" },
          H("button", { type: "button", class: "btn fire", text: t("backupNow"), onclick: async () => { await S.flush(); await S.platform.backupNow(await S.serialize()); toast(t("done")); } }),
          S.platform.isNative ? H("button", { type: "button", class: "btn", text: t("openFolder"), onclick: () => S.platform.openBackupsFolder() }) : null,
          H("button", { type: "button", class: "btn", text: t("exportData"), onclick: async () => saveFile("nasab-" + new Date().toISOString().slice(0, 10) + ".nasab", await S.serialize()) }),
          H("button", { type: "button", class: "btn", text: t("importData"), onclick: importData })));
      }
    };
    modal(t("settings"), body, { wide: true, noFocus: true });
    draw();
    body.parentElement.append(H("p", { class: "note", style: "margin-top:18px;text-align:center;border-top:1px solid var(--line);padding-top:12px" },
      t("devBy") + " ", H("b", { text: t("devName") }), H("br"),
      H("a", { href: "https://github.com/tara44x-code/AL-Nasab", target: "_blank", rel: "noopener", style: "color:var(--accent)", dir: "ltr", text: "github.com/tara44x-code/AL-Nasab" }),
      H("span", { text: "  ·  v" + (window.NASAB_VERSION || "1.0") })));
  }
  async function askPassword() {
    return new Promise(res => { const p = H("input", { type: "password", class: "inp" });
      const close = modal(t("password"), H("form", { onsubmit: e => { e.preventDefault(); close(); res(p.value); } }, p, H("button", { class: "btn fire", style: "margin-top:10px", text: t("unlock") }))); });
  }
  async function loadForeign(text) {
    let p = JSON.parse(text);
    if (p.locked) p = await S.unsealBackup(text, await askPassword());
    return p;
  }
  async function restoreBackup(name) {
    try { const txt = await S.platform.readBackup(name); if (!txt || !(await confirmBox(t("importConfirm")))) return;
      S.replaceAll(await loadForeign(txt)); toast(t("restored")); afterDataChange(); } catch (e) { toast(t("wrongPass")); }
  }
  async function importData() {
    const f = await S.platform.importFile(".nasab,.json,application/json"); if (!f) return;
    try { const d = await loadForeign(f.text); if (!(await confirmBox(t("importConfirm")))) return; S.replaceAll(d); toast(t("imported")); if (modalClose) modalClose(); afterDataChange(); }
    catch (e) { toast(t("wrongPass")); }
  }
  async function saveFile(name, data) {
    if (S.platform.isNative && data instanceof Blob) data = new Uint8Array(await data.arrayBuffer());
    return S.platform.exportFile(name, data);
  }

  /* ---------- print & export ---------- */
  function printDialog() {
    const st = set();
    let res = st.printRes || 15360, bg = st.background, scope = view.rootId ? "view" : "all", paper = "A4";
    const body = H("div"); const bar = H("div", { class: "prog", hidden: true }, H("i"));
    const draw = () => {
      body.textContent = "";
      const pills = [[3840, "4K"], [7680, "8K"], [11520, "12K"], [15360, "16K"]];
      const custom = H("input", { type: "number", class: "inp", min: 1000, max: 32000, step: 100, value: res, style: "width:130px" });
      custom.onchange = () => { res = Math.max(1000, Math.min(32000, +custom.value || 15360)); draw(); };
      body.append(
        view.rootId ? H("div", null, H("h3", { text: t("scope") }), H("div", { class: "seg" }, [["view", t("scopeView")], ["all", t("scopeAll")]].map(([v, l]) => H("button", { type: "button", class: scope === v ? "on" : "", text: l, onclick: () => { scope = v; draw(); } })))) : "",
        H("h3", { text: t("pngRes") }),
        H("div", { class: "row" }, H("div", { class: "seg" }, pills.map(([v, l]) => H("button", { type: "button", class: res === v ? "on" : "", onclick: () => { res = v; draw(); } }, H("b", { text: l }), " " + v))), custom, H("span", { class: "note", text: "px · 300 dpi" })),
        H("h3", { text: t("pngBg") }),
        H("div", { class: "seg" }, [["night", t("bgNight")], ["paper", t("bgPaper")], ["none", t("bgTransparent")]].map(([v, l]) => H("button", { type: "button", class: bg === v ? "on" : "", text: l, onclick: () => { bg = v; draw(); } }))),
        H("div", { class: "row", style: "margin-top:14px" },
          H("button", { type: "button", class: "btn fire", onclick: () => doPng() }, icon("print"), t("downloadPng")),
          H("button", { type: "button", class: "btn", text: t("svgFile"), onclick: () => withScope(async () => saveFile(fileBase() + ".svg", X.svgFile(svg, exportOpts()))) })),
        bar,
        H("h3", { text: t("book") }),
        H("div", { class: "row" }, H("span", { class: "note", text: t("paper") }), H("div", { class: "seg" }, ["A4", "A3"].map(p => H("button", { type: "button", class: paper === p ? "on" : "", text: p, onclick: () => { paper = p; draw(); } }))),
          H("button", { type: "button", class: "btn fire", text: t("makeBook"), onclick: () => doBook() })));
    };
    const exportOpts = () => ({ bg, neon: set().neon, embers: set().embers, title: titleOf(), subtitle: $("counts").textContent });
    const titleOf = () => { const r = scope === "view" && view.rootId ? S.byId[view.rootId] : (S.roots().length === 1 ? S.roots()[0] : null); return r ? (GROUP[r.type] ? typeLabel(r.type) + " " : "") + nm(r) : t("appName"); };
    const fileBase = () => (titleOf().replace(/[\\/:*?"<>|]+/g, "").trim() || "nasab");
    async function withScope(fn) {
      const keep = { root: view.rootId, sel: view.sel };
      if (scope === "all") view.rootId = null; view.sel = null; render();
      try { return await fn(); } finally { view.rootId = keep.root; view.sel = keep.sel; render(); }
    }
    async function doPng() {
      bar.hidden = false; const i = bar.firstChild; i.style.width = "0";
      S.setSetting("printRes", res);
      try {
        await withScope(async () => {
          const out = await X.png(svg, exportOpts(), res, p => i.style.width = (p * 100).toFixed(1) + "%");
          await saveFile(`${fileBase()}-${out.W}x${out.H}.png`, out.blob); toast(t("done") + "  " + out.W + "×" + out.H);
        });
      } catch (e) { console.error(e); toast("⚠ " + e.message); }
      bar.hidden = true;
    }
    async function doBook() {
      await withScope(async () => {
        const pic = await X.png(svg, Object.assign(exportOpts(), { bg: "paper" === bg ? "paper" : "night" }), 2400);
        const image = await new Promise(r => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.readAsDataURL(pic.blob); });
        const html = X.bookHTML(S, T, { rootId: scope === "view" ? view.rootId : null, paper, image, subtitle: $("counts").textContent });
        await S.platform.printPDF(html, { pageSize: paper, name: fileBase() + ".pdf" });
      });
    }
    modal(t("printTitle"), body, { wide: true, noFocus: true });
    draw();
  }

  /* ---------- kinship & stats ---------- */
  function personPicker(onPick) {
    const wrap = H("div", { style: "position:relative" }), q = H("input", { class: "inp", placeholder: t("typeHere"), style: "width:100%" }), pop = H("div", { class: "pop", hidden: true });
    q.oninput = () => { const qq = norm(q.value); pop.textContent = ""; if (!qq) return pop.hidden = true;
      S.db.nodes.filter(n => n.type === "person" && (norm(n.name).includes(qq) || norm(n.name_en).includes(qq))).slice(0, 12)
        .forEach(n => pop.append(H("button", { type: "button", onclick: () => { q.value = lineage(n.id).persons.slice(0, 4).map(nm).join(t("bin")); pop.hidden = true; onPick(n.id); } }, nm(n), H("small", { text: lineage(n.id).text }))));
      pop.hidden = !pop.childNodes.length; };
    wrap.append(q, pop); return wrap;
  }
  function kinTerm(a, b) {
    const ar = { "0,1": "ابنه", "0,2": "حفيده", "1,0": "أبوه", "2,0": "جدّه", "3,0": "جدّ أبيه", "1,1": "أخوه", "1,2": "ابن أخيه", "1,3": "حفيد أخيه", "2,1": "عمّه",
      "3,1": "عمّ أبيه", "4,1": "عمّ جدّه", "2,2": "ابن عمّه", "2,3": "ابن ابن عمّه", "3,2": "ابن عمّ أبيه", "3,3": "ابن ابن عمّ أبيه" };
    const en = { "0,1": "his son", "0,2": "his grandson", "1,0": "his father", "2,0": "his grandfather", "3,0": "his great-grandfather", "1,1": "his brother", "1,2": "his nephew",
      "1,3": "his brother's grandson", "2,1": "his paternal uncle", "3,1": "his father's uncle", "4,1": "his grandfather's uncle", "2,2": "his paternal cousin", "2,3": "his cousin's son", "3,2": "his father's cousin", "3,3": "his second cousin" };
    const tb = set().lang === "en" ? en : ar, k = a + "," + b;
    if (tb[k]) return tb[k];
    return set().lang === "en" ? `relative: ${a} generations up / ${b} down from the common ancestor` : `قريب: يلتقيان بعد ${a} أجيال من الأول و${b} من الثاني`;
  }
  function kinDialog() {
    let A = view.sel && S.byId[view.sel] && S.byId[view.sel].type === "person" ? view.sel : null, B = null;
    const out = H("div", { style: "margin-top:14px;line-height:2" });
    const calc = () => {
      out.textContent = ""; if (!A || !B) return;
      const ua = S.ancestors(A).map(x => x.id), ub = S.ancestors(B).map(x => x.id);
      const common = ua.find(x => ub.includes(x));
      if (!common) return out.append(H("b", { text: t("noCommon") }));
      const i = ua.indexOf(common), j = ub.indexOf(common), na = S.byId[A], nb = S.byId[B];
      out.append(H("div", null, H("b", { text: t("commonAnc") + ": " }), lineage(common).text),
        H("div", { text: `${nm(nb)} ← ${kinTerm(i, j)} (${nm(na)})` }), H("div", { text: `${nm(na)} ← ${kinTerm(j, i)} (${nm(nb)})` }),
        H("div", { class: "note", text: lineage(A).text }), H("div", { class: "note", text: lineage(B).text }));
    };
    const pa = personPicker(id => { A = id; calc(); }), pb = personPicker(id => { B = id; calc(); });
    if (A) pa.firstChild.value = nm(S.byId[A]);
    modal(t("kinTitle"), H("div", { class: "form" }, field(t("personA"), pa), field(t("personB"), pb), H("div", { class: "full" }, out)));
  }
  function statsDialog() {
    const persons = S.db.nodes.filter(n => n.type === "person");
    const gens = {}; persons.forEach(p => { const g = personGen(p.id); gens[g] = (gens[g] || 0) + 1; });
    const units = S.db.nodes.filter(n => GROUP[n.type]);
    const tbl = H("table", { class: "list" }, H("tr", null, H("th", { text: t("type") }), H("th", { text: t("name") }), H("th", { text: t("persons") })),
      units.map(u => H("tr", null, H("td", { text: typeLabel(u.type) }), H("td", { text: nm(u) }), H("td", { class: "n", text: S.descendants(u.id).filter(d => d.type === "person").length }))));
    const gt = H("table", { class: "list" }, Object.keys(gens).sort((a, b) => a - b).map(g => H("tr", null, H("td", { text: t("gen") + " " + g }), H("td", { class: "n", text: gens[g] }))));
    const alive = persons.filter(p => !p.deceased && !p.died).length;
    modal(t("statsTitle"), H("div", null, H("p", { text: $("counts").textContent }), H("p", { class: "note", text: `${t("deceasedTag")}: ${persons.length - alive}` }),
      H("div", { class: "form" }, H("div", null, H("h3", { text: t("gen") }), gt), H("div", null, H("h3", { text: t("structure") }), tbl))), { wide: true, noFocus: true });
  }

  /* ---------- search ---------- */
  const norm = s => (s || "").replace(/[ً-ٰٟـ]/g, "").replace(/[أإآٱ]/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي").toLowerCase().trim();
  $("q").addEventListener("input", () => {
    const qq = norm($("q").value), pop = $("results"); pop.textContent = "";
    if (!qq) return pop.hidden = true;
    S.db.nodes.filter(n => norm(n.name).includes(qq) || norm(n.name_en).includes(qq)).slice(0, 14).forEach(n =>
      pop.append(H("button", { onclick: () => { pop.hidden = true; $("q").value = ""; goTo(n.id); } }, (GROUP[n.type] ? typeLabel(n.type) + " " : "") + nm(n), H("small", { text: lineage(n.id).text }))));
    pop.hidden = !pop.childNodes.length;
  });
  $("q").addEventListener("keydown", e => { if (e.key === "Enter") { const b = $("results").querySelector("button"); if (b) b.click(); } if (e.key === "Escape") $("results").hidden = true; });
  function goTo(id) {
    if (view.rootId && !S.ancestors(id).some(a => a.id === view.rootId)) view.rootId = null;
    select(id); focusNode(id);
  }

  /* ---------- embers ---------- */
  const cv = $("embers"), cx = cv.getContext("2d"); let parts = [], running = false;
  const sizeCv = () => { cv.width = innerWidth * devicePixelRatio; cv.height = innerHeight * devicePixelRatio; };
  function tick() {
    if (!running) return;
    cx.clearRect(0, 0, cv.width, cv.height); cx.globalCompositeOperation = "lighter";
    const [h] = LV.hexToHsl(set().neon);
    while (parts.length < 70) parts.push({ x: Math.random() * cv.width, y: cv.height + Math.random() * cv.height * .3, vx: (Math.random() - .5) * .5, vy: -(.5 + Math.random() * 1.3) * devicePixelRatio, r: (.8 + Math.random() * 2.2) * devicePixelRatio, life: 1, h: h + (Math.random() - .5) * 30 });
    parts.forEach(p => { p.x += p.vx + Math.sin(p.y / 40) * .3; p.y += p.vy; p.life -= .0035;
      const g = cx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.r * 4); g.addColorStop(0, `hsla(${p.h},100%,75%,${p.life})`); g.addColorStop(1, `hsla(${p.h},100%,50%,0)`);
      cx.fillStyle = g; cx.beginPath(); cx.arc(p.x, p.y, p.r * 4, 0, 7); cx.fill(); });
    parts = parts.filter(p => p.life > 0 && p.y > -20);
    requestAnimationFrame(tick);
  }
  function setEmbers() { const on = set().embers && set().background === "night"; if (on && !running) { running = true; requestAnimationFrame(tick); } if (!on) { running = false; cx.clearRect(0, 0, cv.width, cv.height); } }

  /* ---------- chrome ---------- */
  function applyLang() {
    T = window.NasabI18n[set().lang] || window.NasabI18n.ar;
    document.documentElement.lang = set().lang; document.documentElement.dir = set().lang === "en" ? "ltr" : "rtl";
    document.querySelectorAll("[data-t]").forEach(e => e.textContent = t(e.dataset.t));
    document.querySelectorAll("[data-tip]").forEach(e => { e.title = t(e.dataset.tip); e.setAttribute("aria-label", t(e.dataset.tip)); });
    $("q").placeholder = t("typeHere"); $("langLbl").textContent = set().lang === "en" ? "ع" : "EN";
  }
  function applyTheme() {
    document.body.className = set().background === "paper" ? "bg-paper" : "bg-night";
    document.documentElement.style.setProperty("--neon", set().neon);
    setEmbers();
  }
  function afterDataChange() { applyLang(); applyTheme(); render(); if (view.sel) select(view.sel); renderStatus(); }

  $("addRootBtn").onclick = () => view.sel && S.byId[view.sel] ? (S.byId[view.sel].type === "person" ? addPersonsDialog(view.sel) : addPersonsDialog(view.sel)) : addRootDialog();
  $("addRootBtn").oncontextmenu = e => { e.preventDefault(); addRootDialog(); };
  document.querySelectorAll("[data-add-root]").forEach(b => b.onclick = () => addRootDialog(b.dataset.addRoot));
  $("importBtnEmpty").onclick = importData;
  $("undoBtn").onclick = () => S.undoStep(); $("redoBtn").onclick = () => S.redoStep();
  $("fitBtn").onclick = () => fit(); $("viewAllBtn").onclick = () => setView(null);
  $("kinBtn").onclick = kinDialog; $("statsBtn").onclick = statsDialog; $("printBtn").onclick = printDialog; $("settingsBtn").onclick = () => settingsDialog();
  $("langBtn").onclick = () => S.setSetting("lang", set().lang === "en" ? "ar" : "en");
  document.addEventListener("keydown", e => {
    const typing = /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName);
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z" && !typing) { e.preventDefault(); S.undoStep(); }
    else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "y" && !typing) { e.preventDefault(); S.redoStep(); }
    else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "f") { e.preventDefault(); $("q").focus(); }
    else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "p") { e.preventDefault(); printDialog(); }
    else if (e.key === "Escape") { if (modalClose) modalClose(); else select(null); }
  });
  addEventListener("resize", sizeCv);

  let settingsKey = "";
  S.on(what => {
    if (what === "status") return renderStatus();
    const sk = set().lang + set().background + set().neon + set().embers;
    if (sk !== settingsKey) { settingsKey = sk; applyLang(); applyTheme(); }
    render();
    if (view.sel && S.byId[view.sel] && $("modal").hidden) select(view.sel); else if (view.sel && !S.byId[view.sel]) select(null);
    renderStatus();
  });

  /* ---------- boot ---------- */
  async function boot() {
    sizeCv();
    const state = await S.open();
    if (state === "locked") {
      T = window.NasabI18n.ar; document.querySelectorAll("#lock [data-t]").forEach(e => e.textContent = t(e.dataset.t));
      $("lock").hidden = false; $("lockPass").focus();
      await new Promise(res => { $("lockForm").onsubmit = async e => { e.preventDefault();
        try { await S.unlock($("lockPass").value); $("lock").hidden = true; res(); } catch (err) { $("lockErr").hidden = false; } }; });
    }
    settingsKey = set().lang + set().background + set().neon + set().embers;
    applyLang(); applyTheme(); render(); renderStatus(); fit();
    window.NasabApp = { render, fit, select, setView, view, printDialog, settingsDialog };
  }
  boot();
})();
