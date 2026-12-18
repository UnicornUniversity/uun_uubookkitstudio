// Local book model of uuBookKit (see ../../../../docs/bookkit-model.md).
// Schemas describe what the app keeps on disk; limits follow the uuCmd dtoIn validations.
// Entities are loose objects: attributes the app does not know yet are kept, not dropped.
import { z } from "zod";

const LANG = /^[a-z]{2}(-[a-z]{2})?$/;
const LOCAL_ID = /^local:[0-9a-f]{12}$/; // a page or section created in the app, not published yet
const nullish = (s) => s.nullish();

export const lang = z.string().regex(LANG, "language code like cs or en-gb");
/** Page code: free business code of uuBookKit (letters, digits, _ and -), or a local id before publication. */
export const pageCode = z.union([z.string().regex(/^[A-Za-z0-9_-]{1,64}$/, "page code"), z.string().regex(LOCAL_ID, "local:<12 hex>")]);
/** Section code: hexa32 in uuBookKit, or a local id before publication. */
export const sectionCode = z.union([z.string().regex(/^[0-9a-f]{32}$/, "hexa32"), z.string().regex(LOCAL_ID, "local:<12 hex>")]);
export const uuIdentity = z.string().regex(/^\d+(-\d+){1,3}$/, "uuIdentity like 1-2345-1");

/** LSI map language → text. */
export const lsi = (maxLen = 256, { min = 0, max = 10 } = {}) =>
  z
    .record(lang, z.string().max(maxLen).nullable())
    .refine((m) => Object.keys(m).length >= min, { message: `at least ${min} language(s)` })
    .refine((m) => Object.keys(m).length <= max, { message: `at most ${max} languages` });

/** A uu5string with its prefix; uuBookKit itself does not validate the content, the app does (uu5String.mjs). */
export const uu5string = (maxLen) => z.string().max(maxLen).refine((s) => s === "" || /^\s*<uu5string\s*\/>/.test(s), { message: "must start with <uu5string/>" });

export const PAGE_STATES = ["active", "test", "underConstruction", "closed"];
export const pageState = z.enum(PAGE_STATES);
export const BOOK_STATES_WRITABLE = ["active", "test", "underConstruction"];

// ---- book (loadBook / sys/uuAppWorkspace/load, without sys) -------------------------------------
export const bookSchema = z
  .looseObject({
    name: lsi(256, { min: 1 }),
    state: nullish(z.string()),
    languages: z.array(lang).max(10).default([]),
    primaryLanguage: nullish(lang),
    copyright: nullish(lsi(256)),
    isbn: nullish(z.string()),
    tags: nullish(z.array(z.string()).max(20)),
    home: nullish(pageCode),
    technologyType: nullish(z.enum(["library", "application", "none"])),
    theme: nullish(z.looseObject({ main: z.string(), fontColor: z.enum(["light", "dark"]) })),
    useCustomMenu: nullish(z.boolean()),
    hidePagesAccordingToProfile: nullish(z.boolean()),
    uuFlsBaseUri: nullish(z.string()),
    // the types of captions (uuBookKit captionManager): { <code>: { <lang>: name } }
    captionTypes: nullish(z.record(z.string().regex(/^[A-Za-z0-9_]{3,64}$/), z.record(z.string(), z.string().max(256)))),
  })
  .refine((b) => !b.primaryLanguage || !b.languages.length || b.languages.includes(b.primaryLanguage), {
    message: "primaryLanguage must be one of languages",
    path: ["primaryLanguage"],
  });

// ---- structure (getBookStructure itemMap as an ordered list) ------------------------------------
// the studio keeps label and state on the page (pageSchema); uuBookKit's label/state are accepted when present
export const structureItemSchema = z.looseObject({
  code: pageCode,
  indent: z.number().int().min(0).max(5),
  visible: z.boolean(),
  label: nullish(lsi(256, { min: 1 })),
  state: nullish(pageState),
});
/** The page tree in reading order. Indent may grow by at most one level from one page to the next. */
export const structureSchema = z.array(structureItemSchema).superRefine((list, ctx) => {
  const seen = new Set();
  list.forEach((it, i) => {
    if (seen.has(it.code)) ctx.addIssue({ code: "custom", path: [i, "code"], message: `duplicate page ${it.code}` });
    seen.add(it.code);
    const prev = i ? list[i - 1].indent : 0;
    if (it.indent > prev + 1) ctx.addIssue({ code: "custom", path: [i, "indent"], message: `indent jumps from ${prev} to ${it.indent}` });
  });
});

// ---- page -----------------------------------------------------------------------------------------
export const pageSchema = z.looseObject({
  code: pageCode,
  name: lsi(256, { min: 1 }),
  state: pageState.default("underConstruction"),
  desc: nullish(uu5string(512000)),
  sectionOrderList: z.array(sectionCode).default([]),
});

// ---- section: content kept as its own .uu5 file -----------------------------------------------------
export const SECTION_MAX = 256000;
export const sectionSchema = z.looseObject({
  page: pageCode,
  code: sectionCode,
  content: uu5string(SECTION_MAX),
});

// ---- binaries ---------------------------------------------------------------------------------------
export const binarySchema = z.looseObject({
  code: z.union([z.string().min(3).max(64), z.string().regex(LOCAL_ID)]),
  name: z.string().min(1).max(200),
  filename: nullish(z.string()),
  description: nullish(z.string().max(5000)),
  contentType: nullish(z.string()),
  file: nullish(z.string()), // local file in binaries/ until it is uploaded
  fileOid: nullish(z.string()),
});

// ---- comment threads imported from uuBookKit ----------------------------------------------------
export const commentSchema = z.looseObject({
  id: z.string(),
  content: z.string(),
  author: nullish(z.string()),
  authorName: nullish(z.string()),
  active: z.boolean().default(true),
  cts: nullish(z.string()),
  mts: nullish(z.string()),
});
export const commentThreadSchema = z.looseObject({
  id: z.string(),
  page: pageCode,
  commentPoint: z.string(),
  name: nullish(z.string().max(256)),
  type: z.enum(["comment", "todo"]).default("comment"),
  active: z.boolean().default(true),
  personal: z.boolean().default(false),
  author: nullish(z.string()),
  commentList: z.array(commentSchema).max(100).default([]),
});
/** createCommentThread dtoIn: the first comment is the `content`. */
export const createCommentThreadDtoIn = z.object({
  page: pageCode,
  commentPoint: z.string().min(1),
  content: uu5string(4000).refine((s) => s.length > 0, { message: "content is required" }),
  name: z.string().max(256).optional(),
  type: z.enum(["comment", "todo"]).optional(),
  personal: z.boolean().optional(),
});

// ---- annotations: the studio's own review layer (plan, section Anotace) -------------------------
export const ANNOTATION_KINDS = ["comment", "highlight", "suggestion", "task"];
export const ANNOTATION_STATUS = ["open", "resolved", "accepted", "rejected"];
const anchorSchema = z.looseObject({
  exact: z.string().min(1), // TextQuoteSelector
  prefix: z.string().default(""),
  suffix: z.string().default(""),
  start: z.number().int().min(0), // TextPositionSelector over the text projection of the section
  end: z.number().int().min(0),
  fingerprint: nullish(z.string()), // hash of the section text the positions were taken from
});
const messageSchema = z.looseObject({
  id: z.string(),
  author: nullish(z.string()),
  authorName: nullish(z.string()),
  agent: nullish(z.boolean()),
  body: z.string(),
  at: z.string(),
  edited: nullish(z.string()),
});
export const annotationSchema = z
  .looseObject({
    id: z.string(),
    kind: z.enum(ANNOTATION_KINDS),
    page: pageCode,
    section: sectionCode,
    lang: nullish(lang),
    anchor: anchorSchema.nullable(), // null = orphaned (the text is gone), shown with its last quote
    color: nullish(z.string()),
    label: nullish(z.string().max(64)),
    replacement: nullish(z.string()), // suggestion: the new text for the anchored range
    thread: z.array(messageSchema).default([]),
    status: z.enum(ANNOTATION_STATUS).default("open"),
    visibility: z.enum(["me", "team", "agent"]).default("team"),
    // a comment on a picture: the areas the author marked on it (fractions from its top left) and the address it was shown from
    area: nullish(z.object({ src: nullish(z.string()), rects: z.array(z.object({ x: z.number().min(0).max(1), y: z.number().min(0).max(1), w: z.number().min(0).max(1), h: z.number().min(0).max(1) })).max(4) })),
    origin: nullish(z.looseObject({ bookThreadId: nullish(z.string()), commentPoint: nullish(z.string()) })),
    createdAt: z.string(),
    updatedAt: nullish(z.string()),
  })
  .superRefine((a, ctx) => {
    if (a.anchor && a.anchor.end < a.anchor.start) ctx.addIssue({ code: "custom", path: ["anchor", "end"], message: "end before start" });
    if (a.kind === "suggestion" && a.replacement == null) ctx.addIssue({ code: "custom", path: ["replacement"], message: "a suggestion needs replacement text" });
    if (a.kind === "highlight" && !a.color) ctx.addIssue({ code: "custom", path: ["color"], message: "a highlight needs a colour" });
  });

const SCHEMAS = {
  book: bookSchema,
  structure: structureSchema,
  page: pageSchema,
  section: sectionSchema,
  binary: binarySchema,
  commentThread: commentThreadSchema,
  annotation: annotationSchema,
};
export const KINDS = Object.keys(SCHEMAS);

/** Validates one entity of `kind`: { ok, data } or { ok: false, issues: [{ path, message }] }. */
export function validateEntity(kind, value) {
  const schema = SCHEMAS[kind];
  if (!schema) throw new Error(`Unknown kind: ${kind}`);
  const r = schema.safeParse(value);
  return r.success ? { ok: true, data: r.data } : { ok: false, issues: r.error.issues.map((i) => ({ path: i.path.join("."), message: i.message })) };
}
