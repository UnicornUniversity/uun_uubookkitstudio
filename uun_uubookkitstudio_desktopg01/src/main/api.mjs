// The channels of the window (preload.cjs → ipcMain), as in uuCourseKit Studio: each returns data or throws; main.mjs wraps them into
// { ok, data } | { ok: false, error }. No Electron import here, so the channels can be tested with plain Node.
import path from "node:path";
import { realpath, stat as statFile } from "node:fs/promises";
import { listSnapshots, createSnapshot } from "@uun/uustudio-core/snapshots";
import { readJournal, journalEntry, objectOf, recordChange } from "@uun/uustudio-core/journal";
import { L } from "@uun/uustudio-core/uiLang";
import { hashOf } from "@uun/uustudio-core/store";
import { listAgents, readLimits } from "@uun/uustudio-core";
import { saveChatImages, readChatImage } from "@uun/uustudio-core/attachments";
import { listSources, saveSources, addFileSource, addLinkSource, removeSource, readSource, refreshLinkSource, saveSourceText, sourceFile, linkKind, textOfFile } from "@uun/uustudio-core/sources";
import { bookBase, downloadBook, previewBook, mkTarget, downloadMkDocument, previewMkDocument } from "@uun/uustudio-core/bookDownload";
import { readRules, writeRules, readGlobalRules, writeGlobalRules, appendRule, appendGlobalRule, rulesTemplate, globalRulesTemplate } from "./rules.mjs";
import { packRules, readRulesPackage, mergeRules, renumber } from "./rulesShare.mjs";
import { isPdf, addPdfSource, pdfToText, pdfjs } from "./pdfSource.mjs";
import { createMaterialPages, removeMaterialPages, shownBy } from "@uun/uustudio-core/materialPages";
import { filePictures, countPictures } from "./filePictures.mjs";
import { parseRules, editItem } from "@uun/uustudio-core/rulesDoc";
import { createAgentSessions } from "./agentSession.mjs";
import { createBookKitClient } from "./bookKitClient.mjs";
import { parseBookUri } from "./bookUri.mjs";
import { createPictureFetcher } from "./webPictures.mjs";
import { styleProfileOf, setStyleRule, setStyleAllowed, setPageModel, setPageApart, readStyleProfile, readPageSettings } from "./styleProfile.mjs";
import { readFacts, removeFacts, conflictsOf, orphanFacts, pageText, pageStates } from "./factRegister.mjs";
import { consistencyReport, unifyLook } from "./consistency.mjs";
import { readModel, readProject, readRemote, writeEntity } from "./bookStore.mjs";
import { createTemplates, pageCodeOf } from "./pageTemplates.mjs";
import { sampleFromBook, sampleFromModel, saveLook, listLooks } from "./bookLook.mjs";
import { styleOfProject, styleOfRemote, styleToTake } from "./bookStyle.mjs";
import { createLogoModels, courseLogos, bookLogos } from "./logoModels.mjs";
import { entityMap, keyOf, normalizeWorkspace } from "./bookModel/normalize.mjs";
import { pull, localChanges } from "./sync/pull.mjs";
import { preparePublish, planPublish, publish as runPublish, takeRemote, scopePlan, planTree, unpublishPages } from "./sync/publish.mjs";
import { planComments, sendComments } from "./sync/sendComments.mjs";
import { copyToBook } from "./sync/copyToBook.mjs";
import { readTranslations, recordTranslation, remapTranslations, readGlossary, setGlossaryTerm } from "./translations.mjs";
import { coverage, sectionLangLines, sectionStatus } from "../renderer/src/translation.js";
import { createBookChanges } from "./bookChanges.mjs";
import { createAnnotations, pageFingerprint, markState } from "./annotations.mjs";
import { replaceAnchored } from "../renderer/src/anchors.js";
import { bookImage } from "./bookImages.mjs";
import { bookRefs, captionWithoutCode } from "../renderer/src/bookRefs.js";
import { dictionaryEntry, refreshDictionary } from "./bookDictionary.mjs";
import { bookPictures } from "./bookPictures.mjs";
import { courseTarget, previewCourse, downloadCourse, NO_BRANCH } from "./courseSource.mjs";
import { saveFigures, removeFigures, figuresForAgent, readFigures, diagramTag } from "./sourceFigures.mjs";
import { readNotesFile, setNoteFile, clearNotesFile, importNotes } from "./notes.mjs";
import { readPersonas, writePersonas } from "./personas.mjs";
import { packState, uploadPack, planPack, takePack, dismissPack, markPackPublished } from "./changePack.mjs";
import { shareState, uploadShared, downloadShared, autoTakeShared, dismissShared } from "./bookShare.mjs";
import { saveBookLogo, readBookLogo } from "./bookLogo.mjs";
import { startDesign, designForWindow, patchDesign, setPicture, removePicture, importPlus4uSettings, saveRendered, SIZES as LOGO_SIZES, readDesign, colorsOf } from "./bookLogoDesign.mjs";
import { addAssetFile, assetUrl, imageTag, readAsset, downloadImages, saveAsset as saveAssetBuf } from "./bookAssets.mjs";
import * as imageGen from "@uun/uustudio-core/imageGen";
import { readFile, rm, readFile as readText, writeFile as writeText, mkdir as mkdirp } from "node:fs/promises";
import { checkEdit } from "./uu5String.mjs";
import { streamBase } from "./registryAuth.mjs";
import { listProjects, createProject, linkedBook, projectsRoot, setProjectOrder, removeProject } from "./projects.mjs";

/**
 * auth: { status(), login(), logout(), tokenFor(uri, { interactive }), peekToken?(uri), cancel?(), reopen?(), photo?() } (plus4uAuth of the core).
 * emit(channel, payload) sends an event to the window.
 */
export function createApi({ auth, emit = () => {}, reveal = () => {}, appInfo = () => ({}), root = projectsRoot(), clientFor = null, pickFiles = async () => [], pickImage = async () => null, pickRulesFile = async () => null, saveFile = async () => null, userDataDir = null, safeStorage = null, openPath = async () => "", openUrl = () => false, pageShot = async () => null, materialRender = null, pageView = null, imagePalette = async () => [], imaging = null, coursesRoot = null, trash = null, onAgents = () => {}, agentList = listAgents, limits = readLimits, agents = null }) {
  const tokenOf = async (baseUri) => {
    // no token for this book yet: the sign-in may open the browser; the window shows a strip meanwhile
    const signing = !(await auth.peekToken?.(baseUri).catch(() => null));
    if (signing) emit("auth:signing", { base: baseUri, on: true });
    try { const t = await auth.tokenFor(baseUri, { interactive: true }); return typeof t === "string" ? t : t.access; } finally { if (signing) emit("auth:signing", { base: baseUri, on: false }); }
  };
  /** Plus4U People: the search of people for the authors of a book (as uuCourseKit Studio). */
  const PEOPLE_BASE = "https://uuapp.plus4u.net/uu-plus4upeople-maing01/56ac93ddb0034de8b8e4f4b829ff7d0f";
  const peopleGet = async (cmd, params) => {
    const res = await fetch(`${PEOPLE_BASE}/${cmd}?${new URLSearchParams(params)}`, { headers: { Authorization: `Bearer ${await tokenOf(PEOPLE_BASE)}`, Accept: "application/json" }, signal: AbortSignal.timeout(30000) });
    const body = await res.json().catch(() => ({}));
    if (!res.ok && !body?.itemList) throw new Error(Object.values(body?.uuAppErrorMap ?? {})[0]?.message ?? `Plus4U People: HTTP ${res.status}`);
    return body;
  };
  const photoDir = userDataDir ? path.join(userDataDir, "photos") : null;
  const client = clientFor ?? ((baseUri) => createBookKitClient({ baseUri, token: () => tokenOf(baseUri) }));
  const whoAmI = async () => { const s = await Promise.resolve(auth?.status?.()).catch(() => null); return s?.uuIdentity ? { name: s.name ?? null, uuIdentity: s.uuIdentity } : { name: null, uuIdentity: null }; };
  const annotations = createAnnotations({ whoAmI, onChanged: (e) => emit("annotations:changed", e) });
  // a changed section moves its annotations along (the text they point at may have moved or gone)
  const changes = createBookChanges({ whoAmI, onChanged: (e) => { emit("book:changed", e); annotations.reanchor(e.dir, e.keys ?? []).catch((x) => console.warn("reanchor:", x?.message ?? x)); } });
  const busy = new Set(); // books being downloaded or published
  const prepared = new Map(); // dir → { plan, remote, resolutions } of the last publish:prepare (the plan the author saw)
  const reanchorAll = async (dir) => annotations.reanchor(dir, Object.keys(entityMap(await readModel(dir))).filter((k) => k.startsWith("section/"))).catch(() => 0);
  /** Runs `fn` with the book marked busy (one download or publish at a time). */
  async function exclusive(dir, what, fn) {
    if (busy.has(dir)) throw new Error("S knihou se právě synchronizuje (stahování nebo publikace).");
    busy.add(dir);
    try { return await fn(); } finally { busy.delete(dir); }
  }
  /** The name of the book in its first language (the file name of the shared data). */
  const lsiName = (v) => (v && typeof v === "object" ? Object.values(v).find(Boolean) ?? "" : String(v ?? ""));
  /** The shared data came in: the windows read the rules, materials, comments and notes again. */
  const sharedChanged = (dir) => { for (const ev of ["rules:changed", "sources:changed", "annotations:changed", "notes:changed"]) emit(ev, { dir, pages: ["*"] }); };
  async function replan(dir, resolutions, opts = prepared.get(dir)?.opts) {
    const p = prepared.get(dir);
    if (!p) throw new Error("Nejdřív připravte publikaci.");
    const [local, remoteJson] = await Promise.all([readModel(dir), readRemote(dir)]);
    const plan = planPublish({ local, remote: p.remote, base: remoteJson?.entities ?? {}, resolutions, full: Boolean(opts?.full) });
    return keepPlan(dir, { ...p, plan, local, resolutions }, opts);
  }
  /**
   * What to publish, as in uuCourseKit Studio: all changes, or (`full`) the unchanged sections too, and all of it or (`only`: the picked
   * parts "page/<code>" | "book") a part. Kept as the plan `publish:run` sends; → the view of it with the tree to pick from.
   */
  function keepPlan(dir, p, opts = {}) {
    const o = { full: Boolean(opts?.full), only: Array.isArray(opts?.only) ? opts.only.map(String) : null };
    const scoped = o.only ? scopePlan(p.plan, o.only, p.local) : { plan: p.plan, added: [], selected: null };
    prepared.set(dir, { ...p, opts: o, scoped: scoped.plan });
    // the settings of the book changed here (colours, name, texts…): shown as their own card, as the logo of a course in uuCourseKit Studio
    const bookFields = p.plan.items.flatMap((i) => (i.op === "book" ? Object.keys(i.fields ?? {}) : i.op === "aboutBook" ? [...new Set(Object.keys(i.fields ?? {}).map((f) => (f === "desc" ? "aboutDesc" : ["publisher", "yearOfPublishing", "edition", "isbn"].includes(f) ? "colophon" : f)))] : i.op === "bookText" ? [i.field] : i.op === "captionTypes" ? ["captionTypes"] : []));
    return { ...planView(scoped.plan), tree: planTree(p.plan, p.local), added: scoped.added, selected: scoped.selected, full: o.full, total: p.plan.items.length, bookFields };
  }
  /** The plan as the window shows it: no content of the remote model, conflicts with both texts. */
  const planView = (plan) => ({ items: plan.items, conflicts: plan.conflicts, decided: plan.decided ?? [], incoming: plan.incoming, blocked: plan.blocked, summary: plan.summary });
  // picture generation (OpenAI or Google, as in uuCourseKit Studio): the keys in the user's data, encrypted by the system
  const settingsFile = userDataDir ? path.join(userDataDir, "settings.json") : null;
  const readSettings = async () => { try { return JSON.parse(await readText(settingsFile, "utf8")); } catch { return {}; } };
  const writeSettings = async (patch) => { const x = { ...(await readSettings()), ...patch }; await mkdirp(userDataDir, { recursive: true }); await writeText(settingsFile, JSON.stringify(x, null, 2)); return x; };
  const { images, channels: imageChannels } = imageGen.createImageGeneration({
    userDataDir, safeStorage, readSettings, writeSettings,
    save: async (dir, { buf, mime }) => `assets/${await saveAssetBuf(dir, buf, mime)}`,
    imaging, // pixels of pictures (Electron): a part of a picture made again (image_edit_area)
    settingsHint: () => L("uuBookKit Studio > Vložit obrázek > Nastavení generování", "uuBookKit Studio > Insert a picture > Generation settings"),
  });
  /** Downloads the pictures of the book into the project (after a download of the book); a failure does not spoil the download. */
  const logoTried = new Set();
  const pullImages = async (dir, baseUri) => {
    try { return await downloadImages({ dir, baseUri, download: (c) => client(baseUri).getBinaryData(c), onProgress: (x) => emit("pull:progress", { dir, ...x }) }); } catch (e) { return { error: e.message }; }
  };
  // the label of a model as the chat lists it ("GPT-6.1 Terra", "Opus"): the agent names it in the credit of the AI on the sources page
  const modelLabel = async (id) => {
    const list = await agentList({ refresh: false }).catch(() => []);
    for (const p of list ?? []) { const m = (p.models ?? []).find((x) => x.id === (id ?? "")); if (m) return m.label; }
    return null;
  };
  // templates of how a page looks (shared by all books): from a page of a uuBookKit book on Plus4U or from a page of a book here
  const templateStore = createTemplates(root);
  const templates = {
    list: () => templateStore.list(),
    get: (id) => templateStore.get(id),
    fromLink: async (url, name) => {
      url = String(url ?? "").trim();
      const base = linkKind(url) === "bookkit" ? bookBase(url) : null, code = pageCodeOf(url);
      if (!base || !code) throw new Error(L("Šablonu lze vytvořit z odkazu na stránku knihy uuBookKit (…/book/page?code=…).", "A template is made from a link to a page of a uuBookKit book (…/book/page?code=…)."));
      const t = await templateStore.fromBookPage(uuAppGet(base), { url, code, name }); emit("templates:changed", {}); return t;
    },
    fromPage: async (dir, code, name) => {
      const model = await readModel(dir), p = model.page[code];
      if (!p) throw new Error(`No page ${code}.`);
      const lang = model.book?.primaryLanguage ?? "cs", title = (p.name && typeof p.name === "object" ? p.name[lang] || Object.values(p.name).find(Boolean) : p.name) || code;
      const t = await templateStore.save({ name: name || title, from: { kind: "book", page: code, title, book: path.basename(dir) }, desc: p.desc ?? "", sections: (p.sectionOrderList ?? []).map((c) => model.section[`${code}/${c}`]?.content ?? "") });
      emit("templates:changed", {}); return t;
    },
    rename: async (id, name) => { const t = await templateStore.rename(id, name); emit("templates:changed", {}); return t; },
    create: async (fields) => { const t = await templateStore.save(fields); emit("templates:changed", {}); return t; },
    update: async (id, fields) => { const t = await templateStore.update(id, fields); emit("templates:changed", {}); return t; },
    /** A template made again from a page of a book here (its sections as they are now). */
    refreshFromPage: async (id, dir, code) => {
      const model = await readModel(dir), p = model.page[code];
      if (!p) throw new Error(`No page ${code}.`);
      const lang = model.book?.primaryLanguage ?? "cs", title = (p.name && typeof p.name === "object" ? p.name[lang] || Object.values(p.name).find(Boolean) : p.name) || code;
      const t = await templateStore.update(id, { desc: p.desc ?? "", sections: (p.sectionOrderList ?? []).map((c) => model.section[`${code}/${c}`]?.content ?? ""), from: { kind: "book", page: code, title, book: path.basename(dir) } });
      emit("templates:changed", {}); return t;
    },
    setNote: async (id, note) => { const t = await templateStore.setNote(id, note); emit("templates:changed", {}); return t; },
    remove: async (id) => { await templateStore.remove(id); emit("templates:changed", {}); return true; },
  };
  // model logos (all books): pictures of logos the author likes, and logos made in uuCourseKit Studio
  const modelStore = createLogoModels(root, { palette: imagePalette });
  const courseRoot = coursesRoot ?? path.join(path.dirname(root), "uuCourseKit Studio");
  const logoModels = {
    list: () => modelStore.list(),
    courses: () => courseLogos(courseRoot),
    books: (except) => bookLogos(root, { except }),
    addBook: async (book, o, except = null) => {
      const b = (await bookLogos(root, { except })).find((x) => x.book === book || x.name === book);
      if (!b) throw new Error(L(`Kniha ${book} nemá ve Studiu logo.`, `The book ${book} has no logo in the studio.`));
      const m = await modelStore.addBook(b, o); emit("logo:models", {}); return m;
    },
    addPicture: async (data, o) => { const m = await modelStore.addPicture(data, o); emit("logo:models", {}); return m; },
    addFile: async (dir, file, o) => { const abs = path.isAbsolute(file) ? file : path.join(dir, file); const m = await modelStore.addFile(abs, { ...o, allowed: [dir, root, courseRoot] }); emit("logo:models", {}); return m; },
    addCourse: async (course, o) => {
      const c = (await courseLogos(courseRoot)).find((x) => x.course === course || x.name === course);
      if (!c) throw new Error(L(`Kurz ${course} nemá v uuCourseKit Studiu logo.`, `The course ${course} has no logo in uuCourseKit Studio.`));
      const m = await modelStore.addCourse(c.dir, { name: c.name, ...o }); emit("logo:models", {}); return m;
    },
    update: async (id, o) => { const m = await modelStore.update(id, o); emit("logo:models", {}); return m; },
    remove: async (id) => { await modelStore.remove(id); emit("logo:models", {}); return true; },
    /** The logo of the book takes over the colours (and the icon of a course logo) of a model. */
    /** One model, or several combined (each gives what its `take` says; a later one wins). */
    apply: async (dir, ids, take = null) => {
      const { patch, icon, from } = await modelStore.forDesign(ids, take);
      await patchDesign(dir, patch, (await readModel(dir)).book ?? {});
      if (icon) await setPicture(dir, "picture", await readText(icon));
      emit("logo:changed", { dir }); return { ...(await designForWindow(dir)), applied: from };
    },
  };
  /**
   * The colours (theme) and the style of the logo of another book, taken over by the book `dir`: `from` = { book: a folder of a book
   * here } or { url: a link to a uuBookKit book }; `take` = ["theme", "logo"] (both by default). The theme is a change of the book
   * (undo, journal, published with updateBook); the logo design changes in .studio/logo. Returns { name, theme, logo }.
   */
  /** A sample book for rules of the look (look:* of the dialog, look_add of the agent): a link to uuBookKit or a book here. */
  const lookFromBook = async (dir, { url = null, book = null, pages = null } = {}) => {
    if (url) {
      const u = String(url).trim(), base = linkKind(u) === "bookkit" ? bookBase(u) : null;
      if (!base) throw new Error(L("Vzhled lze převzít z odkazu na knihu uuBookKit (…/uu-bookkit-maing01/…).", "The look is taken from a link to a uuBookKit book (…/uu-bookkit-maing01/…)."));
      const only = Array.isArray(pages) && pages.length ? pages.map(String).slice(0, 2000) : null;
      const sample = await sampleFromBook(uuAppGet(base), { only });
      return saveLook(dir, { ...sample, url: u, from: { kind: "bookkit" } });
    }
    const src = book ?? dir;
    const sample = sampleFromModel(await readModel(src));
    return saveLook(dir, { ...sample, title: sample.title || path.basename(src), from: { kind: "book", book: path.basename(src) } });
  };
  const styleFromBook = async (dir, from = {}, take = ["theme", "logo"], journal = null) => {
    let src;
    if (from.url) {
      const base = linkKind(String(from.url)) === "bookkit" ? bookBase(String(from.url).trim()) : null;
      if (!base) throw new Error(L("Barvy a logo lze převzít z odkazu na knihu uuBookKit.", "Colours and logo are taken from a link to a uuBookKit book."));
      src = await styleOfRemote(client(base), { palette: imagePalette });
    } else if (from.book) {
      const other = await inRoot(from.book);
      if (path.resolve(other) === path.resolve(dir)) throw new Error(L("Vyberte jinou knihu, než je tato.", "Pick another book than this one."));
      src = await styleOfProject(other, { palette: imagePalette });
    } else throw new Error("Give the book (from.book) or a link (from.url).");
    const { theme, logo } = styleToTake(src);
    const out = { name: src.name, theme: null, logo: null };
    if (take.includes("theme") && theme) {
      out.theme = journal ? await changes.agentMutate(dir, journal, "setBookTheme", theme).then(() => theme) : (await changes.mutate(dir, "setBookTheme", theme), theme);
    }
    if (take.includes("logo") && logo) {
      await patchDesign(dir, logo, (await readModel(dir)).book ?? {});
      emit("logo:changed", { dir }); out.logo = logo;
    }
    if (!out.theme && !out.logo) throw new Error(L(`Kniha „${src.name}“ nemá nastavené barvy ani logo, ze kterého by šly převzít.`, `The book “${src.name}” has no colours or logo to take them from.`));
    return out;
  };
  // pictures the agent takes from the web, from a page of a uuBookKit book or from a uuManagementKit document (with the sign-in)
  const absPictures = (list, base) => (list ?? []).filter((f) => f.kind === "image").map((f) => {
    let src = f.src;
    try { src = new URL(/^[\w.-]+$/.test(src) ? `getBinaryData?code=${src}` : src, `${base}/`).toString(); } catch { /* keep it */ }
    return { src, alt: f.alt ?? "", ...(f.page ? { page: f.page } : {}) };
  });
  const pictures = createPictureFetcher({
    tokenOf,
    bookPictures: async (url) => {
      const base = bookBase(url), code = pageCodeOf(url);
      if (!base || !code) throw new Error("Give a link to a page of the book (…/book/page?code=…).");
      const r = await downloadBook(uuAppGet(base), { only: [code] });
      return { title: r.title, pictures: absPictures(r.figures, base) };
    },
    mkPictures: async (url) => {
      const t = mkTarget(url);
      if (!t?.oid) throw new Error("Not an address of a uuManagementKit document (…?oid=…).");
      const r = await downloadMkDocument(uuAppGet(t.base), { oid: t.oid, only: t.pageOid ? [t.pageOid] : null });
      return { title: r.title, pictures: absPictures(r.figures, t.base) };
    },
  });
  const materialPages = createMaterialPages({ render: materialRender, pdfjs });
  const sessions = agents ?? createAgentSessions({ emit, changes, root, annotations, images, appDir: userDataDir, modelLabel, templates, logoModels, styleFromBook, lookFromBook, pageView, pictures, materialPages });

  /** GET of a uuCmd of any Plus4U application with the author's token (materials from uuBookKit / uuManagementKit). */
  const uuAppGet = (base) => async (cmd, params = {}) => {
    const t = await tokenOf(base);
    const res = await fetch(`${base}/${cmd}?${new URLSearchParams(Object.entries(params).map(([k, v]) => [k, String(v)]))}`, { headers: { Authorization: `Bearer ${t}`, Accept: "application/json" }, signal: AbortSignal.timeout(30000) });
    let body = {};
    try { body = await res.json(); } catch { /* no JSON */ }
    const err = Object.entries(body.uuAppErrorMap ?? {}).find(([, e]) => !e?.type || e.type === "error");
    if (!res.ok || err) throw new Error(`${cmd}: ${err?.[1]?.message ?? err?.[0] ?? `HTTP ${res.status}`}`);
    return body;
  };
  /** The bytes of a picture of a material: a Plus4U address with the author's sign-in, another one as it is. → { type, data }. */
  const downloadPicture = async (url) => {
    const base = /^(https:\/\/[^/]+\/[\w-]+\/(?:\d+-)?[0-9a-f]{32})\//i.exec(url)?.[1];
    const headers = {};
    if (base && /\.plus4u\.net\//i.test(url)) headers.Authorization = `Bearer ${await tokenOf(base)}`;
    const res = await fetch(url, { headers, signal: AbortSignal.timeout(30000) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return { type: res.headers.get("content-type") ?? "", data: Buffer.from(await res.arrayBuffer()) };
  };
  /** Keeps the pictures and diagrams of a downloaded material next to its text (they go to the agent as they were). */
  const keepFigures = async (dir, id, figures, onProgress) => {
    if (!figures?.length) return removeFigures(dir, id);
    onProgress({ step: "images", done: 0, total: figures.length });
    const r = await saveFigures(dir, id, figures, { download: downloadPicture });
    onProgress({ step: "images", done: figures.length, total: figures.length });
    return r;
  };
  /** A picture of how a web page of the materials looks (sources/shots/<id>.jpg, `look` of the source): the agent sees its layout too. */
  const keepLook = async (dir, id) => {
    const src = (await listSources(dir)).find((s) => s.id === id);
    if (!src || src.kind !== "web" || src.error) return src;
    const jpg = await pageShot(src.url).catch(() => null);
    const list = await listSources(dir);
    if (jpg?.length) {
      await mkdirp(path.join(dir, "sources", "shots"), { recursive: true });
      await writeText(path.join(dir, "sources", "shots", `${id}.jpg`), jpg);
    }
    const next = list.map((s) => (s.id === id ? { ...s, look: jpg?.length ? `shots/${id}.jpg` : undefined } : s));
    await saveSources(dir, next);
    return next.find((s) => s.id === id);
  };
  /** Reads a file of the materials again from its copy in the project: its text and its pictures (also of a file added before the app could read them). */
  async function reloadFile(dir, src) {
    const file = sourceFile(dir, src);
    const data = await readFile(file).catch(() => { throw new Error(L(`Soubor „${src.title}“ v projektu chybí: odeberte materiál a přidejte ho znovu.`, `The file “${src.title}” is missing in the project: remove the material and add it again.`)); });
    const text = isPdf(file) ? await pdfToText(data) : await textOfFile(file);
    let figures;
    if (shownBy(src) && materialRender) {
      await removeMaterialPages(dir, src.id);
      const pics = await filePictures(materialPages, dir, src.id, { t: L, onProgress: (p) => emit("sources:progress", { dir, id: src.id, step: "images", ...p }) });
      const failed = pics.filter((p) => p.error);
      if (pics.length && failed.length === pics.length) throw new Error(L(`Obrázky souboru „${src.title}“ se nepodařilo načíst: ${failed[0].error}`, `The pictures of “${src.title}” could not be loaded: ${failed[0].error}`));
      figures = { images: pics.length, diagrams: 0, ...(failed.length ? { failed: failed.length } : {}) };
    }
    const saved = await saveSourceText(dir, src.id, text, figures ? { figures } : {});
    emit("sources:changed", { dir });
    return saved;
  }
  /** Loads a material again: a file from its copy, a web page, or a book / document as the text of its pages. */
  async function refreshSource(dir, id) {
    const src = (await listSources(dir)).find((s) => s.id === id);
    if (!src) throw new Error("The material does not exist.");
    if (src.kind === "file") return reloadFile(dir, src);
    if (src.kind === "web") { await refreshLinkSource(dir, id); const s = await keepLook(dir, id); emit("sources:changed", { dir }); return s; }
    const onProgress = (p) => emit("sources:progress", { dir, id, ...p });
    const only = Array.isArray(src.pages) ? src.pages : null;
    let r;
    if (src.kind === "coursekit") {
      const c = courseTarget(src.url); if (!c) throw new Error("Not an address of a uuCourseKit course.");
      if (!c.bid) throw new Error(L("Adresa nemá větev kurzu: otevřete kurz v uuCourseKit a zkopírujte adresu s ?bid=… (nebo ?id=…)", NO_BRANCH));
      const lang = (await readModel(dir).catch(() => null))?.book?.primaryLanguage ?? null;
      r = await downloadCourse(uuAppGet(c.base), { bid: c.bid, lang, only, onProgress, t: L });
      if (!r.pages && r.failed.length) throw new Error(r.failed[0].error);
      const figures = await keepFigures(dir, id, r.figures, onProgress);
      const saved = await saveSourceText(dir, id, r.text, { title: src.title && src.title !== src.url ? src.title : r.title, pages: only ?? undefined, pageCount: r.pages, bookPages: r.total, failedPages: r.failed.length, figures: figures && { images: figures.images, diagrams: figures.diagrams } });
      emit("sources:changed", { dir });
      return saved;
    }
    if (src.kind === "managementkit") { const t = mkTarget(src.url); if (!t) throw new Error("Not an address of a uuManagementKit document."); r = await downloadMkDocument(uuAppGet(t.base), { oid: t.oid, onProgress, only }); }
    else { const base = bookBase(src.url); if (!base) throw new Error("Not an address of a uuBookKit book."); r = await downloadBook(uuAppGet(base), { onProgress, only }); }
    if (!r.pages) throw new Error(r.failed[0]?.error ?? "The book has no pages that could be read.");
    const figures = await keepFigures(dir, id, r.figures, onProgress);
    const saved = await saveSourceText(dir, id, r.text, { title: src.title && src.title !== src.url ? src.title : r.title, pages: only ?? undefined, pageCount: r.pages, bookPages: r.total, failedPages: r.failed.length, figures: figures && { images: figures.images, diagrams: figures.diagrams } });
    emit("sources:changed", { dir });
    return saved;
  }
  async function agentAvailability(refresh = false) {
    const list = await agentList({ refresh: Boolean(refresh) }).catch(() => []);
    const r = { any: list.length > 0, claude: list.some((p) => p.provider === "claude"), codex: list.some((p) => p.provider === "codex") };
    onAgents(r);
    return r;
  }
  const addFiles = async (dir, files) => {
    const added = [], failed = [];
    for (const f of files) { try {
      let s = await (isPdf(f) ? addPdfSource : addFileSource)(dir, f);
      if (shownBy(s)) try { // the gallery offers the pictures at once; they are drawn when it is opened
        const figures = await countPictures(materialPages, dir, s.id);
        s = { ...s, figures };
        await saveSources(dir, (await listSources(dir)).map((x) => (x.id === s.id ? { ...x, figures } : x)));
      } catch { /* the text is there; Load again says what is wrong with the pictures */ }
      added.push(s);
    } catch (e) { failed.push({ file: f, error: e.message }); } }
    if (added.length) emit("sources:changed", { dir });
    return { added, failed };
  };

  async function inRoot(dir) {
    if (typeof dir !== "string" || !dir) throw new Error("No project folder.");
    const [r, d] = await Promise.all([realpath(root).catch(() => path.resolve(root)), realpath(dir).catch(() => path.resolve(dir))]);
    const rel = path.relative(r, d);
    if (!rel || rel.startsWith("..") || path.isAbsolute(rel)) throw new Error("The folder is not a project of uuBookKit Studio.");
    return d;
  }

  /** A picture of the linked book `awid` for the window (app://studio/book-binary/<awid>/<code>), not an IPC channel. */
  async function binary(awid, code) {
    const p = (await listProjects(root)).find((x) => x.book?.awid === awid);
    if (!p) throw new Error(`No linked book ${awid}.`);
    return bookImage(p.dir, code, (c) => client(p.book.baseUri).getBinaryData(c));
  }

  /** A local picture of a project (app://studio/project-asset/<folder>/<file>), not an IPC channel. */
  async function asset(folder, file) {
    return readAsset(await inRoot(path.join(root, decodeURIComponent(folder))), file);
  }
  /** A picture for a section: { file, src, tag }. */
  const pictureOf = (dir, file, alt = "") => ({ file, src: assetUrl(dir, file), tag: imageTag(assetUrl(dir, file), alt) });

  return {
    _binary: binary,
    _asset: asset,
    "assets:pickFile": async (dir) => {
      dir = await inRoot(dir);
      const from = await pickImage();
      if (!from) return null;
      return pictureOf(dir, await addAssetFile(dir, from));
    },
    "assets:addPath": async (dir, from) => {
      dir = await inRoot(dir);
      if (typeof from !== "string" || !path.isAbsolute(from)) throw new Error("Not a file.");
      return pictureOf(dir, await addAssetFile(dir, from));
    },
    "assets:generate": async (dir, { prompt, size, alt } = {}) => {
      dir = await inRoot(dir);
      if (!images) throw new Error("Picture generation is not available.");
      images.reset();
      const r = await images.generate(dir, { prompt, size, name: alt || "picture" });
      if (!r.file) return { message: r.message };
      return pictureOf(dir, path.basename(r.file), alt);
    },
    ...imageChannels,
    _closeAgents: () => sessions.closeAll(),
    "app:info": () => ({ ...appInfo(), root }),
    "account:status": () => auth.status(),
    "account:login": async () => { await auth.login(); return auth.status(); },
    "account:logout": () => auth.logout(),
    /** Whether the app can call the service of a video (uuMediaStreamingService at `uri`): a kept or silently renewed token, never a sign-in. */
    "video:access": async (uri) => {
      const base = streamBase(uri);
      if (!base) return false;
      return Boolean((await auth.peekToken?.(base).catch(() => null)) ?? (await auth.tokenFor(base).catch(() => null)));
    },
    /** The sign-in for the service of a video (the token of the book does not serve it); the window starts it (videoAccess.js). */
    "video:signIn": async (uri) => {
      const base = streamBase(uri);
      if (!base) throw new Error("This is not an address of uuMediaStreamingService.");
      await tokenOf(base);
      return true;
    },
    "account:cancelLogin": () => auth.cancel?.() ?? false,
    "account:reopenLogin": () => auth.reopen?.() ?? false,
    "account:photo": () => auth.photo?.() ?? null,
    /** People of Plus4U by name (Plus4U People findPerson): [{ name, uuIdentity }] and whether there were more than shown. */
    "people:find": async (name) => {
      const q = String(name ?? "").trim();
      if (q.length < 2) return { items: [], more: false };
      const r = await peopleGet("people/findPerson", { private: "false", name: q });
      const items = (r.itemList ?? []).filter((p) => p?.uuIdentity).map((p) => ({ name: String(p.name ?? "").replace(/\s+/g, " ").trim(), uuIdentity: p.uuIdentity }));
      const many = r.uuAppErrorMap?.["uu-plus4upeople-main/people/findPerson/tooManyResults"];
      return { items: items.slice(0, 40), more: Boolean(many) || items.length > 40, total: many?.paramMap?.total ?? items.length };
    },
    /** The photo of a person as a data URL, or null; kept on disk (userData/photos), so the authors keep their photos offline. */
    "people:photo": async (uuIdentity) => {
      const id = String(uuIdentity ?? "");
      if (!/^[0-9]+(-[0-9]+)+$/.test(id)) return null;
      const file = photoDir ? path.join(photoDir, `${id}.txt`) : null;
      if (file) {
        try {
          const [txt, st] = await Promise.all([readText(file, "utf8"), statFile(file)]);
          if (txt || Date.now() - st.mtimeMs < 7 * 864e5) return txt || null;
        } catch { /* not cached yet */ }
      }
      const url = await Promise.resolve(auth.photo?.(id)).catch(() => null) ?? null;
      if (file && (url || (await Promise.resolve(auth.status?.()).catch(() => null))?.signedIn)) { await mkdirp(photoDir, { recursive: true }); await writeText(file, url ?? "", "utf8"); }
      return url;
    },

    "projects:list": () => listProjects(root),
    // a book downloaded before the logo was kept gets it now (once per run, quietly: offline or signed out it stays without)
    "projects:logo": async (dir) => {
      dir = await inRoot(dir);
      const have = await readBookLogo(dir);
      if (have || logoTried.has(dir)) return have;
      logoTried.add(dir);
      // a failure (signed out, offline) is tried again on the next ask; a book without a logo is not
      try { const project = await readProject(dir); await saveBookLogo(dir, client(project.book.baseUri)); } catch { logoTried.delete(dir); }
      return readBookLogo(dir);
    },
    /** What removing a book would leave behind: its local changes not published (null when they cannot be told) and whether something runs. */
    "projects:removeInfo": async (dir) => {
      dir = await inRoot(dir);
      const unpublished = await Promise.all([readModel(dir), readRemote(dir)]).then(([m, r]) => (r ? localChanges(m, r).length : null), () => null);
      return { unpublished, busy: busy.has(dir) || Boolean(sessions.busy?.(dir)) };
    },
    /** Removes a linked book from Studio: its folder goes to the trash (it can be put back from there); uuBookKit is not touched. */
    "projects:remove": async (dir) => {
      dir = await inRoot(dir);
      if (!trash) throw new Error(L("Odebrání knihy tu není k dispozici.", "Removing a book is not available here."));
      if (busy.has(dir)) throw new Error(L("S knihou se právě synchronizuje: počkejte, až skončí.", "The book is being synchronized: wait until it ends."));
      if (sessions.busy?.(dir)) throw new Error(L("Agent na knize pracuje: nejdřív ho zastavte.", "The agent is working on the book: stop it first."));
      await removeProject(await realpath(root).catch(() => path.resolve(root)), dir, { trash });
      changes.history.clear(dir);
      prepared.delete(dir);
      return true;
    },
    // ---- the logo of the book designed here (bookLogoDesign.mjs; drawn in the window, logoDraw.js) and uploaded by the author
    "logo:design": async (dir) => { dir = await inRoot(dir); await startDesign(dir, (await readModel(dir)).book ?? {}, { appDir: userDataDir }); return designForWindow(dir); },
    "logo:set": async (dir, patch) => { dir = await inRoot(dir); await patchDesign(dir, patch ?? {}, (await readModel(dir)).book ?? {}); emit("logo:changed", { dir }); return designForWindow(dir); },
    "logo:pickPicture": async (dir, role, lang) => {
      dir = await inRoot(dir);
      const from = await pickImage();
      if (!from) return null;
      await setPicture(dir, role, await readText(from), { appDir: userDataDir, lang: lang ? String(lang) : null });
      emit("logo:changed", { dir });
      return designForWindow(dir);
    },
    "style:fromBook": async (dir, from, take) => styleFromBook(await inRoot(dir), from && typeof from === "object" ? { book: from.book ? String(from.book) : undefined, url: from.url ? String(from.url) : undefined } : {}, Array.isArray(take) ? take : undefined),
    /** What the colours of the book are taken from: the logo designed here ({ style, colors }) and the logo of uuBookKit (a data: URL). */
    "theme:logoSource": async (dir) => {
      dir = await inRoot(dir);
      const [d, logo] = await Promise.all([readDesign(dir).catch(() => null), readBookLogo(dir).catch(() => null)]);
      return { design: d ? { style: d.style, colors: colorsOf(d), textColor: d.textColor } : null, logo };
    },
    "logo:removePicture": async (dir, role, lang) => { dir = await inRoot(dir); await removePicture(dir, role, { lang: lang ? String(lang) : null }); emit("logo:changed", { dir }); return designForWindow(dir); },
    "logo:generatePicture": async (dir, { prompt, lang } = {}) => {
      dir = await inRoot(dir);
      if (!images) throw new Error(L("Generování obrázků tu není k dispozici.", "Picture generation is not available."));
      images.reset?.();
      const r = await images.generate(dir, { prompt: String(prompt ?? ""), size: "1024x1024", transparent: true, name: "logo-picture" });
      if (!r.file) return { message: r.message };
      await setPicture(dir, "picture", await readText(path.resolve(dir, r.file)), { lang: lang ? String(lang) : null });
      emit("logo:changed", { dir });
      return designForWindow(dir);
    },
    // model logos: the window shows them with a small picture each
    "logo:models": async () => Promise.all((await logoModels.list()).map(async (m) => {
      const buf = await readFile(m.path).catch(() => null), ext = path.extname(m.file).slice(1);
      return { ...m, path: undefined, thumb: buf && buf.length < 4 * 1024 * 1024 ? `data:image/${ext === "svg" ? "svg+xml" : ext === "jpg" ? "jpeg" : ext};base64,${buf.toString("base64")}` : null };
    })),
    "logo:modelCourses": async () => (await logoModels.courses()).map(({ course, name }) => ({ course, name })),
    "logo:modelBooks": async (dir) => (await logoModels.books(await inRoot(dir))).map(({ book, name, designed }) => ({ book, name, designed })),
    "logo:modelAddBook": async (dir, book) => logoModels.addBook(String(book), {}, await inRoot(dir)),
    "logo:modelAddPicture": async (data, name, colors) => logoModels.addPicture(String(data ?? ""), { name, colors: Array.isArray(colors) ? colors : null }),
    "logo:modelPick": async () => { const f = await pickImage(); return f ? logoModels.addPicture(await readText(f), { name: path.basename(f).replace(/\.\w+$/, "") }) : null; },
    "logo:modelAddCourse": async (course) => logoModels.addCourse(String(course)),
    "logo:modelUpdate": async (id, fields) => logoModels.update(String(id), fields ?? {}),
    "logo:modelRemove": async (id) => logoModels.remove(String(id)),
    "logo:modelApply": async (dir, ids, take) => logoModels.apply(await inRoot(dir), [].concat(ids).map(String), Array.isArray(take) ? take : null),
    /** The settings file of the Plus4U logo editor (its text, read in the window). */
    "logo:import": async (dir, text) => {
      dir = await inRoot(dir);
      const model = await readModel(dir);
      await patchDesign(dir, importPlus4uSettings(String(text ?? ""), model.book?.primaryLanguage ?? "en"), model.book ?? {});
      emit("logo:changed", { dir });
      return designForWindow(dir);
    },
    /** The drawn pictures ({ lang: { type: base64 jpeg } }) into the folder logo/ of the book, which opens. */
    "logo:save": async (dir, rendered) => { dir = await inRoot(dir); const out = await saveRendered(dir, rendered); reveal(out); return out; },
    /** Uploads the drawn pictures to uuBookKit (setBookLogo per type and language), then keeps the new logo for the tiles. */
    "logo:upload": async (dir, rendered) => {
      dir = await inRoot(dir);
      const project = await readProject(dir), c = client(project.book.baseUri), done = [];
      for (const [lang, byType] of Object.entries(rendered ?? {})) {
        if (!/^[a-z]{2}(-[a-z]{2})?$/i.test(lang)) continue;
        for (const [type, b64] of Object.entries(byType ?? {})) {
          if (!LOGO_SIZES[type]) continue;
          const data = Buffer.from(String(b64), "base64");
          if (!data.length || data[0] !== 0xff) throw new Error(L(`Logo ${type} (${lang}) není JPEG.`, `The logo ${type} (${lang}) is not a JPEG.`));
          await c.setBookLogo(lang, type, data);
          done.push(`${lang}/${type}`);
        }
      }
      logoTried.delete(dir);
      await saveBookLogo(dir, c).catch(() => null);
      emit("logo:changed", { dir });
      return { uploaded: done };
    },
    "projects:order": (dirs) => setProjectOrder(root, dirs),
    "projects:reveal": (dir) => reveal(dir ? dir : root),
    /** Before linking: is the address a book, is it linked already, and its name (needs the sign-in). */
    "projects:peek": async (url) => {
      const b = parseBookUri(url);
      const taken = await linkedBook(root, b.awid);
      let name = null, languages = null, error = null;
      try { const ws = normalizeWorkspace(await client(b.baseUri).loadWorkspace()); name = ws.book.name ?? null; languages = ws.book.languages ?? null; } catch (e) { error = e.message; }
      return { ...b, taken, name, languages, error };
    },
    "projects:create": ({ bookUrl, name }) => createProject({ root, bookUrl, name }),

    /** The book as the window shows it: the structure with page names and states, the book, what is not published. */
    "book:open": async (dir) => {
      dir = await inRoot(dir);
      const [project, model, remote] = await Promise.all([readProject(dir), readModel(dir), readRemote(dir)]);
      const pages = model.structure.map((s) => {
        const p = model.page[s.code] ?? {};
        return { ...s, name: p.name ?? {}, state: p.state ?? null, sections: p.sectionOrderList?.length ?? 0 };
      });
      return { dir, project, book: model.book, pages, remote: remote ? { pulledAt: remote.pulledAt, book: remote.book ?? null } : null, localChanges: remote ? localChanges(model, remote) : [] };
    },
    /** What the components of uuBookKit show from the whole book: the numbered captions by language, the quoted dictionary entries. */
    "book:refs": async (dir) => bookRefs(await readModel(await inRoot(dir))),
    /** An entry of the dictionary of the book a page quotes: kept in .studio/dictionary, else downloaded. */
    "book:dictionary": async (dir, code) => {
      dir = await inRoot(dir);
      if (typeof code !== "string" || !/^[\w.-]{1,100}$/.test(code)) throw new Error("Invalid code of a dictionary entry.");
      const project = await readProject(dir);
      return dictionaryEntry(dir, code, project?.book?.baseUri ? client(project.book.baseUri) : null);
    },
    /** One page with the content of its sections and what uuBookKit knows of them (rev, last author, lock). */
    "book:page": async (dir, code) => {
      dir = await inRoot(dir);
      const [model, remote] = await Promise.all([readModel(dir), readRemote(dir)]);
      const page = model.page[code];
      if (!page) throw new Error(`The page ${code} does not exist.`);
      const sections = page.sectionOrderList.map((c) => ({ ...model.section[`${code}/${c}`], meta: remote?.entities?.[keyOf.section(code, c)] ?? null }));
      return { page, sections, meta: remote?.entities?.[keyOf.page(code)] ?? null };
    },
    /**
     * What the signed-in user may do with the book: sys/uuAppWorkspace/load › uuIdentityProfileList (asked on every open and
     * download, kept in .studio/rights.json for offline). → { profiles, at, offline? }
     */
    "book:rights": async (dir) => {
      dir = await inRoot(dir);
      const file = path.join(dir, ".studio", "rights.json");
      try {
        const project = await readProject(dir);
        const ws = await client(project.book.baseUri).loadWorkspace();
        const profiles = ws?.sysData?.profileData?.uuIdentityProfileList ?? null;
        const r = { profiles, at: new Date().toISOString() };
        await mkdirp(path.join(dir, ".studio"), { recursive: true });
        await writeText(file, JSON.stringify(r, null, 2));
        return r;
      } catch (e) {
        const kept = await readText(file, "utf8").then(JSON.parse, () => null);
        if (kept) return { ...kept, offline: true, error: e.message };
        const remote = await readRemote(dir).catch(() => null);
        return { profiles: remote?.book?.profiles ?? null, offline: true, error: e.message };
      }
    },
    "book:pull": async (dir) => {
      dir = await inRoot(dir);
      if (busy.has(dir)) throw new Error("S knihou se právě synchronizuje (stahování nebo publikace).");
      busy.add(dir);
      prepared.delete(dir);
      try {
        const project = await readProject(dir);
        const c = client(project.book.baseUri);
        const r = await pull({ dir, client: c, onProgress: (p) => emit("pull:progress", { dir, ...p }) });
        changes.history.clear(dir); // what undo would write back came before the download
        // the comments of uuBookKit become annotations; a failure here does not spoil the download
        try { emit("pull:progress", { dir, step: "comments" }); r.comments = await annotations.importThreads(dir, await c.listCommentThreads()); } catch (e) { r.commentsError = e.message; }
        await reanchorAll(dir);
        r.images = await pullImages(dir, project.book.baseUri);
        // the dictionary entries the pages quote, for the quotations offline (a failure keeps what was kept)
        try { emit("pull:progress", { dir, step: "dictionary" }); r.dictionary = await refreshDictionary(dir, bookRefs(await readModel(dir)).quotations, c); } catch (e) { r.dictionaryError = e.message; }
        try { r.logo = await saveBookLogo(dir, c); } catch (e) { r.logoError = e.message; }
        // the shared data of the other authors (rules, materials, comments) comes along when it loses nothing here
        try { emit("pull:progress", { dir, step: "share" }); r.share = await autoTakeShared(dir, c); if (r.share.taken) sharedChanged(dir); } catch (e) { r.share = { error: e.message }; }
        emit("pull:progress", { dir, step: "done" });
        emit("book:changed", { dir, keys: [] });
        return r;
      } finally { busy.delete(dir); }
    },
    /**
     * Reads uuBookKit and compares it with the working copy: what the publish would do (items), conflicts to decide, what came in
     * uuBookKit meanwhile, what cannot be published. `resolutions` { key: "mine" } keeps conflicts decided for the local version.
     */
    "publish:prepare": async (dir, resolutions = {}, opts = {}) => {
      dir = await inRoot(dir);
      return exclusive(dir, "prepare", async () => {
        const project = await readProject(dir);
        // captions without a code (written before the studio gave them one) get it now: uuBookKit numbers them and builds its indexes by it
        const model = await readModel(dir);
        for (const s of Object.values(model.section ?? {})) if (captionWithoutCode(s.content)) await changes.mutate(dir, "updateSection", s.page, s.code, s.content);
        const r = await preparePublish({ dir, client: client(project.book.baseUri), resolutions, full: Boolean(opts?.full), onProgress: (p) => emit("publish:progress", { dir, phase: "prepare", ...p }) });
        emit("publish:progress", { dir, step: "done" });
        return keepPlan(dir, { ...r, resolutions }, opts);
      });
    },
    /** A conflict (or an incoming change) taken from uuBookKit into the working copy; → the new plan. */
    "publish:takeTheirs": async (dir, key) => {
      dir = await inRoot(dir);
      const p = prepared.get(dir);
      if (!p) throw new Error("Nejdřív připravte publikaci.");
      await takeRemote({ dir, remote: p.remote, key });
      changes.history.clear(dir);
      await reanchorAll(dir);
      emit("book:changed", { dir, keys: [key.split("#")[0]] });
      return replan(dir, p.resolutions);
    },
    /** The plan again over the uuBookKit state read by publish:prepare (after a decision): `resolutions` { key: "mine" }. */
    "publish:replan": async (dir, resolutions = {}, opts) => replan(await inRoot(dir), resolutions, opts),
    /** Publishes the plan prepared last (the one the author saw). */
    "publish:run": async (dir) => {
      dir = await inRoot(dir);
      const p = prepared.get(dir);
      if (!p) throw new Error("Nejdřív připravte publikaci.");
      const plan = p.scoped ?? p.plan; // the part the author picked, or all of it
      if (plan.conflicts.length) throw new Error("Nejdřív rozhodněte konflikty.");
      prepared.delete(dir);
      return exclusive(dir, "publish", async () => {
        const project = await readProject(dir);
        // conflicts decided "Z uuBookKit": their version comes into the working copy first (it is not written to uuBookKit)
        const theirs = (plan.decided ?? []).filter((c) => c.choice === "theirs");
        for (const c of theirs) await takeRemote({ dir, remote: p.remote, key: c.key });
        const r = await runPublish({
          dir, client: client(project.book.baseUri), plan, by: await whoAmI(),
          onProgress: (x) => emit("publish:progress", { dir, phase: "run", ...x }),
          onRemap: async (map) => { await annotations.remap(dir, map); await remapTranslations(dir, map); },
        });
        changes.history.clear(dir); // undo would write back what is in uuBookKit now
        await reanchorAll(dir);
        // the shared data goes to the book with every publish (only when it changed); another author's newer data is not overwritten
        try { const ok = !r.failed.length || r.done > 0; if (ok) r.share = await uploadShared(dir, client(project.book.baseUri), { bookName: lsiName((await readModel(dir)).book?.name), by: await whoAmI() }); } catch (e) { r.share = { error: e.message }; }
        // the changes a colleague handed over and this author took and published: the colleague sees they are published
        try { if (!r.failed.length) await markPackPublished(dir, client(project.book.baseUri), { by: await whoAmI() }); } catch { /* only a mark */ }
        emit("book:changed", { dir, keys: [] });
        emit("journal:changed", { dir });
        return { ...r, taken: theirs.length };
      });
    },
    /** Unpublish pages (with their published subpages): to the trash of uuBookKit, here they stay as new pages. */
    "publish:unpublish": async (dir, codes) => {
      dir = await inRoot(dir);
      if (!Array.isArray(codes) || !codes.length) throw new Error("Vyberte stránky.");
      prepared.delete(dir);
      return exclusive(dir, "publish", async () => {
        const project = await readProject(dir);
        const r = await unpublishPages({
          dir, client: client(project.book.baseUri), codes: codes.map(String), by: await whoAmI(),
          onRemap: async (map) => { await annotations.remap(dir, map); await remapTranslations(dir, map); },
        });
        changes.history.clear(dir); // undo would bring back codes uuBookKit no longer has
        await reanchorAll(dir);
        emit("book:changed", { dir, keys: [] });
        emit("journal:changed", { dir });
        return r;
      });
    },
    /** What "Odeslat do uuBookKit" would send (comments, replies, closed threads) and what cannot go. */
    "comments:plan": async (dir) => {
      dir = await inRoot(dir);
      const [model, remote, list] = await Promise.all([readModel(dir), readRemote(dir), annotations.list(dir)]);
      return planComments({ items: list.items, model, changed: remote ? localChanges(model, remote) : [] });
    },
    "comments:send": async (dir) => {
      dir = await inRoot(dir);
      return exclusive(dir, "comments", async () => {
        const [model, remote, list, project] = await Promise.all([readModel(dir), readRemote(dir), annotations.list(dir), readProject(dir)]);
        const plan = planComments({ items: list.items, model, changed: remote ? localChanges(model, remote) : [] });
        const r = await sendComments({ dir, client: client(project.book.baseUri), plan, annotations, onProgress: (x) => emit("publish:progress", { dir, phase: "comments", ...x }) });
        emit("book:changed", { dir, keys: [] });
        return r;
      });
    },
    /** The translation matrix: languages of the book, the source (primary) language, and per page and language the counts. */
    "translation:status": async (dir) => {
      dir = await inRoot(dir);
      const [model, recs] = await Promise.all([readModel(dir), readTranslations(dir)]);
      const languages = model.book?.languages ?? [], source = model.book?.primaryLanguage ?? languages[0] ?? "cs";
      return { languages, source, rows: coverage(model, languages, source, recs) };
    },
    /** One page side by side: per section the text in `from` and in `to`, with the state of the translation. */
    "translation:compare": async (dir, code, from, to) => {
      dir = await inRoot(dir);
      const [model, recs] = await Promise.all([readModel(dir), readTranslations(dir)]);
      const p = model.page[code];
      if (!p) throw new Error(`The page ${code} does not exist.`);
      return { code, name: p.name, sections: p.sectionOrderList.map((c) => { const content = model.section[`${code}/${c}`]?.content ?? ""; return { code: c, status: sectionStatus(content, to, from, recs[`${code}/${c}`]?.[to]), from: sectionLangLines(content, from), to: sectionLangLines(content, to) }; }) };
    },
    /** The author confirms a translation (edited by hand, or stale but still right): it counts as made from the current source. */
    "translation:markDone": async (dir, page, code, lang, from) => {
      dir = await inRoot(dir);
      const s = (await readModel(dir)).section[`${page}/${code}`];
      if (!s) throw new Error("The section does not exist.");
      const r = await recordTranslation(dir, page, code, lang, from, s.content);
      emit("book:changed", { dir, keys: [], origin: "translation" });
      return r;
    },
    "glossary:list": async (dir) => readGlossary(await inRoot(dir)),
    "glossary:set": async (dir, term) => setGlossaryTerm(await inRoot(dir), term),
    /**
     * Kopie do nové knihy: links the book at `url` as a new project, downloads it and adds the pages of this book in `lang` to it (to be
     * published there by the author). → { dir, name, pages, sections }.
     */
    "translation:copyToBook": async (dir, { url, name, lang }) => {
      dir = await inRoot(dir);
      if (!/^[a-z]{2}(-[a-z]{2})?$/.test(lang ?? "")) throw new Error("Choose the language of the copy.");
      const p = await createProject({ root, bookUrl: url, name });
      emit("pull:progress", { dir: p.dir, step: "book" });
      await pull({ dir: p.dir, client: client(p.book.baseUri), onProgress: (x) => emit("pull:progress", { dir: p.dir, ...x }) });
      // the pictures of this book become pictures of the copy (uploaded to the target book when the copy is published)
      const from = await readProject(dir);
      const readImage = (code) => bookImage(dir, code, (c) => client(from.book.baseUri).getBinaryData(c));
      const r = await copyToBook({ fromDir: dir, toDir: p.dir, lang, fromBase: from.book.baseUri, readImage });
      return { dir: p.dir, name: p.name, ...r };
    },
    "book:mutate": async (dir, op, ...args) => {
      dir = await inRoot(dir);
      // a section is saved only when the edit broke nothing (what the section had from uuBookKit does not stop it)
      if (op === "updateSection" || op === "addSection") {
        const [page, code, content] = op === "updateSection" ? args : [args[0], null, args[1]?.content];
        if (content != null) {
          const before = code ? (await readModel(dir)).section[`${page}/${code}`]?.content ?? "" : "";
          const r = checkEdit(before, content);
          if (!r.ok) throw Object.assign(new Error(`uu5string: ${r.errors.map((e) => e.message.split("\n")[0]).join("; ")}`), { code: "invalidUu5", errors: r.errors });
        }
      }
      return changes.mutate(dir, op, ...args);
    },
    "book:undo": async (dir) => changes.travel(await inRoot(dir), "undo"),
    "book:redo": async (dir) => changes.travel(await inRoot(dir), "redo"),
    "book:history": async (dir) => changes.history.state(await inRoot(dir)),
    "book:entities": async (dir) => Object.keys(entityMap(await readModel(await inRoot(dir)))).length,
    /** Every picture of the book in reading order: [{ page, section, index, src, alt, tag }] (the Graphics view). */
    "book:pictures": async (dir) => { dir = await inRoot(dir); const [model, project] = await Promise.all([readModel(dir), readProject(dir)]); return bookPictures(model, [model.book?.primaryLanguage].filter(Boolean), project?.book?.baseUri ?? null); },

    /** Checks a section before it is saved: only errors the edit added stop it (uu5String.mjs). */
    "uu5:check": (before, after) => checkEdit(before, after),

    // ---- the agent (the chat of @uun/uustudio-ui)
    "agent:models": async (refresh) => { const list = await agentList({ refresh: Boolean(refresh) }); onAgents({ any: list.length > 0, claude: list.some((p) => p.provider === "claude"), codex: list.some((p) => p.provider === "codex") }); return list; },
    "agent:available": (refresh) => agentAvailability(refresh),
    "agent:limits": (provider, refresh) => limits(provider === "codex" ? "codex" : "claude", { refresh: Boolean(refresh) }),
    "agent:chats": async (dir) => sessions.chats(await inRoot(dir)),
    "agent:newChat": async (dir) => sessions.newChat(await inRoot(dir)),
    "agent:switchChat": async (dir, id) => sessions.switchChat(await inRoot(dir), id),
    "agent:deleteChat": async (dir, id) => sessions.deleteChat(await inRoot(dir), id),
    "agent:plans": async (dir) => sessions.plans(await inRoot(dir)),
    "agent:saveEntries": async (dir, id, entries) => sessions.saveEntries(await inRoot(dir), id, entries),
    "agent:send": async (dir, req) => {
      dir = await inRoot(dir);
      if (!(await agentAvailability()).any) throw Object.assign(new Error(L("Agent není k dispozici: nainstalujte a přihlaste Claude Code nebo Codex.", "No agent is available: install and sign in to Claude Code or Codex.")), { code: "noAgent" });
      return sessions.send(dir, { ...(req ?? {}), by: await whoAmI() });
    },
    "agent:stop": async (dir) => sessions.stop(await inRoot(dir)),
    "chat:saveImages": async (dir, items) => saveChatImages(await inRoot(dir), items),
    "chat:readImage": async (dir, rel) => readChatImage(await inRoot(dir), rel),

    // ---- comments of the authors for the agent on a page or a section (sent with the next message of the chat)
    "notes:get": async (dir) => (await readNotesFile(await inRoot(dir))).notes,
    "notes:set": async (dir, key, text, meta) => { dir = await inRoot(dir); const r = await setNoteFile(dir, String(key), text, meta, await whoAmI()); emit("notes:changed", { dir }); return r; },
    "notes:clear": async (dir, keys) => { dir = await inRoot(dir); const r = await clearNotesFile(dir, Array.isArray(keys) ? keys.map(String) : null); emit("notes:changed", { dir }); return r; },
    // ---- the shared data of the book (bookShare.mjs): rules, materials, comments… as one binary of the book in uuBookKit
    "share:state": async (dir) => { dir = await inRoot(dir); const project = await readProject(dir); return shareState(dir, client(project.book.baseUri)); },
    "share:upload": async (dir, opts = {}) => {
      dir = await inRoot(dir);
      const project = await readProject(dir);
      return uploadShared(dir, client(project.book.baseUri), { bookName: lsiName((await readModel(dir)).book?.name), by: await whoAmI(), force: Boolean(opts?.force) });
    },
    "share:download": async (dir, opts = {}) => {
      dir = await inRoot(dir);
      const project = await readProject(dir);
      const r = await downloadShared(dir, client(project.book.baseUri), { force: Boolean(opts?.force) });
      if (r.ok) { await reanchorAll(dir); sharedChanged(dir); }
      return r;
    },
    // ---- unpublished changes handed to a colleague, who reviews and publishes them (changePack.mjs), as one binary of the book
    "changes:packState": async (dir) => { dir = await inRoot(dir); const project = await readProject(dir); return packState(dir, client(project.book.baseUri)); },
    "changes:packUpload": async (dir, { note = "" } = {}) => {
      dir = await inRoot(dir);
      const project = await readProject(dir), c = client(project.book.baseUri), by = await whoAmI();
      const r = await uploadPack(dir, c, { from: by, note });
      // the comments and rules go along, so the colleague reviews with them
      try { r.share = await uploadShared(dir, c, { bookName: lsiName((await readModel(dir)).book?.name), by }); } catch (e) { r.share = { error: e.message }; }
      return r;
    },
    "changes:packPlan": async (dir) => { dir = await inRoot(dir); const project = await readProject(dir); return planPack(dir, client(project.book.baseUri)); },
    "changes:packTake": async (dir, resolutions = {}) => {
      dir = await inRoot(dir);
      if (busy.has(dir)) throw new Error("S knihou se právě synchronizuje (stahování nebo publikace).");
      const project = await readProject(dir);
      prepared.delete(dir);
      const r = await takePack(dir, client(project.book.baseUri), resolutions && typeof resolutions === "object" ? resolutions : {});
      changes.history.clear(dir);
      await reanchorAll(dir);
      emit("book:changed", { dir, keys: [] });
      return r;
    },
    "changes:packDismiss": async (dir) => { dir = await inRoot(dir); const project = await readProject(dir); return dismissPack(dir, client(project.book.baseUri)); },
    "share:dismiss": async (dir) => { dir = await inRoot(dir); const project = await readProject(dir); return dismissShared(dir, client(project.book.baseUri)); },
    // the readers the agent plays in the persona check of the review (personas.mjs)
    "personas:get": async (dir) => readPersonas(await inRoot(dir)),
    "personas:set": async (dir, v) => writePersonas(await inRoot(dir), v ?? {}),
    "notes:import": async (dir, notes) => { dir = await inRoot(dir); const r = await importNotes(dir, notes); emit("notes:changed", { dir }); return r; },
    // ---- templates of how a page looks (all books)
    "templates:list": async () => templates.list(),
    "templates:get": async (id) => templates.get(String(id)),
    "templates:fromLink": async (url, name) => templates.fromLink(url, name),
    "templates:fromPage": async (dir, code, name) => templates.fromPage(await inRoot(dir), String(code), name),
    "templates:rename": async (id, name) => templates.rename(String(id), name),
    "templates:setNote": async (id, note) => templates.setNote(String(id), note),
    "templates:remove": async (id) => templates.remove(String(id)),
    // ---- the look of a sample book (rules of formatting): its pages kept as uu5strings in .studio/looks of the project
    // the look of the book derived from its sections (styleProfile.mjs): the rules, confirmed / auto / off by the author
    "style:profile": async (dir, lang) => { const d = await inRoot(dir), model = await readModel(d); return styleProfileOf(d, model, lang || model.book?.primaryLanguage || "cs"); },
    "style:setPageModel": async (dir, level, code) => { const d = await inRoot(dir); await setPageModel(d, Number(level), code ? String(code) : null); emit("style:changed", { dir: d }); return true; },
    // the facts of the book (factRegister.mjs): the register with its contradictions, the facts of pages that are gone or no longer say them
    "facts:list": async (dir, lang) => {
      const d = await inRoot(dir), model = await readModel(d), facts = await readFacts(d), l = lang || model.book?.primaryLanguage || "cs";
      const gone = new Set(orphanFacts(facts, model).map((f) => f.id)), texts = new Map();
      const textOf = (c) => { if (!texts.has(c)) texts.set(c, pageText(model, c, l)); return texts.get(c); };
      return { facts: facts.map((f) => ({ ...f, gone: gone.has(f.id), stale: !gone.has(f.id) && !pageStates(textOf(f.page), f) })), conflicts: conflictsOf(facts) };
    },
    // the consistency of the whole book (consistency.mjs): the look, the make-up, the facts, the terms
    "consistency:report": async (dir, lang) => {
      const d = await inRoot(dir), model = await readModel(d), l = lang || model.book?.primaryLanguage || "cs";
      const [profile, settings, facts, glossary] = await Promise.all([readStyleProfile(d), readPageSettings(d), readFacts(d), readGlossary(d)]);
      return consistencyReport(model, l, { profile, settings, facts, glossary });
    },
    // the props of the look the author picked, set as the rest of the book has them in every section (one step of undo)
    "consistency:unifyLook": async (dir, lang, ids) => {
      const d = await inRoot(dir), model = await readModel(d), l = lang || model.book?.primaryLanguage || "cs";
      const list = unifyLook(model, l, await readStyleProfile(d), Array.isArray(ids) ? ids : null);
      if (list.length) await changes.mutate(d, "updateSections", list);
      return list.length;
    },
    "facts:remove": async (dir, ids) => { const d = await inRoot(dir); const n = await removeFacts(d, Array.isArray(ids) ? ids : [ids]); emit("facts:changed", { dir: d }); return n; },
    "style:setPageApart": async (dir, code, apart) => { const d = await inRoot(dir); await setPageApart(d, String(code), apart !== false); emit("style:changed", { dir: d }); return true; },
    "style:setAllowed": async (dir, id, key, reason) => { const d = await inRoot(dir); await setStyleAllowed(d, String(id ?? ""), String(key ?? ""), reason == null ? "" : String(reason)); emit("style:changed", { dir: d }); return true; },
    "style:setRule": async (dir, rule, status, value) => {
      const d = await inRoot(dir);
      if (!rule?.id) throw new Error("No rule.");
      await setStyleRule(d, rule, String(status), value == null ? undefined : String(value));
      emit("style:changed", { dir: d });
      return true;
    },
    "look:list": async (dir) => listLooks(await inRoot(dir)),
    "look:fromLink": async (dir, url, pages) => lookFromBook(await inRoot(dir), { url, pages }),
    /** `other` = a book here (a folder of a project), or none for this book. */
    "look:fromProject": async (dir, other) => { const d = await inRoot(dir); return lookFromBook(d, { book: other ? await inRoot(other) : d }); },
    // ---- materials of the book (sources/ of the project)
    "sources:list": async (dir) => listSources(await inRoot(dir)),
    "sources:addFiles": async (dir) => addFiles(await inRoot(dir), await pickFiles()),
    "sources:addPaths": async (dir, paths) => addFiles(await inRoot(dir), (Array.isArray(paths) ? paths : []).filter((x) => typeof x === "string" && path.isAbsolute(x)).slice(0, 20)),
    "sources:read": async (dir, id) => readSource(await inRoot(dir), id, { limit: 2_000_000 }),
    "sources:refresh": async (dir, id) => refreshSource(await inRoot(dir), id),
    "sources:addLink": async (dir, url, title, pages) => {
      const d = await inRoot(dir);
      let s = await addLinkSource(d, String(url ?? "").trim(), { title, pages: Array.isArray(pages) && pages.length ? pages.map(String).slice(0, 2000) : undefined });
      if (s.kind === "web" && !s.error) s = (await keepLook(d, s.id)) ?? s; // how the page looks, next to its text
      emit("sources:changed", { dir }); return s;
    },
    "sources:preview": async (url) => {
      const u = String(url ?? "").trim(), kind = linkKind(u);
      if (kind === "bookkit") { const base = bookBase(u); if (!base) throw new Error(L("Neplatná adresa knihy uuBookKit.", "Not an address of a uuBookKit book.")); return { kind, ...(await previewBook(uuAppGet(base))) }; }
      if (kind === "coursekit") { const c = courseTarget(u); if (!c) throw new Error(L("Neplatná adresa kurzu uuCourseKit.", "Not an address of a uuCourseKit course.")); if (!c.bid) throw new Error(L("Adresa nemá větev kurzu: otevřete kurz v uuCourseKit a zkopírujte adresu s ?bid=… (nebo ?id=…)", NO_BRANCH)); return { kind, ...(await previewCourse(uuAppGet(c.base), { bid: c.bid })) }; }
      if (kind === "managementkit") { const t = mkTarget(u); if (!t) throw new Error(L("Neplatná adresa dokumentu uuManagementKit.", "Not an address of a uuManagementKit document.")); return { kind, ...(await previewMkDocument(uuAppGet(t.base), { oid: t.oid })) }; }
      return { kind, title: u, pages: [] };
    },
    /** The pictures and diagrams of a material for the gallery: pictures as data: addresses (small enough), diagrams with their label. */
    "sources:figures": async (dir, id) => {
      const d = await inRoot(dir);
      // a web page: the picture of how it looks first
      const src = (await listSources(d)).find((s) => s.id === id);
      if (shownBy(src)) {
        if (!materialRender) return [];
        const pics = await filePictures(materialPages, d, id, { t: L, onProgress: (p) => emit("sources:progress", { dir, id, step: "images", ...p }) });
        return pics.map((p) => ({ id: p.id, kind: "picture", page: p.page, label: p.label, thumb: p.data ? `data:image/jpeg;base64,${p.data.toString("base64")}` : null, src: null }));
      }
      const look = src?.look ? await readFile(path.join(d, "sources", src.look)).then((b) => [{ id: "look", kind: "picture", look: true, label: L("Vzhled stránky", "How the page looks"), thumb: `data:image/jpeg;base64,${b.toString("base64")}` }], () => []) : [];
      // a diagram comes with its uuBml tag, so the gallery draws it as the page of the book would
      const raw = Object.fromEntries((await readFigures(d, id)).map((f) => [f.id, f]));
      return look.concat(await Promise.all((await figuresForAgent(d, id)).map(async (f) => {
        if (f.kind !== "picture") { const v = raw[f.figure]?.value; let tag = null; try { tag = v ? diagramTag(v, { simpleMode: true }) : null; } catch { tag = null; } return { id: f.figure, kind: "diagram", page: f.page, label: f.label ?? "", summary: f.summary ?? "", tag }; }
        let thumb = null;
        if (f.file) { const buf = await readFile(f.file).catch(() => null); const ext = path.extname(f.file).slice(1).toLowerCase(); if (buf && buf.length < 4 * 1024 * 1024) thumb = `data:image/${ext === "jpg" ? "jpeg" : ext === "svg" ? "svg+xml" : ext};base64,${buf.toString("base64")}`; }
        return { id: f.figure, kind: "picture", page: f.page, label: f.alt ?? "", thumb, src: f.src ?? null };
      })));
    },
    "sources:remove": async (dir, id) => { const d = await inRoot(dir); const r = await removeSource(d, id); await removeFigures(d, id).catch(() => {}); await removeMaterialPages(d, id).catch(() => {}); await rm(path.join(d, "sources", "shots", `${String(id).replace(/[^\w-]/g, "")}.jpg`), { force: true }).catch(() => {}); emit("sources:changed", { dir }); return r; },
    "sources:open": async (dir, id) => {
      dir = await inRoot(dir);
      const src = (await listSources(dir)).find((s) => s.id === id);
      if (!src) throw new Error("The material does not exist.");
      if (src.url) return openUrl(src.url);
      const err = await openPath(sourceFile(dir, src));
      if (err) throw new Error(err);
      return true;
    },

    // ---- rules (rules.md of the book, GLOBAL_RULES.md of all books)
    "rules:get": async (dir, scope) => (scope === "global" ? (await readGlobalRules(root)) || globalRulesTemplate() : (await readRules(await inRoot(dir))) || rulesTemplate()),
    "rules:set": async (dir, scope, text) => { if (scope === "global") await writeGlobalRules(root, text); else await writeRules(await inRoot(dir), text); emit("rules:changed", { dir }); return true; },
    "rules:add": async (dir, scope, text, section) => { const r = scope === "global" ? await appendGlobalRule(root, text, section) : await appendRule(await inRoot(dir), text, section); emit("rules:changed", { dir }); return r; },
    "rules:update": async (dir, id, text) => {
      const global = String(id).startsWith("G"), d = global ? null : await inRoot(dir);
      const md = global ? await readGlobalRules(root) : await readRules(d);
      const line = parseRules(md).find((l) => l.kind === "item" && l.id === id);
      if (!line) throw new Error(L(`Pravidlo ${id} neexistuje.`, `Rule ${id} does not exist.`));
      const next = editItem(md, line.i, String(text ?? ""));
      if (global) await writeGlobalRules(root, next); else await writeRules(d, next);
      emit("rules:changed", { dir });
      return { id, content: next };
    },
    // sharing rules: a zip to send to another author, and importing such a zip (or an .md with rules), as in uuCourseKit Studio
    "rules:export": async (dir, scope, title) => {
      const global = scope === "global";
      const text = global ? await readGlobalRules(root) : await readRules(await inRoot(dir));
      const count = (text.match(/^\s*[-*]\s+\S/gm) ?? []).length;
      if (!count) throw new Error(L("Nejsou žádná pravidla k exportu.", "There are no rules to export."));
      const slug = String(title || (global ? "vsechny-knihy" : "kniha")).normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^\w]+/g, "-").replace(/^-|-$/g, "").toLowerCase().slice(0, 40);
      const dest = await saveFile({ title: L("Exportovat pravidla", "Export rules"), defaultPath: `${L("pravidla", "rules")}-${slug}-${new Date().toISOString().slice(0, 10)}.zip`, filters: [{ name: "ZIP", extensions: ["zip"] }] });
      if (!dest) return null;
      await writeText(dest, await packRules({ scope: global ? "global" : "course", text, title, appVersion: appInfo().version ?? "" }));
      return { path: dest, count };
    },
    /** What a zip / .md of rules holds: { scope ("global" | "book"), title, text, count, rules, exportedAt, name }, or null (no file picked). */
    "rules:importRead": async (file) => {
      const f = typeof file === "string" && path.isAbsolute(file) ? file : await pickRulesFile();
      if (!f) return null;
      if ((await statFile(f)).size > 5 * 1024 * 1024) throw new Error(L("Soubor je na pravidla příliš velký.", "The file is too large for rules."));
      const pkg = await readRulesPackage(await readText(f), path.basename(f));
      return { ...pkg, scope: pkg.scope === "global" ? "global" : "book", name: path.basename(f) };
    },
    /** Writes imported rules into the book (target "book") or all books ("global"): mode "merge" adds the missing ones, "replace" all. */
    "rules:importApply": async (dir, { text, target, mode } = {}) => {
      const global = target === "global", prefix = global ? "G" : "R";
      const d = global ? null : await inRoot(dir);
      const cur = global ? await readGlobalRules(root) : await readRules(d);
      let out, added, skipped = 0;
      if (mode === "replace") { out = renumber(String(text ?? ""), prefix); added = (out.match(new RegExp(`\\b${prefix}-\\d+`, "g")) ?? []).length; }
      else ({ out, added, skipped } = mergeRules(cur || (global ? globalRulesTemplate() : rulesTemplate()), String(text ?? ""), prefix));
      if (global) await writeGlobalRules(root, out); else await writeRules(d, out);
      emit("rules:changed", { dir: d ?? dir ?? null });
      return { added, skipped };
    },

    "journal:list": async (dir, opts = {}) => readJournal(await inRoot(dir), opts),
    /** The id of the entry of a group (the changes of one request to the agent), or null. */
    "journal:groupEntry": async (dir, group) => (await readJournal(await inRoot(dir), { limit: 5000 })).entries.find((e) => e.group === group)?.id ?? null,
    /**
     * Puts the items of an entry back as they were before it (`which` "before": the chat's "take back") or after it. Items changed
     * since are not overwritten unless `force` (→ { conflicts }). A snapshot comes first; the journal records the restore.
     */
    "journal:revert": async (dir, id, keys = null, { which = "before", force = false } = {}) => {
      dir = await inRoot(dir);
      const e = await journalEntry(dir, id);
      if (!e) throw new Error(L("Záznam historie neexistuje.", "The history entry does not exist."));
      const items = e.items.filter((it) => !keys || keys.includes(it.key));
      const map = entityMap(await readModel(dir)), hashNow = (k) => (map[k] ? hashOf(map[k]) : null);
      const conflicts = items.filter((it) => hashNow(it.key) !== it.after).map((it) => it.key);
      if (conflicts.length && !force && which === "before") return { conflicts, restored: 0 };
      const write = {};
      for (const it of items) {
        const h = which === "after" ? it.after : it.before, body = await objectOf(dir, h);
        if (h && !body) throw new Error(L("Obsah této verze už historie nemá.", "The history no longer has the content of this version."));
        if (hashNow(it.key) !== h) write[it.key] = body;
      }
      if (!Object.keys(write).length) return { conflicts: [], restored: 0 };
      await createSnapshot(dir, { kind: "before-restore", label: `before restore from history ${e.at.slice(0, 16)}` });
      const before = {};
      for (const [k, body] of Object.entries(write)) { before[k] = map[k] ?? null; await writeEntity(dir, k, body ?? null); }
      await recordChange(dir, { source: "restore", label: e.label ? L(`Vrácení změny „${e.label}“`, `Change “${e.label}” undone`) : L("Obnova z historie", "Restore from history"), by: await whoAmI(), before, after: write }).catch(() => null);
      changes.history.clear(dir);
      emit("book:changed", { dir, keys: Object.keys(write) });
      emit("journal:changed", { dir });
      return { conflicts: [], restored: Object.keys(write).length };
    },
    "snapshots:list": async (dir) => listSnapshots(await inRoot(dir)),

    // ---- annotations (annotations.json): comments, highlights, suggestions, tasks
    "annotations:list": async (dir, opts) => annotations.list(await inRoot(dir), opts ?? {}),
    "annotations:add": async (dir, input) => annotations.add(await inRoot(dir), input ?? {}),
    "annotations:update": async (dir, id, patch) => annotations.update(await inRoot(dir), id, patch ?? {}),
    "annotations:reply": async (dir, id, body) => annotations.reply(await inRoot(dir), id, body),
    "annotations:editMessage": async (dir, id, mid, body) => annotations.editMessage(await inRoot(dir), id, mid, body),
    "annotations:remove": async (dir, id) => annotations.remove(await inRoot(dir), id),
    "annotations:reviewed": async (dir, page, on) => {
      dir = await inRoot(dir);
      return annotations.setReviewed(dir, page, on, pageFingerprint(await readModel(dir), page));
    },
    /** The review state of every page: by an author and by the agent, each "checked" or "changed" (since the check) or null. */
    "annotations:pageStates": async (dir) => {
      dir = await inRoot(dir);
      const [model, d] = await Promise.all([readModel(dir), annotations.list(dir, {})]);
      const out = {};
      for (const code of Object.keys(model.page)) {
        const fp = pageFingerprint(model, code), rv = d.reviewed?.[code], ag = d.agentChecked?.[code];
        out[code] = { author: markState(rv, fp), agent: markState(ag, fp), agentAt: ag?.at ?? null, checks: ag?.checks ?? {} };
      }
      return out;
    },
    "annotations:setLabel": async (dir, color, label) => annotations.setLabel(await inRoot(dir), color, label),
    /** Accepts a suggestion: its text goes into the section (one step of undo), the suggestion is closed as accepted. */
    "annotations:accept": async (dir, id) => {
      dir = await inRoot(dir);
      const a = (await annotations.list(dir)).items.find((x) => x.id === id);
      if (!a || a.kind !== "suggestion") throw new Error(L("Návrh neexistuje.", "The suggestion does not exist."));
      const s = (await readModel(dir)).section[`${a.page}/${a.section}`];
      const r = s && a.anchor ? replaceAnchored(s.content, a.lang, a.anchor, a.replacement ?? "") : null;
      if (!r) throw new Error(L("Text, ke kterému se návrh vztahuje, už v sekci není.", "The text of the suggestion is no longer in the section."));
      const check = checkEdit(s.content, r.content);
      if (!check.ok) throw new Error(`uu5string: ${check.errors.map((e) => e.message.split("\n")[0]).join("; ")}`);
      const m = await changes.mutate(dir, "updateSection", a.page, a.section, r.content);
      await annotations.update(dir, id, { status: "accepted" });
      return { undo: m.undo, redo: m.redo };
    },
  };
}
