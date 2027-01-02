import { test } from "node:test";
import assert from "node:assert/strict";
import { catalogueBase, authorizeRegistryCatalogue } from "../src/main/registryAuth.mjs";

const BASE = "https://uuapp.plus4u.net/uu-applibraryregistry-maing01/fe96c133c895434bbd4d5b24831483f3";

test("only the catalogue commands of the registry", () => {
  assert.equal(catalogueBase(`${BASE}/catalogue/load?code=x`), BASE);
  assert.equal(catalogueBase(`${BASE}/library/load?code=UU5.Bricks`), null);
  assert.equal(catalogueBase("https://evil.example/uu-applibraryregistry-maing01/fe96c133c895434bbd4d5b24831483f3/catalogue/load"), null);
});

function fakeSession() {
  let handler;
  return { webRequest: { onBeforeSendHeaders: (_f, h) => { handler = h; } }, run: (details) => new Promise((r) => handler(details, r)) };
}

test("adds the token to a catalogue request, leaves others and failures alone", async () => {
  const s = fakeSession();
  authorizeRegistryCatalogue(s, async (base) => { if (base !== BASE) throw new Error("no"); return { access: "T" }; });
  assert.deepEqual(await s.run({ url: `${BASE}/catalogue/load`, requestHeaders: { Accept: "x" } }), { requestHeaders: { Accept: "x", Authorization: "Bearer T" } });
  assert.deepEqual(await s.run({ url: `${BASE}/library/load`, requestHeaders: {} }), {});
  assert.deepEqual(await s.run({ url: `${BASE}/catalogue/load`, requestHeaders: { authorization: "Bearer own" } }), {});
  const f = fakeSession();
  authorizeRegistryCatalogue(f, async () => { throw new Error("login"); });
  assert.deepEqual(await f.run({ url: `${BASE}/catalogue/load`, requestHeaders: {} }), {});
});

test("the Vimeo player gets the Referer of plus4u, other requests no change", async () => {
  const { videoHeaders, PLUS4U_REFERER } = await import("../src/main/registryAuth.mjs");
  assert.deepEqual(videoHeaders("https://player.vimeo.com/video/671630546", { referer: "app://studio/", Accept: "*/*" }), { Accept: "*/*", Referer: PLUS4U_REFERER });
  assert.equal(videoHeaders("https://vimeo.com/671630546", {}), null);
  assert.equal(videoHeaders("https://player.vimeo.com.evil.net/x", {}), null);
});

const MSS = "https://uuapp.plus4u.net/uu-mediastreamingservice-maing01/27d93040d9444dd6a0a93a691eaf7abb";

test("a video of uuMediaStreamingService: the origin of plus4u, the token only for its commands", async () => {
  const { streamBase, isStreamCommand, PLUS4U_ORIGIN } = await import("../src/main/registryAuth.mjs");
  assert.equal(streamBase(`${MSS}/stream/load?id=1`), MSS);
  assert.equal(streamBase("https://evil.example/uu-mediastreamingservice-maing01/27d93040d9444dd6a0a93a691eaf7abb/stream/load"), null);
  assert.equal(streamBase("https://uuapp.plus4u.net/uu-bookkit-maing01/27d93040d9444dd6a0a93a691eaf7abb/loadPage"), null);
  assert.equal(isStreamCommand(`${MSS}/binary/getData?accessKey=k`), false);
  const s = fakeSession(), asked = [];
  authorizeRegistryCatalogue(s, async (base) => { asked.push(base); return { access: "T" }; });
  assert.deepEqual(await s.run({ url: `${MSS}/stream/createAccessKey`, requestHeaders: { Origin: "app://studio", Accept: "x" } }), { requestHeaders: { Origin: PLUS4U_ORIGIN, Accept: "x", Authorization: "Bearer T" } });
  assert.deepEqual(await s.run({ url: `${MSS}/binary/getData?accessKey=k`, requestHeaders: { origin: "app://studio" } }), { requestHeaders: { origin: PLUS4U_ORIGIN } });
  assert.deepEqual(asked, [MSS]);
  // without a sign-in the request still goes with the origin of plus4u (the component then says the user is not authorized)
  const f = fakeSession();
  authorizeRegistryCatalogue(f, async () => { throw new Error("login"); });
  assert.deepEqual(await f.run({ url: `${MSS}/stream/load?id=1`, requestHeaders: { Origin: "app://studio" } }), { requestHeaders: { Origin: PLUS4U_ORIGIN } });
});

test("the answers of uuMediaStreamingService are allowed for the window, others stay", async () => {
  const { allowStreamOrigin, streamResponseHeaders } = await import("../src/main/registryAuth.mjs");
  assert.deepEqual(streamResponseHeaders(`${MSS}/stream/load`, { "Access-Control-Allow-Origin": ["https://uuapp.plus4u.net"], "content-type": ["application/json"] }, "app://studio"),
    { "content-type": ["application/json"], "access-control-allow-origin": ["app://studio"], "access-control-allow-credentials": ["true"] });
  assert.equal(streamResponseHeaders("https://uuapp.plus4u.net/uu-bookkit-maing01/27d93040d9444dd6a0a93a691eaf7abb/loadPage", {}, "app://studio"), null);
  let handler;
  allowStreamOrigin({ webRequest: { onHeadersReceived: (_f, h) => { handler = h; } } }, "app://studio");
  const got = await new Promise((r) => handler({ url: `${MSS}/stream/load`, responseHeaders: {} }, r));
  assert.deepEqual(got.responseHeaders["access-control-allow-origin"], ["app://studio"]);
});

test("the data of a video in uuAppBinaryStore: the origin of plus4u without a token, other binaries stay", async () => {
  const { PLUS4U_ORIGIN, streamResponseHeaders } = await import("../src/main/registryAuth.mjs");
  const store = "https://uuapp.plus4u.net/uu-appbinarystore-maing02/6f99882ea86e4c97b48f902416fd34a1/binary/getData";
  const s = fakeSession();
  authorizeRegistryCatalogue(s, async () => { throw new Error("no token is asked for"); });
  assert.deepEqual(await s.run({ url: `${store}?dataKey=1-standard-playlist&clientAwid=2&accessKey=k`, requestHeaders: { Origin: "app://studio" } }), { requestHeaders: { Origin: PLUS4U_ORIGIN } });
  assert.deepEqual(await s.run({ url: `${store}?dataKey=1`, requestHeaders: { Origin: "app://studio" } }), {});
  assert.deepEqual(streamResponseHeaders(`${store}?dataKey=1&accessKey=k`, {}, "app://studio")["access-control-allow-origin"], ["app://studio"]);
  assert.equal(streamResponseHeaders(`${store}?dataKey=1`, {}, "app://studio"), null);
});
