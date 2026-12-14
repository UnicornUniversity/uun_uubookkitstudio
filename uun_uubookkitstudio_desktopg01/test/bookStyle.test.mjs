import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { styleToTake, styleOfProject, styleOfRemote, shapesColor } from "../src/main/bookStyle.mjs";
import { toHsla } from "../src/renderer/src/bookTheme.js";

const DESIGN = { version: 1, style: "book", title: { cs: "Jiná kniha" }, color: "#00B3C8", color2: "#006279", textColor: "#ffffff", motif: "circles", badge: "BOOK", picture: "picture.svg" };

test("what is taken: the book's theme and the look of its logo design (not its texts or pictures)", () => {
  const r = styleToTake({ theme: { main: "hsla(185,100%,39%,1)", fontColor: "light" }, design: DESIGN });
  assert.deepEqual(r.theme, { main: "hsla(185,100%,39%,1)", fontColor: "light" });
  assert.deepEqual(r.logo, { style: "book", color: "#00B3C8", color2: "#006279", textColor: "#ffffff", motif: "circles", badge: "BOOK", pictureTint: "white" });
  // no theme: from the design; no design: the colour of the logo picture
  assert.deepEqual(styleToTake({ design: DESIGN }).theme, { main: toHsla("#00b3c8"), fontColor: "light" });
  const p = styleToTake({ colors: ["#025BB8", "#ffffff"] });
  assert.deepEqual(p.logo, { color: "#025bb8", color2: shapesColor(["#025BB8", "#ffffff"], "#025BB8"), textColor: "#ffffff" });
  // the shapes of the background: the darker colour of the same hue in the picture (Backend Systems: hexagons #0099b8 on #00b7c5)
  assert.equal(shapesColor(["#00b7c5", "#0099b8", "#ffffff"], "#00b7c5"), "#0099b8");
  assert.equal(styleToTake({ colors: ["#00b7c5", "#0099b8"] }).logo.color2, "#0099b8");
  // the title of the logo follows the text colour of the book's theme, not the contrast of the picture's colour
  assert.equal(styleToTake({ theme: { main: "hsla(185,100%,39%,1)", fontColor: "light" }, colors: ["#4fc1cc"] }).logo.textColor, "#ffffff");
  assert.equal(p.theme.main, toHsla("#025bb8"));
  assert.deepEqual(styleToTake({}), { theme: null, logo: null });
});

test("the look of a book here and of a uuBookKit book", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "bookstudio-style-"));
  try {
    const dir = path.join(root, "jina");
    await mkdir(path.join(dir, ".studio", "logo"), { recursive: true });
    await writeFile(path.join(dir, "book.json"), JSON.stringify({ name: { cs: "Jiná kniha" }, primaryLanguage: "cs", theme: { main: "hsla(10,80%,40%,1)", fontColor: "light" } }));
    await writeFile(path.join(dir, ".studio", "project.json"), JSON.stringify({ name: "Jiná kniha" }));
    await writeFile(path.join(dir, ".studio", "logo", "design.json"), JSON.stringify(DESIGN));
    const s = await styleOfProject(dir);
    assert.equal(s.name, "Jiná kniha");
    assert.equal(s.theme.main, "hsla(10,80%,40%,1)");
    assert.equal(s.design.motif, "circles");

    // a book with only its logo picture: the colours of the picture
    const pic = path.join(root, "obrazek");
    await mkdir(path.join(pic, ".studio"), { recursive: true });
    await writeFile(path.join(pic, "book.json"), "{}");
    await writeFile(path.join(pic, ".studio", "logo.png"), Buffer.from([0x89, 0x50, 0x4e, 0x47, 0, 0, 0, 0]));
    const s2 = await styleOfProject(pic, { palette: async (buf, ext) => (ext === "png" ? ["#025bb8"] : []) });
    assert.deepEqual(s2.colors, ["#025bb8"]);
    assert.equal(styleToTake(s2).logo.color, "#025bb8");

    const client = {
      loadWorkspace: async () => ({ data: { name: { en: "Backend Systems" }, primaryLanguage: "en", theme: { main: "hsla(185,100%,39%,1)", fontColor: "light" }, logos: { "16x9": { en: "c1" } } } }),
      getBookLogo: async () => ({ type: "image/png", data: Buffer.from([0x89, 0x50, 0x4e, 0x47, 1, 2]) }),
    };
    const r = await styleOfRemote(client, { palette: async () => ["#00b3c8"] });
    assert.equal(r.name, "Backend Systems");
    assert.deepEqual(styleToTake(r).theme, { main: "hsla(185,100%,39%,1)", fontColor: "light" });
    assert.equal(styleToTake(r).logo.color, "#00b3c8");
  } finally { await rm(root, { recursive: true, force: true }); }
});

