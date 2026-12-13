import { test } from "node:test";
import assert from "node:assert/strict";
import { picturesOf, bookPictures } from "../src/main/bookPictures.mjs";

const B = "https://uuapp.plus4u.net/uu-bookkit-maing01/0123456789abcdef0123456789abcdef";

test("picturesOf: image components and <img>, src and alt, in order", () => {
  const s = `<uu5string/><UU5.Bricks.Image src="${B}/getBinaryData?code=a1" alt="First"/>`
    + `<p>text</p><Uu5Elements.Image src="app://studio/project-asset/book/x.png"/>`
    + `<UU5.Imaging.Image src="c.png" alt=""></UU5.Imaging.Image><img src="d.jpg" alt="Dee">`
    + `<Uu5ImagingBricks.Image src="${B}/getBinaryData?code=e1" thumbnailSrc="${B}/getBinaryData?code=e1&contentDisposition=attachment" alt="E"/>`
    + `<UU5.Bricks.ImageGallery src="no.png"/><UU5.Bricks.Image alt="no src"/>`;
  assert.deepEqual(picturesOf(s), [
    { src: `${B}/getBinaryData?code=a1`, alt: "First", tag: "UU5.Bricks.Image" },
    { src: "app://studio/project-asset/book/x.png", alt: null, tag: "Uu5Elements.Image" },
    { src: "c.png", alt: "", tag: "UU5.Imaging.Image" },
    { src: "d.jpg", alt: "Dee", tag: "img" },
    { src: `${B}/getBinaryData?code=e1`, alt: "E", tag: "Uu5ImagingBricks.Image" },
  ]);
});

test("picturesOf: a picture inside an escaped attribute, LSI content once per picture", () => {
  const nested = `<uu5string/><Uu5RichTextBricks.Block uu5String="<uu5string/><UU5.Bricks.Image src=\\"n.png\\" alt=\\"Nested\\"/>"/>`;
  assert.deepEqual(picturesOf(nested), [{ src: "n.png", alt: "Nested", tag: "UU5.Bricks.Image" }]);
  const lsi = { en: `<uu5string/><img src="a.png" alt="A"/>`, cs: `<uu5string/><img src="a.png" alt="A"/><img src="b.png"/>` };
  assert.deepEqual(picturesOf(lsi, ["cs"]).map((p) => p.src), ["a.png", "b.png"]);
  assert.deepEqual(picturesOf(null), []);
});

test("bookPictures: reading order with page, section and index", () => {
  const model = {
    structure: [{ code: "p2" }, { code: "p1" }],
    page: { p1: { sectionOrderList: ["s1"] }, p2: { sectionOrderList: ["s2", "s3"] } },
    section: {
      "p1/s1": { content: `<uu5string/><img src="one.png" alt="1"/>` },
      "p2/s2": { content: `<uu5string/><p>none</p>` },
      "p2/s3": { content: `<uu5string/><img src="two.png"/><img src="three.png" alt="3"/>` },
    },
  };
  assert.deepEqual(bookPictures(model), [
    { page: "p2", section: "s3", index: 0, src: "two.png", alt: null, tag: "img" },
    { page: "p2", section: "s3", index: 1, src: "three.png", alt: "3", tag: "img" },
    { page: "p1", section: "s1", index: 0, src: "one.png", alt: "1", tag: "img" },
  ]);
});
