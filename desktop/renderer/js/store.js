/* Nasab — data store: model, persistence (Electron or browser), encryption lock, undo/redo. */
(function (global) {
  "use strict";
  const LEVELS = ["tribe", "clan", "fakhdh", "bayt", "person"];
  const ALLOWED = {
    root: ["tribe", "clan", "fakhdh", "bayt", "person"],
    tribe: ["clan", "fakhdh", "bayt", "person"],
    clan: ["fakhdh", "bayt", "person"],
    fakhdh: ["bayt", "person"],
    bayt: ["person"],
    person: ["person"],
  };
  const DEFAULT_FIELDS = [
    ["photo", true], ["title", true], ["born", true], ["deceased", true], ["died", true], ["phone", false],
    ["job", false], ["residence", false], ["mother", false], ["wives", false], ["daughters", false], ["notes", true],
  ];
  const DEFAULT_SETTINGS = {
    lang: "ar", layout: "crown", barkStyle: "both", neon: "#ff6a00", twigs: true,
    leafKind: "flame", leafMode: "neon", leafColor: null, customLeaf: null, leafGlow: true,
    background: "night", glow: true, embers: true, showPhotos: true, markDeceased: true, nameMode: "auto",
    fields: Object.fromEntries(DEFAULT_FIELDS), customFields: [], printRes: 15360,
  };
  const blank = () => ({ app: "nasab", version: 1, created: new Date().toISOString(), settings: JSON.parse(JSON.stringify(DEFAULT_SETTINGS)), nodes: [] });

  /* ---------- platform: Electron bridge or browser fallback ---------- */
  const native = global.nasabNative || null;
  const platform = native ? native : {
    async load() { try { return localStorage.getItem("nasab-db"); } catch (e) { return null; } },
    async save(str) {
      try {
        localStorage.setItem("nasab-db", str);
        const day = new Date().toISOString().slice(0, 10), key = "nasab-backup-" + day;
        if (!localStorage.getItem(key)) {
          localStorage.setItem(key, str);
          Object.keys(localStorage).filter(k => k.startsWith("nasab-backup-")).sort().slice(0, -7).forEach(k => localStorage.removeItem(k));
        }
        return true;
      } catch (e) { return false; }
    },
    async listBackups() { try { return Object.keys(localStorage).filter(k => k.startsWith("nasab-backup-")).sort().reverse().map(k => ({ name: k.slice(13), size: localStorage.getItem(k).length })); } catch (e) { return []; } },
    async readBackup(name) { try { return localStorage.getItem("nasab-backup-" + name); } catch (e) { return null; } },
    async backupNow(str) { return this.exportFile("nasab-backup-" + new Date().toISOString().slice(0, 10) + ".nasab", str); },
    async exportFile(name, data) {
      const blob = data instanceof Blob ? data : new Blob([data]);
      const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name;
      document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000); return true;
    },
    async importFile(accept) {
      return new Promise(res => {
        const i = document.createElement("input"); i.type = "file"; i.accept = accept || "";
        i.onchange = () => { const file = i.files[0]; if (!file) return res(null); const r = new FileReader();
          r.onload = () => res({ name: file.name, text: r.result }); r.readAsText(file); };
        i.click();
      });
    },
    async printPDF(html) { const w = window.open("", "_blank"); if (!w) return false; w.document.write(html); w.document.close(); setTimeout(() => w.print(), 600); return true; },
    async openBackupsFolder() { return false; },
    isNative: false,
  };

  /* ---------- crypto (AES-GCM, key from password via PBKDF2) ---------- */
  const enc = new TextEncoder(), dec = new TextDecoder();
  const b64 = buf => { let s = ""; const b = new Uint8Array(buf); for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode.apply(null, b.subarray(i, i + 32768)); return btoa(s); };
  const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  async function deriveKey(password, salt) {
    const base = await crypto.subtle.importKey("raw", enc.encode(password), "PBKDF2", false, ["deriveKey"]);
    return crypto.subtle.deriveKey({ name: "PBKDF2", salt, iterations: 250000, hash: "SHA-256" }, base, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
  }
  async function seal(obj, key, salt) {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const ct = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, enc.encode(JSON.stringify(obj)));
    return JSON.stringify({ app: "nasab", locked: true, salt: b64(salt), iv: b64(iv), data: b64(ct) });
  }
  async function unseal(envelope, password) {
    const salt = unb64(envelope.salt), key = await deriveKey(password, salt);
    const pt = await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64(envelope.iv) }, key, unb64(envelope.data));
    return { db: JSON.parse(dec.decode(pt)), key, salt };
  }

  /* ---------- store ---------- */
  const Store = {
    db: null, key: null, salt: null, byId: {}, _kids: {}, listeners: [], undo: [], redo: [], saveTimer: null, status: "saved",
    platform, LEVELS, ALLOWED,

    async open() {
      const raw = await platform.load();
      if (!raw) { this.db = blank(); this.index(); return "new"; }
      let parsed; try { parsed = JSON.parse(raw); } catch (e) { this.db = blank(); this.index(); return "corrupt"; }
      if (parsed.locked) { this.pending = parsed; return "locked"; }
      this.db = this.normalize(parsed); this.index(); return "ok";
    },
    async unlock(password) {
      const { db, key, salt } = await unseal(this.pending, password);
      this.db = this.normalize(db); this.key = key; this.salt = salt; this.pending = null; this.index(); return true;
    },
    async setPassword(password) {
      if (!password) { this.key = null; this.salt = null; await this.flush(); return; }
      this.salt = crypto.getRandomValues(new Uint8Array(16)); this.key = await deriveKey(password, this.salt); await this.flush();
    },
    get locked() { return !!this.key; },
    normalize(db) {
      const d = Object.assign(blank(), db);
      d.settings = Object.assign(JSON.parse(JSON.stringify(DEFAULT_SETTINGS)), db.settings || {});
      d.settings.fields = Object.assign(Object.fromEntries(DEFAULT_FIELDS), (db.settings || {}).fields || {});
      d.nodes = (db.nodes || []).filter(n => n && n.id);
      // accept the older clan.json format {clan, people[]}
      if (!db.nodes && Array.isArray(db.people)) {
        d.nodes = [];
        const clanId = "u" + Date.now().toString(36);
        if (db.clan && db.clan.name) d.nodes.push({ id: clanId, type: "clan", name: db.clan.name, name_en: db.clan.name_en || "", parent: null, order: 0 });
        db.people.forEach(p => d.nodes.push({ id: p.id, type: "person", name: p.name || "", name_en: p.name_en || "", parent: p.father || (db.clan && db.clan.name ? clanId : null),
          order: p.order || 0, title: p.title, born: p.born, died: p.died, notes: p.notes, deceased: !!p.died }));
      }
      return d;
    },
    index() {
      this.byId = {}; this._kids = {};
      this.db.nodes.forEach((n, i) => { n._i = i; this.byId[n.id] = n; });
      this.db.nodes.forEach(n => { const p = n.parent && this.byId[n.parent] ? n.parent : null; (this._kids[p] ||= []).push(n); });
      for (const k in this._kids) this._kids[k].sort((a, b) => ((a.order || 0) - (b.order || 0)) || (a._i - b._i));
    },
    kids(id) { return this._kids[id || null] || []; },
    roots() { return this.kids(null); },
    ancestors(id) { const out = [], seen = new Set(); let n = this.byId[id]; while (n && !seen.has(n.id)) { seen.add(n.id); out.push(n); n = this.byId[n.parent]; } return out; },
    descendants(id) { const out = [], st = [...this.kids(id)]; while (st.length) { const n = st.pop(); out.push(n); st.push(...this.kids(n.id)); } return out; },
    get settings() { return this.db.settings; },
    newId() { return "n" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); },

    // every change goes through here: snapshot for undo, reindex, autosave, notify
    change(fn, label) {
      this.undo.push(JSON.stringify(this.db)); if (this.undo.length > 80) this.undo.shift(); this.redo = [];
      fn(this.db); this.index(); this.dirty(); this.emit(label);
    },
    undoStep() { if (!this.undo.length) return false; this.redo.push(JSON.stringify(this.db)); this.db = JSON.parse(this.undo.pop()); this.index(); this.dirty(); this.emit("undo"); return true; },
    redoStep() { if (!this.redo.length) return false; this.undo.push(JSON.stringify(this.db)); this.db = JSON.parse(this.redo.pop()); this.index(); this.dirty(); this.emit("redo"); return true; },
    setSetting(k, v) { this.db.settings[k] = v; this.dirty(); this.emit("settings"); },

    add(parentId, type, fields) {
      let node;
      this.change(db => {
        const sib = this.kids(parentId);
        node = Object.assign({ id: this.newId(), type, name: "", parent: parentId || null, order: sib.length ? Math.max(...sib.map(s => s.order || 0)) + 1 : 0 }, fields);
        db.nodes.push(node);
      }, "add");
      return this.byId[node.id];
    },
    addMany(parentId, type, list) {
      const made = [];
      this.change(db => {
        let ord = Math.max(-1, ...this.kids(parentId).map(s => s.order || 0));
        for (const f of list) { const n = Object.assign({ id: this.newId(), type, parent: parentId || null, order: ++ord }, f); db.nodes.push(n); made.push(n.id); }
      }, "add");
      return made.map(id => this.byId[id]);
    },
    update(id, fields) { this.change(() => { const n = this.byId[id]; for (const k in fields) { if (fields[k] === undefined || fields[k] === "") delete n[k]; else n[k] = fields[k]; } }, "update"); },
    move(id, newParent) {
      if (id === newParent || this.descendants(id).some(d => d.id === newParent)) return false;
      this.change(() => { const n = this.byId[id]; n.parent = newParent || null; n.order = Math.max(-1, ...this.kids(newParent).map(s => s.order || 0)) + 1; }, "move");
      return true;
    },
    reorder(id, delta) {
      const n = this.byId[id], sib = this.kids(n.parent), i = sib.indexOf(n), j = i + delta;
      if (j < 0 || j >= sib.length) return;
      this.change(() => { sib.forEach((s, k) => s.order = k); const o = sib[j]; [n.order, o.order] = [o.order, n.order]; }, "reorder");
    },
    remove(id) {
      const gone = new Set([id, ...this.descendants(id).map(d => d.id)]);
      this.change(db => { db.nodes = db.nodes.filter(n => !gone.has(n.id)); }, "remove");
      return gone.size;
    },
    replaceAll(db) { this.change(d => { const nd = this.normalize(db); d.nodes = nd.nodes; d.settings = nd.settings; }, "import"); },

    dirty() { this.status = "saving"; this.emit("status"); clearTimeout(this.saveTimer); this.saveTimer = setTimeout(() => this.flush(), 500); },
    async serialize() {
      const clean = JSON.parse(JSON.stringify(this.db, (k, v) => k === "_i" ? undefined : v));
      return this.key ? seal(clean, this.key, this.salt) : JSON.stringify(clean);
    },
    async flush() {
      clearTimeout(this.saveTimer);
      const ok = await platform.save(await this.serialize());
      this.status = ok === false ? "error" : "saved"; this.emit("status");
    },
    on(fn) { this.listeners.push(fn); },
    emit(what) { this.listeners.forEach(fn => { try { fn(what); } catch (e) { console.error(e); } }); },
    async unsealBackup(text, password) { const p = JSON.parse(text); if (!p.locked) return p; return (await unseal(p, password)).db; },
  };
  global.NasabStore = Store;
})(window);
