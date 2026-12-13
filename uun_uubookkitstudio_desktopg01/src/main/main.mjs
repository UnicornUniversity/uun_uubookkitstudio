// uuBookKit Studio — Electron main process (the shell of uuCourseKit Studio, for books).
import { setUiLang } from "@uun/uustudio-core/uiLang";
import { app, BrowserWindow, dialog, ipcMain, Menu, nativeTheme, net, protocol, safeStorage, session, shell } from "electron";
import path from "node:path";
import { existsSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { createPlus4uAuth } from "@uun/uustudio-core";
import { configureCore, APP_NAME } from "./appConfig.mjs";
import { createApi } from "./api.mjs";
import { listProjects } from "./projects.mjs";

const RENDERER = path.resolve(import.meta.dirname, "../renderer");
const ORIGIN = "app://studio";

// The window is served from app://studio/ (not localhost), so the uu5 loader config uses the production library registry.
protocol.registerSchemesAsPrivileged([{ scheme: "app", privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true } }]);
app.setName(APP_NAME);

let win = null;

function serveRenderer(binary, asset) {
  protocol.handle("app", async (req) => {
    const url = new URL(req.url);
    // a new picture of a project (assets/), until it is published
    const own = /^\/project-asset\/([^/]+)\/([\w.-]+)$/.exec(url.pathname);
    if (own) {
      try { const r = await asset(own[1], own[2]); return new Response(r.data, { headers: { "Content-Type": r.type } }); }
      catch { return new Response("Not found", { status: 404 }); }
    }
    // a picture of a linked book: through the main process (it has the token), cached in the project
    const bin = /^\/book-binary\/((?:\d+-)?[0-9a-f]{32})\/([\w.-]+)$/i.exec(url.pathname);
    if (bin) {
      try { const r = await binary(bin[1], bin[2]); return new Response(r.data, { headers: { "Content-Type": r.type, "Cache-Control": "max-age=3600" } }); }
      catch (e) { if (process.env.STUDIO_DEBUG) console.error("[binary]", e.message); return new Response("Not found", { status: 404 }); }
    }
    const file = path.normalize(path.join(RENDERER, decodeURIComponent(url.pathname)));
    if (!file.startsWith(RENDERER + path.sep) || !existsSync(file)) return new Response("Not found", { status: 404 });
    return net.fetch(pathToFileURL(file).toString());
  });
}

/** The default menu of the platform for now (Edit, View, Window); the menu of the app comes with the agent (phase 4). */
function buildMenu() {
  const isMac = process.platform === "darwin";
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    ...(isMac ? [{ role: "appMenu" }] : []),
    { label: "File", submenu: [{ label: "Dashboard", accelerator: "CmdOrCtrl+Shift+D", click: () => win?.webContents.send("menu:action", "project:close") }, { type: "separator" }, isMac ? { role: "close" } : { role: "quit" }] },
    { role: "editMenu" },
    { role: "viewMenu" },
    { role: "windowMenu" },
  ]));
}

function createWindow() {
  win = new BrowserWindow({
    width: 1400, height: 900, minWidth: 960, minHeight: 600, title: APP_NAME, show: false,
    ...(process.platform === "darwin" ? { titleBarStyle: "hiddenInset", trafficLightPosition: { x: 18, y: 22 } } : {}),
    backgroundColor: nativeTheme.shouldUseDarkColors ? "#18181b" : "#f3f4f6",
    webPreferences: { preload: path.join(import.meta.dirname, "preload.cjs"), contextIsolation: true, sandbox: true, nodeIntegration: false },
  });
  win.once("ready-to-show", () => win.show());
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https:\/\//.test(url)) shell.openExternal(url); return { action: "deny" }; });
  win.webContents.on("will-navigate", (e, url) => { if (!url.startsWith(ORIGIN)) { e.preventDefault(); if (/^https:\/\//.test(url)) shell.openExternal(url); } });
  if (process.env.STUDIO_DEBUG) win.webContents.on("console-message", (e) => console.log(`[renderer] ${e.message}`));
  win.loadURL(`${ORIGIN}/index.html`);
  return win;
}

app.whenReady().then(async () => {
  configureCore();
  buildMenu();
  const auth = createPlus4uAuth({
    appName: APP_NAME,
    file: path.join(app.getPath("userData"), "plus4u-tokens.enc"),
    safeStorage, BrowserWindow, session, partition: "persist:plus4u",
    onChange: () => win?.webContents.send("account:changed"),
    // the sign-in runs in the system browser: an existing Plus4U sign-in there passes without typing
    openExternal: (url) => shell.openExternal(url),
    onWaiting: (p) => win?.webContents.send("auth:browser", p),
    onSignedIn: () => { if (!win || win.isDestroyed()) return; if (win.isMinimized()) win.restore(); win.show(); win.focus(); if (process.platform === "darwin") app.focus({ steal: true }); },
  });
  // debugging aid: STUDIO_FAKE_BOOKKIT=<file.mjs> exports { client(baseUri), status() }: a simulated uuBookKit instead of the real one
  const fake = process.env.STUDIO_FAKE_BOOKKIT ? await import(pathToFileURL(path.resolve(process.env.STUDIO_FAKE_BOOKKIT)).href) : null;
  const api = createApi({
    ...(fake ? { clientFor: fake.client } : {}),
    // the sign-in asks for tokens of all linked books at once
    auth: { ...auth, ...(fake?.status ? { status: fake.status } : {}), login: async () => auth.login({ audiences: (await listProjects()).map((p) => p.book?.baseUri).filter(Boolean) }) },
    emit: (ch, payload) => win?.webContents.send(ch, payload),
    reveal: (p) => shell.openPath(p),
    appInfo: () => ({ version: app.getVersion(), packaged: app.isPackaged, platform: process.platform }),
    pickFiles: async () => {
      const r = await dialog.showOpenDialog(win, { properties: ["openFile", "multiSelections"], filters: [{ name: "Podklady", extensions: ["md", "txt", "markdown", "html", "htm", "docx", "pptx"] }] });
      return r.canceled ? [] : r.filePaths;
    },
    pickImage: async () => {
      const r = await dialog.showOpenDialog(win, { properties: ["openFile"], filters: [{ name: "Obrázky", extensions: ["png", "jpg", "jpeg", "gif", "webp", "svg"] }] });
      return r.canceled ? null : r.filePaths[0];
    },
    userDataDir: app.getPath("userData"), safeStorage,
    openPath: (p) => shell.openPath(p),
    openUrl: (u) => { if (/^https:\/\//.test(u)) { shell.openExternal(u); return true; } return false; },
    onAgents: (r) => win?.webContents.send("agent:availability", r),
  });
  app.on("before-quit", () => { api._closeAgents?.(); });
  serveRenderer(api._binary, api._asset);
  for (const [channel, fn] of Object.entries(api)) {
    if (channel.startsWith("_")) continue;
    ipcMain.handle(channel, async (_e, ...args) => {
      try { return { ok: true, data: await fn(...args) }; } catch (e) {
        if (process.env.STUDIO_DEBUG) console.error(`[ipc] ${channel}:`, e);
        return { ok: false, error: { message: String(e?.message ?? e), code: e?.code ?? null } };
      }
    });
  }
  ipcMain.handle("app:menuContext", () => ({ ok: true, data: null }));
  ipcMain.handle("app:setLang", (_e, l) => { setUiLang(l === "en" ? "en" : "cs"); return { ok: true, data: null }; });
  ipcMain.handle("theme:set", (_e, pref) => { nativeTheme.themeSource = ["light", "dark"].includes(pref) ? pref : "system"; return { ok: true, data: null }; });
  createWindow();
  // debugging aid (as in uuCourseKit Studio): STUDIO_SCRIPT=<file.mjs> runs `export default async ({ win, js, capture, wait, api }) => …`
  // after the window has loaded; the app quits when it ends.
  if (process.env.STUDIO_SCRIPT) win.webContents.once("did-finish-load", async () => {
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const js = (code) => win.webContents.executeJavaScript(code, true);
    const capture = async (file) => (await import("node:fs/promises")).writeFile(file, (await win.webContents.capturePage()).toPNG());
    try { await (await import(pathToFileURL(path.resolve(process.env.STUDIO_SCRIPT)).href)).default({ win, js, capture, wait, api, auth }); } catch (e) { console.error("[script]", e); }
    app.quit();
  });
  app.on("activate", () => { if (!BrowserWindow.getAllWindows().length) createWindow(); });
});

app.on("window-all-closed", () => { if (process.platform !== "darwin") app.quit(); });
