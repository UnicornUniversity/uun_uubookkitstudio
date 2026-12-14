// Templates of how a page looks: the uu5strings of the sections of a model page (of a uuBookKit book on Plus4U, or of a page of a book
// here) kept exactly as they were, so the agent builds another page the same way (the same components, props, icons, colours, layout)
// and changes only its texts and values. Shared by all books: <projects root>/.templates/<id>.json.
import { mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { randomBytes } from "node:crypto";

const lsiText = (v, lang) => (v && typeof v === "object" ? v[lang] || v.cs || v.en || Object.values(v).find(Boolean) || "" : String(v ?? ""));

/** The code of a page in a link of a uuBookKit book (…/book/page?code=…), or null. */
export function pageCodeOf(url) {
  try { return new URL(String(url)).searchParams.get("code") || null; } catch { return null; }
}

/** The tags of components a uu5string uses, in the order they first appear (Lsi and plain text tags left out): what the template is made of. */
export function componentsOf(content) {
  const seen = new Set();
  for (const m of String(content ?? "").matchAll(/<([A-Z][\w]*(?:\.[\w]+)+)/g)) if (!/\.Lsi(\.Item)?$/.test(m[1])) seen.add(m[1]);
  return [...seen];
}

/** The texts and values a template holds that belong to its model page (what the agent replaces): content="…" props, value=…, and plain text. */
export function slotsOf(content) {
  const s = String(content ?? "").replace(/\\+"/g, '"').replace(/<uu5json\/>\{[^}]*\}/g, "");
  const out = [];
  const add = (v) => { v = v.replace(/\s+/g, " ").trim(); if (v && v.length > 1 && !/^[{}\[\]<>/=\\"']+$/.test(v) && !out.includes(v)) out.push(v); };
  for (const m of s.matchAll(/\b(?:content|header|label|title|value)=(?:"([^"]*)"|(\d+))/g)) add(m[1] ?? m[2]);
  for (const m of s.matchAll(/>([^<>]+)</g)) add(m[1]);
  return out.slice(0, 40);
}

export function createTemplates(root) {
  const dir = path.join(root, ".templates");
  const file = (id) => path.join(dir, `${String(id).replace(/[^\w-]/g, "")}.json`);
  const read = async (id) => JSON.parse(await readFile(file(id), "utf8"));
  const summary = (t) => ({ id: t.id, name: t.name, url: t.url ?? null, from: t.from ?? null, created: t.created, note: t.note ?? "", sections: t.sections.length, components: [...new Set(t.sections.flatMap((s) => componentsOf(s.content)))] });

  return {
    async list() {
      const names = await readdir(dir).catch(() => []);
      const all = await Promise.all(names.filter((n) => n.endsWith(".json")).map((n) => readFile(path.join(dir, n), "utf8").then((x) => summary(JSON.parse(x)), () => null)));
      return all.filter(Boolean).sort((a, b) => String(b.created).localeCompare(String(a.created)));
    },
    /** The whole template: its sections with the uu5string as it was, the components and the texts to replace. */
    async get(id) {
      const t = await read(id).catch(() => { throw new Error(`No template ${id} (see template_list).`); });
      return { ...t, sections: t.sections.map((s, i) => ({ index: i, content: s.content, components: componentsOf(s.content), replace: slotsOf(s.content) })) };
    },
    /** `sections` = uu5strings of the model page in order; `desc` = its perex. */
    async save({ name, url = null, from = null, desc = "", note = "", sections }) {
      const list = (sections ?? []).map((c) => String(c ?? "")).filter((c) => c.trim());
      if (!list.length) throw new Error("The model page has no sections.");
      await mkdir(dir, { recursive: true });
      const t = { id: `t${randomBytes(5).toString("hex")}`, name: String(name || "Šablona").slice(0, 120), url, from, desc: String(desc ?? ""), note: String(note ?? "").slice(0, 4000), created: new Date().toISOString(), sections: list.map((content) => ({ content })) };
      await writeFile(file(t.id), JSON.stringify(t, null, 2));
      return summary(t);
    },
    /** Changes a template: name, note (instructions), desc (perex) and/or sections (uu5strings in order, all of them). */
    async update(id, { name, note, desc, sections, from } = {}) {
      const t = await read(id).catch(() => { throw new Error(`No template ${id} (see template_list).`); });
      if (name != null && String(name).trim()) t.name = String(name).trim().slice(0, 120);
      if (note != null) t.note = String(note).slice(0, 4000);
      if (desc != null) t.desc = String(desc);
      if (sections != null) {
        const list = sections.map((c) => String(c ?? "")).filter((c) => c.trim());
        if (!list.length) throw new Error("A template needs at least one section.");
        t.sections = list.map((content) => ({ content }));
      }
      if (from) t.from = from;
      t.updated = new Date().toISOString();
      await writeFile(file(id), JSON.stringify(t, null, 2));
      return summary(t);
    },
    /** The author's instructions for the agent: what to change, keep or leave out when the template is used. */
    async setNote(id, note) { const t = await read(id); t.note = String(note ?? "").slice(0, 4000); await writeFile(file(id), JSON.stringify(t, null, 2)); return summary(t); },
    async rename(id, name) { const t = await read(id); t.name = String(name || t.name).slice(0, 120); await writeFile(file(id), JSON.stringify(t, null, 2)); return summary(t); },
    async remove(id) { await rm(file(id), { force: true }); return true; },
    /** A template from a page of a uuBookKit book: `get(cmd, params)` calls that book (as for the materials). */
    async fromBookPage(get, { url, code, name }) {
      const p = await get("loadPage", { code });
      const body = Array.isArray(p?.body) ? p.body : [];
      return this.save({ name: name || lsiText(p?.name, "cs") || code, url, from: { kind: "bookkit", page: code, title: lsiText(p?.name, "cs") }, desc: p?.desc?.content ?? "", sections: body.map((s) => s.content) });
    },
  };
}
