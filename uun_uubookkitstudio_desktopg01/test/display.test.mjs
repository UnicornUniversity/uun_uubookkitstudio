import { test } from "node:test";
import assert from "node:assert/strict";
import { forDisplay, imagesToApp, imagesBack, captionText } from "../src/renderer/src/display.js";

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

test("captionText: the caption as the editor and the preview show it, numbered by its code", () => {
  const captions = [{ code: "c1", type: "diagram", n: 11 }, { code: "c2", type: "figure", n: 3 }];
  assert.equal(captionText({ code: "c1", type: "figure", content: "MQTT" }, captions, "cs"), "Diagram 11: MQTT");
  assert.equal(captionText({ code: "c2", content: "Map" }, captions, "en"), "Figure 3: Map");
  assert.equal(captionText({ code: "unknown", type: "table", content: "T" }, captions, "en"), "Table: T");
  assert.equal(captionText({ type: "video" }, null, "cs"), "Video: ");
  assert.equal(captionText(undefined, undefined, "en"), "Figure: ");
});

test("captions of a type of the book: its name in the language, a type the book does not have shows only the number", async () => {
  const { captionsOf, captionTypeMap, captionTypesFromMap, captionTypesOf, DEFAULT_CAPTION_TYPES } = await import("../src/renderer/src/bookRefs.js");
  const types = { ...DEFAULT_CAPTION_TYPES, code: { cs: "Ukázka kódu", en: "Code sample" } };
  const captions = [{ code: "k1", type: "code", n: 2 }, { code: "k2", type: "odd", n: 1 }];
  assert.equal(captionText({ code: "k1", content: "Konfigurace" }, captions, "cs", types), "Ukázka kódu 2: Konfigurace");
  assert.equal(captionText({ code: "k1", content: "Config" }, captions, "en", types), "Code sample 2: Config");
  assert.equal(captionText({ code: "k2", content: "X" }, captions, "cs", types), "1: X");
  // numbered by type as written
  const model = { book: {}, structure: [{ code: "p" }], page: { p: { sectionOrderList: ["s"] } }, section: { "p/s": { content: '<uu5string/><UuBookKit.References.Caption type="code" content="A" code="a"/><UuBookKit.References.Caption content="B" code="b"/><UuBookKit.References.Caption type="code" content="C" code="c"/>' } } };
  assert.deepEqual(captionsOf(model, "cs").map((c) => `${c.type}${c.n}`), ["code1", "figure1", "code2"]);
  // the typeMap of uuBookKit and back
  const map = { figure: { name: { cs: "Obrázek", en: null } }, code: { name: { cs: "Ukázka kódu", en: "Code sample" } } };
  assert.deepEqual(captionTypesFromMap(map), { figure: { cs: "Obrázek" }, code: { cs: "Ukázka kódu", en: "Code sample" } });
  assert.deepEqual(captionTypeMap(captionTypesFromMap(map), ["cs", "en"]), map);
  assert.equal(captionTypesOf({}), DEFAULT_CAPTION_TYPES);
});

test("plainImages: the older pictures of uuBookKit, which give only the code of the binary, get their address and a component the window can draw", async () => {
  const { plainImages } = await import("../src/renderer/src/display.js");
  const url = (c) => `${baseUri}/getBinaryData?code=${c}`;
  const p = (s) => plainImages(s, { baseUri });
  assert.equal(p('<UuContentKit.Images.Image src="64c9e1" fileName="a.jpg" width="40%"/>'), `<UU5.Bricks.Image src="${url("64c9e1")}" width="40%"/>`);
  assert.equal(p('<UuContentKit.Images.Image code="64c9e1" width="40%" style="display: block;"/>'), `<UU5.Bricks.Image src="${url("64c9e1")}" width="40%" style="display: block;"/>`);
  assert.equal(p('<UuBookKit.Bricks.Image data="ukol1" style="margin: auto;"/>'), `<UU5.Bricks.Image src="${url("ukol1")}" style="margin: auto;"/>`);
  assert.equal(p("<UuBookKit.Bricks.Image\n  code=\"3b79\" style='width:740px;'/>"), `<UU5.Bricks.Image src="${url("3b79")}" style='width:740px;'/>`);
  // code wins over data, as in uuBookKit
  assert.equal(p('<UuBookKit.Bricks.Image data="d" code="c"/>'), `<UU5.Bricks.Image src="${url("c")}"/>`);
  // the address is there already, or is of the web: only the component changes
  assert.equal(p(`<UuContentKit.Images.Image src="${url("x")}"/>`), `<UU5.Bricks.Image src="${url("x")}"/>`);
  assert.equal(p('<UuContentKit.Images.Image src="https://x.cz/a.png"/>'), '<UU5.Bricks.Image src="https://x.cz/a.png"/>');
  // inside a text (an attribute of another component), and a pair tag
  assert.equal(p('<UU5.RichText.Block uu5string="<uu5string/><UuBookKit.Bricks.Image code=\\"c\\" width=\\"5px\\"/>"/>'), `<UU5.RichText.Block uu5string="<uu5string/><UU5.Bricks.Image src=\\"${url("c")}\\" width=\\"5px\\"/>"/>`);
  assert.equal(p('<UuBookKit.Bricks.Image code="c"></UuBookKit.Bricks.Image>'), `<UU5.Bricks.Image src="${url("c")}"></UU5.Bricks.Image>`);
  // no code, other components: as they were
  for (const s of ['<UuBookKit.Bricks.Image/>', '<UuContentKit.Images.ImageGallery data="x"/>', '<Uu5ImagingBricks.Image src="x"/>']) assert.equal(p(s), s);
});

test("plainImages keep / plainImagesBack: an editor shows the older pictures and gives back their own components, with what the author changed", async () => {
  const { plainImages, plainImagesBack } = await import("../src/renderer/src/display.js");
  const img = { baseUri, awid: AWID };
  const show = (s) => imagesToApp(plainImages(s, { baseUri, keep: true }), img);
  const back = (s) => plainImagesBack(imagesBack(s, img));
  const all = [
    '<UuContentKit.Images.Image src="64c9e1" fileName="můj \'a\' (1).jpg" width="40%"/>',
    '<UuContentKit.Images.Image code="64c9e1" width="40%"/>',
    '<UuBookKit.Bricks.Image data="ukol1" style="margin: auto;"/>',
    '<UuContentKit.Images.Image src="https://x.cz/a.png?a=1&b=2"/>',
    `<UuContentKit.Images.Image src="${baseUri}/getBinaryData?code=x"/>`,
    '<UuBookKit.Bricks.Image code="c"></UuBookKit.Bricks.Image>',
    '<UU5.RichText.Block uu5string="<uu5string/>a <UuContentKit.Images.Image src=\\"c1\\" fileName=\\"b.jpg\\" width=\\"5px\\"/> b"/>',
  ];
  for (const s of all) {
    assert.match(show(s), /<UU5\.Bricks\.Image src=/);
    assert.doesNotMatch(show(s), /Uu(ContentKit|BookKit)\.[\w.]*Image[\s/>]/);
    assert.equal(back(show(s)), s);
  }
  // the author changed the width in the editor, the attributes may come in another order
  assert.equal(back(show(all[1]).replace(/(src="[^"]*") width="40%"/, 'width="60%" $1')), '<UuContentKit.Images.Image code="64c9e1" width="60%"/>');
  // another picture chosen, or a picture that never was an older one: stays as it is
  for (const s of ['<UU5.Bricks.Image src="https://x.cz/new.png" width="40%"/>', `<UU5.Bricks.Image src="${baseUri}/getBinaryData?code=x"/>`]) assert.equal(back(show(s)), s);
});

test("videos of uuMediaStreamingService: their services and the text without them", async () => {
  const { streamServices, withoutStreams } = await import("../src/renderer/src/display.js");
  const base = "https://uuapp.plus4u.net/uu-mediastreamingservice-maing01/27d93040d9444dd6a0a93a691eaf7abb";
  const text = `<uu5string/><Uu5Bricks.Card><UuMss.Bricks.StreamDetail baseUri="${base}/" streamId="1"/><UuMss.Bricks.StreamDetail streamId="2" baseUri="${base}"></UuMss.Bricks.StreamDetail></Uu5Bricks.Card>`;
  assert.deepEqual(streamServices(text), [base]);
  assert.deepEqual(streamServices(`<X uu5string="<uu5string/><UuMss.Bricks.StreamDetail baseUri=\\"${base}/\\" streamId=\\"1\\"/>"/>`), [base]);
  assert.deepEqual(streamServices("<uu5string/>text"), []);
  assert.equal(withoutStreams(text, "en"), "<uu5string/><Uu5Bricks.Card><em>[Video]</em><em>[Video]</em></Uu5Bricks.Card>");
});
