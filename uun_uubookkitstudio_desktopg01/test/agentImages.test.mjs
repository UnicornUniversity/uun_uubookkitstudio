import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { createAgentSessions } from "../src/main/agentSession.mjs";

test("agent: the limit of generated pictures counts per request of the author, not per run of the app (as uuCourseKit Studio)", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "bkimg-"));
  try {
    let resets = 0;
    const images = { reset: () => { resets++; }, generate: async () => ({ message: "x" }) };
    const sessions = createAgentSessions({ changes: {}, root: os.tmpdir(), images, makeClaude: () => ({ send: async () => {}, stop() {} }) });
    await sessions.send(dir, { prompt: "první" });
    await sessions.send(dir, { prompt: "druhá" });
    assert.equal(resets, 2);
  } finally { await rm(dir, { recursive: true, force: true }); }
});
