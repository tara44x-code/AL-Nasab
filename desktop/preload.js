// Nasab — safe bridge between the window and the main process.
"use strict";
const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("nasabNative", {
  isNative: true,
  load: () => ipcRenderer.invoke("nasab:load"),
  save: str => ipcRenderer.invoke("nasab:save", str),
  listBackups: () => ipcRenderer.invoke("nasab:listBackups"),
  readBackup: name => ipcRenderer.invoke("nasab:readBackup", name),
  backupNow: str => ipcRenderer.invoke("nasab:exportFile", "nasab-backup-" + new Date().toISOString().slice(0, 10) + ".nasab", str),
  openBackupsFolder: () => ipcRenderer.invoke("nasab:openBackups"),
  exportFile: (name, data) => ipcRenderer.invoke("nasab:exportFile", name, data),
  importFile: () => ipcRenderer.invoke("nasab:importFile"),
  printPDF: (html, opts) => ipcRenderer.invoke("nasab:printPDF", html, opts),
});
