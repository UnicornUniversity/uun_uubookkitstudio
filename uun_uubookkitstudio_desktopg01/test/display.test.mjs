import { test } from "node:test";
import assert from "node:assert/strict";
import { forDisplay, imagesToApp, imagesBack } from "../src/renderer/src/display.js";

const AWID = "8962d5830fac414698f0d1ade5b2ca2c", baseUri = `https://uuapp.plus4u.net/uu-bookkit-maing01/${AWID}`;

test("forDisplay: pictures of the book, nested ones too, and thumbnails", () => {
  const s = `<uu5string/><Uu5ImagingBricks.Image src="${baseUri}/getBinaryData?code=diagram01" thumbnailSrc="${baseUri}/getBinaryData?code=diagram01&contentDisposition=attachment" alt="x"/>`;
  const out = forDisplay(s, { baseUri, awid: AWID });
  assert.equal(out.match(/app:\/\/studio\/book-binary\/8962d5830fac414698f0d1ade5b2ca2c\/diagram01"/g).length, 2);
  const nested = `<Uu5RichTextBricks.Block uu5String="<uu5string/><Uu5ImagingBricks.Image src=\\"${baseUri}/getBinaryData?code=a_b-1\\"/>"/>`;
  assert.match(forDisplay(nested, { baseUri, awid: AWID }), /book-binary\/8962d5830fac414698f0d1ade5b2ca2c\/a_b-1\\"/);
  // another book's picture stays as it is
  assert.match(forDisplay(`src="https://uuapp.plus4u.net/uu-bookkit-maing01/${"1".repeat(32)}/getBinaryData?code=x"`, { baseUri, awid: AWID }), /getBinaryData/);
});

test("forDisplay: captions numbered by the refs; contents, indexes and quotations stay on the level of the section, nested ones a note", () => {
  const s = '<uu5string/><UuBookKit.References.Caption type="table" content="Layers & tiers" code="b0000000000000000000000000000001"/><UuBookKit.References.CaptionIndex type="figure"/><UuBookKit.Bricks.Contents/>';
  assert.equal(forDisplay(s, { lang: "en" }), '<uu5string/><p className="bk-caption"><em>Table: Layers &amp; tiers</em></p><UuBookKit.References.CaptionIndex type="figure"/><UuBookKit.Bricks.Contents/>');
  const refs = { captions: [{ code: "b0000000000000000000000000000001", type: "table", n: 4 }] };
  assert.match(forDisplay(s, { lang: "cs", refs }), /<em>Tabulka 4: Layers &amp; tiers<\/em>/);
  assert.match(forDisplay('<UuBookKit.References.Caption type=\\"diagram\\" content=\\"Flow\\"/>'), /Diagram: Flow/);
  const nested = '<uu5string/><UU5.RichText.Block uu5string="<uu5string/><UuBookKit.Bricks.Contents/><UuBookKit.References.CaptionIndex type=\\"table\\"/><UuBookKit.References.Quotation code=\\"q1\\"/>"/><UuBookKit.References.Quotation code="q2"/>';
  const out = forDisplay(nested, { lang: "en" });
  assert.match(out, /\[Table of contents \(made by uuBookKit\)\]/);
  assert.match(out, /\[List: Table\]/);
  assert.match(out, /\[a quotation from the dictionary: q1\]/);
  assert.match(out, /<UuBookKit\.References\.Quotation code="q2"\/>$/);
});

test("forDisplay: GoToPageLink becomes a link to the page in the studio, with the quotes of its level", () => {
  const refs = { pages: [{ code: "14209529", name: { en: "SWOT analysis" } }], lang: "en" };
  assert.equal(forDisplay('see <UuBookKit.Bricks.GoToPageLink page ="14209529"><b>SWOT</b></UuBookKit.Bricks.GoToPageLink>.', { refs }), 'see <a href="#bk-page=14209529"><b>SWOT</b></a>.');
  assert.equal(forDisplay('<UuBookKit.Bricks.GoToPageLink page="14209529"/>', { refs }), '<a href="#bk-page=14209529">SWOT analysis</a>');
  assert.equal(forDisplay('x=\\"<UuBookKit.Bricks.GoToPageLink page=\\"7\\">a</UuBookKit.Bricks.GoToPageLink>\\"'), 'x=\\"<a href=\\"#bk-page=7\\">a</a>\\"');
});

test("imagesToApp / imagesBack: the editor round trip keeps the text", () => {
  const s = `<Uu5ImagingBricks.Image src="${baseUri}/getBinaryData?code=x1" thumbnailSrc="${baseUri}/getBinaryData?code=x1&contentDisposition=attachment"/>`;
  const shown = imagesToApp(s, { baseUri, awid: AWID });
  assert.doesNotMatch(shown, /getBinaryData/);
  assert.equal(imagesBack(shown, { baseUri, awid: AWID }), s);
});
