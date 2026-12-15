// The readers of a book the agent can play in the persona check of the review (.studio/personas.json), as in uuCourseKit Studio:
// a persona reads a page as that reader and says how hard or easy it is, what it is missing and what it does not need.
// { active, list: [{ id, name, background, goal }] }; active null = the readers as the rules of the book describe them.
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { randomBytes } from "node:crypto";
import path from "node:path";
import { STUDIO_DIR } from "./bookStore.mjs";

const FILE = "personas.json";
const newId = () => randomBytes(5).toString("hex");

export const DEFAULT_PERSONAS = [
  {
    id: "bc-1", name: "1. ročník Bc. – informatika",
    background: "Absolvent gymnázia, základy programování, sítě a počítače zná jen jako uživatel. Odborné pojmy z oboru teprve poznává; matematiku zná ze střední školy.",
    goal: "Získat přehled a základní pojmy, rozumět textu bez dalších zdrojů.",
  },
  {
    id: "nmgr-swi-1", name: "1. ročník NMgr. – Softwarové inženýrství",
    background: "Bakalář v informatice. Programuje v Pythonu a Javě, zná sítě na úrovni TCP/IP, REST API a databáze. Hardware, elektroniku a obory mimo software zná jen ze základních kurzů.",
    goal: "Porozumět principům do hloubky, umět technologii zvolit a navrhnout řešení.",
  },
  {
    id: "practitioner", name: "Praktik z oboru",
    background: "Několik let pracuje v oboru knihy, základní pojmy a nástroje běžně používá. Nemá čas na vysvětlování samozřejmostí, hledá souvislosti, přesná fakta a praktické postupy.",
    goal: "Rychle najít, co nového se dozví, a ověřit si postupy pro praxi.",
  },
];

const clean = (p) => ({ id: String(p?.id || newId()).slice(0, 40), name: String(p?.name ?? "").trim().slice(0, 200), background: String(p?.background ?? "").trim().slice(0, 4000), goal: String(p?.goal ?? "").trim().slice(0, 1000) });

/** The personas of the book (the defaults until the author changes them) and the active one (null = the readers of the rules). */
export async function readPersonas(dir) {
  try {
    const v = JSON.parse(await readFile(path.join(dir, STUDIO_DIR, FILE), "utf8"));
    const list = (Array.isArray(v?.list) ? v.list : []).map(clean).filter((p) => p.name);
    const l = list.length ? list : DEFAULT_PERSONAS;
    return { active: l.some((p) => p.id === v?.active) ? v.active : null, list: l };
  } catch { return { active: null, list: DEFAULT_PERSONAS }; }
}

/** Saves the personas (at most 20, each with a name) and the active one. → what was saved. */
export async function writePersonas(dir, { active = null, list = [] } = {}) {
  const l = (Array.isArray(list) ? list : []).slice(0, 20).map(clean).filter((p) => p.name);
  const v = { active: l.some((p) => p.id === active) ? active : null, list: l.length ? l : DEFAULT_PERSONAS };
  await mkdir(path.join(dir, STUDIO_DIR), { recursive: true });
  await writeFile(path.join(dir, STUDIO_DIR, FILE), JSON.stringify(v, null, 2));
  return v;
}
