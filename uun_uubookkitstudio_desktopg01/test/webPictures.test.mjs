import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm, readFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { picturesOfHtml, largestOfSrcset, publicUrl, pictureKind, createPictureFetcher } from "../src/main/webPictures.mjs";

const PNG = Buffer.concat([Buffer.from([0x89]), Buffer.from("PNG\r\n\x1a\n"), Buffer.alloc(32)]);
const response = (body, type, url = "") => ({ ok: true, status: 200, url, headers: new Map([["content-type", type]]), arrayBuffer: async () => Buffer.from(body) });

test("pictures of a web page: meta first, the largest of srcset, lazy src, absolute, each once, no icons", () => {
  const html = `<head><title>CHESTER Push</title><meta property="og:image" content="/img/push.jpg"></head>
    <script>var x = "<img src='no.png'>";</script>
    <img src="/img/push.jpg" alt="dup">
    <img src="small.jpg" srcset="small.jpg 480w, big.jpg 1200w" alt="CHESTER &amp; Push" width="600" height="400">
    <img data-src="lazy.webp" src="data:image/gif;base64,AAA">
    <img src="pixel.gif" width="1" height="1">
    <picture><source srcset="https://cdn.example.com/a.avif 1x, https://cdn.example.com/a2.avif 2x"></picture>`;
  const list = picturesOfHtml(html, "https://www.hardwario.com/products/push/");
  assert.deepEqual(list.map((p) => p.src), [
    "https://www.hardwario.com/img/push.jpg",
    "https://www.hardwario.com/products/push/big.jpg",
    "https://www.hardwario.com/products/push/lazy.webp",
    "https://cdn.example.com/a2.avif",
  ]);
  assert.equal(list[1].alt, "CHESTER & Push");
  assert.equal(list[1].width, 600);
  assert.equal(largestOfSrcset("a.jpg 1x, b.jpg 3x, c.jpg 2x"), "b.jpg");
});

test("only addresses on the internet", () => {
  assert.ok(publicUrl("https://www.hardwario.com/x.png"));
  for (const u of ["file:///etc/passwd", "http://localhost:3000/a.png", "http://127.0.0.1/a", "http://192.168.1.2/a", "http://10.0.0.1/a", "http://[::1]/a", "ftp://x.com/a"]) assert.throws(() => publicUrl(u), u);
});

test("download: a picture is kept in .studio/downloads, a page is refused, Plus4U gets the token", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "webpic-"));
  try {
    const seen = [];
    const fetch = async (url, o) => { seen.push({ url, auth: o.headers.Authorization }); return /page/.test(url) ? response("<html></html>", "text/html") : response(PNG, "image/png", url); };
    const f = createPictureFetcher({ fetch, tokenOf: async () => "T" });
    const r = await f.download(dir, "https://www.hardwario.com/push.png");
    assert.equal(pictureKind(await readFile(r.file)), "png");
    assert.ok(r.file.startsWith(path.join(dir, ".studio", "downloads")));
    assert.equal(seen[0].auth, undefined);
    await assert.rejects(f.download(dir, "https://www.hardwario.com/page"), /not a picture/);
    await f.download(dir, "https://uuapp.plus4u.net/uu-bookkit-maing01/0123456789abcdef0123456789abcdef/getBinaryData?code=x");
    assert.equal(seen.at(-1).auth, "Bearer T");
  } finally { await rm(dir, { recursive: true, force: true }); }
});

test("find: a web page lists its pictures, a picture address is itself, books go to bookPictures", async () => {
  const fetch = async (url) => (/\.png$/.test(url) ? response(PNG, "image/png", url) : response(`<title>Push</title><img src="a.jpg" alt="A">`, "text/html", url));
  const f = createPictureFetcher({ fetch, bookPictures: async () => ({ title: "Kniha", pictures: [{ src: "https://x/getBinaryData?code=1", alt: "b" }] }) });
  const web = await f.find("https://www.hardwario.com/push");
  assert.equal(web.title, "Push");
  assert.deepEqual(web.pictures.map((p) => p.src), ["https://www.hardwario.com/a.jpg"]);
  assert.equal((await f.find("https://www.hardwario.com/push.png")).kind, "picture");
  const book = await f.find("https://uuapp.plus4u.net/uu-bookkit-maing01/0123456789abcdef0123456789abcdef/book/page?code=p1");
  assert.equal(book.kind, "bookkit");
  assert.equal(book.pictures[0].alt, "b");
});

test("book-studio: image_insert url downloads the picture and puts it into the page; pictures_find is offered", async () => {
  const { normalizeRemote } = await import("../src/main/bookModel/normalize.mjs");
  const { readModel, writeModel } = await import("../src/main/bookStore.mjs");
  const { createBookChanges } = await import("../src/main/bookChanges.mjs");
  const { createBookTools } = await import("../src/main/bookMcp.mjs");
  const { workspace, structure, pages } = await import("./fixtures/book.mjs");
  const dir = await mkdtemp(path.join(os.tmpdir(), "webpic-mcp-"));
  try {
    await writeModel(dir, normalizeRemote({ workspace, structure, pages: Object.values(pages) }).model);
    const changes = createBookChanges();
    const journal = { group: "agent:t1", label: "Obrázek", by: { name: "A", agent: "Claude" } };
    const pictures = createPictureFetcher({ fetch: async (url) => response(PNG, "image/png", url) });
    const { tools } = createBookTools({ dir, lang: () => "cs", mutate: (op, ...a) => changes.agentMutate(dir, journal, op, ...a), pictures });
    assert.ok(tools.some((t) => t.name === "pictures_find") && tools.some((t) => t.name === "picture_download"));
    const r = await tools.find((t) => t.name === "image_insert").handler({ page: "56486211", url: "https://www.hardwario.com/push.png", alt: "CHESTER Push" }, {});
    assert.ok(!r.isError, r.content[0].text);
    const { code, picture } = JSON.parse(r.content[0].text);
    const m = await readModel(dir);
    assert.match(m.section[`56486211/${code}`].content, new RegExp(`project-asset/[^/]+/${picture}" alt="CHESTER Push"`));
  } finally { await rm(dir, { recursive: true, force: true }); }
});
