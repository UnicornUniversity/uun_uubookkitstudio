// Calls of uuBookKit commands (see docs/bookkit-model.md). Reading is GET with query parameters, writing POST with JSON, as the
// uuBookKit UI does. `token()` gives a Plus4U access token for the book's baseUri (plus4uAuth.tokenFor of the core).
import { ebcClient } from "@uun/uustudio-core";

const BASE_RE = /^https:\/\/[^/]+\/uu-bookkit-maing\d+\/(?:\d+-)?[0-9a-f]{32}$/i;

export class BookKitError extends Error {
  constructor(message, { cmd, status, code, errorMap, network = false } = {}) {
    super(message);
    Object.assign(this, { name: "BookKitError", cmd, status, code, errorMap, network });
  }
  /** The section or page changed in uuBookKit since it was read (optimistic lock on sys.rev). */
  get isConflict() { return /\/invalidRevision$|\/revisionMismatch$/i.test(this.code ?? ""); }
  /** Someone else holds the lock of the section. */
  get isLocked() { return /locked|lockedByAnotherUser|sectionIsLocked/i.test(this.code ?? ""); }
}

/**
 * The first error of a uuAppErrorMap: { code, message } or null. A successful answer (`ok`) fails only on an entry of type "error"
 * (uuBookKit adds warnings such as unsupportedKeys); a failed answer takes an entry of type "error", else the first one with a message.
 */
export function firstError(errorMap, { ok = false } = {}) {
  const entries = Object.entries(errorMap ?? {});
  const typed = entries.find(([, e]) => e?.type === "error");
  if (typed) return { code: typed[0], message: typed[1]?.message ?? typed[0] };
  if (ok) return null;
  const msg = entries.find(([, e]) => typeof e?.message === "string");
  return msg ? { code: msg[0], message: msg[1].message } : null;
}

/** What uuBookKit says is wrong in a dtoIn (invalidDtoIn: the keys with a wrong value, missing or not supported), for the message. */
export function dtoInDetail(errorMap) {
  const keys = new Set();
  for (const e of Object.values(errorMap ?? {})) {
    const pm = e?.paramMap ?? {};
    for (const m of ["invalidValueKeyMap", "missingKeyMap", "invalidTypeKeyMap"]) for (const k of Object.keys(pm[m] ?? {})) keys.add(k.replace(/^\$\./, ""));
    for (const k of pm.unsupportedKeyList ?? []) keys.add(`${String(k).replace(/^\$\./, "")} (nepodporovaný)`);
  }
  return keys.size ? ` [${[...keys].join(", ")}]` : "";
}

/** Commands that can run again when the connection broke (they read, or set the same state again); creating ones do not. */
const REPEATABLE = /^(get|load|list|update|set|lock|unlock|trash|restore|close)/i;
const NETWORK = /fetch failed|ECONNRESET|ETIMEDOUT|EPIPE|ENOTFOUND|EAI_AGAIN|ECONNREFUSED|UND_ERR|socket|other side closed/i;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

export function createBookKitClient({ baseUri, token, fetch: fetchRaw = globalThis.fetch, timeout = 60000, retryDelay = 800 }) {
  if (!BASE_RE.test(baseUri)) throw new Error(`Not a uuBookKit base URI: ${baseUri}`);
  /**
   * fetch with the cause of a broken connection in the message ("fetch failed" alone says nothing), and two more tries for commands
   * that can repeat; a new timeout for each try.
   */
  async function fetch(url, init = {}) {
    const cmd = String(url).split("?")[0].split("/").pop();
    const tries = REPEATABLE.test(cmd) || (init.method ?? "GET") === "GET" ? 3 : 1;
    const { timeoutMs = timeout, ...rest } = init;
    for (let i = 1; ; i++) {
      try { return await fetchRaw(url, { ...rest, signal: AbortSignal.timeout(timeoutMs) }); } catch (e) {
        const cause = e?.cause?.code || e?.cause?.message || "";
        const net = e?.name !== "TimeoutError" && NETWORK.test(`${e?.message} ${cause}`);
        if (net && i < tries) { await wait(retryDelay * i); continue; }
        const what = e?.name === "TimeoutError" ? `uuBookKit neodpověděl do ${Math.round(timeoutMs / 1000)} s` : net ? `spojení s uuBookKit se přerušilo${cause ? ` (${cause})` : ""}${tries > 1 ? `, ani po ${tries} pokusech` : ""}` : e?.message;
        throw new BookKitError(`${cmd}: ${what}`, { cmd, network: net });
      }
    }
  }

  async function call(method, cmd, dtoIn = {}) {
    const access = await token();
    const qs = method === "GET" ? new URLSearchParams(Object.entries(dtoIn).filter(([, v]) => v != null).map(([k, v]) => [k, typeof v === "object" ? JSON.stringify(v) : String(v)])).toString() : "";
    const res = await fetch(`${baseUri}/${cmd}${qs ? `?${qs}` : ""}`, {
      method,
      headers: { Authorization: `Bearer ${access}`, Accept: "application/json", ...(method === "GET" ? {} : { "Content-Type": "application/json" }) },
      ...(method === "GET" ? {} : { body: JSON.stringify(dtoIn) })
    });
    let body = {};
    try { body = await res.json(); } catch { /* no JSON */ }
    const err = firstError(body.uuAppErrorMap, { ok: res.ok });
    if (!res.ok || err) throw new BookKitError(`${cmd}: ${err?.message || `HTTP ${res.status}`}${dtoInDetail(body.uuAppErrorMap)}`, { cmd, status: res.status, code: err?.code, errorMap: body.uuAppErrorMap });
    return body;
  }

  const get = (cmd, params) => call("GET", cmd, params);
  const post = (cmd, dtoIn) => call("POST", cmd, dtoIn);

  /** All items of a paged list command. */
  async function listAll(cmd, params = {}, pageSize = 1000) {
    const items = [];
    for (let pageIndex = 0; ; pageIndex++) {
      const r = await get(cmd, { ...params, pageInfo: { pageIndex, pageSize } });
      items.push(...(r.itemList ?? []));
      const total = r.pageInfo?.total ?? items.length;
      if (items.length >= total || !(r.itemList ?? []).length) return items;
    }
  }

  /** A binary of the book (getBinaryData), with the token. → { type, data: Buffer }. */
  async function getBinaryData(code) {
    const res = await fetch(`${baseUri}/getBinaryData?${new URLSearchParams({ code })}`, { headers: { Authorization: `Bearer ${await token()}` } });
    if (!res.ok) throw new BookKitError(`getBinaryData ${code}: HTTP ${res.status}`, { cmd: "getBinaryData", status: res.status });
    return { type: (res.headers.get("content-type") || "").split(";")[0], data: Buffer.from(await res.arrayBuffer()) };
  }

  /** The content of an entry of the dictionary of the book (getDictionaryEntryData: no side effect, unlike loadDictionaryEntryData). */
  async function getDictionaryEntryData(code) {
    const res = await fetch(`${baseUri}/getDictionaryEntryData?${new URLSearchParams({ code })}`, { headers: { Authorization: `Bearer ${await token()}` } });
    if (!res.ok) throw new BookKitError(`getDictionaryEntryData ${code}: HTTP ${res.status}`, { cmd: "getDictionaryEntryData", status: res.status });
    return { type: (res.headers.get("content-type") || "").split(";")[0], data: Buffer.from(await res.arrayBuffer()) };
  }

  /** The logo of the book (getBookLogo { type: "16x9" | …, language }): not a binary of the book, its code is unknown to getBinaryData. */
  async function getBookLogo(type, language) {
    const res = await fetch(`${baseUri}/getBookLogo?${new URLSearchParams({ type, language })}`, { headers: { Authorization: `Bearer ${await token()}` } });
    if (!res.ok) throw new BookKitError(`getBookLogo ${type}/${language}: HTTP ${res.status}`, { cmd: "getBookLogo", status: res.status });
    return { type: (res.headers.get("content-type") || "").split(";")[0], data: Buffer.from(await res.arrayBuffer()) };
  }

  /** A command with a file (multipart): binary = { name, type, data: Buffer, field }. */
  async function postFile(cmd, dtoIn, binary) {
    const { body, contentType } = ebcClient.multipart(dtoIn, binary);
    const res = await fetch(`${baseUri}/${cmd}`, { method: "POST", headers: { Authorization: `Bearer ${await token()}`, Accept: "application/json", "Content-Type": contentType }, body, timeoutMs: timeout * 2 });
    let out = {};
    try { out = await res.json(); } catch { /* no JSON */ }
    const err = firstError(out.uuAppErrorMap, { ok: res.ok });
    if (!res.ok || err) throw new BookKitError(`${cmd}: ${err?.message || `HTTP ${res.status}`}${dtoInDetail(out.uuAppErrorMap)}`, { cmd, status: res.status, code: err?.code, errorMap: out.uuAppErrorMap });
    return out;
  }

  // The key of the thread id in addComment / closeCommentThread is not documented in the model (docs/bookkit-model.md, Comment threads):
  // tried in this order, and the one uuBookKit accepts is kept for the rest of the session.
  const THREAD_KEYS = ["id", "commentThreadId", "threadId"];
  let threadKey = null;
  async function postThread(cmd, id, rest) {
    for (const key of threadKey ? [threadKey] : THREAD_KEYS) {
      try { const r = await post(cmd, { [key]: id, ...rest }); threadKey = key; return r; } catch (e) {
        if (threadKey || !/invalidDtoIn|invalidKeys|missingKey|commentThreadDoesNotExist/i.test(`${e.code ?? ""} ${e.message}`) || key === THREAD_KEYS.at(-1)) throw e;
      }
    }
    throw new Error(`${cmd}: no thread id key accepted`);
  }

  return {
    baseUri, get, post, listAll, getBinaryData, getBookLogo, postFile, getDictionaryEntryData,
    // ---- reading
    /** The book with its states, profiles and texts: { data: book, sysData, territoryData }. */
    loadWorkspace: () => get("sys/uuAppWorkspace/load"),
    getBookStructure: () => get("getBookStructure"),
    /** An entry of the dictionary of the book (its name and type; the content comes with getDictionaryEntryData). */
    getDictionaryEntry: (code) => get("getDictionaryEntry", { code }),
    loadPage: (code) => get("loadPage", { code }),
    /** TODO (phase 2, verify on the book): the uuCmd name of the binary list. */
    listBinaries: () => listAll("listBinaries"),
    getLogo: () => get("sys/uuAppWorkspace/productInfo/getLogo"),
    /** Uploads one logo of the book (setBookLogo: the picture as the multipart field type<16x9|…>, for one language). */
    setBookLogo: (language, type, data) => postFile("setBookLogo", { language }, { field: `type${type}`, name: `logo-${type}.jpg`, type: "image/jpeg", data }),
    /** All comment threads of the book (or of a page). */
    listCommentThreads: (filter = {}) => listAll("listCommentThreads", filter, 100),
    // ---- writing (only the app calls these, never the agent; phase 6)
    updateBook: (dtoIn) => post("updateBook", dtoIn),
    // the page About the book (…/aboutBook): its authors (leadingAuthorList, otherAuthorList), as the uuBookKit editor of the authors sends them
    getAboutBook: () => get("getAboutBook"),
    // the types of captions of the book (…/book/captionManager): { typeMap: { <code>: { name: { <lang>: text | null } } } }; the set
    // replaces the whole map, as the forms of uuBookKit send it
    getCaptionTypeMap: () => get("getCaptionTypeMap"),
    setCaptionTypeMap: (typeMap) => post("setCaptionTypeMap", { typeMap }),
    setAboutBook: (dtoIn) => post("setAboutBook", dtoIn),
    updateBookStructure: (itemMap, rev) => post("updateBookStructure", { itemMap, sys: { rev } }),
    addPage: (dtoIn) => post("addPage", dtoIn),
    updatePage: (dtoIn) => post("updatePage", dtoIn),
    trashPage: (code) => post("trashPage", { code }),
    setStateOnPageList: (pageList, state) => post("setStateOnPageList", { pageList, state }),
    addPageSection: (page, content, order) => post("addPageSection", { page, content, order }),
    lockPageSection: (page, code) => post("lockPageSection", { page, code }),
    updatePageSection: (page, code, content, rev) => post("updatePageSection", { page, code, content, sys: { rev } }),
    unlockPageSection: (page, code) => post("unlockPageSection", { page, code }),
    // texts of the book (desc, intro, textPage*): book sections with their own lock
    lockBookSection: (code) => post("lockBookSection", { code }),
    updateBookSection: (code, content, rev) => post("updateBookSection", { code, content, sys: { rev } }),
    unlockBookSection: (code) => post("unlockBookSection", { code }),
    /** A new binary (a picture): { name, filename, contentType, data: Buffer, code? } → the binary with its code. */
    // createBinary of uuBookKit takes name, code, filename, description, contentType, createStrategy (not contentDisposition)
    createBinary: ({ data, filename, contentType, contentDisposition, ...dto }) => postFile("createBinary", { filename, contentType, ...dto }, { name: filename, type: contentType, data, field: "data" }),
    /** The metadata of a binary of the book (name, size, sys.mts, sys.rev…), null when the book has none of that code. */
    getBinary: async (code) => { try { return await get("getBinary", { code }); } catch (e) { if (e.status === 404 || /doesNotExist|notFound|not exist/i.test(`${e.code ?? ""} ${e.message}`)) return null; throw e; } },
    /** Replaces the content of a binary of the book: { code, filename, contentType, data: Buffer }. */
    updateBinaryData: ({ data, filename, contentType, ...dto }) => postFile("updateBinaryData", { filename, contentType, ...dto }, { name: filename, type: contentType, data, field: "data" }),
    trashPageSection: (page, code) => post("trashPageSection", { page, code }),
    // ---- comments (the optional step "Odeslat do uuBookKit")
    createCommentThread: (dto) => post("createCommentThread", dto),
    addComment: (id, content) => postThread("addComment", id, { content }),
    closeCommentThread: (id) => postThread("closeCommentThread", id, {}),
  };
}
