// uuBookKit Studio — Electron main process (the shell of uuCourseKit Studio, for books).
import { setUiLang, L } from "@uun/uustudio-core/uiLang";
import { app, BrowserWindow, dialog, ipcMain, Menu, nativeImage, nativeTheme, net, protocol, safeStorage, session, shell } from "electron";
import { readFileSync } from "node:fs";
import path from "node:path";
import { existsSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { createPlus4uAuth } from "@uun/uustudio-core";
import { configureCore, APP_NAME } from "./appConfig.mjs";
import { createApi } from "./api.mjs";
import { capturePageShot } from "./pageShot.mjs";
import { capturePageView } from "./pageView.mjs";
import { createMaterialRender } from "@uun/uustudio-core/materialRender";
import { PDFJS_DIR } from "./pdfSource.mjs";
import { paletteOf } from "./logoModels.mjs";
import { listProjects, projectsRoot } from "./projects.mjs";
import { buildMenuTemplate } from "./menu.mjs";
import { createAppUpdater } from "./appUpdate.mjs";
import { createSetup } from "./setup.mjs";
import { authorizeRegistryCatalogue, allowStreamOrigin } from "./registryAuth.mjs";
import { videoServices } from "./videoServices.mjs";
import { installHelpSearch } from "@uun/uustudio-core/helpSearch";

const RENDERER = path.resolve(import.meta.dirname, "../renderer");
const ORIGIN = "app://studio";
const ICON = path.resolve(import.meta.dirname, "../../build/icon.png");

// The window is served from app://studio/ (not localhost), so the uu5 loader config uses the production library registry.
protocol.registerSchemesAsPrivileged([{ scheme: "app", privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true } }]);
app.setName(APP_NAME);

let win = null;
let closeMaterials = () => {}; // closes the hidden window that draws the materials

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

let currentProject = null; // the dir of the book open in the window (for the menu)
let agentsOk = null; // whether Claude Code or Codex can be used; the Agent menu follows it
let uiLang = "cs";

/** The application menu (as uuCourseKit Studio): built again when the open book or the list of books changes. */
async function rebuildMenu() {
  const projects = await listProjects().catch(() => []);
  Menu.setApplicationMenu(Menu.buildFromTemplate(buildMenuTemplate({
    platform: process.platform, appName: APP_NAME, projects: projects.map((p) => ({ dir: p.dir, name: p.name })), current: currentProject, isDev: !app.isPackaged, lang: uiLang, agents: agentsOk !== false,
    send: (id) => {
      if (id === "project:reveal" && currentProject) shell.openPath(currentProject);
      else if (id === "folder:reveal") shell.openPath(projectsRoot());
      else win?.webContents.send("menu:action", id);
    },
  })));
}

function createWindow() {
  win = new BrowserWindow({
    width: 1400, height: 900, minWidth: 960, minHeight: 600, title: APP_NAME, show: false,
    ...(process.platform === "darwin" ? { titleBarStyle: "hiddenInset", trafficLightPosition: { x: 18, y: 22 } } : {}),
    ...(process.platform !== "darwin" ? { icon: ICON } : {}),
    backgroundColor: nativeTheme.shouldUseDarkColors ? "#18181b" : "#f3f4f6",
    webPreferences: { preload: path.join(import.meta.dirname, "preload.cjs"), contextIsolation: true, sandbox: true, nodeIntegration: false },
  });
  win.once("ready-to-show", () => win.show());
  win.on("closed", () => closeMaterials());
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https:\/\//.test(url)) shell.openExternal(url); return { action: "deny" }; });
  win.webContents.on("will-navigate", (e, url) => { if (!url.startsWith(ORIGIN)) { e.preventDefault(); if (/^https:\/\//.test(url)) shell.openExternal(url); } });
  if (process.env.STUDIO_DEBUG) win.webContents.on("console-message", (e) => console.log(`[renderer] ${e.message}`));
  win.loadURL(`${ORIGIN}/index.html`);
  return win;
}

app.whenReady().then(async () => {
  if (process.platform === "darwin" && !app.isPackaged) try { app.dock.setIcon(ICON); } catch { /* no icon in dev */ }
  configureCore();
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
  // the catalogue of components Ecc offers to insert needs the Plus4U token (the window has no session of its own); never a sign-in window
  authorizeRegistryCatalogue(session.defaultSession, async (base) => (await auth.peekToken?.(base)) ?? auth.tokenFor(base));
  // the videos of uuMediaStreamingService: its gateway answers only to the origin of plus4u (registryAuth.mjs)
  allowStreamOrigin(session.defaultSession, ORIGIN);
  // debugging aid: STUDIO_FAKE_BOOKKIT=<file.mjs> exports { client(baseUri), status() }: a simulated uuBookKit instead of the real one
  const fake = process.env.STUDIO_FAKE_BOOKKIT ? await import(pathToFileURL(path.resolve(process.env.STUDIO_FAKE_BOOKKIT)).href) : null;
  // pages of PDF, slides and drawings of Word documents as pictures, for the agent to look at and take over (source_page_view); its
  // hidden window goes with the main one, or the app would not quit (Windows, Linux) or open its window again (macOS) (as uuCourseKit Studio)
  const materialRender = createMaterialRender({ BrowserWindow, session, pdfjsDir: PDFJS_DIR });
  closeMaterials = materialRender.close;
  const api = createApi({
    ...(fake ? { clientFor: fake.client } : {}),
    // the sign-in asks for tokens of all linked books and of the services of their videos at once
    auth: { ...auth, ...(fake?.status ? { status: fake.status } : {}), login: async () => { const all = await listProjects(); return auth.login({ audiences: [...all.map((p) => p.book?.baseUri).filter(Boolean), ...(await videoServices(all.map((p) => p.dir)))] }); } },
    emit: (ch, payload) => win?.webContents.send(ch, payload),
    reveal: (p) => shell.openPath(p),
    trash: (p) => shell.trashItem(p),
    appInfo: () => ({ version: app.getVersion(), packaged: app.isPackaged, platform: process.platform }),
    pickFiles: async () => {
      const r = await dialog.showOpenDialog(win, { properties: ["openFile", "multiSelections"], filters: [{ name: "Podklady", extensions: ["md", "txt", "markdown", "html", "htm", "docx", "pptx", "pdf"] }] });
      return r.canceled ? [] : r.filePaths;
    },
    pickImage: async () => {
      const r = await dialog.showOpenDialog(win, { properties: ["openFile"], filters: [{ name: "Obrázky", extensions: ["png", "jpg", "jpeg", "gif", "webp", "svg"] }] });
      return r.canceled ? null : r.filePaths[0];
    },
    pickRulesFile: async () => (await dialog.showOpenDialog(win, { title: L("Importovat pravidla", "Import rules"), properties: ["openFile"], filters: [{ name: L("Pravidla", "Rules"), extensions: ["zip", "md", "txt"] }] })).filePaths?.[0] ?? null,
    saveFile: async (opts) => (await dialog.showSaveDialog(win, opts)).filePath || null,
    userDataDir: app.getPath("userData"), safeStorage,
    pageShot: (url) => capturePageShot(BrowserWindow, url),
    // a page of the book drawn as uuBookKit shows it, for the agent to look at (page_view)
    pageView: (dir, page, opts) => capturePageView(BrowserWindow, { origin: ORIGIN, preload: path.join(import.meta.dirname, "preload.cjs"), dir, page, ...opts }),
    materialRender,
    // the colours of a model logo (PNG, JPG, WebP: SVG has none to read here)
    imagePalette: async (buf, ext, opts) => { if (ext === "svg") return []; const img = nativeImage.createFromBuffer(buf); if (img.isEmpty()) return []; return paletteOf(img.resize({ width: 64 }).toBitmap(), opts); },
    // the pixels of a picture (BGRA) and back to PNG: a part of a picture made again by the image model (image_edit_area)
    imaging: {
      decode: async (buf, size) => {
        let img = nativeImage.createFromBuffer(buf);
        if (img.isEmpty()) throw new Error("The picture cannot be read.");
        if (size) { const s = img.getSize(); if (s.width !== size.width || s.height !== size.height) img = img.resize({ width: size.width, height: size.height, quality: "best" }); }
        const { width, height } = img.getSize();
        return { width, height, data: img.toBitmap() };
      },
      encode: async ({ width, height, data }) => nativeImage.createFromBitmap(data, { width, height }).toPNG(),
    },
    openPath: (p) => shell.openPath(p),
    openUrl: (u) => { if (/^https:\/\//.test(u)) { shell.openExternal(u); return true; } return false; },
    onAgents: (r) => { const ok = Boolean(r?.any); win?.webContents.send("agent:availability", r); if (ok !== agentsOk) { agentsOk = ok; rebuildMenu().catch(() => {}); } },
  });
  // Settings… (Claude Code, Codex, their plugins, uuCodebase) and the updates of the app from its releases on GitHub
  Object.assign(api, createSetup({ userDataDir: app.getPath("userData"), auth, emit: (ch, payload) => win?.webContents.send(ch, payload) }));
  for (const ch of ["setup:claude", "setup:claudeLogin", "setup:claudeInstallPlugins", "setup:codex", "setup:codexEnsurePlugins"]) {
    const fn = api[ch];
    api[ch] = async (...a) => { const r = await fn(...a); api["agent:available"]?.(true)?.catch?.(() => {}); return r; };
  }
  // Help → User Guide…: the Markdown chapters of docs/user/<cs|en> (shown in HelpDialog.jsx of @uun/uustudio-ui)
  const DOCS = path.resolve(import.meta.dirname, "../../docs");
  api["help:docs"] = async (lang) => {
    const { readdir, readFile } = await import("node:fs/promises");
    const dir = path.join(DOCS, "user", lang === "en" ? "en" : "cs");
    const names = (await readdir(dir)).filter((n) => /^[\w.-]+\.md$/.test(n));
    return Promise.all(names.map(async (file) => ({ file, text: await readFile(path.join(dir, file), "utf8") })));
  };
  // a link in Settings or in the guide (https only, in the browser)
  api["help:openUrl"] = (url) => { if (typeof url !== "string" || !/^https:\/\//.test(url)) throw new Error("Only https links can be opened."); shell.openExternal(url); return true; };
  const updater = createAppUpdater({ app, net, shell, emit: (ch, payload) => win?.webContents.send(ch, payload), file: path.join(app.getPath("userData"), "update.json") });
  Object.assign(api, updater.channels);
  updater.start();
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
  ipcMain.handle("app:menuContext", async (_e, dir) => { currentProject = typeof dir === "string" ? dir : null; await rebuildMenu(); return { ok: true, data: null }; });
  // the user guide in the search field of the macOS Help menu: a Help Topic picked there opens the guide at that section
  const helpSearch = () => {
    try {
      const r = installHelpSearch({ appPath: app.getAppPath(), lang: uiLang, onAction: (action) => { if (!win || win.isDestroyed()) return; if (win.isMinimized()) win.restore(); win.show(); win.focus(); win.webContents.send("menu:action", action); } });
      if (r !== true && process.platform === "darwin") console.warn(`Help search: ${r}`);
    } catch (e) { console.warn(`Help search: ${e.message}`); }
  };
  ipcMain.handle("app:setLang", async (_e, l) => { uiLang = l === "en" ? "en" : "cs"; setUiLang(uiLang); await rebuildMenu(); helpSearch(); return { ok: true, data: null }; });
  // versions of what the app is built from (the About dialog)
  const depVersion = (name) => { try { return JSON.parse(readFileSync(path.join(app.getAppPath(), "node_modules", name, "package.json"), "utf8")).version; } catch { return null; } };
  ipcMain.handle("app:meta", () => ({ ok: true, data: {
    version: app.getVersion(), platform: process.platform,
    runtime: { electron: process.versions.electron, chrome: process.versions.chrome, node: process.versions.node },
    deps: Object.fromEntries(["@anthropic-ai/claude-agent-sdk", "@uun/uustudio-core", "@uun/uustudio-ui", "zod"].map((n) => [n, depVersion(n)])),
  } }));
  app.setAboutPanelOptions({ applicationName: APP_NAME, applicationVersion: app.getVersion(), copyright: "Unicorn" });
  await rebuildMenu();
  helpSearch();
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
