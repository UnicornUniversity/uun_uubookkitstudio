// The channels of the window (preload.cjs → ipcMain), as in uuCourseKit Studio: each returns data or throws; main.mjs wraps them into
// { ok, data } | { ok: false, error }. No Electron import here, so the channels can be tested with plain Node.
import path from "node:path";
import { realpath } from "node:fs/promises";
import { listSnapshots } from "@uun/uustudio-core/snapshots";
import { readJournal } from "@uun/uustudio-core/journal";
import { createBookKitClient } from "./bookKitClient.mjs";
import { parseBookUri } from "./bookUri.mjs";
import { readModel, readProject, readRemote } from "./bookStore.mjs";
import { entityMap, keyOf, normalizeWorkspace } from "./bookModel/normalize.mjs";
import { pull, localChanges } from "./sync/pull.mjs";
import { createBookChanges } from "./bookChanges.mjs";
import { bookImage } from "./bookImages.mjs";
import { checkEdit } from "./uu5String.mjs";
import { listProjects, createProject, linkedBook, projectsRoot, setProjectOrder } from "./projects.mjs";

/**
 * auth: { status(), login(), logout(), tokenFor(uri, { interactive }), peekToken?(uri), cancel?(), reopen?(), photo?() } (plus4uAuth of the core).
 * emit(channel, payload) sends an event to the window.
 */
export function createApi({ auth, emit = () => {}, reveal = () => {}, appInfo = () => ({}), root = projectsRoot(), clientFor = null }) {
  const tokenOf = async (baseUri) => {
    // no token for this book yet: the sign-in may open the browser; the window shows a strip meanwhile
    const signing = !(await auth.peekToken?.(baseUri).catch(() => null));
    if (signing) emit("auth:signing", { base: baseUri, on: true });
    try { const t = await auth.tokenFor(baseUri, { interactive: true }); return typeof t === "string" ? t : t.access; } finally { if (signing) emit("auth:signing", { base: baseUri, on: false }); }
  };
  const client = clientFor ?? ((baseUri) => createBookKitClient({ baseUri, token: () => tokenOf(baseUri) }));
  const whoAmI = async () => { const s = await Promise.resolve(auth?.status?.()).catch(() => null); return s?.uuIdentity ? { name: s.name ?? null, uuIdentity: s.uuIdentity } : { name: null, uuIdentity: null }; };
  const changes = createBookChanges({ whoAmI, onChanged: (e) => emit("book:changed", e) });
  const busy = new Set(); // books being downloaded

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

  return {
    _binary: binary,
    "app:info": () => ({ ...appInfo(), root }),
    "account:status": () => auth.status(),
    "account:login": async () => { await auth.login(); return auth.status(); },
    "account:logout": () => auth.logout(),
    "account:cancelLogin": () => auth.cancel?.() ?? false,
    "account:reopenLogin": () => auth.reopen?.() ?? false,
    "account:photo": () => auth.photo?.() ?? null,

    "projects:list": () => listProjects(root),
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
    /** One page with the content of its sections and what uuBookKit knows of them (rev, last author, lock). */
    "book:page": async (dir, code) => {
      dir = await inRoot(dir);
      const [model, remote] = await Promise.all([readModel(dir), readRemote(dir)]);
      const page = model.page[code];
      if (!page) throw new Error(`The page ${code} does not exist.`);
      const sections = page.sectionOrderList.map((c) => ({ ...model.section[`${code}/${c}`], meta: remote?.entities?.[keyOf.section(code, c)] ?? null }));
      return { page, sections, meta: remote?.entities?.[keyOf.page(code)] ?? null };
    },
    "book:pull": async (dir) => {
      dir = await inRoot(dir);
      if (busy.has(dir)) throw new Error("The book is being downloaded already.");
      busy.add(dir);
      try {
        const project = await readProject(dir);
        const r = await pull({ dir, client: client(project.book.baseUri), onProgress: (p) => emit("pull:progress", { dir, ...p }) });
        changes.history.clear(dir); // what undo would write back came before the download
        emit("book:changed", { dir, keys: [] });
        return r;
      } finally { busy.delete(dir); }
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

    /** Checks a section before it is saved: only errors the edit added stop it (uu5String.mjs). */
    "uu5:check": (before, after) => checkEdit(before, after),

    "journal:list": async (dir, opts = {}) => readJournal(await inRoot(dir), opts),
    "snapshots:list": async (dir) => listSnapshots(await inRoot(dir)),
  };
}
