// Nasab — Electron main process: window, local storage of the lineage file, daily backups, file dialogs, PDF printing.
"use strict";
const { app, BrowserWindow, ipcMain, dialog, shell, Menu } = require("electron");
const path = require("path");
const fs = require("fs");

const DATA_DIR = () => app.getPath("userData");
const DATA_FILE = () => path.join(DATA_DIR(), "nasab-data.nasab");
const BACKUP_DIR = () => path.join(DATA_DIR(), "backups");
const KEEP_BACKUPS = 30;

if (!app.requestSingleInstanceLock()) app.quit();

let win;
function createWindow() {
  win = new BrowserWindow({
    width: 1440, height: 900, minWidth: 980, minHeight: 640,
    backgroundColor: "#070201", title: "نَسَب · Nasab", show: false,
    icon: path.join(__dirname, "build", "icon.png"),
    webPreferences: { preload: path.join(__dirname, "preload.js"), contextIsolation: true, nodeIntegration: false, sandbox: true, spellcheck: false },
  });
  Menu.setApplicationMenu(null);
  win.loadFile(path.join(__dirname, "renderer", "index.html"));
  win.once("ready-to-show", () => { win.maximize(); win.show(); });
  // links open in the system browser, never inside the app
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https?:/.test(url)) shell.openExternal(url); return { action: "deny" }; });
  win.webContents.on("will-navigate", e => e.preventDefault());
}
app.on("second-instance", () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
app.whenReady().then(createWindow);
app.on("window-all-closed", () => app.quit());

function writeAtomic(file, data) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = file + ".tmp";
  fs.writeFileSync(tmp, data);
  fs.renameSync(tmp, file);
}
function dailyBackup(str) {
  const dir = BACKUP_DIR(); fs.mkdirSync(dir, { recursive: true });
  const name = "nasab-" + new Date().toISOString().slice(0, 10) + ".nasab";
  const file = path.join(dir, name);
  if (!fs.existsSync(file)) {
    writeAtomic(file, str);
    const all = fs.readdirSync(dir).filter(f => f.endsWith(".nasab")).sort();
    all.slice(0, Math.max(0, all.length - KEEP_BACKUPS)).forEach(f => fs.unlinkSync(path.join(dir, f)));
  }
}

ipcMain.handle("nasab:load", () => { try { return fs.readFileSync(DATA_FILE(), "utf8"); } catch (e) { return null; } });
ipcMain.handle("nasab:save", (_e, str) => {
  if (typeof str !== "string" || str.length > 500 * 1024 * 1024) return false;
  try { writeAtomic(DATA_FILE(), str); dailyBackup(str); return true; } catch (e) { console.error(e); return false; }
});
ipcMain.handle("nasab:listBackups", () => {
  try { return fs.readdirSync(BACKUP_DIR()).filter(f => f.endsWith(".nasab")).sort().reverse().map(f => ({ name: f.replace(/^nasab-|\.nasab$/g, ""), size: fs.statSync(path.join(BACKUP_DIR(), f)).size })); }
  catch (e) { return []; }
});
ipcMain.handle("nasab:readBackup", (_e, name) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(name))) return null;
  try { return fs.readFileSync(path.join(BACKUP_DIR(), "nasab-" + name + ".nasab"), "utf8"); } catch (e) { return null; }
});
ipcMain.handle("nasab:openBackups", () => { fs.mkdirSync(BACKUP_DIR(), { recursive: true }); shell.openPath(BACKUP_DIR()); return true; });

const FILTERS = {
  png: [{ name: "PNG", extensions: ["png"] }], svg: [{ name: "SVG", extensions: ["svg"] }], pdf: [{ name: "PDF", extensions: ["pdf"] }],
  nasab: [{ name: "Nasab", extensions: ["nasab", "json"] }], json: [{ name: "JSON", extensions: ["json"] }],
};
ipcMain.handle("nasab:exportFile", async (_e, name, data) => {
  const ext = String(name).split(".").pop().toLowerCase();
  const r = await dialog.showSaveDialog(win, { defaultPath: path.join(app.getPath("documents"), String(name).replace(/[\\/:*?"<>|]/g, "")), filters: FILTERS[ext] || [] });
  if (r.canceled || !r.filePath) return false;
  writeAtomic(r.filePath, typeof data === "string" ? data : Buffer.from(data));
  shell.showItemInFolder(r.filePath);
  return true;
});
ipcMain.handle("nasab:importFile", async () => {
  const r = await dialog.showOpenDialog(win, { properties: ["openFile"], filters: [{ name: "Nasab", extensions: ["nasab", "json"] }] });
  if (r.canceled || !r.filePaths[0]) return null;
  return { name: path.basename(r.filePaths[0]), text: fs.readFileSync(r.filePaths[0], "utf8") };
});
ipcMain.handle("nasab:printPDF", async (_e, html, opts) => {
  const tmp = path.join(app.getPath("temp"), "nasab-book-" + Date.now() + ".html");
  fs.writeFileSync(tmp, html, "utf8");
  const pw = new BrowserWindow({ show: false, webPreferences: { sandbox: true, javascript: false } });
  try {
    await pw.loadFile(tmp);
    const pdf = await pw.webContents.printToPDF({ pageSize: (opts && opts.pageSize) || "A4", printBackground: true, preferCSSPageSize: true });
    const r = await dialog.showSaveDialog(win, { defaultPath: path.join(app.getPath("documents"), ((opts && opts.name) || "nasab-book.pdf").replace(/[\\/:*?"<>|]/g, "")), filters: FILTERS.pdf });
    if (r.canceled || !r.filePath) return false;
    fs.writeFileSync(r.filePath, pdf);
    shell.openPath(r.filePath);
    return true;
  } finally { pw.destroy(); fs.unlink(tmp, () => {}); }
});
