import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, writeFile, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { removeProject } from "../src/main/projects.mjs";

test("removeProject moves a book folder to the trash and drops it from the order", async () => {
  const root = await mkdtemp(path.join(tmpdir(), "books-"));
  const dir = path.join(root, "kniha");
  await mkdir(path.join(dir, ".studio"), { recursive: true });
  await writeFile(path.join(dir, ".studio", "project.json"), JSON.stringify({ name: "Kniha" }));
  await writeFile(path.join(root, ".order.json"), JSON.stringify(["jina", "kniha"]));
  const trashed = [];
  assert.equal(await removeProject(root, dir, { trash: async (p) => trashed.push(p) }), true);
  assert.deepEqual(trashed, [dir]);
  assert.deepEqual(JSON.parse(await readFile(path.join(root, ".order.json"), "utf8")), ["jina"]);
});

test("removeProject refuses a folder that is not a book of the projects folder", async () => {
  const root = await mkdtemp(path.join(tmpdir(), "books-"));
  const trash = async () => assert.fail("nothing may go to the trash");
  await assert.rejects(removeProject(root, path.join(tmpdir(), "elsewhere"), { trash }), /projects folder/);
  await mkdir(path.join(root, "plain"));
  await assert.rejects(removeProject(root, path.join(root, "plain"), { trash }), /not a linked book/);
});
