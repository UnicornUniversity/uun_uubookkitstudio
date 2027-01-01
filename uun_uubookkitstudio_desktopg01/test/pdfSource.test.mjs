import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { isPdf, pdfToText, addPdfSource } from "../src/main/pdfSource.mjs";

// A minimal valid PDF with one line of text on each page, offsets computed so the xref table is right.
function makePdf(lines) {
  const objs = ["<< /Type /Catalog /Pages 2 0 R >>", null, "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>"];
  const kids = [];
  for (const line of lines) {
    const stream = `BT /F1 12 Tf 72 720 Td (${line}) Tj ET`;
    objs.push(`<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`);
    objs.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R >> >> /Contents ${objs.length} 0 R >>`);
    kids.push(`${objs.length} 0 R`);
  }
  objs[1] = `<< /Type /Pages /Kids [${kids.join(" ")}] /Count ${kids.length} >>`;
  let out = "%PDF-1.4\n";
  const offsets = objs.map((o, i) => { const at = out.length; out += `${i + 1} 0 obj\n${o}\nendobj\n`; return at; });
  const xref = out.length;
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, "0")} 00000 n \n`).join("")}`;
  out += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(out, "latin1");
}

test("isPdf by extension", () => {
  assert.equal(isPdf("/a/B.PDF"), true);
  assert.equal(isPdf("/a/b.docx"), false);
});

test("pdfToText gives a heading per page", async () => {
  const text = await pdfToText(makePdf(["Pravidlo jedna", "Pravidlo dva"]));
  assert.match(text, /## Strana 1\s+Pravidlo jedna/);
  assert.match(text, /## Strana 2\s+Pravidlo dva/);
});

test("a PDF without text (a scan, a scheme alone) is taken too: its pages are there to be looked at", async () => {
  const text = await pdfToText(makePdf(["", ""]));
  assert.match(text, /## Strana 1\s+\(na stránce není text/);
  assert.match(text, /## Strana 2/);
});

test("addPdfSource stores the file, its text and the list entry", async () => {
  const dir = await mkdtemp(path.join(tmpdir(), "bk-pdf-"));
  try {
    const file = path.join(dir, "Příručka stylu.pdf");
    await writeFile(file, makePdf(["Use short sentences"]));
    const src = await addPdfSource(dir, file);
    assert.equal(src.kind, "file");
    assert.equal(src.title, "Příručka stylu.pdf");
    assert.match(await readFile(path.join(dir, "sources", src.text), "utf8"), /Use short sentences/);
    const list = JSON.parse(await readFile(path.join(dir, "sources", "sources.json"), "utf8"));
    assert.deepEqual(list.map((s) => s.id), [src.id]);
  } finally { await rm(dir, { recursive: true, force: true }); }
});
