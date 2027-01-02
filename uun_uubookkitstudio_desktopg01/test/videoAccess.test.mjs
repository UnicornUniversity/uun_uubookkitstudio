import { test } from "node:test";
import assert from "node:assert/strict";
import { videoAccess } from "../src/renderer/src/videoAccess.js";

function app({ signedIn = true, fails = false, token = false } = {}) {
  const calls = [];
  const call = async (ch) => {
    if (ch === "account:status") return { signedIn };
    if (ch === "video:access") return token;
    calls.push(ch);
    if (fails) throw new Error("cancelled");
    token = true;
    return true;
  };
  return { call, calls };
}

test("a signed-in user gets the video without a click, the sign-in runs once for all sections", async () => {
  const a = app(), memory = new Map();
  assert.deepEqual(await Promise.all([videoAccess(["B"], a.call, { memory }), videoAccess(["B"], a.call, { memory })]), [null, null]);
  assert.deepEqual(a.calls, ["video:signIn"]);
});

test("a cancelled sign-in is not started again by itself", async () => {
  const a = app({ fails: true }), memory = new Map();
  assert.deepEqual(await videoAccess(["B"], a.call, { memory }), { base: "B", error: "cancelled" });
  assert.deepEqual(await videoAccess(["B"], a.call, { memory }), { base: "B", error: "cancelled" });
  assert.deepEqual(a.calls, ["video:signIn"]);
});

test("no sign-in by itself when signed out, in the hidden windows, or with a token", async () => {
  for (const [a, auto] of [[app({ signedIn: false }), true], [app(), false], [app({ token: true }), true]]) {
    await videoAccess(["B"], a.call, { auto, memory: new Map() });
    assert.deepEqual(a.calls, []);
  }
});
