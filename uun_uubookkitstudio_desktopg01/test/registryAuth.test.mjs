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
