// A small book in the shape uuBookKit returns it (sys/uuAppWorkspace/load, getBookStructure, loadPage), modelled on the reference book.
const lsi = (en) => `<uu5string/><UU5.Bricks.Lsi><UU5.Bricks.Lsi.Item language="en">${en}</UU5.Bricks.Lsi.Item></UU5.Bricks.Lsi>`;

export const workspace = {
  data: {
    id: "687f8e932c08717f99880e9b",
    state: "active",
    languages: ["en"],
    primaryLanguage: "en",
    home: "home",
    technologyType: "none",
    name: { en: "Backend Systems", cs: "Backend Systems" },
    desc: { content: lsi('<UU5.RichText.Block uu5string="Fundamentals of backend development."/>'), code: "abff2c468c1ff3c375b713e555994fdd", lock: null, sys: { rev: 1 } },
    intro: { content: lsi("<UU5.Bricks.Section header=\"What Is This Book About?\"/>"), code: "c0a8a7870853d8e80e1fb10b92031abf", lock: null, sys: { rev: 19 } },
    theme: { main: "hsla(185,100%,39%,1)", fontColor: "light" },
    tags: ["update"],
    logos: { "16x9": { en: "9585d51232aa2d866228f0f588b6fd37" } },
    sys: { rev: 290 },
  },
  sysData: { profileData: { uuIdentityProfileList: ["Executives", "Reviewers"] } },
  territoryData: { data: { appTypeData: { stateList: [
    { code: "underConstruction", name: "<uu5string/>Under construction", type: "ACTIVE", icon: "uubml-state-s10-alternative-active" },
    { code: "active", name: "<uu5string/>Active", type: "ACTIVE", icon: "uubml-state-s00-active" },
  ] } } },
  uuAppErrorMap: {},
};

// itemMap keys in code order, not in reading order (as in big books); reading order: home, 56486211, 49289762, 18037430
export const structure = {
  awid: "8962d5830fac414698f0d1ade5b2ca2c",
  itemMap: {
    "18037430": { previous: "49289762", next: "", label: { en: "Sources" }, state: "active", visible: true, indent: 0 },
    "49289762": { previous: "56486211", next: "18037430", label: { en: "Software Architecture" }, state: "test", visible: false, indent: 1 },
    "56486211": { previous: "home", next: "49289762", label: { en: "Content" }, state: "active", visible: true, indent: 0 },
    home: { previous: "", next: "56486211", label: { en: "Welcome" }, state: "active", visible: true, indent: 0 },
  },
  pageOrderList: ["18037430", "49289762", "56486211", "home"],
  sys: { rev: 216 },
};

const section = (code, content, rev = 0) => ({ code, content, lock: null, sys: { cts: "2025-07-22T13:13:55.288Z", mts: "2025-08-01T10:00:00.000Z", rev }, uuIdentity: "6-11-1", uuIdentityName: "Author One" });

export const pages = {
  home: { code: "home", name: { en: "Welcome" }, state: "active", desc: { content: "<uu5string/>", code: "d0000000000000000000000000000001", lock: null, sys: { rev: 0 } }, sys: { rev: 3 }, id: "p1", body: [section("a0000000000000000000000000000001", lsi("<UuBookKit.Bricks.Contents/>"))] },
  "56486211": { code: "56486211", name: { en: "Content" }, state: "active", desc: { content: lsi("A perex."), code: "d0000000000000000000000000000002", lock: null, sys: { rev: 2 } }, sys: { rev: 7 }, id: "p2", body: [
    section("a0000000000000000000000000000002", lsi('<Uu5RichTextBricks.Block uu5String="<uu5string/>See <UuContentKit.Links.Link src=\'49289762\'>architecture</UuContentKit.Links.Link>."/>'), 4),
    section("a0000000000000000000000000000003", lsi('<Uu5ImagingBricks.Image src="https://uuapp.plus4u.net/uu-bookkit-maing01/8962d5830fac414698f0d1ade5b2ca2c/getBinaryData?code=diagram01" alt="diagram01"/><UuBookKit.References.Caption type="figure" content="Layers" code="b0000000000000000000000000000001"/>'), 1),
  ] },
  "49289762": { code: "49289762", name: { en: "Software Architecture" }, state: "test", desc: { content: "<uu5string/>", code: "d0000000000000000000000000000003", lock: null, sys: { rev: 0 } }, sys: { rev: 1 }, id: "p3", body: [
    { ...section("a0000000000000000000000000000004", `${lsi("Part one.")}${lsi("Part two.")}`, 23), lock: { uuIdentity: "7-1-1", uuIdentityName: "Author Two", expTs: "2026-12-12T16:27:34.052Z" } },
  ] },
  "18037430": { code: "18037430", name: { en: "Sources" }, state: "active", desc: { content: "<uu5string/>", code: "d0000000000000000000000000000004", lock: null, sys: { rev: 0 } }, sys: { rev: 0 }, id: "p4", body: [] },
};

/** A client that answers from the fixture (and counts the calls); `failOnce` = page codes whose first load fails. */
export function fakeClient({ failOnce = [], failAlways = [] } = {}) {
  const calls = [], failed = new Set();
  return {
    calls,
    loadWorkspace: async () => { calls.push("workspace"); return structuredClone(workspace); },
    getBookStructure: async () => { calls.push("structure"); return structuredClone(structure); },
    loadPage: async (code) => {
      calls.push(`page:${code}`);
      if (failAlways.includes(code) || (failOnce.includes(code) && !failed.has(code))) { failed.add(code); throw new Error(`loadPage ${code}: HTTP 500`); }
      return structuredClone(pages[code]);
    },
  };
}
