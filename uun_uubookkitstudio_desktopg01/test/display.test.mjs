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

test("forDisplay: captions, indexes and contents", () => {
  const s = '<uu5string/><UuBookKit.References.Caption type="table" content="Layers & tiers" code="b0000000000000000000000000000001"/><UuBookKit.References.CaptionIndex type="figure"/><UuBookKit.Bricks.Contents/>';
  assert.equal(forDisplay(s, { lang: "en" }), "<uu5string/><em>Table: Layers &amp; tiers</em><em>[Index: Figure]</em><em>[Table of contents (made by uuBookKit)]</em>");
  assert.match(forDisplay('<UuBookKit.References.Caption type=\\"diagram\\" content=\\"Flow\\"/>'), /Diagram: Flow/);
});

test("imagesToApp / imagesBack: the editor round trip keeps the text", () => {
  const s = `<Uu5ImagingBricks.Image src="${baseUri}/getBinaryData?code=x1" thumbnailSrc="${baseUri}/getBinaryData?code=x1&contentDisposition=attachment"/>`;
  const shown = imagesToApp(s, { baseUri, awid: AWID });
  assert.doesNotMatch(shown, /getBinaryData/);
  assert.equal(imagesBack(shown, { baseUri, awid: AWID }), s);
});
