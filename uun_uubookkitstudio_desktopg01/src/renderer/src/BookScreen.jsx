// The screen of one book (the layout of uuCourseKit Studio): the header with the book and ↓ Stáhnout, the tree of pages on the left
// (states, indent, hidden pages, right click = state), the page in the middle: its sections one under another as uuBookKit shows them.
// The page and its sections: PageView.jsx.
import React from "react";
import { useState, useEffect, useCallback, useMemo, useRef } from "uu5g05";
import { call, on, lsiText, formatTs, useMenuAction } from "./api.js";
import UpdateStrips from "@uun/uustudio-ui/UpdateStrips.jsx";
import { Ico, useToast, Confirm } from "@uun/uustudio-ui/ui.jsx";
import { StateDot, StateMenu, stateLabel } from "@uun/uustudio-ui/states.jsx";
import AccountButton from "@uun/uustudio-ui/AccountButton.jsx";
import { t } from "@uun/uustudio-ui/i18n.js";
import PageView from "./PageView.jsx";
import ChatPanel from "@uun/uustudio-ui/ChatPanel.jsx";
import PlanCanvas from "@uun/uustudio-ui/PlanCanvas.jsx";
import { useAgentAvailable } from "@uun/uustudio-ui/agentAvailability.js";
import { bookChatProfile } from "./chatProfile.js";
import { bookPlanModel } from "./BookPlanStructure.jsx";
import SourcesPanel from "./SourcesPanel.jsx";
import PublishPanel, { CommentsToBook } from "./PublishPanel.jsx";
import TranslationPanel from "./TranslationPanel.jsx";
import BookReader from "./BookReader.jsx";
import { BookRefsProvider } from "./BookRefsUi.jsx";
import { useAnnotations, ReviewPanel, FactsCard, askText, isOpen } from "./Review.jsx";
import { citationCheckRequest } from "./citationCheck.js";
import { factCheckRequest, personaCheckRequest, factsRecordRequest, factsFixRequest } from "./reviewChecks.js";
import BookOverview from "./BookOverview.jsx";
import { ShareCard, ShareOffer } from "./ShareData.jsx";
import { HandOverCard, TakeOffer } from "./ChangePack.jsx";
import BookStructureView from "./BookStructureView.jsx";
import { useConsistency, pageIssueText } from "./Consistency.jsx";
import BookGraphics from "./BookGraphics.jsx";
import BookAbout from "./BookAbout.jsx";
import BookStates from "./BookStates.jsx";
import BookHistory from "./BookHistory.jsx";
import RulesDialog from "./RulesDialog.jsx";
import { roleOf, rightsOf } from "./rights.js";
import { useNotes } from "./bookNotes.js";
import { setDragItem } from "./dragItem.js";
import { logoIcon } from "./logoIcon.js";

const STEP = { comments: t("komentáře", "comments"), dictionary: t("slovník", "dictionary"), book: t("kniha", "book"), structure: t("struktura", "structure"), pages: t("stránky", "pages"), write: t("ukládám", "saving"), share: t("sdílená data", "shared data"), done: t("hotovo", "done") };

export default function BookScreen({ project, account, onAccountChange, onBack, onOpenProject, onNewProject }) {
  const dir = project.dir;
  const [book, setBook] = useState(null);
  const [current, setCurrent] = useState(null); // page code
  const [pulling, setPulling] = useState(null); // { step, done, total }
  const [menu, setMenu] = useState(null); // StateMenu at the mouse
  const [unpub, setUnpub] = useState(null); // the page "Zrušit publikaci" asks about
  const [hist, setHist] = useState({ undo: null, redo: null });
  const [rev, setRev] = useState(0);
  const toast = useToast();
  const [reviewMode, setReviewMode] = useState(null); // a part of Revize to open: { mode, n }
  const [view, setView] = useState("overview"); // overview | structure | sources | graphics | review | translation | states | history | rules | publish | page
  const [reading, setReading] = useState(null); // { start } while the book is read over the whole window
  const [editLang, setEditLang] = useState(() => { try { return localStorage.getItem(`bkstudio.lang:${dir}`); } catch { return null; } });
  const ann = useAnnotations(dir);
  // the readers the agent plays in the persona check (personas.json): { active, list }
  const [personas, setPersonas] = useState({ active: null, list: [] });
  useEffect(() => { call("personas:get", dir).then(setPersonas, () => {}); }, [dir]);
  const savePersonas = (v) => call("personas:set", dir, v).then(setPersonas);
  const notes = useNotes(dir); // comments for the agent on pages and sections: marked in the tree
  const [focus, setFocus] = useState(null); // { id, n }: an annotation to show on the page
  const [rulesScope, setRulesScope] = useState({ scope: null, n: 0 }); // the tab the rules open on (Rules for All Books… of the menu)
  const [sendReq, setSendReq] = useState(null); // a message for the chat (an annotation for the agent, a language review)
  const openByPage = useMemo(() => ann.items.filter(isOpen).reduce((m, a) => { m[a.page] = (m[a.page] ?? 0) + 1; return m; }, {}), [ann.items]);
  const agentsNow = useAgentAvailable();
  const hasAgent = Boolean(agentsNow?.any);
  useEffect(() => { if (view !== "rules") setRulesScope((r) => (r.scope || r.look ? { scope: null, n: r.n } : r)); }, [view]);
  const [chatOpen, setChatOpen] = useState(() => { try { return localStorage.getItem("bkstudio.chat") !== "0"; } catch { return true; } });
  useEffect(() => { try { localStorage.setItem("bkstudio.chat", chatOpen ? "1" : "0"); } catch { /* per viewer */ } }, [chatOpen]);
  // focused review: the page over the whole width — the agent and the structure step aside (the structure stays as a rail at the edge);
  // only while reviewing a page, the saved layout is not touched
  const [wide, setWide] = useState(false);
  const openChat = () => { setChatOpen(true); setWide(false); };
  const [plansReq, setPlansReq] = useState(null); // open the list of plans in the chat (menu Agent ▸ Plány agenta…)
  const wideRef = useRef(false);
  wideRef.current = wide;
  useEffect(() => { if (view !== "page" || reading) setWide(false); }, [view, reading]);
  const [planHandle, setPlanHandle] = useState(null); // the plan of the agent open over the canvas (ChatPanel owns it)
  const [planReq, setPlanReq] = useState(null);
  const [waiting, setWaiting] = useState(null); // a proposed plan waiting for the author
  const refreshPlans = useCallback(() => call("agent:plans", dir).then((l) => setWaiting(l.find((p) => p.state === "proposed") ?? null), () => {}), [dir]);
  useEffect(() => { refreshPlans(); }, [refreshPlans]);

  const load = useCallback(() => call("book:open", dir).then((b) => { setBook(b); setCurrent((c) => c ?? b.pages[0]?.code ?? null); }, (e) => toast(e.message, { err: true })), [dir, toast]);
  // what the user may do with the book: asked in uuBookKit on every open and download (sys/uuAppWorkspace/load)
  const [rights, setRights] = useState(() => rightsOf("unknown"));
  const loadRights = useCallback(() => call("book:rights", dir).then((r) => setRights(rightsOf(roleOf(r?.profiles))), () => {}), [dir]);
  useEffect(() => { loadRights(); }, [loadRights, account?.signedIn]);
  const [logo, setLogo] = useState(null);
  // the icon of the header: the picture of the logo found and centred (logoIcon.js); until then, or without one, the logo is cropped
  const [logoIco, setLogoIco] = useState(null);
  useEffect(() => { let live = true; setLogoIco(null); if (logo) logoIcon(logo).then((i) => live && setLogoIco(i), () => {}); return () => { live = false; }; }, [logo]);
  const [srcCount, setSrcCount] = useState(null);
  useEffect(() => { call("projects:logo", dir).then(setLogo, () => setLogo(null)); call("sources:list", dir).then((l) => setSrcCount(l.length), () => {}); }, [dir, book?.remote?.pulledAt]);
  // the book switcher in the header (as the course switcher of uuCourseKit Studio)
  const [projMenu, setProjMenu] = useState(null);
  useEffect(() => {
    if (!projMenu) return undefined;
    const close = (e) => { if (!e.target.closest?.("#projpick")) setProjMenu(null); };
    const esc = (e) => { if (e.key === "Escape") setProjMenu(null); };
    document.addEventListener("mousedown", close); document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("mousedown", close); document.removeEventListener("keydown", esc); };
  }, [projMenu]);
  const toggleProj = async () => { if (projMenu) return setProjMenu(null); setProjMenu(await call("projects:list").catch(() => [])); };
  const bookDo = (fn) => () => { setProjMenu(null); setReading(null); fn(); };
  // the structure: pinned next to the content, or folded to a rail that slides it out on hover / click
  const [treePinned, setTreePinned] = useState(() => { try { return localStorage.getItem("bkstudio.tree") !== "0"; } catch { return true; } });
  useEffect(() => { try { localStorage.setItem("bkstudio.tree", treePinned ? "1" : "0"); } catch { /* per viewer */ } }, [treePinned]);
  const [peek, setPeek] = useState(false);
  const [narrowPane, setNarrowPane] = useState(false);
  const peekTimer = useRef(null);
  const showPeek = () => { clearTimeout(peekTimer.current); setPeek(true); };
  const hidePeek = (ms = 350) => { clearTimeout(peekTimer.current); peekTimer.current = setTimeout(() => setPeek(false), ms); };
  useEffect(() => {
    const pane = document.getElementById("dash-pane");
    if (!pane) return undefined;
    const ro = new ResizeObserver(() => setNarrowPane(pane.offsetWidth < 820));
    ro.observe(pane);
    return () => ro.disconnect();
  }, [book == null, rights.readOnly]);
  const docked = treePinned && !narrowPane && !wide;
  const [treeFilter, setTreeFilter] = useState("");
  const findRef = useRef(null);
  // the head of the view (the tabs and where you are) stays at the top while the page scrolls; the tools of the page stick under it
  const headRef = useRef(null);
  useEffect(() => {
    const el = headRef.current;
    if (!el) return undefined;
    const set = () => el.parentElement?.style.setProperty("--bk-head", `${el.offsetHeight}px`);
    set();
    const ro = new ResizeObserver(set);
    ro.observe(el);
    return () => ro.disconnect();
  });
  useEffect(() => {
    const k = (e) => {
      if (!(e.metaKey || e.ctrlKey) || e.key.toLowerCase() !== "f" || e.altKey || e.shiftKey || document.querySelector("[aria-modal=true]")) return;
      e.preventDefault(); showPeek(); setTimeout(() => findRef.current?.focus(), 0);
    };
    document.addEventListener("keydown", k);
    return () => document.removeEventListener("keydown", k);
  });
  useEffect(() => { load(); }, [load]);
  // an edit made in this window only refreshes the tree (the open editors keep their state); undo, a pull or the agent re-open the page
  useEffect(() => on("book:changed", (e) => { if (e.dir === dir) { load(); if (e.origin !== "edit") setRev((r) => r + 1); call("book:history", dir).then(setHist, () => {}); } }), [dir, load]);
  useEffect(() => on("pull:progress", (p) => { if (p.dir === dir) setPulling(p.step === "done" ? null : p); }), [dir]);

  const pull = useCallback(async () => {
    setPulling({ step: "book" });
    try {
      const r = await call("book:pull", dir);
      loadRights();
      toast(t(`Kniha je stažená: ${r.counts.pages} stránek, ${r.counts.sections} sekcí.`, `The book is downloaded: ${r.counts.pages} pages, ${r.counts.sections} sections.`) + (r.comments?.added ? t(` Nové komentáře z uuBookKit: ${r.comments.added}.`, ` New comments from uuBookKit: ${r.comments.added}.`) : "") + (r.commentsError ? t(` Komentáře se nepodařilo načíst: ${r.commentsError}`, ` Comments could not be loaded: ${r.commentsError}`) : "") + (r.localChangesKept ? t(` Vaše lokální změny (${r.localChangesKept}) jsou uložené ve verzi.`, ` Your local changes (${r.localChangesKept}) are kept in a version.`) : "") + (r.issues.length ? t(` ${r.issues.length} položek neodpovídá modelu.`, ` ${r.issues.length} items don’t match the model.`) : "") + (r.share?.taken ? t(` Převzata sdílená data od kolegy${r.share.taken.from?.name ? ` (${r.share.taken.from.name})` : ""}: pravidla, materiály a komentáře.`, ` Shared data from a colleague${r.share.taken.from?.name ? ` (${r.share.taken.from.name})` : ""} taken: rules, materials and comments.`) : ""));
    } catch (e) { toast(e.message, { err: true }); }
    setPulling(null);
  }, [dir, toast, loadRights]);
  useEffect(() => { if (project.autoPull) pull(); }, []);

  const mutate = async (op, ...args) => { try { const r = await call("book:mutate", dir, op, ...args); setHist({ undo: r.undo, redo: r.redo }); return r; } catch (e) { toast(e.message, { err: true }); return null; } };
  const travel = async (which) => { try { const r = await call(`book:${which}`, dir); setHist({ undo: r.undo, redo: r.redo }); } catch (e) { toast(e.message, { err: true }); } };
  useEffect(() => {
    const k = (e) => {
      if (!(e.metaKey || e.ctrlKey) || e.key.toLowerCase() !== "z" || /INPUT|TEXTAREA/.test(document.activeElement?.tagName ?? "") || document.activeElement?.isContentEditable) return;
      e.preventDefault(); travel(e.shiftKey ? "redo" : "undo");
    };
    document.addEventListener("keydown", k);
    return () => document.removeEventListener("keydown", k);
  }, [dir]);

  const languages = book?.book?.languages ?? [];
  // the editing language: the editors, the preview and the agent work in it (the primary language unless the author picks another)
  const lang = editLang && languages.includes(editLang) ? editLang : book?.book?.primaryLanguage ?? languages[0] ?? "en";
  const cons = useConsistency(dir, lang); // the consistency of the book (Revize → Konzistence, the marks in the tree)
  const pickLang = (l) => { setEditLang(l); try { localStorage.setItem(`bkstudio.lang:${dir}`, l); } catch { /* per viewer */ } };
  const name = lsiText(book?.book?.name, lang) || project.name;
  const pulled = Boolean(book?.remote);
  // the menu: Edit › Undo / Redo (in a text field the typing, elsewhere the last change of the book) and the Book menu
  const menuRef = useRef(null);
  menuRef.current = (id) => {
    if (id === "edit:undo" || id === "edit:redo") {
      const el = document.activeElement;
      if (el && (el.isContentEditable || /INPUT|TEXTAREA/.test(el.tagName))) document.execCommand(id === "edit:undo" ? "undo" : "redo");
      else travel(id === "edit:undo" ? "undo" : "redo");
    }
    else if (id === "book:preview" && pulled) setReading((r) => (r ? null : { start: view === "page" ? current : null, n: Date.now() }));
    else if (id.startsWith("book:view:")) { setReading(null); setView(id.slice("book:view:".length)); }
    else if (id === "rules:global") { setReading(null); setRulesScope({ scope: "global", n: Date.now() }); setView("rules"); }
    else if (id === "book:pull") pull();
    else if (id === "book:publish" && pulled && rights.publish) { setReading(null); setView("publish"); }
    else if (id === "book:openRemote" && book?.project?.book?.baseUri) call("help:openUrl", book.project.book.url ?? `${book.project.book.baseUri}/book`).catch(() => {});
    else if (id === "chat:toggle" && rights.agent) { if (wideRef.current) openChat(); else setChatOpen((o) => !o); }
    // the chat itself starts the new conversation (ChatPanel); here it only has to be open, as in uuCourseKit Studio
    else if (id === "chat:new" && rights.agent && hasAgent) openChat();
    else if (id === "agent:plans" && rights.agent && hasAgent) { openChat(); setPlansReq(Date.now()); }
  };
  useMenuAction((id) => menuRef.current?.(id), useRef, useEffect);

  const changes = book?.localChanges?.length ?? 0;
  const pageOf = useMemo(() => Object.fromEntries((book?.pages ?? []).map((p) => [p.code, p])), [book]);

  // selection (⌘ click adds, ⇧ click a range) and drag & drop: the upper / lower half of a row says where the page goes, moving the
  // mouse left or right while dragging how deep; it takes the pages under it along
  const [sel, setSel] = useState(new Set());
  const anchor = useRef(null);
  useEffect(() => { if (current && !sel.has(current)) setSel(new Set([current])); }, [current]);
  const pick = (code, j, e) => {
    if (e.metaKey || e.ctrlKey) { setSel((x) => { const n = new Set(x); n.has(code) ? n.delete(code) : n.add(code); return n; }); anchor.current = j; return; }
    if (e.shiftKey && anchor.current != null) { const [a, b] = [Math.min(anchor.current, j), Math.max(anchor.current, j)]; setSel(new Set(book.pages.slice(a, b + 1).map((p) => p.code))); return; }
    anchor.current = j; setSel(new Set([code])); setCurrent(code);
  };
  const [drag, setDrag] = useState(null);
  const [drop, setDrop] = useState(null);
  const subtreeEnd = (j) => { const ps = book.pages; let k = j + 1; while (k < ps.length && ps[k].indent > ps[j].indent) k++; return k; };
  const dropAt = (e, j) => {
    const ps = book.pages, from = drag.from, end = subtreeEnd(from);
    const r = e.currentTarget.getBoundingClientRect(), after = e.clientY > r.top + r.height / 2;
    let pos = after ? j + 1 : j; // a position in the whole list
    if (pos > from && pos < end) return null; // into itself
    const prev = ps[pos - 1 >= from && pos - 1 < end ? from - 1 : pos - 1];
    // the depth: as it was, moved by how far the mouse went left or right since the drag started
    const indent = Math.max(0, Math.min(ps[from].indent + Math.round((e.clientX - drag.x) / 20), prev ? prev.indent + 1 : 0, 5));
    const index = pos > from ? pos - (end - from) : pos;
    if (index === from && indent === ps[from].indent) return null;
    return { row: j, after, index, indent };
  };
  const selected = [...sel].filter((c) => pageOf[c]);
  // what the agent is told the author has open
  const context = view === "sources" ? "the materials of the book" : view === "review" ? "the list of review annotations of the book" : view === "translation" ? "the translation overview of the book (languages, what is translated)" : current && pageOf[current] ? `the page ${current} „${lsiText(pageOf[current].name, lang)}“${selected.length > 1 ? ` (selected pages: ${selected.join(", ")})` : ""}` : "";
  const withChat = chatOpen && !wide && pulled && hasAgent && rights.agent;
  const openCount = ann.items.filter(isOpen).length;
  // an annotation for the agent: it answers in the thread (and may change the text)
  const askAgent = hasAgent ? (a, pageName, question) => {
    openChat();
    const quote = a.anchor?.exact ?? a.lastAnchor?.exact ?? "";
    setSendReq({ n: Date.now(), text: askText(a, pageName, question), display: `@agent · „${quote.slice(0, 80)}${quote.length > 80 ? "…" : ""}“${question ? ` — ${question}` : ""}` });
    call("annotations:update", dir, a.id, { sentAt: new Date().toISOString() }).catch(() => {}); // not offered in the chat chip again
  } : null;
  // "Předat agentovi všechny otevřené" in the review (as in uuCourseKit Studio): the agent resolves them and replies in their threads
  // the review state of the pages (by an author, by the agent; "changed" since the check), for the tree, the preview and the Review:
  // again when they change (a page edited after its review shows ⚠ "changed after review", as an item in uuCourseKit Studio)
  const [pageStates, setPageStates] = useState({});
  useEffect(() => {
    let live = true;
    const load = () => call("annotations:pageStates", dir).then((s) => { if (live) setPageStates(s); }, () => {});
    load();
    const off1 = on("annotations:changed", (e) => { if (e?.dir === dir) load(); }), off2 = on("book:changed", (e) => { if (e?.dir === dir) load(); });
    return () => { live = false; off1?.(); off2?.(); };
  }, [dir]);
  /** The review mark of a page by an author: "checked", "changed" (edited since the mark) or null. */
  const rvOf = (c) => (pageStates[c] ? pageStates[c].author : ann.reviewed?.[c] ? "checked" : null);
  const askAll = hasAgent && rights.agent ? (items) => {
    if (!items.length) return;
    openChat();
    const nameOfPage = Object.fromEntries((book?.pages ?? []).map((p) => [p.code, lsiText(p.name, lang) || p.code]));
    const lines = items.map((a, i) => {
      const where = a.target ? `object ${a.target.kind ?? ""}` : `„${(a.anchor?.exact ?? a.lastAnchor?.exact ?? "").slice(0, 160)}“`;
      const last = a.thread.at(-1);
      return `${i + 1}. annotation ${a.id} · ${a.kind}${a.kind === "suggestion" ? ` (replace with „${String(a.replacement ?? "").slice(0, 200)}“)` : ""} · page ${a.page} „${nameOfPage[a.page] ?? a.page}“${a.section ? ` · section ${a.section}` : ""} · ${where}${last ? ` — ${last.agent ? "Agent" : last.authorName ?? "author"}: ${last.body.slice(0, 400)}` : ""}`;
    });
    setSendReq({ n: Date.now(), display: t(`Vyřeš všechny otevřené komentáře a návrhy revize (${items.length}).`, `Resolve all open review comments and suggestions (${items.length}).`),
      text: `Resolve these ${items.length} open annotations of the review of the book, page by page (annotations_list gives the details, page_get / section_get the text). For each: do what it asks in the book (a suggestion: apply the replacement when it is right; a comment or a task: make the change it asks for, following the rules of the book), then annotation_reply with one short sentence on what you did and annotation_resolve. When a finding is not right or you cannot do it, reply why and leave it open. At the end a short summary in the chat.\n\n${lines.join("\n")}` });
    const at = new Date().toISOString();
    for (const a of items) call("annotations:update", dir, a.id, { sentAt: at }).catch(() => {});
  } : null;
  const languageReview = (code, pageName) => {
    openChat();
    setSendReq({ n: Date.now(), text: `Do a language review of the page ${code} „${pageName}“: spelling, grammar, punctuation, style, terminology and consistency with the rules of the book. Read it with page_get (text: true). Do NOT change the sections: add one suggestion per finding with annotation_add (kind suggestion, quote = the exact wrong text, replacement = the corrected text, body = a short reason in the author's language). Skip findings that are already open suggestions (annotations_list). When the page is done (also with no findings) call page_checked (page, check language). At the end say how many suggestions you added.`, display: t(`Jazyková kontrola stránky „${pageName}“`, `Language review of the page “${pageName}”`) });
  };
  const translate = ({ lang: to, from, pages }) => {
    openChat();
    const list = pages.map((p) => `${p.code} „${p.name}“ (${p.status})`).join(", ");
    setSendReq({ n: Date.now(), text: `Translate ${pages.length === 1 ? "the page" : `these ${pages.length} pages`} from ${from} into ${to} inside the book (Lsi): ${list}. For each page: translation_status (lang ${to}, page) → for every section that is missing or stale translation_get and translation_set block by block; translate the page name with page_name_set and the perex (code "desc") when it is missing. Follow glossary_get and the rules; keep the structure, components, links, codes and pictures exactly as in the source; do not change ${from}. ${pages.length > 3 ? "Work page by page and say after each how far you are. " : ""}At the end list what you translated and terms worth adding to the glossary.`, display: t(`Překlad do ${to}: ${pages.length === 1 ? `„${pages[0].name}“` : `${pages.length} stránek`}`, `Translation into ${to}: ${pages.length === 1 ? `“${pages[0].name}”` : `${pages.length} pages`}`) });
  };
  /** The language review of many pages: the agent in the chat, page by page, suggestions only. */
  const bookReview = (scope) => {
    const list = (book?.pages ?? []).filter((p) => scope === "all" || rvOf(p.code) !== "checked").filter((p) => p.sections > 0);
    if (!list.length) return;
    openChat();
    setSendReq({ n: Date.now(), text: `Do a language review of ${list.length} pages of the book, one page at a time, in this order: ${list.map((p) => `${p.code} „${lsiText(p.name, lang) || p.code}“`).join(", ")}. For each page: page_get (text: true), then one annotation_add (kind suggestion, quote = the exact wrong text, replacement = the corrected text, body = a short reason in the author's language) per finding: spelling, grammar, punctuation, style, terminology (glossary_get) and consistency with the rules of the book. Do NOT change the sections. Skip findings that are already open suggestions (annotations_list). When a page is done (also with no findings) call page_checked (page, check language). After every page say in one line how many suggestions it got; at the end give the totals and the pages with the most findings.`, display: t(`Jazyková kontrola knihy (${list.length} stránek)`, `Language review of the book (${list.length} pages)`) });
  };
  /** Check of citations and copyright against the internet (citationCheck.js): one page, or the pages of the book; comments only. */
  const citationCheck = (pages) => {
    const list = pages.filter((p) => p?.code);
    if (!list.length) return;
    openChat();
    setSendReq({ n: Date.now(), text: citationCheckRequest(list), display: list.length === 1 ? t(`Kontrola citací stránky „${list[0].name}“`, `Citation check of the page “${list[0].name}”`) : t(`Kontrola citací knihy (${list.length} stránek)`, `Citation check of the book (${list.length} pages)`) });
  };
  const pageCitationCheck = (code, pageName) => citationCheck([{ code, name: pageName }]);
  const bookCitationCheck = () => citationCheck((book?.pages ?? []).filter((p) => p.sections > 0).map((p) => ({ code: p.code, name: lsiText(p.name, lang) || p.code })));
  /** The fact review (reviewChecks.js): statements, numbers, versions against the materials and the web; comments and suggestions only. */
  const factCheck = (pages) => {
    const list = pages.filter((p) => p?.code);
    if (!list.length) return;
    openChat();
    setSendReq({ n: Date.now(), text: factCheckRequest(list), display: list.length === 1 ? t(`Věcná kontrola stránky „${list[0].name}“`, `Fact review of the page “${list[0].name}”`) : t(`Věcná kontrola knihy (${list.length} stránek)`, `Fact review of the book (${list.length} pages)`) });
  };
  /** The persona check: a reader of the book (the active persona, or the readers of the rules) reads the pages; comments only. */
  const personaCheck = (pages, personaId = personas.active) => {
    const list = pages.filter((p) => p?.code);
    if (!list.length) return;
    const persona = personas.list.find((p) => p.id === personaId) ?? null;
    const who = persona?.name ?? t("čtenář z pravidel", "the reader of the rules");
    openChat();
    setSendReq({ n: Date.now(), text: personaCheckRequest(list, persona), display: list.length === 1 ? t(`Kontrola personou (${who}): „${list[0].name}“`, `Persona check (${who}): “${list[0].name}”`) : t(`Kontrola personou (${who}): ${list.length} stránek`, `Persona check (${who}): ${list.length} pages`) });
  };
  /** The register of the facts (factRegister.mjs): the agent records the facts of the pages, or settles a fact with two values. */
  const recordFacts = () => { const list = bookPages(); if (!list.length) return; openChat(); setSendReq({ n: Date.now(), text: factsRecordRequest(list), display: t(`Zapsat fakta knihy (${list.length} stránek)`, `Record the facts of the book (${list.length} pages)`) }); };
  const fixFacts = (conflicts) => { openChat(); setSendReq({ n: Date.now(), text: factsFixRequest(conflicts, Object.fromEntries((book?.pages ?? []).map((p) => [p.code, lsiText(p.name, lang) || p.code]))), display: t(`Sjednotit rozporná fakta (${conflicts.length})`, `Settle contradicting facts (${conflicts.length})`) }); };
  const bookPages = () => (book?.pages ?? []).filter((p) => p.sections > 0).map((p) => ({ code: p.code, name: lsiText(p.name, lang) || p.code }));
  const review = { items: ann.items, labels: ann.labels, reviewed: ann.reviewed, state: rvOf, focus, onAsk: askAgent, onLanguageReview: languageReview, onCitationCheck: pageCitationCheck, onFactCheck: (code, name) => factCheck([{ code, name }]), onPersonaCheck: (code, name) => personaCheck([{ code, name }]), persona: personas.list.find((p) => p.id === personas.active)?.name ?? null, wide, onWide: setWide };

  // ---- the layout of uuCourseKit Studio: the switcher in the header, the structure pinned or folded to a rail, the views as tabs
  const views = [
    ["overview", t("Přehled", "Overview")],
    ...(pulled ? [["structure", t("Struktura", "Structure")], ["about", t("O knize", "About")]] : []),
    ["sources", t("Materiály", "Materials"), srcCount ? { n: srcCount } : null],
    ...(pulled ? [
      ["graphics", t("Vzhled", "Look")],
      ...(rights.review ? [["review", t("Revize", "Review"), openCount ? { n: openCount, warn: true, title: t(`otevřené komentáře: ${openCount}`, `open comments: ${openCount}`) } : null]] : []),
      ["translation", t("Překlad", "Translation")],
      ...(rights.edit ? [["states", t("Stavy", "States")]] : []),
    ] : []),
    ...(rights.edit ? [["history", t("Historie", "History"), changes ? { n: changes, title: t(`nepublikované změny: ${changes}`, `unpublished changes: ${changes}`) } : null]] : []),
  ];
  // the way to the open page: its parents in the structure
  // the page before and after in the order of the book (the structure collapsed or not): the pager next to the crumbs, ⌥⌘← / ⌥⌘→
  const pager = (() => {
    const ps = book?.pages ?? [], at = ps.findIndex((p) => p.code === current);
    return { at, total: ps.length, prev: at > 0 ? ps[at - 1] : null, next: at >= 0 && at < ps.length - 1 ? ps[at + 1] : null };
  })();
  useEffect(() => {
    if (view !== "page") return undefined;
    const k = (e) => {
      if (!(e.altKey && (e.metaKey || e.ctrlKey)) || (e.key !== "ArrowLeft" && e.key !== "ArrowRight")) return;
      const to = e.key === "ArrowLeft" ? pager.prev : pager.next;
      if (to) { e.preventDefault(); openPageNow.current(to.code); }
    };
    document.addEventListener("keydown", k);
    return () => document.removeEventListener("keydown", k);
  }, [view, pager.prev?.code, pager.next?.code]);
  const crumbs = (() => {
    if (view !== "page" || !current || !book) return null;
    const ps = book.pages, j = ps.findIndex((p) => p.code === current);
    if (j < 0) return null;
    const out = [ps[j]];
    for (let k = j - 1, d = ps[j].indent; k >= 0 && d > 0; k--) if (ps[k].indent < d) { out.unshift(ps[k]); d = ps[k].indent; }
    return out;
  })();
  const reviewedCount = (book?.pages ?? []).filter((p) => rvOf(p.code) === "checked").length;
  const changedCount = (book?.pages ?? []).filter((p) => rvOf(p.code) === "changed").length;
  /** Continue the review: the preview in review mode at the first page not reviewed (or changed since), from the open one on. */
  const resumeReview = () => {
    const ps = book?.pages ?? [], from = Math.max(0, ps.findIndex((p) => p.code === current));
    const next = [...ps.slice(from), ...ps.slice(0, from)].find((p) => rvOf(p.code) !== "checked");
    try { localStorage.setItem("bkstudio.readMode", "review"); } catch { /* per viewer */ }
    setReading({ start: next?.code ?? null, n: Date.now() });
  };
  const filterText = treeFilter.trim().toLowerCase();
  const shownPages = (book?.pages ?? []).map((p, j) => [p, j]).filter(([p]) => !filterText || (lsiText(p.name, lang) || p.code).toLowerCase().includes(filterText));
  const tree = (
    <>
      <div className="cs-tree-head">
        <span className="ct-head">{t("Struktura knihy", "Book structure")}</span>
        {pulled && rights.edit && <button type="button" className="icon" title={t("Přidat stránku za vybranou", "Add a page after the selected one")} onClick={async () => { const r = await mutate("addPage", { after: current, lang }); if (r) { setCurrent(r.result); setView("page"); } }}><Ico name="plus" /></button>}
        <button type="button" className={`icon cs-pin${treePinned && !wide ? " on" : ""}`} title={treePinned ? t("Odepnout: schovat k okraji, vyjede po najetí myší", "Unpin: hide at the edge, slides out on hover") : t("Připnout vedle obsahu", "Pin next to the content")} aria-pressed={treePinned} onClick={() => { if (wide) { setWide(false); setTreePinned(true); } else setTreePinned(!treePinned); setPeek(false); }}>
          <svg className="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 4h6l-1 6 3 3v2H7v-2l3-3z" /><line x1="12" y1="15" x2="12" y2="21" /></svg>
        </button>
      </div>
      <div id="course-tree" role="tree">
        {pulled && <label className="cs-find"><Ico name="search" /><input ref={findRef} type="search" value={treeFilter} placeholder={t("Hledat v knize (⌘F)", "Search the book (⌘F)")} aria-label={t("Hledat stránku", "Search a page")} spellCheck={false} autoComplete="off" onChange={(e) => setTreeFilter(e.target.value)} onKeyDown={(e) => { if (e.key === "Escape") { if (treeFilter) { e.stopPropagation(); setTreeFilter(""); } else e.currentTarget.blur(); } }} />{filterText && <span className="cs-find-n mute">{shownPages.length}</span>}</label>}
        {pulled && rights.edit && <button type="button" className={`ct-row${view === "rules" ? " on" : ""}`} onClick={() => { setView("rules"); if (!docked) setPeek(false); }}><span className="ct-tw"><Ico name="book" /></span><span className="ct-label">{t("Pravidla knihy", "Book rules")}</span></button>}
        {pulled && rights.review && (
          <button type="button" className="ct-row ct-resume" title={t("Otevřít náhled v režimu Revidovat u další nezrevidované stránky", "Open the preview in Review mode at the next page not reviewed")} onClick={resumeReview}>
            <span className="ct-tw"><Ico name="eye" /></span>
            <span className="ct-label">{reviewedCount === 0 ? t("Začít revizi", "Start review") : reviewedCount === book.pages.length ? t("Revize hotová", "Review done") : t("Pokračovat v revizi", "Continue review")}</span>
            <span className="ct-rvbar" aria-hidden="true"><i style={{ width: `${book.pages.length ? (100 * reviewedCount) / book.pages.length : 0}%` }} /></span>
            <span className="ct-n" title={changedCount ? t(`Zrevidováno ${reviewedCount} z ${book.pages.length}, ${changedCount} změněno po revizi`, `Reviewed ${reviewedCount} of ${book.pages.length}, ${changedCount} changed after review`) : undefined}>{changedCount > 0 && <b className="ct-rvw">⚠</b>}{reviewedCount}/{book.pages.length}</span>
          </button>
        )}
        {!book ? <p className="mute" style={{ padding: "4px 10px" }}>{t("Načítám…", "Loading…")}</p> : !pulled ? <p className="mute" style={{ padding: "4px 10px" }}>{t("Strom se zobrazí po stažení knihy.", "The tree appears once the book is downloaded.")}</p> : shownPages.map(([p, j]) => (
          <button key={p.code} type="button" role="treeitem" aria-selected={sel.has(p.code)} draggable
            className={`ct-row${p.code === current && view === "page" ? " on" : ""}${sel.has(p.code) && sel.size > 1 ? " sel" : ""}${p.visible ? "" : " mute"}${drag?.code === p.code ? " dragging" : ""}`} style={{ paddingLeft: 10 + (filterText ? 0 : p.indent * 14) }}
            title={`${p.code} · ${stateLabel(p.state)}${p.visible ? "" : t(" · skrytá", " · hidden")}`}
            onClick={(e) => { pick(p.code, j, e); setView("page"); if (!docked && !(e.metaKey || e.ctrlKey || e.shiftKey)) setPeek(false); }}
            onContextMenu={(e) => { e.preventDefault(); if (!rights.edit) return; const codes = sel.has(p.code) ? [...sel] : [p.code]; if (!sel.has(p.code)) setSel(new Set([p.code])); setMenu({ x: e.clientX, y: e.clientY, key: p.code, codes, state: p.state, name: codes.length > 1 ? t(`${codes.length} stránek`, `${codes.length} pages`) : lsiText(p.name, lang), count: codes.length > 1 ? codes.length : 0 }); }}
            onDragStart={(e) => {
              // into the chat always (the agent gets the page); within the tree a move, for an editor and an unfiltered tree
              const move = rights.edit && !filterText;
              e.dataTransfer.effectAllowed = move ? "move" : "copy";
              e.dataTransfer.setData("text/plain", p.code);
              setDragItem(e, { kind: "page", page: p.code, name: lsiText(p.name, lang) || p.code });
              if (move) setDrag({ code: p.code, from: j, x: e.clientX });
            }}
            onDragEnd={() => { setDrag(null); setDrop(null); }}
            onDragOver={(e) => { if (!drag) return; const d = dropAt(e, j); if (d) { e.preventDefault(); setDrop(d); } else setDrop(null); }}
            onDrop={(e) => { e.preventDefault(); const d = drop; setDrag(null); setDrop(null); if (d) mutate("movePage", drag.code, { index: d.index, indent: d.indent }); }}
            onKeyDown={(e) => { if (rights.edit && e.altKey && (e.key === "ArrowRight" || e.key === "ArrowLeft")) { e.preventDefault(); mutate("indentPage", p.code, e.key === "ArrowRight" ? 1 : -1); } }}>
            {drop?.row === j && <span className={`ct-drop ${drop.after ? "after" : "before"}`} style={{ left: 10 + drop.indent * 14 }} />}
            <StateDot state={p.state} />
            <span className="ct-label">{lsiText(p.name, lang) || p.code}</span>
            {!p.visible && <Ico name="hidden" />}
            {Object.keys(notes).some((k) => k === `page/${p.code}` || k.startsWith(`section/${p.code}/`)) && <span className="ct-note" title="" data-hint={t("Má komentář pro agenta (pošle se s příští zprávou)", "Has a comment for the agent (sent with the next message)")}><Ico name="comment" /></span>}
            {cons?.pages?.[p.code] && <span className="ct-cons" title="" data-hint={t(`Nejednotné se zbytkem knihy: ${pageIssueText(cons.pages[p.code])}. Kliknutím otevřete Revize → Konzistence, kde je oprava.`, `Inconsistent with the rest of the book: ${pageIssueText(cons.pages[p.code])}. Click to open Review → Consistency with the fix.`)} onClick={(e) => { e.stopPropagation(); setReading(null); setView("review"); setReviewMode({ mode: "consistency", n: Date.now() }); }}><Ico name="layers" /></span>}
            {rvOf(p.code) === "checked" && <span className="ct-reviewed" title="" data-hint={t("Zrevidováno", "Reviewed")}><Ico name="check" /></span>}
            {rvOf(p.code) === "changed" && <span className="ct-rv changed" title="" data-hint={t("Změněno po revizi: projděte znovu", "Changed after review: check again")}>⚠</span>}
            {openByPage[p.code] ? <span className="ct-ann" title="" data-hint={t(`Otevřené komentáře: ${openByPage[p.code]}`, `Open comments: ${openByPage[p.code]}`)}>{openByPage[p.code]}</span> : <span className="ct-n">{p.sections}</span>}
          </button>
        ))}
      </div>
      {rights.edit && selected.length > 1 && (
        <div className="ct-selbar" role="toolbar" aria-label={t("Vybrané stránky", "Selected pages")}>
          <span>{t(`${selected.length} stránek`, `${selected.length} pages`)}</span>
          <span className="grow" />
          <button type="button" className="link" title={t("Stav vybraných stránek", "State of the selected pages")} onClick={(e) => { const r = e.currentTarget.getBoundingClientRect(); setMenu({ x: r.left, y: r.top - 8, key: selected[0], codes: selected, state: pageOf[selected[0]].state, name: t(`${selected.length} stránek`, `${selected.length} pages`), count: selected.length }); }}>{t("Stav…", "State…")}</button>
          <button type="button" className="link" onClick={() => mutate("setVisible", selected, false)}>{t("Skrýt", "Hide")}</button>
          <button type="button" className="link" onClick={() => mutate("setVisible", selected, true)}>{t("Zobrazit", "Show")}</button>
          <button type="button" className="icon" title={t("Zrušit výběr", "Clear the selection")} onClick={() => setSel(new Set(current ? [current] : []))}><Ico name="cross" /></button>
        </div>
      )}
    </>
  );
  const openPage = (c) => { if (pageOf[c]) { setCurrent(c); setView("page"); } };
  // a page over the whole width: ← → go to the previous and the next page of the book (not while typing or in a dialog)
  useEffect(() => {
    if (!wide || view !== "page") return;
    const k = (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey || e.shiftKey || (e.key !== "ArrowLeft" && e.key !== "ArrowRight")) return;
      if (e.target.closest?.("input,textarea,select,[contenteditable],[role=textbox]") || document.querySelector("[aria-modal=true]")) return;
      const ps = book?.pages ?? [], i = ps.findIndex((p) => p.code === current), next = ps[i + (e.key === "ArrowRight" ? 1 : -1)];
      if (!next) return;
      e.preventDefault(); setCurrent(next.code);
    };
    document.addEventListener("keydown", k);
    return () => document.removeEventListener("keydown", k);
  }, [wide, view, current, book]);
  // the same function for the context of the components (a table of contents, a link to a page), so the context does not change
  const openPageNow = useRef(openPage); openPageNow.current = openPage;
  const openPageRef = useCallback((c) => openPageNow.current(c), []);
  const ask = hasAgent && rights.agent ? (text) => { planHandle?.close(); openChat(); setSendReq({ n: Date.now(), text }); } : null;
  const content = () => {
    if (!book) return <div className="cs-loading" role="status"><span className="cs-spin" aria-hidden="true" /><span>{t("Otevírám knihu…", "Opening the book…")}</span></div>;
    if (!pulled && view !== "sources") return <div className="cv-card">{t("Kniha zatím není stažená. Přihlaste se do Plus4U a stáhněte ji tlačítkem „Stáhnout knihu“. Uloží se do počítače a můžete s ní pracovat offline.", "The book isn’t downloaded yet. Sign in to Plus4U and download it with the “Download book” button. It’s saved to your computer and you can work with it offline.")}</div>;
    switch (view) {
      case "overview": return <BookOverview dir={dir} book={book} lang={lang} ann={ann} reviewOf={rvOf} onOpenPage={openPage} onOpenView={setView} />;
      case "structure": return <BookStructureView book={book} lang={lang} mutate={rights.edit ? mutate : null} onOpenPage={openPage} issues={cons?.pages ?? null} />;
      case "about": return <div className="graphics-view"><BookAbout book={book} lang={lang} mutate={rights.edit ? mutate : null} /></div>;
      case "graphics": return <BookGraphics dir={dir} book={book} lang={lang} page={current} onOpenPage={openPage} onAsk={ask} onLookFromBooks={hasAgent && rights.agent ? () => { setReading(null); setRulesScope({ scope: null, look: true, n: Date.now() }); setView("rules"); } : null} canPublish={rights.publish} mutate={rights.edit ? mutate : null} />;
      case "states": return <BookStates book={book} lang={lang} onSetState={async (codes, state) => Boolean(await mutate("setStates", codes, state))} onOpenPage={openPage} />;
      case "history": return <BookHistory dir={dir} lang={lang} onOpenPage={openPage} onChanged={() => { load(); setRev((x) => x + 1); }} />;
      case "rules": return <RulesDialog embedded key={`rules:${dir}:${rulesScope.n}`} dir={dir} scope={rulesScope.scope} startLook={rulesScope.look} bookName={name} onImport={hasAgent && rights.agent ? ({ id, title, scope, kind, looks }) => {
        planHandle?.close(); openChat();
        if (kind === "look" && looks?.length > 1) return setSendReq({ n: Date.now(), plan: false, rulesOnly: true, newChat: true, display: scope === "global" ? t(`Vytvoř pravidla vzhledu pro všechny knihy podle společného stylu knih ${looks.map((l) => `„${l.title}“`).join(", ")}.`, `Create rules of the look for all books from the common style of the books ${looks.map((l) => `“${l.title}”`).join(", ")}.`) : t(`Vytvoř pravidla vzhledu knihy podle společného stylu knih ${looks.map((l) => `„${l.title}“`).join(", ")}.`, `Create rules of the look of the book from the common style of the books ${looks.map((l) => `“${l.title}”`).join(", ")}.`), text: looksMessage(looks, scope) });
        if (kind === "look") return setSendReq({ n: Date.now(), plan: false, rulesOnly: true, newChat: true, display: scope === "global" ? t(`Vytvoř pravidla vzhledu pro všechny knihy podle knihy „${title}“.`, `Create rules of the look for all books from the book “${title}”.`) : t(`Vytvoř pravidla vzhledu knihy podle knihy „${title}“.`, `Create rules of the look of the book from the book “${title}”.`), text: lookMessage(id, title, scope) });
        setSendReq({ n: Date.now(), plan: false, rulesOnly: true, newChat: true, display: scope === "global" ? t(`Vytvoř pravidla pro všechny knihy z příručky „${title}“.`, `Create rules for all books from the guide “${title}”.`) : t(`Vytvoř pravidla knihy z příručky „${title}“.`, `Create book rules from the guide “${title}”.`), text: guideMessage(id, title, scope) });
      } : undefined} />;
      case "translation": return <TranslationPanel dir={dir} signedIn={Boolean(account?.signedIn)} mutate={mutate} onTranslate={hasAgent && rights.agent ? translate : null} onOpenPage={openPage} />;
      case "publish": return <PublishPanel key={`pub:${dir}`} dir={dir} lang={lang} onOpenPage={openPage} shareCard={<><HandOverCard dir={dir} revision={`${rev}:${changes}`} /><ShareCard dir={dir} revision={`${rev}:${ann.items.length}`} onChanged={() => ann.reload()} /></>} onDone={(r) => { load(); setRev((x) => x + 1); if (r.remap && current && r.remap[current]) setCurrent(r.remap[current]); }} />;
      case "review": return <><ReviewPanel modeRequest={reviewMode} consistency={{ dir, lang, rep: cons, nameOf: Object.fromEntries((book?.pages ?? []).map((p) => [p.code, lsiText(p.name, lang) || p.code])), onAsk: hasAgent && rights.agent ? ask : null, canEdit: Boolean(rights.edit) }} factsCard={<FactsCard dir={dir} lang={lang} nameOf={Object.fromEntries((book?.pages ?? []).map((p) => [p.code, lsiText(p.name, lang) || p.code]))} onOpen={(c) => openPage(c)} onRecord={hasAgent && rights.agent ? recordFacts : null} onFix={hasAgent && rights.agent ? fixFacts : null} />} ann={ann} states={pageStates} onAskAll={askAll} shareCard={<>{account?.signedIn && <ShareCard dir={dir} revision={`${rev}:${ann.items.length}`} onChanged={() => ann.reload()} />}<CommentsToBook dir={dir} signedIn={Boolean(account?.signedIn)} /></>} pages={book?.pages ?? []} lang={lang} onBookReview={hasAgent && rights.agent ? bookReview : null} onBookCitationCheck={hasAgent && rights.agent ? bookCitationCheck : null} onBookFactCheck={hasAgent && rights.agent ? () => factCheck(bookPages()) : null} onBookPersonaCheck={hasAgent && rights.agent ? (id) => personaCheck(bookPages(), id) : null} personas={personas} onPersonas={savePersonas} onOpen={(c, id) => { const a = id && ann.items.find((x) => x.id === id); if (a?.anchor && a.lang && a.lang !== lang && languages.includes(a.lang)) pickLang(a.lang); openPage(c); if (id) setFocus({ id, n: Date.now() }); }} /></>;
      case "sources": return <SourcesPanel dir={dir} pages={book?.pages ?? []} lang={lang} onOpenPage={openPage} page={current} onAsk={ask} />;
      default: return current && pageOf[current] ? <PageView key={`${current}:${rev}`} dir={dir} code={current} lang={lang} book={book} mutate={mutate} review={rights.review ? review : null} readOnly={!rights.edit} onUnpublish={rights.publish ? setUnpub : null} /> : null;
    }
  };

  // a reader only reads: the preview over the whole window, closing it goes back to the books
  if (rights.readOnly) return book ? <BookRefsProvider dir={dir} book={book} lang={lang} openPage={openPageRef}><BookReader dir={dir} book={book} lang={lang} languages={languages} onLang={pickLang} start={null} review={null} onClose={onBack} onEdit={null} /></BookRefsProvider> : <div className="cs-loading" role="status"><span className="cs-spin" aria-hidden="true" /><span>{t("Otevírám knihu…", "Opening the book…")}</span></div>;

  return (
    <BookRefsProvider dir={dir} book={book} lang={lang} openPage={openPageRef}>
    <div id="dash" className={`cs${withChat ? " with-chat" : ""}${docked ? " with-tree" : ""}`}>
      {reading && <BookReader key={reading.n ?? 0} dir={dir} book={book} lang={lang} languages={languages} onLang={pickLang} start={reading.start} review={rights.review ? review : null} onClose={(c) => { setReading(null); if (c && pageOf[c]) setCurrent(c); }} onEdit={rights.edit ? (c) => { setReading(null); openPage(c); } : null} />}
      {withChat && <ChatPanel profile={bookChatProfile} onPlan={setPlanHandle} onPlansChanged={refreshPlans} openPlanRequest={planReq} plansRequest={plansReq} sendRequest={sendReq} dir={dir} context={context} lang={lang} onClose={() => setChatOpen(false)} onOpenSources={() => { planHandle?.close(); setView("sources"); }} onOpenHistory={() => { planHandle?.close(); setView("history"); }} />}
      <section id="dash-pane">
        <header id="dash-top" className="drag">
          <span className="grow" />
          <div className="dash-tools">
            <div id="projpick" className="tbgroup" role="group" aria-label={t("Kniha", "Book")}>
              <button id="projbtn" type="button" aria-haspopup="menu" aria-expanded={Boolean(projMenu)} title={t(`Kniha: ${name}`, `Book: ${name}`)} onClick={toggleProj}>
                {logo ? <span className={`proj-logo bk-proj-logo${logoIco ? " is-icon" : ""}`} style={{ backgroundImage: `url("${logoIco ?? logo}")` }} aria-hidden="true" /> : <Ico name="book" />}<span id="projname">{name}</span><svg className="zcar" viewBox="0 0 10 6" aria-hidden="true"><path d="M1 1l4 4 4-4" /></svg>
              </button>
              {projMenu && (
                <div id="projmenu" role="menu" aria-label={t("Kniha", "Book")}>
                  <div className="pm-course">
                    {logo ? <span className={`pm-av pm-logo${logoIco ? " is-icon" : ""}`} style={{ backgroundImage: `url("${logoIco ?? logo}")` }} aria-hidden="true" /> : <span className="pm-av" aria-hidden="true">{(name || "?").trim()[0]?.toUpperCase()}</span>}
                    <span className="pm-cn"><b title={name}>{name}</b><small>{pulled ? t(`staženo ${formatTs(book?.remote?.pulledAt)}`, `downloaded ${formatTs(book?.remote?.pulledAt)}`) : t("zatím nestaženo", "not downloaded yet")}{changes ? t(` · ${changes} změn`, ` · ${changes} changes`) : ""} · {ROLE_LABEL[rights.role] ?? ""}</small></span>
                  </div>
                  <div className="pm-grp">
                    {rights.edit && <button type="button" role="menuitem" onClick={bookDo(() => setView("rules"))}><Ico name="book" /><span>{t("Pravidla knihy", "Book rules")}</span></button>}
                    <button type="button" role="menuitem" onClick={bookDo(() => setView("sources"))}><Ico name="layers" /><span>{t("Studijní materiály", "Study materials")}</span>{srcCount ? <b className="pm-n">{srcCount}</b> : srcCount === 0 ? <small>{t("žádné", "none")}</small> : null}</button>
                    {rights.edit && <button type="button" role="menuitem" onClick={bookDo(() => setView("history"))}><Ico name="history" /><span>{t("Historie změn", "Change history")}</span></button>}
                  </div>
                  <div className="pm-grp">
                    <div className="pm-h">uuBookKit</div>
                    <button type="button" role="menuitem" disabled={Boolean(pulling) || !account?.signedIn} onClick={bookDo(pull)}><Ico name="cloudDown" /><span>{pulled ? t("Stáhnout znovu", "Download again") : t("Stáhnout knihu", "Download book")}</span><kbd>⇧⌘R</kbd></button>
                    {book?.project?.book?.url && <button type="button" role="menuitem" onClick={bookDo(() => call("help:openUrl", book.project.book.url).catch(() => {}))}><Ico name="open" /><span>{t("Otevřít v uuBookKit", "Open in uuBookKit")}</span></button>}
                  </div>
                  <div className="pm-grp">
                    <div className="pm-h">{t("Přepnout knihu", "Switch book")}</div>
                    {projMenu.filter((p) => p.dir !== dir).map((p) => <button key={p.dir} type="button" role="menuitem" onClick={() => { setProjMenu(null); onOpenProject?.(p); }}><span className="pm-av sm" aria-hidden="true">{(lsiText(p.bookName) || p.name || "?").trim()[0]?.toUpperCase()}</span><span>{lsiText(p.bookName) || p.name}</span></button>)}
                    {projMenu.length <= 1 && <p className="pm-none">{t("Jinou knihu zatím nemáte propojenou.", "You have no other book linked yet.")}</p>}
                  </div>
                  <div className="pm-grp pm-foot">
                    <button type="button" role="menuitem" onClick={() => { setProjMenu(null); onBack(); }}><Ico name="grid" /><span>{t("Všechny knihy", "All books")}</span><kbd>⇧⌘D</kbd></button>
                    <button type="button" role="menuitem" onClick={() => { setProjMenu(null); onNewProject?.(); }}><Ico name="plus" /><span>{t("Přidat knihu", "Add a book")}</span></button>
                  </div>
                </div>
              )}
            </div>
            {waiting && !planHandle && rights.agent && (
              <button id="planwait" type="button" title={t(`Agent navrhl plán a čeká na vaše schválení: ${waiting.title}`, `The agent proposed a plan and is waiting for your approval: ${waiting.title}`)} onClick={() => { openChat(); setPlanReq({ chatId: waiting.chatId, index: waiting.index, n: Date.now() }); }}>
                <svg className="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3h9l4 4v14H6z" /><path d="M14 3v5h5" /><path d="M9 13h7M9 17h5" /></svg><span>{t("Plán ke schválení", "Plan to approve")}</span>
              </button>
            )}
            <div id="projsw" className="tbgroup" role="group" aria-label={t("Kniha", "Book")}>
              {!withChat && agentsNow && pulled && rights.agent && <button type="button" disabled={!hasAgent} title={hasAgent ? t("Zobrazit agenta (⇧⌘L)", "Show agent (⇧⌘L)") : t("Agent není k dispozici: nainstalujte a přihlaste Claude Code nebo Codex (Nastavení…)", "No agent available: install and sign in to Claude Code or Codex (Settings…)")} onClick={() => openChat()}><svg className="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" /></svg><span>Agent</span></button>}
              {pulled && <button id="previewbtn" type="button" className={reading ? "on" : ""} aria-pressed={Boolean(reading)} title={t("Náhled a revize: kniha očima čtenáře, projít stránky, označit a okomentovat (⌥⌘V)", "Preview and review: the book as a reader sees it, go through pages, mark and comment (⌥⌘V)")} onClick={() => (reading ? setReading(null) : setReading({ start: view === "page" ? current : null, n: Date.now() }))}><Ico name="eye" /><span>{t("Náhled", "Preview")}</span></button>}
              {pulled && <button id="syncbtn" type="button" className={pulling ? "spin" : ""} disabled={Boolean(pulling) || !account?.signedIn} title={account?.signedIn ? t(`Stáhnout aktuální stav z uuBookKit (⇧⌘R) · staženo ${formatTs(book.remote.pulledAt)}`, `Download the current state from uuBookKit (⇧⌘R) · downloaded ${formatTs(book.remote.pulledAt)}`) : t("Pro stažení se přihlaste do Plus4U", "Sign in to Plus4U to download")} onClick={pull}><Ico name={pulling ? "sync" : "cloudDown"} /><span>{t("Stáhnout", "Download")}</span></button>}
              {!book ? null : pulled
                ? rights.publish && <button type="button" className={`pubbtn${changes ? " has" : ""}${view === "publish" ? " cur" : ""}`} aria-current={view === "publish" ? "page" : undefined} disabled={Boolean(pulling)} title={account?.signedIn ? t("Zkontrolovat a publikovat změny do uuBookKit (⇧⌘P)", "Review and publish changes to uuBookKit (⇧⌘P)") : t("Pro publikaci se přihlaste do Plus4U", "Sign in to Plus4U to publish")} onClick={() => { planHandle?.close(); setView("publish"); }}><Ico name="cloudUp" /><span>{t("Publikovat", "Publish")}</span>{changes ? <span className="pubcount">{changes}</span> : null}</button>
                : <button type="button" className="pubbtn has" disabled={Boolean(pulling) || !account?.signedIn} title={account?.signedIn ? t("Načíst aktuální stav knihy z uuBookKit", "Load the current state of the book from uuBookKit") : t("Nejdřív se přihlaste do Plus4U", "Sign in to Plus4U first")} onClick={pull}><Ico name={pulling ? "sync" : "cloudDown"} /><span>{t("Stáhnout knihu", "Download book")}</span></button>}
            </div>
            <div id="acctgrp"><AccountButton account={account} onChange={onAccountChange} /></div>
          </div>
        </header>
        <div id="updates"><UpdateStrips /></div>
        <div className="cs-body">
          {planHandle && <PlanCanvas handle={planHandle} model={bookPlanModel} />}
          {!docked && book && (
            // folded: a rail on the left edge; hovering or clicking it slides the structure out over the content
            <nav className={`cs-rail${peek ? " on" : ""}`} aria-label={t("Kniha", "Book")}>
              {rights.edit && <button type="button" className={view === "rules" ? "cur" : ""} title={t("Pravidla knihy", "Book rules")} aria-label={t("Pravidla knihy", "Book rules")} onClick={() => { setPeek(false); setView("rules"); }}><Ico name="book" /></button>}
              <span className="cs-rail-sep" />
              <button type="button" className={peek ? "cur" : ""} title={t("Struktura knihy (najeďte myší nebo klikněte)", "Book structure (hover or click)")} aria-label={t("Struktura knihy", "Book structure")} aria-expanded={peek}
                onMouseEnter={() => { clearTimeout(peekTimer.current); peekTimer.current = setTimeout(() => setPeek(true), 150); }} onMouseLeave={() => hidePeek(500)} onClick={() => (peek ? setPeek(false) : showPeek())}>
                <svg className="ico" viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3" width="6" height="5" rx="1" /><rect x="11" y="10" width="10" height="4" rx="1" /><rect x="11" y="17" width="10" height="4" rx="1" /><path d="M6 8v11h5M6 12h5" /></svg>
              </button>
              {pulled && rights.edit && <button type="button" title={t("Přidat stránku", "Add a page")} aria-label={t("Přidat stránku", "Add a page")} onClick={async () => { setPeek(false); const r = await mutate("addPage", { after: current, lang }); if (r) { setCurrent(r.result); setView("page"); } }}><Ico name="plus" /></button>}
            </nav>
          )}
          {book && <aside className={`cs-tree${docked ? "" : ` drawer${peek ? " open" : ""}`}`} aria-label={t("Struktura knihy", "Book structure")} onMouseEnter={docked ? undefined : showPeek} onMouseLeave={docked ? undefined : () => hidePeek()}>{tree}</aside>}
          <div id="dash-scroll"><div className="cv-main">
            {book && (
              <div className="cv-sub cv-row"><span className="grow">
                {pulled ? <button type="button" className="link" disabled={Boolean(pulling) || !account?.signedIn} onClick={pull} title={t("Stáhnout znovu (⇧⌘R)", "Download again (⇧⌘R)")}>{t(`staženo ${formatTs(book.remote.pulledAt)}`, `downloaded ${formatTs(book.remote.pulledAt)}`)}</button> : t("zatím nestaženo", "not downloaded yet")}
                {book.project?.book?.url && <> · <a className="link" href={book.project.book.url} target="_blank" rel="noreferrer">{t("otevřít v uuBookKit ↗", "open in uuBookKit ↗")}</a></>}
                {changes > 0 && rights.edit && <> · <button type="button" className="link" onClick={() => setView("publish")}>{t(`lokální změny: ${changes}`, `local changes: ${changes}`)}</button></>}
                {rights.role !== "author" && rights.role !== "unknown" && <> · <span className="warn-t">{ROLE_LABEL[rights.role]}</span></>}
              </span>
              {languages.length > 1 && (
                <span className="ef-seg" role="radiogroup" aria-label={t("Jazyk úprav", "Editing language")} title={t("Jazyk, ve kterém upravujete texty", "The language in which you edit texts")}>
                  {languages.map((l) => <button key={l} type="button" role="radio" aria-checked={lang === l} onClick={() => pickLang(l)}>{l}</button>)}
                </span>
              )}
              </div>
            )}
            {pulling && <div className="cv-progress"><span className="st run" />{STEP[pulling.step] ?? pulling.step}{pulling.total ? ` ${pulling.done}/${pulling.total}` : ""}…</div>}
            {book && <div className={`bk-head${crumbs ? " bk-head-page" : ""}`} ref={headRef}><div className="cv-tabsbar"><div className="cv-tabs" role="tablist" aria-label={t("Pohledy na knihu", "Views of the book")}>
              {views.map(([id, label, badge]) => <button key={id} type="button" role="tab" aria-selected={view === id} className={view === id ? "on" : ""} onClick={() => setView(id)}>{label}{badge && <span className={`cv-tab-n${badge.warn ? " warn" : ""}`} title={badge.title}>{badge.n}</span>}</button>)}
            </div></div>
            {crumbs && (
              <nav className="cv-crumbs" aria-label={t("Kde jste", "Where you are")}>
                {crumbs.length > 1 ? <ol>
                  {crumbs.map((c, i) => <li key={c.code}>{i < crumbs.length - 1 ? <button type="button" onClick={() => openPage(c.code)}>{lsiText(c.name, lang) || c.code}</button> : <b aria-current="page">{lsiText(c.name, lang) || c.code}</b>}</li>)}
                </ol> : <span className="grow" />}
                <span className="bk-pager" role="group" aria-label={t("Stránky knihy", "Pages of the book")}>
                  <button type="button" className="bk-pager-btn" disabled={!pager.prev} onClick={() => pager.prev && openPage(pager.prev.code)} title={pager.prev ? t(`Předchozí stránka: ${lsiText(pager.prev.name, lang) || pager.prev.code} (⌥⌘←)`, `Previous page: ${lsiText(pager.prev.name, lang) || pager.prev.code} (⌥⌘←)`) : t("První stránka knihy", "The first page of the book")} aria-label={t("Předchozí stránka", "Previous page")}><Ico name="back" /></button>
                  <span className="bk-pager-pos mute">{pager.at + 1} / {pager.total}</span>
                  <button type="button" className="bk-pager-btn bk-pager-next" disabled={!pager.next} onClick={() => pager.next && openPage(pager.next.code)} title={pager.next ? t(`Další stránka: ${lsiText(pager.next.name, lang) || pager.next.code} (⌥⌘→)`, `Next page: ${lsiText(pager.next.name, lang) || pager.next.code} (⌥⌘→)`) : t("Poslední stránka knihy", "The last page of the book")} aria-label={t("Další stránka", "Next page")}><Ico name="chevR" /></button>
                </span>
              </nav>
            )}</div>}
            {pulled && <TakeOffer key={`take:${dir}:${book?.remote?.pulledAt ?? ""}`} dir={dir} signedIn={Boolean(account?.signedIn)} pulled={pulled} onTaken={() => { load(); setRev((x) => x + 1); }} />}
            {pulled && <ShareOffer key={`${dir}:${book?.remote?.pulledAt ?? ""}`} dir={dir} signedIn={Boolean(account?.signedIn)} pulled={pulled} />}
            {content()}
          </div></div>
        </div>
      </section>
      {unpub && (() => {
        // the page and its published subpages (the next pages with a bigger indent)
        const pages = book?.pages ?? [], at = pages.findIndex((p) => p.code === unpub), ind = pages[at]?.indent ?? 0, sub = [];
        for (let i = at + 1; i < pages.length && (pages[i].indent ?? 0) > ind; i++) if (!String(pages[i].code).startsWith("local:")) sub.push(pages[i]);
        const name = lsiText(pages[at]?.name, lang) || unpub;
        const go = async () => {
          const code = unpub; setUnpub(null);
          try {
            const r = await call("publish:unpublish", dir, [code]);
            const mine = r.done.find((d) => d.code === code);
            if (mine) setCurrent(mine.local);
            if (r.failed.length) toast(t(`Publikaci se nepodařilo zrušit u ${r.failed.length} stránek: ${r.failed[0].error?.message ?? ""}`, `${r.failed.length} pages could not be unpublished: ${r.failed[0].error?.message ?? ""}`), { err: true });
            else toast(t(`Publikace zrušena: ${r.done.length} stránek je v koši uuBookKit, tady zůstávají jako nepublikované.`, `Unpublished: ${r.done.length} pages are in the trash of uuBookKit and stay here unpublished.`));
          } catch (e) { toast(e.message, { err: true }); }
        };
        return <Confirm title={t(`Zrušit publikaci stránky „${name}“?`, `Unpublish the page "${name}"?`)} okText={t("Zrušit publikaci", "Unpublish")} danger onCancel={() => setUnpub(null)} onOk={go}
          detail={t(`Stránka${sub.length ? ` a ${sub.length} podstránek` : ""} půjde v uuBookKit do koše (obnovit jde tam z koše). Tady zůstane i s textem, perexem a místem v knize jako nepublikovaná; další publikace ji vytvoří znovu.`, `The page${sub.length ? ` and ${sub.length} subpages` : ""} go to the trash of uuBookKit (restorable there). Here it stays with its text, perex and place as unpublished; the next publish creates it again.`)} />;
      })()}
      {menu && <StateMenu at={menu} onClose={() => setMenu(null)} onPick={(state) => { setMenu(null); mutate("setStates", menu.codes ?? [menu.key], state); }} />}
    </div>
    </BookRefsProvider>
  );
}

/** What the agent gets when the author learns rules from a guide (RULES MODE: it reads and proposes, the app records the picked ones). */
const lookMessage = (id, title, scope) => t(
  `Projdi vzhled vzorové knihy „${title}“ (vzorek ${id}: nejdřív look_get, pak look_page pro dvě až tři stránky každého druhu) a navrhni z něj pravidla vzhledu a formátování se scope '${scope}' (blok course-rules, oddíl „Vzhled“): které komponenty uu5 a s jakým nastavením se používají pro který obsah, jak je postavená stránka a sekce, co kniha nepoužívá. Každou komponentu a vlastnost, kterou v pravidle uvedeš, ověř v katalogu komponent (brickSearch, brickDefinitionGet). Nic nezapisuj ani neměň; pravidla zapíše aplikace podle mého výběru.`,
  `Go through the look of the sample book “${title}” (sample ${id}: look_get first, then look_page for two or three pages of each kind) and propose rules of the look and formatting from it with scope '${scope}' (a course-rules block, section “Appearance”): which uu5 components with which settings are used for which content, how a page and a section are built, what the book does not use. Check every component and prop you name in a rule in the component catalogue (brickSearch, brickDefinitionGet). Do not record or change anything; the app records the rules I pick.`,
);

/** Several sample books: only the style they share becomes rules, the differences go to the author to decide. */
const looksMessage = (looks, scope) => {
  const list = looks.map((l) => `„${l.title}“ (${l.id})`).join(", "), listEn = looks.map((l) => `“${l.title}” (${l.id})`).join(", ");
  return t(
    `Projdi vzhled ${looks.length} vzorových knih: ${list}. U každé nejdřív look_get, pak look_page pro dvě až tři stránky každého druhu. Pak je porovnej a navrhni pravidla vzhledu a formátování se scope '${scope}' (blok course-rules, oddíl „Vzhled“) jen pro to, co mají společné: které komponenty uu5 a s jakým nastavením se používají pro který obsah, jak je postavená stránka a sekce, co knihy nepoužívají. U každého pravidla uveď, v kolika knihách (z ${looks.length}) a na kolika stránkách se to opakuje, a jeden krátký příklad. Co drží jen jedna kniha, nenavrhuj. Kde se knihy liší (jiná komponenta nebo nastavení pro stejný obsah), pravidlo nenavrhuj, ale vypiš to zvlášť jako otázku k rozhodnutí s variantami a knihami, které je používají. Každou komponentu a vlastnost, kterou v pravidle uvedeš, ověř v katalogu komponent (brickSearch, brickDefinitionGet). Nic nezapisuj ani neměň; pravidla zapíše aplikace podle mého výběru.`,
    `Go through the look of ${looks.length} sample books: ${listEn}. For each, look_get first, then look_page for two or three pages of each kind. Then compare them and propose rules of the look and formatting with scope '${scope}' (a course-rules block, section “Appearance”) only for what they have in common: which uu5 components with which settings are used for which content, how a page and a section are built, what the books do not use. With each rule say in how many books (of ${looks.length}) and on how many pages it repeats, and give one short example. Do not propose what only one book keeps to. Where the books differ (another component or setting for the same content), propose no rule: list it separately as a question to decide, with the variants and the books that use them. Check every component and prop you name in a rule in the component catalogue (brickSearch, brickDefinitionGet). Do not record or change anything; the app records the rules I pick.`,
  );
};

const guideMessage = (id, title, scope) => t(
  `Přečti celou příručku „${title}“ (materiál ${id}; nástrojem source_read po částech, dokud nepřečteš vše) a navrhni z ní pravidla pro psaní knih se scope '${scope}' (blok course-rules). Nic nezapisuj ani neměň; pravidla zapíše aplikace podle mého výběru.`,
  `Read the whole guide “${title}” (material ${id}; with source_read, part by part, until you have read all of it) and propose rules for writing books from it with scope '${scope}' (a course-rules block). Do not record or change anything; the app records the rules I pick.`,
);

const ROLE_LABEL = { author: t("autor", "author"), reviewer: t("jen revize (Reviewers)", "review only (Reviewers)"), reader: t("jen čtení", "read only"), none: t("bez oprávnění v knize", "no rights in the book"), unknown: "" };

