// The agent of a book (as agentSession.mjs of uuCourseKit Studio): one Claude or Codex conversation at a time per project, the
// book-studio tools, the chats in .studio/state.json; the changes of one request are one entry of the journal.
import { L } from "@uun/uustudio-core/uiLang";
import path from "node:path";
import os from "node:os";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { ClaudeAgent, CodexAgent, chats as Chats, studioMcpHttp, accessPolicy } from "@uun/uustudio-core";
import { writeJson, STUDIO_DIR } from "@uun/uustudio-core/store";
import { listSources } from "@uun/uustudio-core/sources";
import { readRules, readGlobalRules } from "@uun/uustudio-core/rules";
import { plansFromHistory, countPlan } from "../renderer/src/bookPlan.js";
import { readModel, readProject } from "./bookStore.mjs";
import { createBookTools, writeToolNames, RULE_WRITE_TOOLS, SERVER } from "./bookMcp.mjs";
import { bookAgentPrompt } from "./agentPrompt.mjs";
import { readStyleProfile, readPageSettings } from "./styleProfile.mjs";
import { readFacts } from "./factRegister.mjs";
import { turnFindings, findingsPrompt, findingsNote, addUsage } from "./turnCheck.mjs";

const stateFile = (dir) => path.join(dir, STUDIO_DIR, "state.json");
export const writeState = (dir, s) => writeJson(stateFile(dir), s);
export async function readState(dir) {
  let raw = null;
  try { raw = await readFile(stateFile(dir), "utf8"); } catch { /* new project */ }
  const s = Chats.normalize(raw ? JSON.parse(raw) : {});
  if (JSON.stringify(s) !== (raw ? JSON.stringify(JSON.parse(raw)) : "")) await writeState(dir, s);
  return s;
}
const locks = new Map();
export function updateState(dir, fn) {
  const run = async () => { const st = await readState(dir); const r = await fn(st); await writeState(dir, st); return r; };
  const next = (locks.get(dir) ?? Promise.resolve()).then(run, run);
  locks.set(dir, next.catch(() => {}));
  return next;
}

export const chatPictures = (dir, list) => (Array.isArray(list) ? list : [])
  .filter((rel) => /^\.studio\/attachments\/[\w-]+\.(png|jpg|webp|gif)$/.test(String(rel)))
  .map((rel) => path.join(dir, rel));
export const providerOfModel = (model) => (/^codex(:|$)/.test(String(model ?? "")) ? "codex" : "claude");
const lsi = (v, lang) => (v && typeof v === "object" ? v[lang] || Object.values(v).find(Boolean) || "" : v ?? "");

/** `changes` = createBookChanges (agentMutate writes the agent's changes with the journal of its request). */
/**
 * The uu5 component catalogue (brickSearch, brickDefinitionGet) for Codex: the uubookkit plugin of Codex has no MCP servers, so the
 * app starts the server of the plugin's own launcher (from the marketplace folder, the plugin of Claude Code or of Codex; the first that
 * defines it). → { command, args, env } | null.
 */
export function catalogueServer(home = os.homedir()) {
  const roots = [];
  const sub = (dir) => { try { return readdirSync(dir).sort().reverse(); } catch { return []; } };
  for (const mp of sub(path.join(home, ".skilled-plus4u-mcp", "marketplaces"))) roots.push(path.join(home, ".skilled-plus4u-mcp", "marketplaces", mp, "plugins", "uubookkit"));
  for (const base of [path.join(home, ".claude", "plugins", "cache"), path.join(home, ".codex", "plugins", "cache")]) {
    for (const mp of sub(base)) for (const v of sub(path.join(base, mp, "uubookkit"))) roots.push(path.join(base, mp, "uubookkit", v));
  }
  for (const root of roots) {
    try {
      if (existsSync(path.join(root, "bin", "mcp-launch.mjs")) && readFileSync(path.join(root, "mcp.json"), "utf8").includes('"uuComponentCatalogue"')) {
        return { command: "node", args: [path.join(root, "bin", "mcp-launch.mjs"), "uuComponentCatalogue"], env: {} };
      }
    } catch { /* the next one */ }
  }
  return null;
}

export function createAgentSessions({ emit = () => {}, changes, root, modelLabel = async () => null, makeClaude = (o) => new ClaudeAgent(o), makeCodex = (o) => new CodexAgent(o), startHttp = studioMcpHttp.startBrowserMcpHttp, annotations = null, images = null, appDir = null, templates = null, logoModels = null, styleFromBook = null, lookFromBook = null, pageView = null, pictures = null }) {
  const sessions = new Map(); // dir → { agent, provider, chatId, busy, http }

  async function turnFor(dir, { context, lang, rulesOnly = false, journal, excepted = new Set() }, provider) {
    return async ({ plan, economy }) => {
      const [model, rules, globalRules, sources, project] = await Promise.all([readModel(dir), readRules(dir), readGlobalRules(root ?? path.dirname(dir)), listSources(dir), readProject(dir)]);
      const editingLanguage = lang || model.book?.primaryLanguage || model.book?.languages?.[0] || "cs";
      const instructions = bookAgentPrompt({ bookName: lsi(model.book?.name, editingLanguage) || project?.name, languages: model.book?.languages ?? [], editingLanguage, rules, globalRules, sources, context, plan: plan && !rulesOnly, economy, rulesOnly });
      const tools = createBookTools({
        dir, lang: () => editingLanguage,
        mutate: (op, ...args) => changes.agentMutate(dir, journal, op, ...args),
        onRules: () => emit("rules:changed", { dir }), onSources: () => emit("sources:changed", { dir }), annotations, images,
        appDir, onLogo: () => emit("logo:changed", { dir }), templates, logoModels,
        styleFromBook: styleFromBook ? (from, take) => styleFromBook(dir, from, take, journal) : null,
        lookFromBook: lookFromBook ? (from) => lookFromBook(dir, from) : null,
        pageView: pageView ? (page, opts) => pageView(dir, page, opts) : null,
        pictures,
        onStyle: () => emit("style:changed", { dir }),
        onStyleException: (pg) => excepted.add(pg),
        onFacts: () => emit("facts:changed", { dir }),
      });
      if (provider === "codex") {
        const s = sessions.get(dir);
        await s?.http?.close().catch(() => {});
        const http = await startHttp(tools.tools);
        if (s) s.http = http;
        const catalogue = catalogueServer();
        return { instructions, httpServers: { [SERVER]: http.url }, ...(catalogue ? { stdioServers: { uuComponentCatalogue: catalogue } } : {}) };
      }
      return {
        instructions,
        mcpServers: { [SERVER]: tools.server() },
        planDenied: rulesOnly ? [...writeToolNames(), ...RULE_WRITE_TOOLS] : writeToolNames(),
        // the project files change only through the tools; reading the materials is allowed
        disallowed: ["Bash", "Write", "Edit", "MultiEdit", "NotebookEdit"],
        verdict: (tool, input) => {
          if (String(tool).startsWith(`mcp__${SERVER}__`)) return { behavior: "allow" };
          // the uuBookKit tools of the plugin could write to the book behind the author's back: only reading is allowed
          if (/^mcp__.*uuBookKit.*__toolUuBookKit(Update|Add|Trash|Set|Create|Delete|Lock|Unlock|Restore)/.test(String(tool))) return { behavior: "deny", message: "Write to the book only with the book-studio tools; the author publishes to uuBookKit." };
          if (String(tool).startsWith("mcp__")) return { behavior: "allow" };
          return accessPolicy({ cwd: dir, repoDir: null, tool, target: input?.file_path ?? input?.path ?? input?.notebook_path });
        },
      };
    };
  }

  async function send(dir, { chatId, prompt, model = "", plan = false, economy = false, context = "", lang = null, rulesOnly = false, pictures = [], by = null }) {
    const provider = providerOfModel(model);
    let s = sessions.get(dir);
    if (s?.busy) throw new Error(L("Agent ještě pracuje na předchozím požadavku.", "The agent is still working on the previous request."));
    images?.reset?.(); // at most a few pictures per request of the author (as uuCourseKit Studio), not per run of the app
    const state = await readState(dir);
    const chat = state.chats.find((c) => c.id === chatId) ?? Chats.current(state);
    const sessionId = provider === "codex" ? chat.codexSessionId : chat.sessionId;
    if (!s || s.provider !== provider || s.chatId !== chat.id) {
      s?.agent?.stop?.();
      s = { provider, chatId: chat.id, busy: false, http: s?.http ?? null };
      sessions.set(dir, s);
    }
    // In Agent mode the end of the request waits for the check of the pages it changed (turnCheck.mjs): what it finds goes back to the
    // agent once, in the same conversation, and the chat ends only after that (one "result" at the very end, the usage of both)
    const checking = !plan && !rulesOnly;
    let held = null, carry = null, ended = false, fixing = false;
    const onEvent = async (ev) => {
      if (ev.sessionId) await updateState(dir, (st) => { Chats.setSession(st, chat.id, ev.sessionId, provider); });
      if (ev.type === "result" && checking) { held = carry ? { ...ev, usage: addUsage(carry, ev.usage) } : ev; return; }
      if (ev.type === "stopped" || ev.type === "app_error") ended = true;
      emit("agent:event", { dir, chatId: chat.id, ev });
    };
    const ask = String(prompt ?? "").split("\n").map((l) => l.trim()).find(Boolean) ?? "";
    const journal = {
      group: `agent:${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`, label: ask.length > 90 ? `${ask.slice(0, 89)}…` : ask || null,
      by: { ...(by ?? { name: null, uuIdentity: null }), agent: provider === "codex" ? "Codex" : "Claude" },
      onRecord: () => { emit("journal:changed", { dir }); emit("agent:event", { dir, chatId: chat.id, ev: { type: "journal", group: journal.group } }); },
    };
    const excepted = new Set();
    const turn = await turnFor(dir, { context, lang, rulesOnly, journal, excepted }, provider);
    s.agent = (provider === "codex" ? makeCodex : makeClaude)({ cwd: dir, onEvent, sessionId: sessionId ?? undefined, turn });
    s.busy = true; s.stopped = false;
    // the model the author picked and today's date: the credit of the AI and the [cit. …] dates on the sources page (agentPrompt.mjs)
    const shown = await modelLabel(model).catch(() => null);
    const facts = `[MODEL: ${shown || (model ? String(model).replace(/^codex:?/, "") : "") || "Default"} (${provider === "codex" ? "Codex" : "Claude"}${model ? `, ${model}` : ""}). TODAY: ${new Date().toISOString().slice(0, 10)}.]`;
    const tagged = rulesOnly ? `[Mode: Rules — only read the guide and propose rules; change nothing.]\n\n${prompt}`
      : plan ? `[Mode: Plan — do not change the book now; answer with a plan: a \`# title\`, a short summary and the complete \`\`\`book-plan block.]\n\n${prompt}`
      : `[Mode: Agent — change the book now with the book-studio tools (find them with ToolSearch if needed); they are available for this message, whatever earlier messages said.]\n\n${prompt}`
    const withFacts = `${facts}\n${tagged}`;
    const attached = provider === "codex" ? chatPictures(dir, pictures) : [];
    const modelArg = provider === "codex" ? String(model).replace(/^codex:?/, "") || undefined : model || undefined;
    const before = checking ? await readModel(dir).catch(() => null) : null;
    try {
      await s.agent.send(withFacts, modelArg, { plan: plan || rulesOnly, economy, images: attached });
      if (held && !held.isError && before && !s.stopped) {
        const found = await checkTurn(dir, before, lang, excepted).catch(() => null);
        if (found?.count && !s.stopped) {
          emit("agent:event", { dir, chatId: chat.id, ev: { type: "note", text: findingsNote(found, { fixing: true }) } });
          carry = held.usage ?? null; held = null; fixing = true;
          await s.agent.send(`[Mode: Agent — change the book now with the book-studio tools.]\n\n${findingsPrompt(found)}`, modelArg, { plan: false, economy, images: [] });
          const left = await checkTurn(dir, before, lang, excepted).catch(() => null);
          if (left?.count) emit("agent:event", { dir, chatId: chat.id, ev: { type: "note", text: findingsNote(left, { fixing: false }) } });
        }
      }
    } finally {
      s.busy = false;
      // the end of the request for the chat: the result held back, or (the fix ended without one) a plain one with the first usage
      if (held) emit("agent:event", { dir, chatId: chat.id, ev: held });
      else if (fixing && !ended) emit("agent:event", { dir, chatId: chat.id, ev: { type: "result", isError: false, text: "", usage: carry } });
    }
    return { chatId: chat.id };
  }

  /** What the request left inconsistent on the pages it changed (against the book as it was before it). */
  async function checkTurn(dir, before, lang, excepted) {
    const [after, profile, settings, facts] = await Promise.all([readModel(dir), readStyleProfile(dir), readPageSettings(dir), readFacts(dir)]);
    const editing = lang || after.book?.primaryLanguage || after.book?.languages?.[0] || "cs";
    return turnFindings({ before, after, lang: editing, profile, settings, excepted, facts });
  }

  return {
    send,
    stop: (dir) => { const s = sessions.get(dir); if (s) s.stopped = true; s?.agent?.stop?.(); return true; },
    busy: (dir) => Boolean(sessions.get(dir)?.busy),
    async chats(dir) { const st = await readState(dir); return { list: Chats.list(st), current: Chats.current(st) }; },
    newChat: (dir) => updateState(dir, (st) => Chats.newChat(st).chat),
    switchChat: (dir, id) => updateState(dir, (st) => { Chats.switchChat(st, id); return Chats.current(st); }),
    deleteChat: (dir, id) => updateState(dir, (st) => { Chats.deleteChat(st, id); return Chats.current(st); }),
    async plans(dir) {
      const st = await readState(dir), out = [];
      for (const c of st.chats) {
        plansFromHistory(c.entries ?? []).forEach((e, index) => {
          if (e.kind !== "plan") return;
          out.push({ chatId: c.id, chatTitle: c.title, index, title: e.title || L("Plán", "Plan"), state: e.state, lessons: countPlan(e.plan).pages, questions: e.questions?.length ?? 0, updatedAt: c.updatedAt });
        });
      }
      return out.sort((a, b) => b.updatedAt - a.updatedAt || b.index - a.index);
    },
    saveEntries: (dir, id, entries) => updateState(dir, (st) => { Chats.saveEntries(st, id, entries); return true; }),
    async closeAll() { for (const s of sessions.values()) { s.agent?.stop?.(); await s.http?.close().catch(() => {}); } sessions.clear(); },
  };
}
