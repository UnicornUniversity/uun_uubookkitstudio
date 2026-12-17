import test from "node:test";
import assert from "node:assert/strict";
import { pictureBox } from "../src/renderer/src/logoIcon.js";

// a 16:9 logo in pixels: teal background, white boxes for the lines of the title, the picture and the badge
function logo(boxes, w = 512, h = 288) {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) data.set([0, 182, 196, 255], i * 4);
  for (const [x, y, bw, bh] of boxes) for (let yy = y; yy < y + bh; yy++) for (let xx = x; xx < x + bw; xx++) data.set([255, 255, 255, 255], (yy * w + xx) * 4);
  return { data, w, h };
}
const box = (boxes) => { const l = logo(boxes); return pictureBox(l.data, l.w, l.h); };
const BADGE = [20, 262, 60, 26];

test("the picture under a title of two lines is found, not the title", () => {
  assert.deepEqual(box([[20, 20, 280, 26], [20, 54, 240, 26], [42, 128, 97, 101], BADGE]), { x: 42, y: 128, w: 97, h: 101 });
});

test("the picture under a title of one line is found where the title leaves it", () => {
  assert.deepEqual(box([[20, 30, 270, 28], [19, 100, 124, 110], BADGE]), { x: 19, y: 100, w: 124, h: 110 });
});

test("a logo with only a title (no picture) gives none, so the header keeps the crop", () => {
  assert.equal(box([[20, 20, 280, 26], [20, 54, 240, 26], BADGE]), null);
});
