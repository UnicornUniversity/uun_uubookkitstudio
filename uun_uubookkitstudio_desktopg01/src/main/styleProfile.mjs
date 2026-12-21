// The profile of the look of a book: how the book itself writes each kind of content (which component, with which props), derived
// from its sections, and the check of a section the agent writes against it. A rule is derived where the book is consistent (the
// same value of a prop in at least 80 % of at least 4 uses, the same outer component of the sections, one component of a family);
// the author confirms a rule (then a change that breaks it is refused unless the agent gives a reason) or turns it off, in
// .studio/style.json. Only deviations a change ADDS are reported, so the old sections of a book do not stop the agent.
import { readFile, writeFile, mkdir } from "node:fs/promises";
import path from "node:path";
import { STUDIO_DIR } from "./bookStore.mjs";
import { oneLanguage } from "./bookLook.mjs";

export const MIN_USES = 4;
export const SHARE = 0.8;
export const NONE = "(none)";

const IGNORE = /\.Lsi(\.Item)?$/;
const lastOf = (tag) => tag.split(".").at(-1);
const bodyOf = (s) => String(s ?? "").replace(/<uu5string\s*\/>/g, "").trim();
// props that are texts, data or editor state, not the look
const SKIP_PROP = /^(uu5string|uu5String|content|value|data|src|href|code|header|label|title|alt|desc|caption|id|key|ref|style|className|text|contentEditable|name|tooltip|placeholder|icon|iconContent|codeStyle|page|language|lang|footer)$/i;
const OLD = (tag) => /^UU5\./.test(tag); // the components of uu5 g04 (UU5.Bricks…): new content uses the Uu5…Bricks ones
const OPEN_AT = /<([A-Z]\w*(?:\.\w+)+)\b/y;
const CLOSE_AT = /<\/([A-Z]\w*(?:\.\w+)+)\s*>/y;
const NAME_AT = /[A-Za-z_][\w.:-]*/y;
const unescape1 = (v) => v.replace(/\\(["'\\])/g, "$1"); // one level of a nested uu5string

/** The attributes of the tag that starts at `i` (just after its name): → { attrs: [[name, raw, start, end, quote]], end, selfClosing }. */
function readAttrs(s, i) {
  const attrs = [];
  for (;;) {
    while (i < s.length && /\s/.test(s[i])) i++;
    if (i >= s.length) return { attrs, end: i, selfClosing: false };
    if (s[i] === ">") return { attrs, end: i + 1, selfClosing: false };
    if (s[i] === "/" && s[i + 1] === ">") return { attrs, end: i + 2, selfClosing: true };
    NAME_AT.lastIndex = i;
    const m = NAME_AT.exec(s);
    if (!m) { i++; continue; }
    const at = i;
    i = NAME_AT.lastIndex;
    let j = i;
    while (j < s.length && /\s/.test(s[j])) j++;
    if (s[j] !== "=") { attrs.push([m[0], "true", at, i, null]); continue; }
    j++;
    while (j < s.length && /\s/.test(s[j])) j++;
    const q = s[j];
    // a value in quotes escaped once more than this level (a uu5string in the JSON data of a diagram: style=\"color: #C32B2B\")
    const esc = /^\\+["']/.exec(s.slice(j, j + 16))?.[0];
    if (esc) {
      const k = s.indexOf(esc, j + esc.length);
      const end = k < 0 ? s.length : k;
      attrs.push([m[0], s.slice(j + esc.length, end), at, Math.min(s.length, end + esc.length), esc]);
      i = Math.min(s.length, end + esc.length);
      continue;
    }
    if (q === '"' || q === "'") {
      let k = j + 1;
      while (k < s.length && s[k] !== q) k += s[k] === "\\" ? 2 : 1;
      attrs.push([m[0], s.slice(j + 1, k), at, k + 1, q]);
      i = k + 1;
    } else {
      let k = j;
      while (k < s.length && !/[\s>]/.test(s[k]) && !(s[k] === "/" && s[k + 1] === ">")) k++;
      attrs.push([m[0], s.slice(j, k), at, k, ""]);
      i = k;
    }
  }
}

function propsFrom(attrs) {
  const out = {};
  for (const [name, raw] of attrs) {
    const v = unescape1(raw).trim();
    if (SKIP_PROP.test(name) || /^(data|aria|on)[-A-Z]/.test(name) || /^uu5string-/i.test(name) || v.length > 40 || /[<\n]/.test(v)) continue;
    out[name] = v;
  }
  return out;
}

/** Walks a uu5string (and the uu5strings nested in its props) and collects the components; `depth` is shared with the outer text. */
function walk(s, out, depth) {
  let i = 0;
  while ((i = s.indexOf("<", i)) >= 0) {
    CLOSE_AT.lastIndex = i;
    const c = CLOSE_AT.exec(s);
    if (c) { if (!IGNORE.test(c[1])) depth[c[1]] = Math.max(0, (depth[c[1]] ?? 0) - 1); i = CLOSE_AT.lastIndex; continue; }
    OPEN_AT.lastIndex = i;
    const o = OPEN_AT.exec(s);
    if (!o) { i++; continue; }
    const tag = o[1], r = readAttrs(s, OPEN_AT.lastIndex);
    if (!IGNORE.test(tag)) {
      out.push({ tag, depth: depth[tag] ?? 0, props: propsFrom(r.attrs) });
      if (!r.selfClosing) depth[tag] = (depth[tag] ?? 0) + 1;
    }
    // the rich text of a component (uu5String="<uu5string/>…") is part of it: its components are read in place
    for (const [, raw] of r.attrs) if (/<uu5string\s*\/>/i.test(raw)) walk(unescape1(raw), out, depth);
    i = r.end;
  }
}

/**
 * The components of a uu5string (one language, nested uu5strings included) in order: [{ tag, depth, props }]. `depth` = how many
 * components of the same tag it is inside (a nested Uu5Bricks.Section is a sub-heading). Props are the settings of the look (texts,
 * data and editor state such as contentEditable are left out).
 */
export function usesOf(text) {
  const out = [];
  walk(String(text ?? ""), out, {});
  return out;
}

const escape1 = (v) => v.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
/** An attribute as written: a true flag bare (headerSeparator), a value in double quotes. */
const attrText = (prop, value) => (value === "true" ? prop : `${prop}="${String(value).replace(/"/g, "&quot;")}"`);

/** Rewrite the props of components walked as `walk` does: `edits` = Map(key "tag" | "tag@depth" → [{ prop, value }]), value null removes. */
function rewrite(s, edits, depth) {
  let out = "", last = 0, i = 0;
  while ((i = s.indexOf("<", i)) >= 0) {
    CLOSE_AT.lastIndex = i;
    const c = CLOSE_AT.exec(s);
    if (c) { if (!IGNORE.test(c[1])) depth[c[1]] = Math.max(0, (depth[c[1]] ?? 0) - 1); i = CLOSE_AT.lastIndex; continue; }
    OPEN_AT.lastIndex = i;
    const o = OPEN_AT.exec(s);
    if (!o) { i++; continue; }
    const tag = o[1], r = readAttrs(s, OPEN_AT.lastIndex);
    const pieces = []; // [from, to, text] within s
    // a component inside data escaped once more (the text of a diagram) is counted but never rewritten: its JSON would break
    const inData = r.attrs.some((x) => x[4]?.[0] === "\\");
    if (!IGNORE.test(tag)) {
      const d = depth[tag] ?? 0;
      for (const { prop, value } of inData ? [] : edits.get(d ? `${tag}@${d}` : tag) ?? []) {
        const a = r.attrs.find((x) => x[0] === prop);
        if (value == null) { if (a) { let from = a[2]; while (from > 0 && /\s/.test(s[from - 1])) from--; pieces.push([from, a[3], ""]); } }
        else if (a) { if (unescape1(a[1]).trim() !== value) pieces.push([a[2], a[3], attrText(prop, value)]); }
        else { const at = r.selfClosing ? r.end - 2 : r.end - 1; let k = at; while (k > 0 && /\s/.test(s[k - 1])) k--; pieces.push([k, k, ` ${attrText(prop, value)}`]); }
      }
      if (!r.selfClosing) depth[tag] = d + 1;
    }
    // the rich text of a component: rewritten in place, written back only when it escapes back to the same text
    for (const [, raw, from, to, q] of r.attrs) {
      if (q !== '"' || !/<uu5string\s*\/>/i.test(raw) || escape1(unescape1(raw)) !== raw) { if (/<uu5string\s*\/>/i.test(raw)) walk(unescape1(raw), [], depth); continue; }
      const inner = unescape1(raw), next = rewrite(inner, edits, depth);
      if (next !== inner) { const name = s.slice(from, s.indexOf("=", from)); pieces.push([from, to, `${name}="${escape1(next)}"`]); }
    }
    if (pieces.length) {
      pieces.sort((a, b) => a[0] - b[0]);
      out += s.slice(last, i);
      let k = i;
      for (const [from, to, txt] of pieces) { out += s.slice(k, from) + txt; k = to; }
      out += s.slice(k, r.end);
      last = r.end;
    }
    i = r.end;
  }
  return last ? out + s.slice(last) : s;
}

/**
 * Set or remove props of the components of a uu5string (every language, nested uu5strings included): `edits` = [{ key, prop, value }]
 * where key is "tag" or "tag@depth" (a nested one) and value null removes the prop. → the new uu5string (the same when nothing changed).
 */
export function rewriteProps(text, edits) {
  const map = new Map();
  for (const e of edits) { if (!map.has(e.key)) map.set(e.key, []); map.get(e.key).push({ prop: e.prop, value: e.value }); }
  return rewrite(String(text ?? ""), map, {});
}

/** The outer component of a section (what the section is), "text" for plain rich text, null for an empty one. */
export function outerOf(text) {
  const u = usesOf(text)[0];
  if (u) return u.tag;
  return bodyOf(text) ? "text" : null;
}

const keyOf = (u) => (u.depth ? `${u.tag}@${u.depth}` : u.tag);
const labelOfKey = (key) => { const [tag, d] = key.split("@"); return d ? `${tag} (nested ${d}×)` : tag; };

/** The texts of the sections of a book in one language: [{ page, code, key, text }] in the order of the book. */
export function sectionsOf(model, lang) {
  const out = [];
  for (const s of model?.structure ?? []) {
    const p = model.page?.[s.code];
    for (const c of p?.sectionOrderList ?? []) {
      const text = oneLanguage(model.section?.[`${s.code}/${c}`]?.content ?? "", lang);
      if (bodyOf(text)) out.push({ page: s.code, code: c, key: `${s.code}/${c}`, text });
    }
  }
  return out;
}

/**
 * How the book writes its sections (`skip` = the key "page/code" of the section being changed, left out): per component (tag and
 * depth) its uses with the values of their props, the outer components of the sections, all tags used.
 */
export function bookStats(model, lang, { skip = null } = {}) {
  const keys = new Map(), outer = {}, tags = new Map();
  let sections = 0;
  for (const s of sectionsOf(model, lang)) {
    if (s.key === skip) continue;
    sections++;
    const o = outerOf(s.text);
    if (o) outer[o] = (outer[o] ?? 0) + 1;
    for (const u of usesOf(s.text)) {
      const k = keyOf(u);
      let e = keys.get(k);
      if (!e) keys.set(k, (e = { key: k, tag: u.tag, depth: u.depth, uses: [] }));
      e.uses.push({ page: s.page, code: s.code, props: u.props });
      tags.set(u.tag, (tags.get(u.tag) ?? 0) + 1);
    }
  }
  return { sections, keys, outer, tags };
}

/** The rules where the book is consistent: [{ id, kind: "prop" | "outer", key?, tag?, depth?, prop?, value, count, total, label }]. */
export function deriveRules(stats, { min = MIN_USES, share = SHARE } = {}) {
  const rules = [];
  for (const e of stats.keys.values()) {
    const total = e.uses.length;
    if (total < min) continue;
    const props = new Set(e.uses.flatMap((u) => Object.keys(u.props)));
    for (const prop of props) {
      const counts = {};
      for (const u of e.uses) { const v = u.props[prop] ?? NONE; counts[v] = (counts[v] ?? 0) + 1; }
      const [value, count] = Object.entries(counts).sort((a, b) => b[1] - a[1])[0];
      if (count / total < share) continue;
      rules.push({ id: `${e.key}:${prop}`, kind: "prop", key: e.key, tag: e.tag, depth: e.depth, prop, value, count, total, label: `${labelOfKey(e.key)} ${prop}` });
    }
  }
  const total = Object.values(stats.outer).reduce((a, b) => a + b, 0);
  const top = Object.entries(stats.outer).sort((a, b) => b[1] - a[1])[0];
  if (top && total >= min && top[1] / total >= share) rules.push({ id: "outer", kind: "outer", value: top[0], count: top[1], total, label: "the outer component of a section" });
  return rules.sort((a, b) => b.total - a.total || a.id.localeCompare(b.id));
}

const profileFile = (dir) => path.join(dir, STUDIO_DIR, "style.json");
/** The author's decisions: { rules: { <id>: { status: "confirmed" | "off", value, kind, key, tag, depth, prop, label } } }. */
export async function readStyleProfile(dir) {
  try { const p = JSON.parse(await readFile(profileFile(dir), "utf8")); return { ...p, rules: p.rules && typeof p.rules === "object" ? p.rules : {} }; } catch { return { rules: {} }; }
}
async function writeStyleProfile(dir, profile) {
  await mkdir(path.dirname(profileFile(dir)), { recursive: true });
  await writeFile(profileFile(dir), JSON.stringify({ ...profile, updated: new Date().toISOString() }, null, 1));
}

/** Confirm a rule (keeping its value as it is now, or `value`), turn it off, or back to derived ("auto"). → the profile. */
export async function setStyleRule(dir, rule, status, value) {
  if (!["confirmed", "off", "auto"].includes(status)) throw new Error("status is confirmed, off or auto.");
  const profile = await readStyleProfile(dir);
  if (status === "auto") delete profile.rules[rule.id];
  else {
    const { id, kind, key, tag, depth, prop, label } = rule;
    if (!id) throw new Error("No rule.");
    profile.rules[id] = { status, value: value ?? rule.value, kind, key, tag, depth, prop, label };
  }
  await writeStyleProfile(dir, profile);
  return profile;
}

/**
 * The rules in force: the derived ones with the author's status, the confirmed ones the book no longer shows as consistent included
 * (their value as confirmed); the turned-off ones are marked and not checked (also a deviation the author allowed, e.g. a prop the
 * book never had).
 */
export function effectiveRules(derived, profile) {
  const out = derived.map((r) => {
    const p = profile?.rules?.[r.id];
    return p ? { ...r, status: p.status, value: p.status === "confirmed" ? p.value ?? r.value : r.value, derived: r.value } : { ...r, status: "auto" };
  });
  for (const [id, p] of Object.entries(profile?.rules ?? {})) if (!out.some((r) => r.id === id) && (p.status === "confirmed" || p.status === "off")) out.push({ ...p, id, count: 0, total: 0 });
  return out;
}

/**
 * The deviations of a section (one language) from the rules and from the components of the book: [{ id, rule, expected, found,
 * times, book, confirmed }]. A family: a component never used in the book while the book uses another one of the same name (e.g.
 * UU5.Bricks.Section where the book has Uu5Bricks.Section) at least `min` times.
 */
export function lintSection(text, stats, rules, { min = MIN_USES, allowed = null } = {}) {
  const found = new Map();
  // `allowed` = the ids of the rules this section is an exception from (allowedFor): their deviations here are no deviations
  const hit = (id, d) => { if (allowed?.has(id)) return; const x = found.get(id); if (x) x.times++; else found.set(id, { id, times: 1, ...d }); };
  const active = rules.filter((r) => r.status !== "off");
  const uses = usesOf(text);
  for (const u of uses) {
    for (const r of active.filter((x) => x.kind === "prop" && x.key === keyOf(u))) {
      const v = u.props[r.prop] ?? NONE;
      if (v !== r.value) hit(r.id, { rule: r.label, expected: r.value, found: v, book: r.total ? `${r.count} of ${r.total}` : "confirmed", confirmed: r.status === "confirmed" });
    }
    // a prop the book never puts on this component (e.g. headerSeparator on one heading where 40 others have none)
    const e = stats.keys.get(keyOf(u));
    if (e && e.uses.length >= min) {
      for (const [prop, v] of Object.entries(u.props)) {
        const id = `${e.key}:${prop}`;
        if (rules.some((r) => r.id === id) || e.uses.some((x) => prop in x.props)) continue;
        hit(id, { rule: `${labelOfKey(e.key)} ${prop}`, expected: NONE, found: v, book: `0 of ${e.uses.length}`, confirmed: false });
      }
    }
    if (!stats.tags.has(u.tag)) {
      const same = [...stats.tags.entries()].filter(([t, n]) => t !== u.tag && lastOf(t) === lastOf(u.tag) && n >= min && !(OLD(t) && !OLD(u.tag))).sort((a, b) => b[1] - a[1])[0];
      if (same) hit(`family:${u.tag}`, { rule: `the component for ${lastOf(u.tag)}`, expected: same[0], found: u.tag, book: `${same[1]} uses`, confirmed: false });
    }
  }
  const o = rules.find((r) => r.kind === "outer" && r.status !== "off");
  const mine = outerOf(text);
  const sameFamily = o && mine && OLD(o.value) && !OLD(mine) && lastOf(o.value) === lastOf(mine);
  // a kind of section the book has again and again (the row of cards of every chapter, the contents at its end) is no deviation
  const recurring = mine && (stats.outer[mine] ?? 0) >= 3 && o?.status !== "confirmed";
  if (o && mine && mine !== o.value && !sameFamily && !recurring) hit("outer", { rule: o.label, expected: o.value, found: mine, book: o.total ? `${o.count} of ${o.total} sections` : "confirmed", confirmed: o.status === "confirmed" });
  return [...found.values()];
}

/** The deviations `after` has more of than `before` (what a change added). */
export function addedDeviations(after, before = []) {
  const had = new Map(before.map((d) => [d.id, d.times]));
  return after.filter((d) => d.times > (had.get(d.id) ?? 0));
}

/**
 * Check a change of a section: `next` / `before` = the whole uu5strings (Lsi), `skip` = its key. → { warnings, refused } where
 * refused are deviations from rules the author confirmed.
 */
export function checkStyle({ model, lang, next, before = null, skip = null, profile = { rules: {} } }) {
  const stats = bookStats(model, lang, { skip });
  const rules = effectiveRules(deriveRules(stats), profile);
  const allowed = allowedFor(profile, skip);
  const after = lintSection(oneLanguage(next, lang), stats, rules, { allowed });
  const was = before != null ? lintSection(oneLanguage(before, lang), stats, rules, { allowed }) : [];
  const added = addedDeviations(after, was);
  return { warnings: added.filter((d) => !d.confirmed), refused: added.filter((d) => d.confirmed) };
}

/** A deviation as one line for the agent. */
export const deviationText = (d) => `${d.rule}: the book has ${d.expected === NONE ? "it without this prop" : `"${d.expected}"`} (${d.book}), here ${d.found === NONE ? "it is missing" : `"${d.found}"`}${d.times > 1 ? ` (${d.times}×)` : ""}`;

/**
 * Where the book uses a component (and the values of a prop): [{ page, code, depth, value }] for `tag` (and `prop`), with the counts of
 * the values; what the author asks about when one place looks other than the rest.
 */
export function styleUsage(model, lang, { tag, prop = null }) {
  const places = [], counts = {};
  for (const s of sectionsOf(model, lang)) {
    for (const u of usesOf(s.text)) {
      if (u.tag !== tag) continue;
      const value = prop ? u.props[prop] ?? NONE : undefined;
      places.push({ page: s.page, section: s.code, depth: u.depth, ...(prop ? { value } : { props: u.props }) });
      if (prop) { const k = `${u.depth ? `nested ${u.depth}× ` : ""}${value}`; counts[k] = (counts[k] ?? 0) + 1; }
    }
  }
  return { tag, prop, uses: places.length, ...(prop ? { values: counts } : {}), places: places.slice(0, 200) };
}

/** The profile as the agent and the window see it: the rules in force with their status and how many sections the book has. */
export async function styleProfileOf(dir, model, lang) {
  const stats = bookStats(model, lang);
  const profile = await readStyleProfile(dir);
  const rules = withExceptions(model, lang, stats, effectiveRules(deriveRules(stats), profile), profile);
  return { sections: stats.sections, rules, pages: pagePatterns(model, lang, profile), pageSkip: (profile.pageSkip ?? []).filter((c) => model.page?.[c]) };
}

// ---- Exceptions: a section that a rule of the book (or the author) wants other than a rule of the look, recorded with the reason in
// .studio/style.json as allowed: { <rule id>: { "<page>/<section>": reason } }. Its deviation from that rule is no longer reported (the
// check of a change, the check after a request, Revize) nor counted among the places to unify.

/** The ids of the rules the section `key` ("page/section") is an exception from: a Set, or null when none. */
export function allowedFor(profile, key) {
  if (!key || !profile?.allowed) return null;
  const ids = Object.entries(profile.allowed).filter(([, m]) => m && typeof m === "object" && m[key]).map(([id]) => id);
  return ids.length ? new Set(ids) : null;
}

/** Record an exception from the rule `id` for the section `key` with its reason, or take it away (`reason` empty). → the profile. */
export async function setStyleAllowed(dir, id, key, reason) {
  if (!id || !/^[^/]+\/[^/]+$/.test(String(key ?? ""))) throw new Error("Give the rule id and the section as page/section.");
  const profile = await readStyleProfile(dir);
  const allowed = { ...(profile.allowed ?? {}) };
  const mine = { ...(allowed[id] ?? {}) };
  const why = String(reason ?? "").trim();
  if (why) mine[key] = why.slice(0, 300); else delete mine[key];
  if (Object.keys(mine).length) allowed[id] = mine; else delete allowed[id];
  await writeStyleProfile(dir, { ...profile, allowed });
  return profile;
}

/**
 * The rules with their exceptions: `exceptions` = [{ key, page, section, reason }] of the sections that still differ from the rule (an
 * exception the book no longer needs is left out), `excused` = how many uses they have, `differ` = the uses left to unify.
 */
export function withExceptions(model, lang, stats, rules, profile) {
  const sections = new Map(sectionsOf(model, lang).map((s) => [s.key, s]));
  return rules.map((r) => {
    const mine = profile?.allowed?.[r.id] ?? {};
    const off = new Map(); // key → uses that differ
    if (r.kind === "outer") for (const s of sections.values()) { const o = outerOf(s.text); if (o && o !== r.value) off.set(s.key, 1); }
    else if (r.kind === "prop") for (const u of stats.keys.get(r.key)?.uses ?? []) { if ((u.props[r.prop] ?? NONE) !== r.value) { const k = `${u.page}/${u.code}`; off.set(k, (off.get(k) ?? 0) + 1); } }
    const exceptions = Object.entries(mine).filter(([k]) => off.has(k)).map(([key, reason]) => ({ key, page: key.split("/")[0], section: key.split("/")[1], reason }));
    const excused = exceptions.reduce((n, x) => n + off.get(x.key), 0);
    const all = [...off.values()].reduce((a, b) => a + b, 0);
    return { ...r, exceptions, excused, differ: Math.max(0, all - excused) };
  });
}

// ---- The make-up of the pages: what each chapter (indent 0) and each subpage (indent 1, deeper ones together as 2) of the book is made
// of. A section is a "part" by its outer component and the components in it that are not plain text (a row of cards with a rating, the
// contents of a chapter, a panel of questions…). A part is in the make-up of a level when most built pages of that level (with at least
// 2 sections) have it; the perex too. A new or unfinished page of the level is then checked: the parts it lacks are told to the agent,
// with the uu5strings of the same parts on the model page (the latest page that has them all, or the one the author chose).
const PLAIN = /^(Block|P|Text|Div|Span|Strong|Em|B|I|U|Br|Header|Caption|Item|Column|Image|Table|InfoBlock|HighlightedBox|Diagram|Code|Link|Section|Li|Ul|Ol|Icon|Layout|Lsi|Math|Badge|Tooltip|Paragraph|RichText|Pre|Blockquote|Hr|Sup|Sub|Mark|Abbr)$/;
export const PART_SHARE = 0.6;
export const levelOf = (indent) => Math.min(2, Math.max(0, indent ?? 0));
/** The pages of the book's own kind (sources, index, glossary, contents, appendices): never held to the make-up of the chapters. */
export const SPECIAL_PAGE = /^\s*(zdroje|zdroje a literatura|použité zdroje|literatura|seznam literatury|bibliografie|sources|references|bibliography|literature|rejstřík|index|glosář|slovník( pojmů)?|glossary|obsah|contents?|table of contents|přílohy?|appendix|appendices)\s*$/i;

/** The part of a section: { kind, outer, markers } (kind = outer + markers by their last name, e.g. "Row+Card+Rating"), null when empty. */
export function partOf(text) {
  const outer = outerOf(text);
  if (!outer) return null;
  const markers = [...new Set(usesOf(text).slice(1).map((u) => u.tag).filter((t) => !PLAIN.test(lastOf(t)) && !IGNORE.test(t)))];
  const names = [...new Set(markers.map(lastOf))].sort();
  return { kind: [outer === "text" ? "text" : lastOf(outer), ...names].join("+"), outer, markers };
}
const distinctive = (kind) => kind.includes("+");
const perexOf = (p) => {
  const d = p?.desc;
  const s = typeof d === "string" ? d : d && typeof d === "object" ? Object.values(d).join("") : "";
  // the text of the perex, also inside the props of its rich text (uu5string="…"): tag names and empty props left out
  return /[\p{L}\p{N}]/u.test(s.replace(/<uu5string\s*\/>/gi, "").replace(/<\/?[A-Za-z][\w.]*/g, "").replace(/[\w-]+=(""|'')/g, "").replace(/\b(uu5string|uu5String|contentEditable)\b/g, ""));
};

/** The pages of the book with their parts: [{ code, name, indent, level, order, perex, parts: [{ kind, section, outer, markers }] }]. */
export function pagesOf(model, lang) {
  return (model?.structure ?? []).map((s, order) => {
    const p = model.page?.[s.code] ?? {};
    const parts = [];
    for (const c of p.sectionOrderList ?? []) {
      const part = partOf(oneLanguage(model.section?.[`${s.code}/${c}`]?.content ?? "", lang));
      if (part) parts.push({ ...part, section: c });
    }
    const name = typeof p.name === "object" ? p.name?.[lang] ?? Object.values(p.name ?? {})[0] ?? s.code : p.name ?? s.code;
    return { code: s.code, name, indent: s.indent ?? 0, level: levelOf(s.indent), order, perex: perexOf(p), parts };
  });
}

const where = (i, n) => (i === 0 ? "start" : i === n - 1 ? "end" : "middle");

/**
 * The make-up of one level: { level, built, slots: [{ kind, outer, markers, at, count }], perex, model, modelName, pages } or null when
 * the level has fewer than 2 built pages. `pages` = the pages of the level that belong to the make-up (not a page of another kind, as
 * an index or the sources) with what they miss: [{ code, name, missing: [kind | "perex"] }].
 */
export function levelPattern(pages, level, { model: chosen = null, skip = [], share = PART_SHARE, include = [] } = {}) {
  const all = pages.filter((p) => p.level === level);
  const built = all.filter((p) => p.parts.length >= 2);
  if (built.length < 2) return null;
  const need = Math.max(2, Math.ceil(share * built.length));
  const seen = new Map();
  for (const p of built) {
    const kinds = new Map();
    p.parts.forEach((x, i) => { if (!kinds.has(x.kind)) kinds.set(x.kind, { ...x, i }); });
    for (const [kind, x] of kinds) {
      const e = seen.get(kind) ?? { kind, outer: x.outer, markers: x.markers, count: 0, at: {}, pos: 0 };
      e.count++;
      const w = where(x.i, p.parts.length);
      e.at[w] = (e.at[w] ?? 0) + 1;
      e.pos += p.parts.length > 1 ? x.i / (p.parts.length - 1) : 0;
      seen.set(kind, e);
    }
  }
  const slots = [...seen.values()].filter((e) => e.count >= need)
    .map((e) => ({ kind: e.kind, outer: e.outer, markers: e.markers, count: e.count, at: Object.entries(e.at).sort((a, b) => b[1] - a[1])[0][0], pos: e.pos / e.count }))
    .sort((a, b) => a.pos - b.pos).map(({ pos, ...s }) => s);
  const perex = built.filter((p) => p.perex).length >= need;
  const marks = slots.filter((s) => distinctive(s.kind)).map((s) => s.kind);
  if (!marks.length && !perex) return null;
  const has = (p, k) => p.parts.some((x) => x.kind === k);
  const missingOf = (p) => [...(perex && !p.perex ? ["perex"] : []), ...marks.filter((k) => !has(p, k))];
  // a page of another kind (built, but without any of the parts: an index, the sources) is not held to the make-up
  // a thin page (a new or unfinished one) belongs to it when what it has is of the make-up; the pages the author set apart do not
  const kinds = new Set(slots.map((x) => x.kind));
  // a page the agent has just made (`include`) is held to it when it has anything of it (a new chapter of text sections only)
  const own = all.filter((p) => !skip.includes(p.code) && !SPECIAL_PAGE.test(p.name ?? "") && ((include.includes(p.code) && p.parts.some((x) => kinds.has(x.kind))) || (p.parts.length < 2 ? p.parts.every((x) => kinds.has(x.kind)) : !marks.length || marks.some((k) => has(p, k)))));
  let modelPage = chosen ? all.find((p) => p.code === chosen) : null;
  if (!modelPage) {
    const full = built.filter((p) => !missingOf(p).length && own.includes(p));
    modelPage = full.at(-1) ?? [...built].sort((a, b) => missingOf(a).length - missingOf(b).length)[0];
  }
  return {
    level, built: built.length, slots, perex, model: modelPage?.code ?? null, modelName: modelPage?.name ?? null, chosen: Boolean(chosen && modelPage),
    pages: own.map((p) => ({ code: p.code, name: p.name, missing: missingOf(p) })).filter((p) => p.missing.length),
  };
}

/** The make-up of every level (with the author's model pages from .studio/style.json `pageModels`). */
export function pagePatterns(model, lang, profile = null) {
  const pages = pagesOf(model, lang);
  return [0, 1, 2].map((l) => levelPattern(pages, l, { model: profile?.pageModels?.[l] ?? null, skip: profile?.pageSkip ?? [] })).filter(Boolean);
}

/** The author chooses the model page of a level (null = the app picks it). */
export async function setPageModel(dir, level, code) {
  const raw = await readFile(profileFile(dir), "utf8").then(JSON.parse, () => ({}));
  const pageModels = { ...(raw.pageModels ?? {}) };
  if (code) pageModels[level] = code; else delete pageModels[level];
  await writeStyleProfile(dir, { ...raw, rules: raw.rules ?? {}, pageModels });
  return pageModels;
}
/** The author sets a page apart from the make-up of its level (`apart` false = back). */
export async function setPageApart(dir, code, apart = true) {
  const raw = await readFile(profileFile(dir), "utf8").then(JSON.parse, () => ({}));
  const pageSkip = new Set(raw.pageSkip ?? []);
  if (apart) pageSkip.add(code); else pageSkip.delete(code);
  await writeStyleProfile(dir, { ...raw, rules: raw.rules ?? {}, pageSkip: [...pageSkip] });
  return [...pageSkip];
}
/** { pageModels, pageSkip } of .studio/style.json. */
export const readPageSettings = (dir) => readFile(profileFile(dir), "utf8").then((s) => { const j = JSON.parse(s); return { pageModels: j.pageModels ?? {}, pageSkip: j.pageSkip ?? [] }; }, () => ({ pageModels: {}, pageSkip: [] }));

const LEVEL_NAME = ["chapter (a page at the top level)", "subpage of a chapter", "deeper subpage"];
/**
 * What a page lacks against the make-up of its level: null when nothing (or no make-up), else { level, missing, model, … , parts } with
 * `parts` = the uu5strings of the missing parts on the model page (`withModel`), to build them the same way.
 */
export function pageGaps(model, lang, code, { pageModels = {}, pageSkip = [], withModel = true, isNew = false } = {}) {
  const pages = pagesOf(model, lang);
  const me = pages.find((p) => p.code === code);
  if (!me) return null;
  const pat = levelPattern(pages, me.level, { model: pageModels[me.level] ?? null, skip: pageSkip, include: isNew ? [code] : [] });
  const gap = pat?.pages.find((p) => p.code === code);
  if (!pat || !gap) return null;
  const mp = pages.find((p) => p.code === pat.model);
  const parts = withModel && mp ? gap.missing.filter((k) => k !== "perex").map((k) => {
    const x = mp.parts.find((y) => y.kind === k);
    const slot = pat.slots.find((s) => s.kind === k);
    return x ? { kind: k, at: slot?.at, modelSection: x.section, content: oneLanguage(model.section[`${mp.code}/${x.section}`]?.content ?? "", lang) } : null;
  }).filter(Boolean) : undefined;
  const modelPerex = withModel && gap.missing.includes("perex") && mp ? model.page[mp.code]?.desc : undefined;
  return {
    level: LEVEL_NAME[me.level], missing: gap.missing, makeUp: pat.slots.map((s) => `${s.kind} (${s.at})`), perexExpected: pat.perex,
    model: { page: pat.model, name: pat.modelName }, ...(parts?.length ? { parts } : {}), ...(modelPerex ? { modelPerex: typeof modelPerex === "string" ? modelPerex : modelPerex[lang] ?? Object.values(modelPerex)[0] } : {}),
  };
}
