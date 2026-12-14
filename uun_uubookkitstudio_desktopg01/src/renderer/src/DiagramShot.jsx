// A uuBml diagram as a still picture cut to what it draws: it is rendered once off the screen (as on the page of the book), then its
// SVG is copied with a viewBox around its content (or its canvas cut to the drawn pixels), so it sits centred in any box.
import React from "react";
import { useState, useEffect, useRef } from "uu5g05";
import { createPortal } from "react-dom";
import { Uu5 } from "./PageView.jsx";

const shots = new Map(); // tag → { svg } | { url } (one render per diagram while the window is open)

/** The box of what a diagram draws, in the units of its SVG: the drawn shapes and texts measured on the screen, the background and the
 *  grid (shapes as large as the whole drawing) left out. */
function drawnBox(svg) {
  const all = svg.getBoundingClientRect();
  if (!all.width || !all.height) return null;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const el of svg.querySelectorAll("path,rect,line,polyline,polygon,circle,ellipse,text,image,foreignObject,use")) {
    const r = el.getBoundingClientRect();
    if (!r.width && !r.height) continue;
    if (r.width > all.width * 0.9 && r.height > all.height * 0.9) continue; // the background
    const st = getComputedStyle(el);
    if (st.display === "none" || st.opacity === "0") continue;
    x0 = Math.min(x0, r.left); y0 = Math.min(y0, r.top); x1 = Math.max(x1, r.right); y1 = Math.max(y1, r.bottom);
  }
  if (!(x1 > x0 && y1 > y0)) return null;
  const m = svg.getScreenCTM()?.inverse();
  if (!m) return null;
  const pt = (x, y) => { const p = svg.createSVGPoint(); p.x = x; p.y = y; return p.matrixTransform(m); };
  const a = pt(x0, y0), b = pt(x1, y1);
  return { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), width: Math.abs(b.x - a.x), height: Math.abs(b.y - a.y) };
}

function fromSvg(svg) {
  const box = drawnBox(svg);
  if (!box || box.width < 2 || box.height < 2) return null;
  const pad = Math.max(box.width, box.height) * 0.04;
  const copy = svg.cloneNode(true);
  copy.setAttribute("viewBox", `${box.x - pad} ${box.y - pad} ${box.width + 2 * pad} ${box.height + 2 * pad}`);
  copy.setAttribute("preserveAspectRatio", "xMidYMid meet");
  copy.removeAttribute("width"); copy.removeAttribute("height");
  copy.removeAttribute("class");
  copy.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block";
  return { svg: copy };
}

function fromCanvas(canvas) {
  const { width: w, height: h } = canvas;
  if (!w || !h) return null;
  let data;
  try { data = canvas.getContext("2d").getImageData(0, 0, w, h).data; } catch { return { url: canvas.toDataURL() }; }
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y += 2) for (let x = 0; x < w; x += 2) {
    const i = (y * w + x) * 4;
    if (data[i + 3] > 10 && (data[i] < 245 || data[i + 1] < 245 || data[i + 2] < 245)) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  }
  if (x1 < 0) return null;
  const pad = 12, cx = Math.max(0, x0 - pad), cy = Math.max(0, y0 - pad), cw = Math.min(w, x1 + pad) - cx, ch = Math.min(h, y1 + pad) - cy;
  const out = document.createElement("canvas"); out.width = cw; out.height = ch;
  out.getContext("2d").drawImage(canvas, cx, cy, cw, ch, 0, 0, cw, ch);
  return { url: out.toDataURL("image/png") };
}

/** The diagram of `tag` as a picture, centred in its box; `fallback` while it is drawn or when it cannot be. */
export default function DiagramShot({ tag, fallback = null }) {
  const [shot, setShot] = useState(() => shots.get(tag) ?? null);
  const [failed, setFailed] = useState(false);
  const stage = useRef(null), box = useRef(null);
  useEffect(() => {
    if (shot || failed) return;
    let last = null, since = 0, done = false;
    const started = Date.now();
    const timer = setInterval(() => {
      const el = stage.current;
      if (!el || done) return;
      const svg = [...el.querySelectorAll("svg")].sort((a, b) => b.getBoundingClientRect().width * b.getBoundingClientRect().height - a.getBoundingClientRect().width * a.getBoundingClientRect().height)[0];
      const canvas = el.querySelector("canvas");
      const sig = svg ? svg.innerHTML.length : canvas ? `${canvas.width}x${canvas.height}` : null;
      // wait until the drawing stops changing for a moment
      if (sig && sig === last) { if (Date.now() - since > 700) { done = true; const s = (svg && fromSvg(svg)) || (canvas && fromCanvas(canvas)); clearInterval(timer); if (s) { shots.set(tag, s); setShot(s); } else setFailed(true); } }
      else { last = sig; since = Date.now(); }
      if (!done && Date.now() - started > 20000) { done = true; clearInterval(timer); setFailed(true); }
    }, 250);
    return () => clearInterval(timer);
  }, [tag, shot, failed]);
  // the svg copy goes into the box (a node of its own for every place it is shown)
  useEffect(() => { const el = box.current; if (!el || !shot?.svg) return; el.replaceChildren(shot.svg.cloneNode(true)); }, [shot]);

  if (shot?.url) return <img className="bk-dia-shot" src={shot.url} alt="" />;
  if (shot?.svg) return <div className="bk-dia-shot" ref={box} />;
  return <>
    {fallback}
    {!failed && createPortal(<div className="bk-dia-stage" ref={stage} aria-hidden="true"><Uu5 text={`<uu5string/>${tag}`} /></div>, document.body)}
  </>;
}
